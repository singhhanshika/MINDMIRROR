import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import OceanBackground from './components/OceanBackground';
import LeftNav, { type WorkspaceView as WorkspaceViewName } from './components/LeftNav';
import CenterPanel from './components/CenterPanel';
import RightPanel from './components/RightPanel';
import WorkspaceView from './components/WorkspaceView';
import { LiveAgentProvider } from './lib/LiveAgentContext';

function CustomCursor() {
  const cursorRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const [clicking, setClicking] = useState(false);

  useEffect(() => {
    let mx = -100, my = -100, cx = -100, cy = -100, dx = -100, dy = -100;
    let raf: number;

    const move = (e: MouseEvent) => { mx = e.clientX; my = e.clientY; };
    const down = () => setClicking(true);
    const up = () => setClicking(false);

    const loop = () => {
      cx += (mx - cx) * 0.15;
      cy += (my - cy) * 0.15;
      dx += (mx - dx) * 0.4;
      dy += (my - dy) * 0.4;
      if (cursorRef.current) {
        cursorRef.current.style.left = cx + 'px';
        cursorRef.current.style.top = cy + 'px';
        cursorRef.current.style.width = (clicking ? 36 : 24) + 'px';
        cursorRef.current.style.height = (clicking ? 36 : 24) + 'px';
      }
      if (dotRef.current) {
        dotRef.current.style.left = dx + 'px';
        dotRef.current.style.top = dy + 'px';
      }
      raf = requestAnimationFrame(loop);
    };
    loop();

    window.addEventListener('mousemove', move);
    window.addEventListener('mousedown', down);
    window.addEventListener('mouseup', up);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mousedown', down);
      window.removeEventListener('mouseup', up);
    };
  }, [clicking]);

  return (
    <>
      <div ref={cursorRef} className="custom-cursor" />
      <div ref={dotRef} className="custom-cursor-dot" />
    </>
  );
}

function App() {
  const [activeView, setActiveView] = useState<WorkspaceViewName>('session');
  const [userId] = useState(() => {
    const existing = localStorage.getItem('mindmirror_user_id');
    if (existing) return existing;
    const fresh = 'anshika-' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem('mindmirror_user_id', fresh);
    return fresh;
  });

  return (
    <LiveAgentProvider userId={userId}>
      <div className="relative w-screen h-screen overflow-hidden">
      <OceanBackground />

      {/* Warm sunlight overlay upper-right */}
      <div
        className="fixed pointer-events-none"
        style={{
          top: '-12%', right: '-8%',
          width: '65vw', height: '65vh',
          background: 'radial-gradient(ellipse at 60% 25%, rgba(255,200,110,0.08), rgba(255,170,80,0.02) 40%, transparent 70%)',
          zIndex: 1,
        }}
      />

      {/* Lavender atmospheric tint bottom-left */}
      <div
        className="fixed pointer-events-none inset-0"
        style={{
          background: 'radial-gradient(ellipse at 25% 85%, rgba(196,181,253,0.03), transparent 50%)',
          zIndex: 1,
        }}
      />

      <div className="relative z-10 flex flex-col h-full">
        {/* Three-column layout — sidebar logo, hero greeting, and top-right icons all share the same top edge */}
        <div
          className="flex-1 grid gap-4 px-6 pt-5 pb-4 min-h-0"
          style={{ gridTemplateColumns: 'minmax(220px, 18%) minmax(0, 1fr) minmax(320px, 26%)' }}
        >
          <div className="h-full min-h-0 overflow-hidden">
            <LeftNav active={activeView} onNavigate={setActiveView} />
          </div>
          {activeView === 'session' ? (
            <>
              <div className="h-full min-h-0 overflow-hidden"><CenterPanel /></div>
              <div className="h-full min-h-0 overflow-hidden"><RightPanel /></div>
            </>
          ) : (
            <div className="h-full min-h-0 col-span-2">
              <WorkspaceView view={activeView} onStartSession={() => setActiveView('session')} />
            </div>
          )}
        </div>
      </div>

      <CustomCursor />
      </div>
    </LiveAgentProvider>
  );
}

export default App;
