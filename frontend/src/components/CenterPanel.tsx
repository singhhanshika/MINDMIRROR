import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, Mic, Brain, Activity, Send, Camera, Keyboard, PhoneOff, Droplets, NotebookPen, Leaf, Flower2, AudioLines, WifiOff, ShieldCheck, Lock, X } from 'lucide-react';
import AICompanion from './AICompanion';
import { useLiveAgentContext } from '../lib/LiveAgentContext';
import { useLocalVision } from '../lib/useLocalVision';

const statusPills = [
  { id: 'seeing', label: 'Seeing', icon: Eye },
  { id: 'listening', label: 'Listening', icon: Mic },
  { id: 'understanding', label: 'Understanding', icon: Brain },
  { id: 'analyzing', label: 'Analyzing', icon: Activity },
];

const recommendations = [
  { id: 'breathing', label: 'Breathing Exercise', desc: '2 min • Reduce stress', icon: Droplets, color: '#67e8f9' },
  { id: 'journal', label: 'Journal Prompt', desc: 'What made you smile today?', icon: NotebookPen, color: '#2dd4bf' },
  { id: 'grounding', label: 'Grounding Exercise', desc: '5 min • Stay Present', icon: Leaf, color: '#4ade80' },
  { id: 'relaxation', label: 'Quick Relaxation', desc: 'Calm your mind in 3 minutes', icon: Flower2, color: '#c4b5fd' },
];

export default function CenterPanel() {
  const {
    status, aiStatus, voiceStatus, micOn, isAiSpeaking, assistantThinking,
    errorMessage, transcript,
    connect, disconnect, toggleMic, sendText, sendMetadata,
  } = useLiveAgentContext();
  const {
    cameraOn, visionResult, faceDetected, modelStatus,
    consentOpen, errorMessage: visionError, requestCamera,
    acceptConsent, declineConsent, stopCamera,
  } = useLocalVision({ sendMetadata });

  const [activePill, setActivePill] = useState('listening');
  const [input, setInput] = useState('');
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | undefined>(undefined);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const showCameraPreview: boolean = false;

  // Companion state now reflects the *real* connection: speaking while Gemini's
  // audio is playing back, listening while the mic is live, otherwise idle.
  const companionState: 'idle' | 'listening' | 'thinking' | 'speaking' =
    isAiSpeaking ? 'speaking' : assistantThinking ? 'thinking' : micOn ? 'listening' : 'idle';

  useEffect(() => {
    const handleMove = (e: MouseEvent) => setMousePos({ x: e.clientX, y: e.clientY });
    window.addEventListener('mousemove', handleMove);
    return () => window.removeEventListener('mousemove', handleMove);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [transcript, assistantThinking]);

  const handlePillClick = (id: string) => setActivePill(id);

  const handleMic = () => {
    if (status !== 'connected') connect();
    toggleMic();
    setActivePill('listening');
  };

  const handleSend = () => {
    if (!input.trim()) return;
    sendText(input);
    setInput('');
  };

  const focusComposer = () => {
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    window.setTimeout(() => inputRef.current?.focus(), 120);
  };

  const handleEndSession = () => {
    stopCamera();
    disconnect();
  };

  const connectionLabel = status !== 'connected'
    ? status === 'connecting' ? 'CONNECTING' : 'OFFLINE'
    : aiStatus === 'unconfigured' ? 'SETUP NEEDED'
      : aiStatus === 'error' ? 'AI ERROR'
        : voiceStatus === 'ready' ? 'LIVE' : 'BACKEND ON';

  const recommendationPrompts: Record<string, string> = {
    breathing: 'Please guide me through a gentle two-minute breathing exercise.',
    journal: 'Give me one thoughtful journal prompt for how I am feeling today.',
    grounding: 'Please guide me through a short grounding exercise.',
    relaxation: 'Help me relax for three minutes with a simple guided exercise.',
  };

  return (
    <div className="h-full min-h-0 flex flex-col items-center gap-2 overflow-y-auto overscroll-contain py-1 px-4 pr-3 relative">
      {/* Greeting — flush with the sidebar logo and the top-right icon cluster */}
      <motion.div
        initial={{ opacity: 0, y: -15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.4, 0, 0.2, 1] }}
        className="w-full text-left mb-1 flex-shrink-0"
      >
        <p className="text-xl text-white font-light flex items-center gap-2">
          Good Afternoon, Anshika <span aria-hidden>🌿</span>
        </p>
        <p className="text-[12px] text-cyan-200/40 font-light mt-1">I'm here, I see, I listen, I understand.</p>
      </motion.div>

      {/* Title section */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.2, ease: [0.4, 0, 0.2, 1] }}
        className="text-center mt-1 flex-shrink-0"
      >
        <div className="flex items-center justify-center gap-3 mb-2">
          <h1 className="text-2xl font-light text-white tracking-wide">Live Awareness</h1>
          <span
            className="px-2.5 py-0.5 rounded-full text-[10px] font-medium tracking-wider flex items-center gap-1.5"
            style={{
              background: aiStatus === 'error' || aiStatus === 'unconfigured' ? 'rgba(251,113,133,0.12)' : status === 'connected' ? 'rgba(45, 212, 191, 0.16)' : 'rgba(255,255,255,0.06)',
              border: `1px solid ${aiStatus === 'error' || aiStatus === 'unconfigured' ? 'rgba(251,113,133,0.3)' : status === 'connected' ? 'rgba(45, 212, 191, 0.35)' : 'rgba(255,255,255,0.15)'}`,
              color: aiStatus === 'error' || aiStatus === 'unconfigured' ? '#fda4af' : status === 'connected' ? '#5eead4' : 'rgba(255,255,255,0.4)',
            }}
          >
            {status === 'connected' ? (
              <span className="w-1.5 h-1.5 rounded-full bg-teal-300 live-dot" />
            ) : (
              <WifiOff size={9} />
            )}
            {connectionLabel}
          </span>
        </div>
        <p className="text-sm text-cyan-100/45 font-light">
          {errorMessage || visionError || (
            voiceStatus === 'ready'
              ? 'Voice and text AI are ready.'
              : status === 'connected'
                ? 'Backend connected. Voice AI is starting.'
                : 'Start the backend, then speak or type to begin.'
          )}
        </p>
      </motion.div>

      {/* AI Companion */}
      <motion.div
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.1, delay: 0.4, ease: [0.34, 1.56, 0.64, 1] }}
        className="live-companion-stage min-h-[210px] flex-1 flex items-center justify-center w-full"
      >
        <AICompanion state={companionState} mouseX={mousePos?.x} mouseY={mousePos?.y} />
      </motion.div>

      {/* Status pills */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.5, ease: [0.4, 0, 0.2, 1] }}
        className="flex flex-wrap justify-center gap-2.5 mb-2 flex-shrink-0"
      >
        {statusPills.map((pill, i) => {
          const Icon = pill.icon;
          const isSelected = activePill === pill.id;
          const pillStatus = pill.id === 'seeing'
            ? cameraOn ? 'On-device' : 'Off'
            : pill.id === 'listening'
              ? micOn ? 'Active' : 'Muted'
              : status === 'connected' ? 'Active' : 'Standby';
          return (
            <motion.button
              key={pill.id}
              onClick={() => handlePillClick(pill.id)}
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.95 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55 + i * 0.08, duration: 0.5 }}
              className="glass-pill flex items-center gap-2 px-4 py-2 rounded-full text-left"
              style={{
                borderColor: isSelected ? 'rgba(103,232,249,0.45)' : undefined,
                animation: isSelected ? 'pill-active-glow 2s ease-in-out infinite' : 'none',
              }}
            >
              <Icon size={15} className="text-cyan-200/90" />
              <div className="leading-tight">
                <p className="text-[12px] font-light" style={{ color: 'rgba(230,248,255,0.95)' }}>{pill.label}</p>
                <p className="text-[9px] font-light" style={{ color: 'rgba(94,234,212,0.85)' }}>{pillStatus}</p>
              </div>
            </motion.button>
          );
        })}
      </motion.div>

      {(transcript.length > 0 || assistantThinking) && (
        <div className="glass-card w-full max-w-2xl max-h-32 overflow-y-auto rounded-2xl px-4 py-3 mb-2 flex-shrink-0" aria-live="polite">
          <div className="space-y-2">
            {transcript.slice(-6).map((message, index) => (
              <div
                key={`${message.role}-${index}-${message.text.slice(0, 12)}`}
                className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <p className={`max-w-[86%] rounded-2xl px-3 py-2 text-[12px] leading-relaxed ${
                  message.role === 'user'
                    ? 'bg-cyan-300/15 text-cyan-50'
                    : 'bg-white/[0.06] text-white/75'
                }`}>
                  {message.text}
                </p>
              </div>
            ))}
            {assistantThinking && (
              <p className="text-[11px] text-teal-200/55">Mind Mirror is preparing a reply…</p>
            )}
            <div ref={chatEndRef} />
          </div>
        </div>
      )}

      {/* Feeling prompt + text input */}
      <motion.div
        ref={composerRef}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.6, ease: [0.4, 0, 0.2, 1] }}
        className="message-composer relative z-20 w-full max-w-xl mb-2 flex-shrink-0"
      >
        <p className="text-lg text-white font-light text-center">How are you feeling right now?</p>
        <p className="text-[12px] text-cyan-200/35 font-light text-center mt-1 mb-4">You can speak, type or share how you feel.</p>

        <div className="glass-input rounded-[2rem] px-5 py-3 w-full flex items-center gap-3 pointer-events-auto focus-within:border-cyan-200/40">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleSend(); }}
            placeholder="Type your thoughts..."
            aria-label="Message Mind Mirror"
            className="min-w-0 flex-1 bg-transparent text-white placeholder:text-cyan-200/30 text-sm font-light outline-none"
          />
          <motion.button
            onClick={handleSend}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
            style={{
              background: 'linear-gradient(135deg, rgba(103,232,249,0.35), rgba(45,212,191,0.35))',
              border: '1px solid rgba(255,255,255,0.18)',
              boxShadow: '0 0 16px rgba(103,232,249,0.15)',
            }}
          >
            <Send size={16} className="text-white" />
          </motion.button>
        </div>
      </motion.div>

      {/* Multimodal dock */}
      <motion.div
        initial={{ opacity: 0, y: 25 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.7, ease: [0.4, 0, 0.2, 1] }}
        className="glass-dock rounded-[2rem] px-5 py-3 flex flex-wrap items-center justify-center gap-3 mb-2 flex-shrink-0"
      >
        <div className="relative">
          {showCameraPreview && cameraOn && (
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-44 overflow-hidden rounded-2xl border border-cyan-200/25 bg-slate-950/90 shadow-2xl">
              <video ref={previewRef} autoPlay muted playsInline className="w-full aspect-video object-cover scale-x-[-1]" />
              <div className="px-2.5 py-2 text-[9px] text-cyan-100/65">
                <div className="flex items-center gap-1 text-teal-300/90 mb-1">
                  <Lock size={9} /> On-device · no image upload
                </div>
                {modelStatus === 'loading'
                  ? 'Loading local model…'
                  : !faceDetected
                    ? 'No face detected'
                    : visionResult
                      ? `${visionResult.facial_emotion} cue · ${Math.round(visionResult.confidence * 100)}%`
                      : 'Reading approximate cues…'}
                <div className="text-cyan-100/35 mt-1">Approximate signal—not a diagnosis</div>
              </div>
            </div>
          )}
          <DockBtn
            icon={Camera}
            label="Camera"
            status={cameraOn
              ? modelStatus === 'loading'
                ? 'Loading'
                : !faceDetected
                  ? 'On · no face'
                  : visionResult
                    ? `On · ${visionResult.facial_emotion}`
                    : 'On-device'
              : 'Off'}
            title={cameraOn ? 'Turn camera off' : 'Turn camera on for visual emotion signals'}
            onClick={() => {
              if (status !== 'connected') connect();
              requestCamera();
              setActivePill('seeing');
            }}
          />
        </div>

        {/* Mic — centered, largest */}
        <div className="flex flex-col items-center gap-1.5 mx-1">
          <div className="relative flex items-center justify-center">
            {micOn && (
              <>
                <div className="absolute rounded-full" style={{ width: 56, height: 56, border: '1.5px solid rgba(103,232,249,0.4)', animation: 'mic-outer-ring 1.8s ease-out infinite' }} />
                <div className="absolute rounded-full" style={{ width: 56, height: 56, border: '1.5px solid rgba(103,232,249,0.3)', animation: 'mic-outer-ring 1.8s ease-out infinite 0.6s' }} />
              </>
            )}
            <motion.button
              onClick={handleMic}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              className="relative w-14 h-14 rounded-full flex items-center justify-center"
              style={{
                background: micOn
                  ? 'linear-gradient(135deg, rgba(103,232,249,0.40), rgba(45,212,191,0.30))'
                  : 'linear-gradient(135deg, rgba(20,50,90,0.6), rgba(10,30,60,0.7))',
                border: '1.5px solid rgba(103,232,249,0.35)',
                boxShadow: micOn ? '0 0 28px rgba(103,232,249,0.40)' : '0 0 12px rgba(103,232,249,0.10)',
                animation: micOn ? 'mic-ring 2s ease-in-out infinite' : 'none',
              }}
            >
              <Mic size={22} className="text-white" />
            </motion.button>
          </div>
          <span className="text-[10px] text-cyan-200/50 font-light">
            {status === 'connecting' ? 'Connecting…' : micOn ? 'Listening…' : 'Muted'}
          </span>
        </div>

        <DockBtn icon={AudioLines} label="Audio" status={isAiSpeaking ? 'Speaking' : 'On'} />
        <DockBtn icon={Keyboard} label="Text" status="Type" onClick={focusComposer} />
        <DockBtn icon={PhoneOff} label="End Session" status="Stop" danger onClick={handleEndSession} />
      </motion.div>

      <AnimatePresence>
        {consentOpen && (
          <motion.div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm px-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="camera-consent-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="relative w-full max-w-md rounded-3xl border border-cyan-200/20 bg-slate-950/95 p-6 shadow-2xl"
            >
              <button
                onClick={declineConsent}
                className="absolute right-4 top-4 rounded-full p-2 text-white/45 hover:bg-white/10 hover:text-white"
                aria-label="Close camera consent"
              >
                <X size={17} />
              </button>
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-300/25 bg-teal-300/10">
                <ShieldCheck className="text-teal-300" size={24} />
              </div>
              <h2 id="camera-consent-title" className="text-xl font-light text-white">Optional visual cues</h2>
              <p className="mt-2 text-sm leading-6 text-cyan-100/60">
                If you allow the camera, Mind Mirror will estimate broad facial-movement cues to help adapt the conversation.
              </p>
              <div className="mt-4 space-y-3 rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-xs leading-5 text-cyan-50/65">
                <p className="flex gap-2"><Lock size={14} className="mt-0.5 shrink-0 text-teal-300" /> Video is processed only in this browser. Images and facial landmarks are never uploaded or stored.</p>
                <p className="flex gap-2"><Eye size={14} className="mt-0.5 shrink-0 text-cyan-300" /> Only coarse, confidence-filtered metadata is shared with the companion.</p>
                <p className="flex gap-2"><Activity size={14} className="mt-0.5 shrink-0 text-violet-300" /> These cues are approximate and can be wrong. They are not a diagnosis or crisis assessment.</p>
              </div>
              <p className="mt-4 text-xs text-cyan-100/40">The camera remains optional and can be turned off at any time.</p>
              <div className="mt-6 flex gap-3">
                <button
                  onClick={declineConsent}
                  className="flex-1 rounded-full border border-white/15 px-4 py-3 text-sm text-white/65 hover:bg-white/5"
                >
                  Not now
                </button>
                <button
                  onClick={acceptConsent}
                  className="flex-1 rounded-full border border-teal-200/30 bg-gradient-to-r from-cyan-300/25 to-teal-300/25 px-4 py-3 text-sm text-white shadow-lg shadow-teal-500/10 hover:from-cyan-300/35 hover:to-teal-300/35"
                >
                  Allow camera
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mic waveform */}
      <AnimatePresence>
        {micOn && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 24 }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center justify-center gap-1 mb-2 overflow-hidden"
          >
            {Array.from({ length: 7 }).map((_, i) => (
              <div
                key={i}
                className="w-1 rounded-full bg-cyan-200/70"
                style={{
                  height: 18,
                  animation: `waveform-beat ${0.4 + i * 0.07}s ease-in-out infinite`,
                  animationDelay: `${i * 0.05}s`,
                  transformOrigin: 'center',
                }}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Recommendation cards */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.8, ease: [0.4, 0, 0.2, 1] }}
        className="w-full max-w-2xl flex-shrink-0 pb-1"
      >
        <p className="text-[9px] uppercase tracking-[0.3em] text-cyan-200/25 mb-3 text-center">Recommended For You</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {recommendations.map((rec, i) => {
            const Icon = rec.icon;
            return (
              <motion.button
                key={rec.id}
                onClick={() => {
                  setInput(recommendationPrompts[rec.id] || '');
                  window.setTimeout(focusComposer, 0);
                }}
                whileHover={{ y: -5 }}
                whileTap={{ scale: 0.97 }}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.85 + i * 0.07, duration: 0.5 }}
                className="glass-rec-card rounded-[20px] px-4 py-4 flex items-center gap-3 text-left"
              >
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: `${rec.color}1a`, border: `1px solid ${rec.color}33` }}
                >
                  <Icon size={17} style={{ color: rec.color }} />
                </div>
                <div className="min-w-0">
                  <p className="text-[12px] text-white font-light leading-tight">{rec.label}</p>
                  <p className="text-[10px] text-cyan-200/35 font-light mt-0.5 truncate">{rec.desc}</p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}

function DockBtn({ icon: Icon, label, status, danger, onClick, title }: { icon: any; label: string; status: string; danger?: boolean; onClick?: () => void; title?: string }) {
  return (
    <motion.button
      onClick={onClick}
      whileHover={{ scale: 1.06, y: -2 }}
      whileTap={{ scale: 0.94 }}
      className="flex flex-col items-center gap-1.5 px-3"
      title={title ?? label}
    >
      <Icon size={19} className={danger ? 'text-red-300/70' : 'text-white/60'} />
      <div className="text-center leading-tight">
        <p className="text-[9.5px] text-white/50 font-light">{label}</p>
        <p className={`text-[9px] font-light ${danger ? 'text-red-400/80' : 'text-cyan-200/40'}`}>{status}</p>
      </div>
    </motion.button>
  );
}
