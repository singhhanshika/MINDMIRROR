import { motion } from 'framer-motion';
import {
  LayoutDashboard, Activity, CalendarHeart, Sparkles, BookOpen,
  Brain, Settings, Leaf, ChevronRight,
} from 'lucide-react';
import { useLiveAgentContext } from '../lib/LiveAgentContext';

export type WorkspaceView =
  | 'dashboard'
  | 'session'
  | 'history'
  | 'insights'
  | 'resources'
  | 'memory'
  | 'settings';

const navItems = [
  { id: 'dashboard', label: 'Dashboard', sub: 'Overview', icon: LayoutDashboard },
  { id: 'session', label: 'Live Session', sub: 'Speak or type', icon: Activity },
  { id: 'history', label: 'Mood History', sub: 'Local readings', icon: CalendarHeart },
  { id: 'insights', label: 'Insights', sub: 'Based on real readings', icon: Sparkles },
  { id: 'resources', label: 'Resources', sub: 'Research & help', icon: BookOpen },
  { id: 'memory', label: 'Memory', sub: 'Current conversation', icon: Brain },
  { id: 'settings', label: 'Settings', sub: 'Preferences & privacy', icon: Settings },
] satisfies { id: WorkspaceView; label: string; sub: string; icon: typeof LayoutDashboard }[];

function emojiForScore(score: number | null) {
  if (score === null) return '—';
  if (score < 3) return '😟';
  if (score < 5) return '😕';
  if (score < 7) return '🙂';
  if (score < 8.5) return '😊';
  return '🌟';
}

export default function LeftNav({
  active,
  onNavigate,
}: {
  active: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
}) {
  const { moodScore, moodBand, moodHistory } = useLiveAgentContext();
  const circumference = 176;
  const offset = moodScore === null ? circumference : circumference - (moodScore / 10) * circumference;
  const readingDays = new Set(
    moodHistory.map(reading => new Date(reading.timestamp).toLocaleDateString())
  ).size;

  return (
    <div className="h-full flex flex-col gap-4 py-1 pr-2">
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6 }}
        className="flex items-center gap-2.5 px-2 pt-1 pb-2"
      >
        <div className="w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0 bg-cyan-300/10 border border-cyan-200/20">
          <Leaf size={17} className="text-cyan-200" />
        </div>
        <div>
          <h1 className="text-[15px] font-medium text-white tracking-wide leading-tight">Mind Mirror</h1>
          <p className="text-[9.5px] text-cyan-200/35 font-light tracking-wide">Private wellness companion</p>
        </div>
      </motion.div>

      <motion.nav
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.7, delay: 0.05 }}
        className="flex flex-col gap-1 px-1 py-2 flex-1 min-h-0 overflow-y-auto"
        aria-label="Workspace"
      >
        {navItems.map((item, index) => {
          const Icon = item.icon;
          const selected = active === item.id;
          return (
            <motion.button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              whileHover={{ scale: 1.02, x: 2 }}
              whileTap={{ scale: 0.98 }}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 + index * 0.04, duration: 0.45 }}
              className={`nav-item flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left ${selected ? 'active' : ''}`}
              aria-current={selected ? 'page' : undefined}
            >
              <Icon size={16} className={selected ? 'text-white flex-shrink-0' : 'text-cyan-200/40 flex-shrink-0'} />
              <div className="min-w-0">
                <p className={`text-[13px] leading-tight ${selected ? 'text-white font-medium' : 'text-cyan-50/70 font-light'}`}>
                  {item.label}
                </p>
                <p className={`text-[10px] font-light leading-tight mt-0.5 truncate ${selected ? 'text-white/75' : 'text-cyan-200/30'}`}>
                  {item.sub}
                </p>
              </div>
            </motion.button>
          );
        })}
      </motion.nav>

      <motion.button
        onClick={() => onNavigate('history')}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.3 }}
        className="glass-card rounded-[28px] px-5 py-5 flex-shrink-0 text-left"
      >
        <div className="flex items-center justify-between mb-3">
          <p className="text-[9px] uppercase tracking-[0.3em] text-cyan-200/30">Latest Mood</p>
          <span aria-hidden className="text-sm">{emojiForScore(moodScore)}</span>
        </div>
        <p className="text-base font-light text-white mb-4">{moodBand || 'No reading yet'}</p>
        <div className="flex items-center gap-4">
          <div className="relative w-16 h-16 flex-shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
              <circle
                cx="32" cy="32" r="28" fill="none"
                stroke="#67e8f9" strokeWidth="3" strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                style={{ transition: 'stroke-dashoffset .7s ease' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-sm font-light text-white leading-none">
                {moodScore === null ? '—' : moodScore.toFixed(1)}
              </span>
              <span className="text-[8px] text-cyan-200/30 mt-0.5">/10</span>
            </div>
          </div>
          <div>
            <p className="text-[11px] text-white/70 font-light">Approximate signal</p>
            <p className="text-[10px] text-cyan-200/30 font-light">
              {readingDays ? `${readingDays} day${readingDays === 1 ? '' : 's'} recorded` : 'Start a session'}
            </p>
          </div>
        </div>
      </motion.button>

      <motion.button
        onClick={() => onNavigate('settings')}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.4 }}
        className="glass-card rounded-[28px] px-4 py-3.5 flex-shrink-0 flex items-center justify-between text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-[13px] font-medium text-white bg-gradient-to-br from-cyan-300 to-teal-400">
            AS
          </div>
          <div className="min-w-0">
            <p className="text-[13px] text-white font-light truncate">Local profile</p>
            <p className="text-[10px] text-cyan-200/35 font-light">Privacy settings</p>
          </div>
        </div>
        <ChevronRight size={15} className="text-cyan-200/30 flex-shrink-0" />
      </motion.button>
    </div>
  );
}
