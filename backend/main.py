"""
main.py — Mind Mirror Pipeline API
====================================
FastAPI server entry point for the Mind Mirror multimodal wellness pipeline.

Run locally:
    pip install -r requirements.txt
    cp .env.example .env      # then paste your GOOGLE_API_KEY into .env
    python main.py
    open http://localhost:8080

Endpoints:
  GET  /health                     — health check
  WS   /ws/session/{user_id}       — bidirectional audio + metadata streaming session

WebSocket protocol:
  Client → Server  (binary frame)  : raw PCM audio chunks (16-bit, 16kHz, mono)
  Client → Server  (text/JSON frame), two kinds:
      1. Typed message — becomes a real conversational turn the model replies to:
         {"type": "user_text", "text": "I've been feeling anxious about work"}
      2. Multimodal metadata — silent context, drives the mood/crisis pipeline:
        {"vision": {"facial_emotion": "calm", "posture": "relaxed"},
         "audio": {"tempo": "normal"},
         "language": {"sentiment_score": 0.2},
         "inject_context": true}
    Every key is optional — send whatever signals you have. Setting
    "inject_context": true (or simply sending any frame) causes the mood/crisis
    pipeline to run and its result to be injected into the live conversation.
  Server → Client  (binary frame)  : raw PCM audio chunks from Gemini
  Server → Client  (text/JSON frame): {"type": "mood_update", "mood_score": 6.2,
                                        "band": "Neutral / Mixed", "crisis_flag": false}
"""

import os
import asyncio
import json
import logging
from uuid import uuid4

from dotenv import load_dotenv

# Load .env BEFORE anything reads os.environ (orchestrator reads GOOGLE_API_KEY at import-time
# construction, so this must run first).
load_dotenv()

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from orchestrator import MindMirrorOrchestrator
from session_config import get_state_value

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "info").upper(),
    format="%(asctime)s — %(name)s — %(levelname)s — %(message)s",
)
logger = logging.getLogger("MindMirror.Main")

# ---------------------------------------------------------------------------
# App
# ---------------------------------------------------------------------------
app = FastAPI(
    title="Mind Mirror Pipeline API",
    version="4.2",
    description="Multimodal Mental Wellness Companion",
)

_allowed_origins = os.getenv("ALLOWED_ORIGINS", "*")
_origins_list = [o.strip() for o in _allowed_origins.split(",") if o.strip()]
# Browsers reject "*" combined with credentialed requests, so only allow
# credentials when specific origins are configured.
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins_list or ["*"],
    allow_credentials=_origins_list != ["*"] and bool(_origins_list),
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Orchestrator (singleton — shared across sessions)
# ---------------------------------------------------------------------------
PROJECT_ID = os.getenv("GOOGLE_CLOUD_PROJECT", "mindmirror-project")
LOCATION = os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1")

orchestrator = MindMirrorOrchestrator(project_id=PROJECT_ID, location=LOCATION)

# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get("/health", tags=["Infrastructure"])
async def health_check():
    """Health and runtime configuration check (never returns credentials)."""
    return {
        "status": "healthy",
        "service": "Mind Mirror Orchestrator Pipeline",
        "version": "4.2",
        "ai_configured": orchestrator.ai_configured,
        "live_model": orchestrator.MODEL_LIVE,
        "text_model": orchestrator.MODEL_TEXT,
    }


_client_dir = os.path.join(os.path.dirname(__file__), "client")


@app.websocket("/ws/session/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    """
    Bidirectional WebSocket session for one Mind Mirror user connection.
    """
    session_id = str(uuid4())
    logger.info(f"Connection: user={user_id} session={session_id}")

    await websocket.accept()

    # Queues bridge the WebSocket handler and the orchestrator's Live API coroutine.
    audio_in_queue: asyncio.Queue = asyncio.Queue()     # mic audio -> Live API
    audio_out_queue: asyncio.Queue = asyncio.Queue()    # Live API -> client player
    metadata_queue: asyncio.Queue = asyncio.Queue()     # vision/audio/language signals -> orchestrator
    text_queue: asyncio.Queue = asyncio.Queue()         # typed messages -> text generation worker
    event_queue: asyncio.Queue = asyncio.Queue()        # service status/transcripts -> browser
    send_lock = asyncio.Lock()

    async def _send_json(payload: dict):
        async with send_lock:
            await websocket.send_text(json.dumps(payload))

    async def _send_bytes(payload: bytes):
        async with send_lock:
            await websocket.send_bytes(payload)

    async def _send_audio_to_client():
        """Forward audio response chunks from the Live API back to the WebSocket client."""
        while True:
            chunk = await audio_out_queue.get()
            if chunk is None:
                break
            try:
                await _send_bytes(chunk)
            except Exception:
                break

    async def _send_events_to_client():
        while True:
            event = await event_queue.get()
            if event is None:
                break
            try:
                if event.get("type") == "voice_status" and event.get("status") == "error":
                    event = {
                        "type": "voice_status",
                        "status": "error",
                        "message": (
                            "Voice AI could not start. Check GOOGLE_API_KEY, the Live model, "
                            "and backend logs."
                        ),
                    }
                await _send_json(event)
            except Exception:
                break

    async def _process_text_messages():
        while True:
            text = await text_queue.get()
            if text is None:
                break
            text = str(text).strip()
            if not text:
                continue
            try:
                await _send_json({"type": "assistant_status", "status": "thinking"})
                answer = await orchestrator.generate_text_response(
                    session_id=session_id,
                    user_id=user_id,
                    text=text,
                )
                await _send_json({"type": "assistant_text", "text": answer})
            except Exception as exc:
                logger.error(f"[{session_id}] Text response failed: {exc}", exc_info=True)
                message = (
                    str(exc)
                    if not orchestrator.ai_configured
                    else "The AI text service could not reply. Check the backend logs and model configuration."
                )
                await _send_json({"type": "assistant_error", "message": message})

    async def _send_mood_updates_to_client():
        """
        Periodically push the current mood/crisis state to the client as JSON so
        the UI can show a live mood indicator without polling.
        """
        last_sent = None
        try:
            while True:
                await asyncio.sleep(1.0)
                band = get_state_value(session_id, user_id, "mood_band")
                score = get_state_value(session_id, user_id, "mood_score")
                crisis = get_state_value(session_id, user_id, "crisis_flag", False)
                if band is None:
                    continue
                snapshot = (band, score, crisis)
                if snapshot != last_sent:
                    last_sent = snapshot
                    await _send_json({
                        "type": "mood_update",
                        "band": band,
                        "mood_score": score,
                        "crisis_flag": crisis,
                    })
        except asyncio.CancelledError:
            pass
        except Exception:
            pass


    # Start the Live API streaming session as a background task.
    live_task = asyncio.create_task(
        orchestrator.stream_live_session(
            session_id=session_id,
            user_id=user_id,
            audio_queue=audio_in_queue,
            response_queue=audio_out_queue,
            metadata_queue=metadata_queue,
            event_queue=event_queue,
        )
    )
    send_audio_task = asyncio.create_task(_send_audio_to_client())
    send_events_task = asyncio.create_task(_send_events_to_client())
    text_task = asyncio.create_task(_process_text_messages())
    mood_updates_task = asyncio.create_task(_send_mood_updates_to_client())

    await _send_json({
        "type": "session_status",
        "status": "backend_connected",
        "ai_configured": orchestrator.ai_configured,
        "voice_model": orchestrator.MODEL_LIVE,
        "text_model": orchestrator.MODEL_TEXT,
    })

    try:
        while True:
            message = await websocket.receive()

            if message.get("type") == "websocket.disconnect":
                raise WebSocketDisconnect(message.get("code", 1000))

            if "bytes" in message and message["bytes"]:
                # Binary frame -> raw PCM audio chunk from client microphone
                await audio_in_queue.put(message["bytes"])

            elif "text" in message and message["text"]:
                # Text frame -> JSON. Two kinds:
                #   {"type": "user_text", "text": "..."}  -> real conversational turn
                #   {"vision": {...}, "audio": {...}, ...} -> silent metadata/context frame
                try:
                    payload = json.loads(message["text"])
                    if isinstance(payload, dict) and payload.get("type") == "user_text":
                        await text_queue.put(payload.get("text", ""))
                    elif isinstance(payload, dict) and payload.get("type") == "vision_frame":
                        # Privacy boundary: this server never accepts raw camera images.
                        await _send_json({
                            "type": "protocol_error",
                            "message": "Raw camera frames are not accepted; send on-device metadata only.",
                        })
                    else:
                        await metadata_queue.put(payload)
                except json.JSONDecodeError:
                    logger.warning(f"[{session_id}] Invalid JSON frame ignored.")

    except WebSocketDisconnect:
        logger.info(f"[{session_id}] Client disconnected cleanly.")
    except Exception as e:
        logger.error(f"[{session_id}] WebSocket error: {e}", exc_info=True)
    finally:
        # Signal background loops to close.
        await audio_in_queue.put(None)
        await audio_out_queue.put(None)
        await metadata_queue.put(None)
        await text_queue.put(None)
        await event_queue.put(None)
        for task in (live_task, send_audio_task, send_events_task, text_task, mood_updates_task):
            task.cancel()
        await asyncio.gather(
            live_task,
            send_audio_task,
            send_events_task,
            text_task,
            mood_updates_task,
            return_exceptions=True,
        )

        logger.info(f"[{session_id}] Session fully closed.")


# ---------------------------------------------------------------------------
# Static UI — mounted LAST and at the ROOT path.
#
# Why last: explicit routes (/health, /ws/session/*) are matched first as long
# as they're registered before this mount, so this catch-all can't shadow them.
# Why root (not /static): if you build the LiveAgent React UI (`npm run build`)
# and copy dist/* into client/, Vite's index.html references assets at
# root-relative paths like /assets/index-xxxx.js — those only resolve if the
# whole client/ directory is served from "/", not from a /static prefix.
# html=True makes it fall back to index.html for unmatched paths (SPA routing)
# and serve it directly at "/".
# ---------------------------------------------------------------------------
app.mount("/", StaticFiles(directory=_client_dir, html=True), name="client")


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    if not os.getenv("GOOGLE_API_KEY") and os.getenv("MINDMIRROR_ENV", "development") != "production":
        logger.warning(
            "GOOGLE_API_KEY is not set. Copy .env.example to .env and add your key "
            "(https://aistudio.google.com/apikey) before connecting a client."
        )

    port = int(os.environ.get("PORT", 8080))
    log_level = os.environ.get("LOG_LEVEL", "info").lower()

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=port,
        log_level=log_level,
        reload=(os.getenv("MINDMIRROR_ENV", "development") == "development"),
        workers=1,  # Live API streaming requires a single process per connection
    )
