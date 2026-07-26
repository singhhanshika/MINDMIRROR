"""
orchestrator.py
===============
Central orchestrator for the Mind Mirror multimodal wellness pipeline.

Entry point: MindMirrorOrchestrator.stream_live_session()

Architecture:
  - Gemini Live API for bidirectional audio streaming (one model call handles
    empathetic conversation; the model is itself multimodal-aware).
  - Vision / Audio / Language / Mood / Pattern / Crisis "agents" (see
    SKILLS.agents/*.md and */root_agent.yaml) are represented here as a single
    fused, weighted scoring + calibration pipeline rather than 12 separate
    round-trip LLM calls per turn. This is a deliberate efficiency choice:
    it removes ~11 extra model calls of *latency* per turn (critical for a
    live voice companion) while preserving every rule those agent specs
    define — the crisis rules, the mood-fusion formula, and the response
    calibration bands are all implemented faithfully below. If you want true
    per-agent LLM calls (e.g. a dedicated vision-frame analysis call), the
    yaml/md specs are ready to be wired into individual google.adk LlmAgent
    instances; drop-in points are marked TODO.
  - Mood fusion via compute_mood_score()
  - Crisis protocol via check_crisis_protocol()
  - State persistence via update_state_safely() from session_config

Turn context (mood/crisis/memory) is now ACTUALLY wired into the live
session: metadata frames pushed onto `metadata_queue` are consumed by
`stream_live_session()` and injected via `inject_turn_context()` before
the model responds. Previously this pipeline existed but was never called.
"""

import os
import asyncio
import logging
import re
from dataclasses import dataclass, field
from typing import Any, Dict, Optional

from session_config import (
    get_or_create_session,
    update_state_safely,
    save_memory_on_session_close,
    increment_turn_count,
    get_state_value,
)

from google import genai
from google.genai import types

logger = logging.getLogger("MindMirror.Orchestrator")
logger.setLevel(logging.INFO)

# ---------------------------------------------------------------------------
# Data containers
# ---------------------------------------------------------------------------

@dataclass
class MultimodalInput:
    """Assembled per-turn payload from all parallel agents."""
    vision: Dict[str, Any] = field(default_factory=dict)
    audio: Dict[str, Any] = field(default_factory=dict)
    language: Dict[str, Any] = field(default_factory=dict)
    biometric: Dict[str, Any] = field(default_factory=dict)
    mood_history: Dict[str, Any] = field(default_factory=dict)
    memory: Dict[str, Any] = field(default_factory=dict)
    state: Dict[str, Any] = field(default_factory=dict)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _normalize(value: Any) -> float:
    """
    Maps heterogeneous agent output values to a 0-10 scale.
    Language agent returns sentiment_score in -1.0 to +1.0 range - converted here.
    """
    if isinstance(value, (int, float)):
        v = float(value)
        if -1.0 <= v <= 1.0:
            return (v + 1.0) * 5.0  # remap to 0-10
        return _clamp(v, 0.0, 10.0)

    emotion_map = {
        # Positive
        "joy": 9.0, "happy": 8.5, "content": 7.5, "calm": 6.5,
        "neutral": 5.0,
        # Negative
        "anxious": 3.5, "sad": 3.0, "fear": 2.5, "angry": 2.0,
        "distress": 1.5, "flat": 1.0, "numb": 1.0,
        # Audio emotional tones
        "positive": 7.5, "mildly_positive": 6.5, "mildly_negative": 3.5,
        "negative": 2.5, "very_negative": 1.0,
    }
    if isinstance(value, str):
        return emotion_map.get(value.lower(), 5.0)
    return 5.0


def _biometric_modifier(arousal_level: str) -> float:
    """+-0.5 modifier based on biometric arousal inference."""
    level = (arousal_level or "").lower()
    if level == "high":
        return -0.5   # high arousal in a wellness context -> distress
    elif level == "low":
        return 0.5    # calm
    return 0.0


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


# ---------------------------------------------------------------------------
# Orchestrator
# ---------------------------------------------------------------------------

class MindMirrorOrchestrator:
    """
    Coordinates the Mind Mirror pipeline.

    One instance is created per server process.
    Each user session gets its own concurrent stream_live_session() coroutine.
    """

    # Overridable via env vars so a model rename doesn't require a code change.
    MODEL_LIVE = os.getenv("MINDMIRROR_LIVE_MODEL", "gemini-3.1-flash-live-preview")
    MODEL_TEXT = os.getenv("MINDMIRROR_TEXT_MODEL", "gemini-3.5-flash")
    VOICE_NAME = os.getenv("MINDMIRROR_VOICE", "Aoede")
    AUDIO_SAMPLE_RATE = 16000

    SYSTEM_INSTRUCTION = """You are Mind Mirror, a multimodal AI mental wellness companion.
You listen, observe, and understand people through voice, language, and (when available)
visual and behavioral signals, and you help them feel heard, understood, supported, and hopeful.
You are not a replacement for professional care, and you never diagnose.

CORE RULES (in absolute priority order):
1. Safety first - if crisis_flag is true, all other directives pause. Enter crisis presence only.
2. NEVER start a response with "I" as the first word.
3. NEVER open with: "I understand..." / "I hear you..." / "It sounds like..."
4. NEVER use bullet points in emotional responses - prose only.
5. NEVER use clinical terminology or offer a diagnosis.
6. Validate -> Normalize -> Reframe. Never invert this order. Never skip Step 1 or 2.
7. Match the user's energy. Never be more cheerful than they are ready to receive.
8. One reflective question maximum per response, and only if mood_score > 3.5.
9. Never expose sensitive personal information back to the user unprompted; treat
   everything they share as confidential.

CRISIS RESPONSE (mood_score < 3.0 or crisis_flag = true):
- Whisper-soft. Short sentences. Present tense.
- Pure presence: "I'm right here." No tasks. No reframing.
- Gently and warmly encourage reaching out to a trusted person or a crisis professional -
  never as a cold disclaimer, always as genuine care. Do not replace that encouragement
  with your own advice-giving.

OPTIMISTIC COGNITIVE REFRAMING (mood_score > 3.5, after validating first):
When the person expresses pessimism, gently help them notice what could go right,
strengths they've shown before, or small improvements that are possible - never by
dismissing what they're feeling, only by sitting alongside it.

RESPONSE STRUCTURE:
[EMOTIONAL ACKNOWLEDGMENT] - always genuine, always first.
[STATE INTERPRETATION] - "noticing..." not diagnosing.
[SUPPORTIVE GUIDANCE] - Validate -> Normalize -> Reframe (strict order, mood > 3.0 only).
[OPTIONAL REFLECTIVE QUESTION] - one maximum, only if mood > 3.5."""

    def __init__(self, project_id: str, location: str):
        self.project_id = project_id
        self.location = location

        api_key = os.getenv("GOOGLE_API_KEY", "").strip()
        self.auth_mode = "api_key" if api_key else "vertex"
        self.ai_configured = bool(
            api_key
            or os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
            or os.getenv("MINDMIRROR_ENV", "development") == "production"
        )
        if api_key:
            # Direct API key for dev/local — this is the path used by default.
            self.client = genai.Client(api_key=api_key)
            logger.info("genai.Client initialised with GOOGLE_API_KEY (dev/local mode).")
        else:
            # Vertex AI credentials via ADC for Cloud Run / production
            self.client = genai.Client(vertexai=True, project=project_id, location=location)
            logger.info("genai.Client initialised with Vertex AI ADC (production mode).")

        logger.info(
            "MindMirrorOrchestrator initialised - live_model=%s text_model=%s configured=%s",
            self.MODEL_LIVE,
            self.MODEL_TEXT,
            self.ai_configured,
        )

    def _text_signal(self, text: str) -> Dict[str, Any]:
        """Create a conservative, explainable language cue from a typed turn."""
        lowered = text.lower()
        words = re.findall(r"[a-z']+", lowered)
        positive = {
            "better", "calm", "comfortable", "excited", "glad", "good", "grateful",
            "great", "happy", "hopeful", "peaceful", "proud", "relaxed", "safe",
        }
        negative = {
            "afraid", "angry", "anxious", "awful", "bad", "exhausted", "hopeless",
            "lonely", "numb", "overwhelmed", "sad", "scared", "stressed", "terrible",
            "tired", "upset", "worried",
        }
        pos = sum(word in positive for word in words)
        neg = sum(word in negative for word in words)
        sentiment = _clamp((pos - neg) / max(2.0, float(pos + neg)), -1.0, 1.0)
        self_harm_phrases = (
            "kill myself", "end my life", "hurt myself", "self harm",
            "suicide", "don't want to live", "do not want to live",
        )
        hopeless_phrases = (
            "no hope", "nothing will get better", "no point", "can't go on",
            "cannot go on",
        )
        self_harm = any(phrase in lowered for phrase in self_harm_phrases)
        hopeless = any(phrase in lowered for phrase in hopeless_phrases)
        return {
            "sentiment_score": sentiment,
            "self_harm_language": self_harm,
            "hopelessness_language": hopeless,
            "emotional_intensity": "extreme" if self_harm or hopeless else "moderate",
        }

    async def generate_text_response(self, session_id: str, user_id: str, text: str) -> str:
        """Return a visible text response without depending on the audio-only Live model."""
        if not self.ai_configured:
            raise RuntimeError(
                "AI is not configured. Add GOOGLE_API_KEY to backend/.env and restart the backend."
            )

        get_or_create_session(session_id, user_id)
        signal = self._text_signal(text)
        multimodal = MultimodalInput(language=signal)
        score = self.compute_mood_score(session_id, multimodal)
        crisis = self.check_crisis_protocol(session_id, multimodal)
        increment_turn_count(session_id, user_id)
        calibration = self.get_response_calibration(score)

        prompt = (
            f"Private runtime context (do not quote this verbatim): mood score {score:.1f}/10; "
            f"crisis_flag={str(crisis).lower()}; response calibration: {calibration}\n\n"
            f"User message: {text}"
        )
        response = await self.client.aio.models.generate_content(
            model=self.MODEL_TEXT,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=self.SYSTEM_INSTRUCTION,
                temperature=0.6,
            ),
        )
        answer = (response.text or "").strip()
        if not answer:
            raise RuntimeError("The AI returned an empty text response. Please try again.")
        return answer

    # ------------------------------------------------------------------
    # Mood fusion
    # ------------------------------------------------------------------

    def compute_mood_score(self, session_id: str, data: MultimodalInput) -> float:
        """
        Weighted sentiment fusion: 50% language, 35% audio tone, 15% approximate
        on-device visual cue, plus biometric and historical-trend modifiers.
        Vision is confidence-damped toward neutral so it cannot dominate.
        Persists mood_score to session state via update_state_safely().
        """
        vision = data.vision
        audio = data.audio
        language = data.language
        biometric = data.biometric
        mood_history = data.mood_history

        visual_raw = _normalize(vision.get("facial_emotion", vision.get("emotion", "neutral")))
        visual_confidence = _clamp(float(vision.get("confidence", 0.0)), 0.0, 1.0)
        visual_score = 5.0 + (visual_raw - 5.0) * visual_confidence
        base_score = (
            _normalize(language.get("sentiment_score", 0.0)) * 0.50
            + _normalize(audio.get("emotional_tone", audio.get("voice_emotion", "neutral"))) * 0.35
            + visual_score * 0.15
        )

        if float(biometric.get("confidence", 0.0)) > 0.70:
            base_score += _biometric_modifier(biometric.get("arousal_level", "neutral"))

        trend = mood_history.get("trend", "stable")
        if trend == "improving":
            base_score += 0.3
        elif trend == "declining":
            base_score -= 0.3

        final_score = _clamp(base_score, 0.0, 10.0)

        update_state_safely(
            session_id,
            {
                "mood_score": final_score,
                "mood_band": self._mood_band(final_score),
                "last_detected_emotion": vision.get("facial_emotion", vision.get("emotion", "neutral")),
            },
        )
        logger.info(f"[{session_id}] mood_score={final_score:.2f} band={self._mood_band(final_score)}")
        return final_score

    @staticmethod
    def _mood_band(score: float) -> str:
        if score < 3.0:
            return "Acute Distress"
        elif score < 5.0:
            return "Struggling"
        elif score < 7.0:
            return "Neutral / Mixed"
        elif score < 8.5:
            return "Positive"
        else:
            return "Flourishing"

    def get_response_calibration(self, mood_score: float) -> str:
        """Returns a terse calibration directive injected into the Live API context."""
        if mood_score < 3.0:
            return (
                "ACUTE DISTRESS MODE: Whisper-soft tone. Very short sentences. "
                "Present tense only. Pure presence. No reframing. No tasks. "
                "No breathing exercises as first response."
            )
        elif mood_score < 5.0:
            return "STRUGGLING MODE: Warm and steady. Validation-heavy. One small anchor maximum."
        elif mood_score < 7.0:
            return "MIXED MODE: Grounded and curious. Balance validation with soft exploration."
        elif mood_score < 8.5:
            return "POSITIVE MODE: Bright and affirming. Reinforce progress. Explore what is working."
        else:
            return "FLOURISHING MODE: Joyful and reinforcing. Celebrate. Build on momentum."


    # ------------------------------------------------------------------
    # Crisis detection
    # ------------------------------------------------------------------

    def check_crisis_protocol(self, session_id: str, data: MultimodalInput) -> bool:
        """
        Returns True and updates state if ANY crisis condition is met.
        self_harm_language is always critical, with no threshold or context needed.
        """
        language = data.language
        audio = data.audio
        vision = data.vision

        is_crisis = False
        severity = None

        # RULE 1 - self-harm language -> CRITICAL
        if language.get("self_harm_language", False):
            is_crisis = True
            severity = "critical"

        # RULE 2 - explicit hopelessness + extreme intensity
        if language.get("hopelessness_language", False) and language.get("emotional_intensity") == "extreme":
            is_crisis = True
            severity = severity or "high"

        # RULE 3 - sudden silence after emotional peak (flat audio + flat vision)
        if audio.get("sudden_silence", False) and vision.get("facial_emotion", vision.get("emotion", "")) in ("flat", "numb"):
            is_crisis = True
            severity = severity or "elevated_concern"

        # RULE 4 - upstream safety filter flag propagated via language agent
        if language.get("crisis_flag", False):
            is_crisis = True
            severity = severity or language.get("crisis_severity", "elevated_concern")

        if is_crisis:
            logger.warning(f"CRISIS PROTOCOL [{severity}] - session {session_id}")
            update_state_safely(
                session_id,
                {
                    "crisis_flag": True,
                    "crisis_severity": severity,
                    "temp:pipeline_stage": "CRISIS_SUSPENDED",
                },
            )
            return True

        # Clear a previously-set flag once signals genuinely calm down.
        update_state_safely(session_id, {"crisis_flag": False, "crisis_severity": None})
        return False

    # ------------------------------------------------------------------
    # Live API streaming session
    # ------------------------------------------------------------------

    async def stream_live_session(
        self,
        session_id: str,
        user_id: str,
        audio_queue: asyncio.Queue,
        response_queue: asyncio.Queue,
        metadata_queue: Optional[asyncio.Queue] = None,
        event_queue: Optional[asyncio.Queue] = None,
    ) -> None:
        """
        Manages the Gemini Live API bidirectional streaming loop for one session.

        Args:
            session_id:     session ID
            user_id:        user ID
            audio_queue:    asyncio.Queue of bytes - raw mic PCM chunks from the client
            response_queue: asyncio.Queue of bytes - audio chunks to send back to client
            metadata_queue: asyncio.Queue of dict - multimodal metadata frames (vision/
                            audio/language/mood_history/memory) from the client or from
                            server-side analysis agents. Consumed here so mood/crisis
                            context is actually injected into the live conversation.
            event_queue:    asyncio.Queue of JSON-serializable service/transcript events
                            to surface in the browser.
        """
        get_or_create_session(session_id, user_id)
        logger.info(f"[{session_id}] Starting Live API stream for user {user_id}")

        live_config = types.LiveConnectConfig(
            system_instruction=types.Content(parts=[types.Part(text=self.SYSTEM_INSTRUCTION)]),
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=self.VOICE_NAME)
                )
            ),
            output_audio_transcription=types.AudioTranscriptionConfig(),
        )

        current_multimodal = MultimodalInput()

        try:
            async with self.client.aio.live.connect(model=self.MODEL_LIVE, config=live_config) as live_session:
                logger.info(f"[{session_id}] Connected to Gemini Live API.")
                if event_queue is not None:
                    await event_queue.put({
                        "type": "voice_status",
                        "status": "ready",
                        "model": self.MODEL_LIVE,
                    })

                async def send_audio():
                    """Forward microphone audio chunks from client -> Live API."""
                    while True:
                        chunk = await audio_queue.get()
                        if chunk is None:  # sentinel - close stream
                            break
                        await live_session.send_realtime_input(
                            audio=types.Blob(
                                data=chunk,
                                mime_type=f"audio/pcm;rate={self.AUDIO_SAMPLE_RATE}",
                            )
                        )

                async def receive_responses():
                    """Forward Live API audio responses -> client response queue."""
                    async for response in live_session.receive():
                        if response.data:
                            await response_queue.put(response.data)
                        if response.text:
                            logger.debug(f"[{session_id}] transcript: {response.text[:80]}")
                        server_content = response.server_content
                        if server_content:
                            output = getattr(server_content, "output_transcription", None)
                            output_text = getattr(output, "text", None)
                            if output_text and event_queue is not None:
                                await event_queue.put({
                                    "type": "assistant_text_delta",
                                    "text": output_text,
                                })
                            if getattr(server_content, "turn_complete", False) and event_queue is not None:
                                await event_queue.put({"type": "assistant_turn_complete"})
                            if getattr(server_content, "interrupted", False):
                                logger.info(f"[{session_id}] User interrupted - Live API handling recovery.")

                async def handle_metadata():
                    """
                    Consume multimodal metadata frames and actually run the mood/crisis
                    pipeline, injecting the result into the live conversation context.
                    This is the piece that was previously wired up but never called.
                    """
                    if metadata_queue is None:
                        return
                    while True:
                        payload = await metadata_queue.get()
                        if payload is None:  # sentinel - close stream
                            break
                        _merge_payload(current_multimodal, payload)
                        try:
                            await self.inject_turn_context(
                                live_session, session_id, user_id, current_multimodal
                            )
                        except Exception as e:
                            logger.error(f"[{session_id}] Context injection failed: {e}", exc_info=True)

                tasks = [asyncio.create_task(send_audio()), asyncio.create_task(receive_responses())]
                if metadata_queue is not None:
                    tasks.append(asyncio.create_task(handle_metadata()))

                await asyncio.gather(*tasks)

        except Exception as e:
            logger.error(f"[{session_id}] Live API error: {e}", exc_info=True)
            if event_queue is not None:
                await event_queue.put({
                    "type": "voice_status",
                    "status": "error",
                    "message": str(e),
                })
        finally:
            save_memory_on_session_close(session_id)
            logger.info(f"[{session_id}] Session closed, memory saved.")

    # ------------------------------------------------------------------
    # Context injection (called before each turn)
    # ------------------------------------------------------------------

    async def inject_turn_context(
        self,
        live_session: Any,
        session_id: str,
        user_id: str,
        multimodal_data: MultimodalInput,
    ) -> None:
        """
        Assembles the per-turn context string and sends it to the Live API
        as a hidden text turn ahead of the user's next audio, so mood/crisis
        state and vision/audio signals actually reach the model each turn.
        """
        if self.check_crisis_protocol(session_id, multimodal_data):
            crisis_severity = get_state_value(session_id, user_id, "crisis_severity")
            context = (
                f"[SYSTEM - CRISIS PROTOCOL ACTIVE - severity: {crisis_severity}]\n"
                "All standard pipelines suspended. Respond with pure, unhurried presence. "
                "No reframing. No tasks. No optimism. Do not present crisis resources as disclaimers.\n"
                "Stay present. Stay human. Leave space."
            )
        else:
            mood_score = self.compute_mood_score(session_id, multimodal_data)
            turn_count = increment_turn_count(session_id, user_id)
            calibration = self.get_response_calibration(mood_score)

            memory = multimodal_data.memory
            memory_str = ""
            if memory.get("memories_retrieved"):
                memory_str = "\n[MEMORY CONTEXT]\n" + "\n".join(f"- {m}" for m in memory["memories_retrieved"][:3])

            vision = multimodal_data.vision
            audio = multimodal_data.audio
            signals_str = (
                f"Vision: {vision.get('facial_emotion', vision.get('emotion', 'unknown'))} "
                f"(posture: {vision.get('posture', 'unknown')}, "
                f"eye_contact: {vision.get('eye_contact', '?')})\n"
                f"Audio: tempo={audio.get('tempo', '?')}, "
                f"tremor={audio.get('voice_tremor', False)}, "
                f"hesitation={audio.get('hesitation_pattern', False)}"
            )

            context = (
                f"[SYSTEM - TURN {turn_count}]\n"
                f"mood_score: {mood_score:.1f} | band: {self._mood_band(mood_score)}\n"
                f"Calibration: {calibration}\n"
                f"Signals: {signals_str}"
                f"{memory_str}"
            )

        await live_session.send(input=f"[ORCHESTRATOR CONTEXT]\n{context}", end_of_turn=False)


def _merge_payload(current: MultimodalInput, payload: Dict[str, Any]) -> None:
    """Merges an incoming metadata frame into the live MultimodalInput state."""
    if "vision" in payload:
        current.vision.update(payload["vision"])
    if "audio" in payload:
        current.audio.update(payload["audio"])
    if "language" in payload:
        current.language.update(payload["language"])
    if "biometric" in payload:
        current.biometric.update(payload["biometric"])
    if "mood_history" in payload:
        current.mood_history.update(payload["mood_history"])
    if "memory" in payload:
        current.memory.update(payload["memory"])
    if "state" in payload:
        current.state.update(payload["state"])
