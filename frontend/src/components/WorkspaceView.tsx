import { motion } from 'framer-motion';
import {
  Activity, Brain, CalendarHeart, Database, KeyRound, Lock,
  MessageCircle, Server, ShieldCheck, Sparkles, Trash2,
} from 'lucide-react';
import { useLiveAgentContext } from '../lib/LiveAgentContext';
import type { WorkspaceView as ViewName } from './LeftNav';

const titles: Record<Exclude<ViewName, 'session'>, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: 'Real service state and current-session signals' },
  history: { title: 'Mood History', subtitle: 'Approximate readings stored only in this browser' },
  insights: { title: 'Insights', subtitle: 'Simple summaries based on readings that actually exist' },
  resources: { title: 'Resources', subtitle: 'Practical support and clear safety boundaries' },
  memory: { title: 'Memory', subtitle: 'Messages from the current browser session' },
  settings: { title: 'Settings & Privacy', subtitle: 'What is stored, processed, and sent' },
};

function StatusCard({
  icon: Icon,
  label,
  value,
  detail,
  active = false,
}: {
  icon: typeof Server;
  label: string;
  value: string;
  detail: string;
  active?: boolean;
}) {
  return (
    <div className="glass-card rounded-3xl p-5">
      <div className="flex items-center justify-between">
        <div className="w-10 h-10 rounded-2xl flex items-center justify-center bg-cyan-300/10 border border-cyan-200/15">
          <Icon size={18} className="text-cyan-200/70" />
        </div>
        <span className={`w-2 h-2 rounded-full ${active ? 'bg-teal-300' : 'bg-slate-400/40'}`} />
      </div>
      <p className="mt-4 text-[10px] uppercase tracking-[0.25em] text-cyan-200/30">{label}</p>
      <p className="mt-1 text-lg font-light text-white">{value}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-white/40">{detail}</p>
    </div>
  );
}

export default function WorkspaceView({
  view,
  onStartSession,
}: {
  view: Exclude<ViewName, 'session'>;
  onStartSession: () => void;
}) {
  const {
    status, aiStatus, voiceStatus, moodScore, moodBand, moodHistory,
    transcript, clearMoodHistory,
  } = useLiveAgentContext();
  const heading = titles[view];
  const latest = moodHistory.slice(-12);
  const first = moodHistory[0];
  const last = moodHistory[moodHistory.length - 1];
  const delta = first && last ? last.score - first.score : null;

  return (
    <motion.main
      key={view}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="h-full min-h-0 overflow-y-auto glass-panel rounded-[32px] p-7"
    >
      <div className="flex items-start justify-between gap-4 mb-7">
        <div>
          <p className="text-[10px] uppercase tracking-[0.3em] text-cyan-200/30">Mind Mirror Workspace</p>
          <h2 className="mt-2 text-3xl font-extralight text-white">{heading.title}</h2>
          <p className="mt-2 text-sm font-light text-cyan-100/45">{heading.subtitle}</p>
        </div>
        <button
          onClick={onStartSession}
          className="rounded-full border border-teal-200/25 bg-teal-300/10 px-5 py-2.5 text-sm text-teal-100 hover:bg-teal-300/15"
        >
          Open live session
        </button>
      </div>

      {view === 'dashboard' && (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            <StatusCard
              icon={Server}
              label="Backend"
              value={status === 'connected' ? 'Connected' : status}
              detail="WebSocket connection to FastAPI"
              active={status === 'connected'}
            />
            <StatusCard
              icon={KeyRound}
              label="Text AI"
              value={aiStatus === 'unconfigured' ? 'Setup needed' : aiStatus}
              detail="Requires a server-side Google API key"
              active={aiStatus === 'ready'}
            />
            <StatusCard
              icon={Activity}
              label="Voice AI"
              value={voiceStatus}
              detail="Gemini Live streaming service"
              active={voiceStatus === 'ready'}
            />
            <StatusCard
              icon={CalendarHeart}
              label="Latest mood"
              value={moodScore === null ? 'No reading' : `${moodScore.toFixed(1)} / 10`}
              detail={moodBand || 'Generated only after a real signal'}
              active={moodScore !== null}
            />
          </div>
          <div className="mt-5 grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="glass-card rounded-3xl p-6">
              <h3 className="text-lg font-light text-white">What works here</h3>
              <div className="mt-4 space-y-3 text-sm leading-relaxed text-white/55">
                <p>Typed messages use the backend text model and show replies in the conversation panel.</p>
                <p>Voice streams through the backend only when the Live service reports ready.</p>
                <p>Camera cues run on-device and contribute low-weight metadata, never raw video.</p>
              </div>
            </div>
            <div className="glass-card rounded-3xl p-6">
              <h3 className="text-lg font-light text-white">Current session</h3>
              <p className="mt-4 text-4xl font-extralight text-cyan-100">{transcript.length}</p>
              <p className="text-xs text-cyan-200/35">visible conversation messages</p>
              <p className="mt-5 text-sm text-white/45">{moodHistory.length} local mood readings saved.</p>
            </div>
          </div>
        </>
      )}

      {view === 'history' && (
        <div className="glass-card rounded-3xl p-6">
          {latest.length === 0 ? (
            <div className="py-16 text-center">
              <CalendarHeart className="mx-auto text-cyan-200/30" size={34} />
              <p className="mt-4 text-white/65">No mood readings yet.</p>
              <p className="mt-2 text-sm text-white/35">Start a session and share a message, voice cue, or optional camera cue.</p>
            </div>
          ) : (
            <>
              <div className="h-52 flex items-end gap-3 border-b border-white/10 pb-3">
                {latest.map(reading => (
                  <div key={reading.timestamp} className="flex-1 h-full flex flex-col justify-end items-center gap-2">
                    <span className="text-[10px] text-cyan-100/50">{reading.score.toFixed(1)}</span>
                    <div
                      className="w-full max-w-10 rounded-t-xl bg-gradient-to-t from-teal-500/40 to-cyan-300/70"
                      style={{ height: `${Math.max(8, reading.score * 10)}%` }}
                      title={`${reading.band}: ${reading.score.toFixed(1)}`}
                    />
                    <span className="text-[9px] text-white/25">
                      {new Date(reading.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-5 space-y-2">
                {latest.slice().reverse().map(reading => (
                  <div key={`row-${reading.timestamp}`} className="flex items-center justify-between rounded-2xl bg-white/[0.025] px-4 py-3">
                    <div>
                      <p className="text-sm text-white/70">{reading.band}</p>
                      <p className="text-[10px] text-white/30">{new Date(reading.timestamp).toLocaleString()}</p>
                    </div>
                    <p className="text-lg font-light text-cyan-100">{reading.score.toFixed(1)}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {view === 'insights' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="glass-card rounded-3xl p-6">
            <Sparkles size={22} className="text-teal-200/70" />
            <h3 className="mt-4 text-xl font-light text-white">Reading trend</h3>
            <p className="mt-3 text-sm leading-relaxed text-white/50">
              {delta === null
                ? 'At least two real mood readings are needed before a trend can be shown.'
                : Math.abs(delta) < 0.25
                  ? 'Your recorded signal is broadly steady across the available readings.'
                  : delta > 0
                    ? `The available signal increased by ${delta.toFixed(1)} points.`
                    : `The available signal decreased by ${Math.abs(delta).toFixed(1)} points.`}
            </p>
          </div>
          <div className="glass-card rounded-3xl p-6">
            <ShieldCheck size={22} className="text-cyan-200/70" />
            <h3 className="mt-4 text-xl font-light text-white">Interpret carefully</h3>
            <p className="mt-3 text-sm leading-relaxed text-white/50">
              These values are approximate interface signals, not clinical measurements or diagnoses.
              Use them as prompts for reflection, not conclusions about mental health.
            </p>
          </div>
        </div>
      )}

      {view === 'resources' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {[
            ['For reflection', 'Use the live companion to name a feeling, slow down, or choose one small next step.'],
            ['For ongoing support', 'A licensed mental-health professional can provide assessment and care this project cannot.'],
            ['For urgent danger', 'If you or someone else may be in immediate danger, contact local emergency services or a trusted nearby person now.'],
          ].map(([title, text]) => (
            <div key={title} className="glass-card rounded-3xl p-6">
              <ShieldCheck size={22} className="text-teal-200/65" />
              <h3 className="mt-4 text-lg font-light text-white">{title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-white/50">{text}</p>
            </div>
          ))}
        </div>
      )}

      {view === 'memory' && (
        <div className="glass-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-5">
            <Brain size={21} className="text-violet-200/65" />
            <div>
              <h3 className="text-lg font-light text-white">Current conversation</h3>
              <p className="text-[11px] text-white/35">Visible in memory only while this page remains open</p>
            </div>
          </div>
          {transcript.length === 0 ? (
            <p className="py-12 text-center text-sm text-white/35">No messages in this session.</p>
          ) : (
            <div className="space-y-3">
              {transcript.map((message, index) => (
                <div key={`${message.role}-${index}`} className="rounded-2xl bg-white/[0.03] px-4 py-3">
                  <p className="text-[9px] uppercase tracking-[0.2em] text-cyan-200/30">{message.role}</p>
                  <p className="mt-1 text-sm leading-relaxed text-white/60">{message.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'settings' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="glass-card rounded-3xl p-6">
            <Lock size={22} className="text-teal-200/70" />
            <h3 className="mt-4 text-xl font-light text-white">Camera privacy</h3>
            <p className="mt-3 text-sm leading-relaxed text-white/50">
              Camera use requires explicit consent. Analysis runs in the browser; raw frames and landmarks are not sent to the backend.
            </p>
          </div>
          <div className="glass-card rounded-3xl p-6">
            <Database size={22} className="text-cyan-200/70" />
            <h3 className="mt-4 text-xl font-light text-white">Local mood history</h3>
            <p className="mt-3 text-sm leading-relaxed text-white/50">
              {moodHistory.length} readings are stored in this browser so Mood History can work after refresh.
            </p>
            <button
              onClick={clearMoodHistory}
              disabled={moodHistory.length === 0}
              className="mt-5 flex items-center gap-2 rounded-full border border-rose-300/20 bg-rose-300/10 px-4 py-2 text-xs text-rose-100 disabled:opacity-35"
            >
              <Trash2 size={13} /> Clear local history
            </button>
          </div>
          <div className="glass-card rounded-3xl p-6 xl:col-span-2">
            <div className="flex items-start gap-3">
              <MessageCircle size={20} className="mt-0.5 text-cyan-200/65" />
              <div>
                <h3 className="text-lg font-light text-white">Conversation data</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/50">
                  Messages and microphone audio are sent to the FastAPI backend and then to the configured Gemini service.
                  Never place API keys in frontend environment variables; keep them only on the backend deployment.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </motion.main>
  );
}
