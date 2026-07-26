import { useCallback, useEffect, useRef, useState } from 'react';

const WS_BASE = import.meta.env.VITE_WS_URL
  || `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`;
const MIC_SAMPLE_RATE = 16000;
const PLAYBACK_SAMPLE_RATE = 24000;
const HISTORY_KEY = 'mindmirror_mood_history';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error' | 'closed';
export type VoiceStatus = 'idle' | 'connecting' | 'ready' | 'error';
export type AiServiceStatus = 'unknown' | 'ready' | 'unconfigured' | 'error';

export interface TranscriptMessage {
  role: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
}

export interface MoodReading {
  timestamp: number;
  score: number;
  band: string;
}

export interface LiveAgentState {
  status: ConnectionStatus;
  aiStatus: AiServiceStatus;
  voiceStatus: VoiceStatus;
  micOn: boolean;
  isAiSpeaking: boolean;
  assistantThinking: boolean;
  moodBand: string | null;
  moodScore: number | null;
  moodHistory: MoodReading[];
  crisisFlag: boolean;
  errorMessage: string | null;
  transcript: TranscriptMessage[];
}

function loadMoodHistory(): MoodReading[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.slice(-120) : [];
  } catch {
    return [];
  }
}

function downsampleTo16k(input: Float32Array, inputRate: number): Int16Array {
  if (inputRate === MIC_SAMPLE_RATE) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const sample = Math.max(-1, Math.min(1, input[i]));
      out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    }
    return out;
  }
  const ratio = inputRate / MIC_SAMPLE_RATE;
  const out = new Int16Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const sourceIndex = i * ratio;
    const low = Math.floor(sourceIndex);
    const high = Math.min(low + 1, input.length - 1);
    const sample = input[low] * (1 - (sourceIndex - low)) + input[high] * (sourceIndex - low);
    const clamped = Math.max(-1, Math.min(1, sample));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

export function useLiveAgent(userId: string) {
  const [state, setState] = useState<LiveAgentState>(() => ({
    status: 'idle',
    aiStatus: 'unknown',
    voiceStatus: 'idle',
    micOn: false,
    isAiSpeaking: false,
    assistantThinking: false,
    moodBand: null,
    moodScore: null,
    moodHistory: loadMoodHistory(),
    crisisFlag: false,
    errorMessage: null,
    transcript: [],
  }));

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micContextRef = useRef<AudioContext | null>(null);
  const micProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackContextRef = useRef<AudioContext | null>(null);
  const nextPlaybackTimeRef = useRef(0);
  const activePlaybackSourcesRef = useRef(0);
  const volumeHistoryRef = useRef<number[]>([]);
  const metadataTimerRef = useRef<number | null>(null);

  const patch = useCallback((partial: Partial<LiveAgentState>) => {
    setState(previous => ({ ...previous, ...partial }));
  }, []);

  const appendMoodReading = useCallback((score: number, band: string) => {
    setState(previous => {
      const last = previous.moodHistory[previous.moodHistory.length - 1];
      const now = Date.now();
      const shouldAdd = !last
        || Math.abs(last.score - score) >= 0.05
        || last.band !== band
        || now - last.timestamp > 5 * 60 * 1000;
      const moodHistory = shouldAdd
        ? [...previous.moodHistory, { timestamp: now, score, band }].slice(-120)
        : previous.moodHistory;
      if (shouldAdd) localStorage.setItem(HISTORY_KEY, JSON.stringify(moodHistory));
      return { ...previous, moodScore: score, moodBand: band, moodHistory };
    });
  }, []);

  const clearMoodHistory = useCallback(() => {
    localStorage.removeItem(HISTORY_KEY);
    patch({ moodHistory: [] });
  }, [patch]);

  const ensurePlaybackContext = useCallback(() => {
    if (!playbackContextRef.current) {
      playbackContextRef.current = new AudioContext({ sampleRate: PLAYBACK_SAMPLE_RATE });
      nextPlaybackTimeRef.current = playbackContextRef.current.currentTime;
    }
    if (playbackContextRef.current.state === 'suspended') {
      playbackContextRef.current.resume().catch(() => {});
    }
    return playbackContextRef.current;
  }, []);

  const playAudioChunk = useCallback((buffer: ArrayBuffer) => {
    const context = ensurePlaybackContext();
    const input = new Int16Array(buffer);
    const samples = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) samples[i] = input[i] / 0x8000;
    const audioBuffer = context.createBuffer(1, samples.length, PLAYBACK_SAMPLE_RATE);
    audioBuffer.copyToChannel(samples, 0);
    const source = context.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(context.destination);
    const startAt = Math.max(context.currentTime, nextPlaybackTimeRef.current);
    source.start(startAt);
    nextPlaybackTimeRef.current = startAt + audioBuffer.duration;
    activePlaybackSourcesRef.current += 1;
    patch({ isAiSpeaking: true });
    source.onended = () => {
      activePlaybackSourcesRef.current = Math.max(0, activePlaybackSourcesRef.current - 1);
      if (activePlaybackSourcesRef.current === 0) patch({ isAiSpeaking: false });
    };
  }, [ensurePlaybackContext, patch]);

  const startMic = useCallback(async () => {
    if (micStreamRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const context = new AudioContext();
      micContextRef.current = context;
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      micProcessorRef.current = processor;
      processor.onaudioprocess = event => {
        const input = event.inputBuffer.getChannelData(0);
        let sumSquares = 0;
        for (let i = 0; i < input.length; i++) sumSquares += input[i] * input[i];
        const rms = Math.sqrt(sumSquares / input.length);
        volumeHistoryRef.current.push(rms);
        if (volumeHistoryRef.current.length > 50) volumeHistoryRef.current.shift();
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(downsampleTo16k(input, context.sampleRate).buffer);
        }
      };
      source.connect(processor);
      processor.connect(context.destination);
      patch({ micOn: true, errorMessage: null });
    } catch {
      patch({ errorMessage: 'Microphone access was denied or unavailable.' });
    }
  }, [patch]);

  const stopMic = useCallback(() => {
    micProcessorRef.current?.disconnect();
    micProcessorRef.current = null;
    micContextRef.current?.close().catch(() => {});
    micContextRef.current = null;
    micStreamRef.current?.getTracks().forEach(track => track.stop());
    micStreamRef.current = null;
    patch({ micOn: false });
  }, [patch]);

  const toggleMic = useCallback(() => {
    if (micStreamRef.current) stopMic();
    else startMic();
  }, [startMic, stopMic]);

  const connect = useCallback(() => {
    if (wsRef.current) return;
    patch({
      status: 'connecting',
      aiStatus: 'unknown',
      voiceStatus: 'connecting',
      errorMessage: null,
    });
    const socket = new WebSocket(`${WS_BASE}/ws/session/${encodeURIComponent(userId)}`);
    socket.binaryType = 'arraybuffer';
    wsRef.current = socket;

    socket.onopen = () => {
      patch({ status: 'connected' });
      metadataTimerRef.current = window.setInterval(() => {
        if (socket.readyState !== WebSocket.OPEN) return;
        const history = volumeHistoryRef.current;
        const average = history.length
          ? history.reduce((sum, value) => sum + value, 0) / history.length
          : 0;
        const tone = average > 0.08 ? 'excited' : average > 0.02 ? 'calm' : 'neutral';
        socket.send(JSON.stringify({
          audio: { emotional_tone: tone, tempo: 'normal' },
          inject_context: true,
        }));
      }, 4000);
    };

    socket.onmessage = event => {
      if (event.data instanceof ArrayBuffer) {
        playAudioChunk(event.data);
        return;
      }
      if (typeof event.data !== 'string') return;
      try {
        const message = JSON.parse(event.data);
        if (message.type === 'session_status') {
          patch({
            aiStatus: message.ai_configured ? 'ready' : 'unconfigured',
            errorMessage: message.ai_configured
              ? null
              : 'Backend connected, but GOOGLE_API_KEY is missing. Add it to backend/.env and restart.',
          });
        } else if (message.type === 'voice_status') {
          patch({
            voiceStatus: message.status === 'ready' ? 'ready' : 'error',
            aiStatus: message.status === 'ready' ? 'ready' : 'error',
            errorMessage: message.status === 'ready' ? null : (message.message || 'Voice AI could not start.'),
          });
        } else if (message.type === 'assistant_status') {
          patch({ assistantThinking: message.status === 'thinking', errorMessage: null });
        } else if (message.type === 'assistant_text') {
          setState(previous => ({
            ...previous,
            assistantThinking: false,
            transcript: [...previous.transcript, { role: 'assistant', text: message.text }],
          }));
        } else if (message.type === 'assistant_text_delta') {
          setState(previous => {
            const transcript = [...previous.transcript];
            const last = transcript[transcript.length - 1];
            if (last?.role === 'assistant' && last.streaming) {
              transcript[transcript.length - 1] = { ...last, text: last.text + message.text };
            } else {
              transcript.push({ role: 'assistant', text: message.text, streaming: true });
            }
            return { ...previous, assistantThinking: false, transcript };
          });
        } else if (message.type === 'assistant_turn_complete') {
          setState(previous => ({
            ...previous,
            transcript: previous.transcript.map((item, index) =>
              index === previous.transcript.length - 1 ? { ...item, streaming: false } : item
            ),
          }));
        } else if (message.type === 'assistant_error' || message.type === 'protocol_error') {
          patch({ assistantThinking: false, errorMessage: message.message || 'The request failed.' });
        } else if (message.type === 'mood_update' && typeof message.mood_score === 'number') {
          appendMoodReading(message.mood_score, message.band || 'Unknown');
          patch({ crisisFlag: Boolean(message.crisis_flag) });
        }
      } catch {
        patch({ errorMessage: 'The backend sent an unreadable response.' });
      }
    };

    socket.onerror = () => {
      patch({
        status: 'error',
        aiStatus: 'error',
        voiceStatus: 'error',
        errorMessage: `Could not reach the backend at ${WS_BASE}. Start backend/main.py first.`,
      });
    };

    socket.onclose = () => {
      wsRef.current = null;
      if (metadataTimerRef.current) window.clearInterval(metadataTimerRef.current);
      metadataTimerRef.current = null;
      setState(previous => ({
        ...previous,
        status: previous.status === 'idle' ? 'idle' : 'closed',
        voiceStatus: 'idle',
        assistantThinking: false,
      }));
    };
  }, [appendMoodReading, patch, playAudioChunk, userId]);

  const disconnect = useCallback(() => {
    stopMic();
    if (metadataTimerRef.current) window.clearInterval(metadataTimerRef.current);
    metadataTimerRef.current = null;
    const socket = wsRef.current;
    wsRef.current = null;
    socket?.close();
    playbackContextRef.current?.close().catch(() => {});
    playbackContextRef.current = null;
    patch({
      status: 'idle',
      aiStatus: 'unknown',
      voiceStatus: 'idle',
      isAiSpeaking: false,
      assistantThinking: false,
      errorMessage: null,
    });
  }, [patch, stopMic]);

  const sendMetadata = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return false;
    wsRef.current.send(JSON.stringify(payload));
    return true;
  }, []);

  const sendText = useCallback((rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    setState(previous => ({
      ...previous,
      assistantThinking: true,
      errorMessage: null,
      transcript: [...previous.transcript, { role: 'user', text }],
    }));
    if (wsRef.current?.readyState !== WebSocket.OPEN) connect();

    let attempts = 0;
    const trySend = () => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'user_text', text }));
        return;
      }
      attempts += 1;
      if (attempts >= 50) {
        patch({
          assistantThinking: false,
          errorMessage: `Could not send the message because the backend at ${WS_BASE} is unavailable.`,
        });
        return;
      }
      window.setTimeout(trySend, 150);
    };
    trySend();
  }, [connect, patch]);

  useEffect(() => () => {
    stopMic();
    if (metadataTimerRef.current) window.clearInterval(metadataTimerRef.current);
    wsRef.current?.close();
    playbackContextRef.current?.close().catch(() => {});
  }, [stopMic]);

  return {
    ...state,
    connect,
    disconnect,
    toggleMic,
    sendText,
    sendMetadata,
    clearMoodHistory,
  };
}
