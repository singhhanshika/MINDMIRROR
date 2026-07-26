import { motion } from 'framer-motion';
import {
  Activity, AudioLines, Brain, Camera, MessageCircle, Server,
  ShieldCheck, Sparkles,
} from 'lucide-react';
import { useLiveAgentContext } from '../lib/LiveAgentContext';
import AgentBlueprint from './AgentBlueprint';

const emotionSpectrum = [
  { emoji: '😟', color: '#f87171', label: 'Distress' },
  { emoji: '😕', color: '#fb923c', label: 'Struggling' },
  { emoji: '🙂', color: '#4ade80', label: 'Mixed' },
  { emoji: '😊', color: '#facc15', label: 'Positive' },
  { emoji: '🌟', color: '#c4b5fd', label: 'Flourishing' },
];

function spectrumIndex(score: number | null) {
  if (score === null) return -1;
  if (score < 3) return 0;
  if (score < 5) return 1;
  if (score < 7) return 2;
  if (score < 8.5) return 3;
  return 4;
}

export default function RightPanel() {
  const {
    moodScore, moodBand, crisisFlag, status, aiStatus, voiceStatus,
    assistantThinking, transcript,
  } = useLiveAgentContext();
  const circumference = 264;
  const dashOffset = moodScore === null
    ? circumference
    : circumference - (moodScore / 10) * circumference;
  const activeEmotion = spectrumIndex(moodScore);
  const connected = status === 'connected';

  const runtime = [
    {
      label: 'Backend',
      detail: connected ? 'Connected' : 'Offline',
      active: connected,
      icon: Server,
    },
    {
      label: 'Text companion',
      detail: assistantThinking ? 'Thinking' : aiStatus === 'ready' ? 'Ready' : aiStatus,
      active: aiStatus === 'ready',
      icon: MessageCircle,
    },
    {
      label: 'Voice stream',
      detail: voiceStatus,
      active: voiceStatus === 'ready',
      icon: AudioLines,
    },
    {
      label: 'Vision',
      detail: 'Optional · on-device',
      active: false,
      icon: Camera,
    },
  ];

  const insightText = moodScore === null
    ? 'No mood reading has been generated yet. The interface will not invent one.'
    : `The latest approximate signal is ${moodScore.toFixed(1)}/10 (${moodBand}).`;

  return (
    <div className="h-full min-h-0 flex flex-col gap-4 py-1 pl-2 pr-1 overflow-y-auto overscroll-contain">
      <motion.div
        initial={{ opacity: 0, y: -15 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-end gap-2.5 mb-1 flex-shrink-0"
      >
        <div className="glass-pill rounded-2xl px-4 py-2 flex items-center gap-2.5">
          <ShieldCheck size={17} className="text-teal-300/80" />
          <div className="leading-tight">
            <p className="text-[12px] text-white/80 font-light">Privacy-aware</p>
            <p className="text-[10px] text-cyan-200/35 font-light">No raw camera upload</p>
          </div>
        </div>
        <div className="glass-pill rounded-full w-10 h-10 flex items-center justify-center relative">
          <Activity size={15} className={connected ? 'text-teal-200/80' : 'text-slate-300/35'} />
          <span className={`absolute top-2 right-2 w-1.5 h-1.5 rounded-full ${connected ? 'bg-teal-300 live-dot' : 'bg-slate-400/40'}`} />
        </div>
      </motion.div>

      <AgentBlueprint />

      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.12 }}
        className="glass-panel rounded-[28px] px-5 py-5 flex-shrink-0"
      >
        <p className="text-[9px] uppercase tracking-[0.3em] text-cyan-200/30">Emotional Overview</p>
        <p className={`text-[10px] mt-1 mb-4 font-light ${crisisFlag ? 'text-rose-300' : 'text-white/35'}`}>
          {crisisFlag ? 'Elevated language concern detected' : moodScore === null ? 'Awaiting a real signal' : moodBand}
        </p>
        <div className="flex items-center gap-5">
          <div className="relative w-24 h-24 flex-shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 96 96">
              <circle cx="48" cy="48" r="42" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="4" />
              <circle
                cx="48" cy="48" r="42" fill="none"
                stroke="url(#realMood)" strokeWidth="4" strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset .8s ease' }}
              />
              <defs>
                <linearGradient id="realMood" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#67e8f9" />
                  <stop offset="100%" stopColor="#2dd4bf" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-extralight text-white">
                {moodScore === null ? '—' : moodScore.toFixed(1)}
              </span>
              <span className="text-[9px] text-cyan-200/30 uppercase tracking-wider">Mood signal</span>
            </div>
          </div>
          <div className="flex-1">
            <p className="text-sm leading-relaxed text-white/55">{insightText}</p>
            <p className="mt-3 text-[10px] leading-relaxed text-cyan-100/30">
              Approximate reflection aid, not a clinical score or diagnosis.
            </p>
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.2 }}
        className="glass-card rounded-[28px] px-5 py-5 flex-shrink-0"
      >
        <p className="text-[9px] uppercase tracking-[0.3em] text-cyan-200/30 mb-4">Signal Band</p>
        <div className="flex items-center justify-between">
          {emotionSpectrum.map((emotion, index) => {
            const active = index === activeEmotion;
            return (
              <div key={emotion.label} className="flex flex-col items-center gap-1.5">
                <div
                  className="flex items-center justify-center rounded-full transition-all"
                  style={{
                    width: active ? 42 : 32,
                    height: active ? 42 : 32,
                    fontSize: active ? 20 : 15,
                    background: `${emotion.color}${active ? '28' : '12'}`,
                    border: `1px solid ${emotion.color}${active ? '66' : '25'}`,
                    boxShadow: active ? `0 0 16px ${emotion.color}55` : 'none',
                    opacity: activeEmotion === -1 ? 0.28 : active ? 1 : 0.42,
                  }}
                >
                  <span aria-hidden>{emotion.emoji}</span>
                </div>
                {active && <span className="text-[8px] text-white/45">{emotion.label}</span>}
              </div>
            );
          })}
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.28 }}
        className="glass-card rounded-[28px] px-5 py-5 flex-shrink-0"
      >
        <div className="flex items-center gap-2 mb-4">
          <Brain size={14} className="text-cyan-200/55" />
          <p className="text-[9px] uppercase tracking-[0.3em] text-cyan-200/30">Runtime Status</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {runtime.map(item => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
                <div className="flex items-center justify-between">
                  <Icon size={14} className="text-cyan-100/45" />
                  <span className={`w-1.5 h-1.5 rounded-full ${item.active ? 'bg-teal-300' : 'bg-slate-400/35'}`} />
                </div>
                <p className="mt-2 text-[11px] text-white/65">{item.label}</p>
                <p className="mt-0.5 text-[9px] text-white/30 capitalize">{item.detail}</p>
              </div>
            );
          })}
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.34 }}
        className="glass-card rounded-[28px] px-5 py-5 flex-shrink-0"
      >
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-teal-200/60" />
          <p className="text-[9px] uppercase tracking-[0.3em] text-cyan-200/30">Conversation</p>
        </div>
        <p className="mt-3 text-sm text-white/55">
          {transcript.length === 0
            ? 'No messages yet.'
            : `${transcript.length} visible message${transcript.length === 1 ? '' : 's'} in this session.`}
        </p>
      </motion.div>
    </div>
  );
}
