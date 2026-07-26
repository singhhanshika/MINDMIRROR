import { motion } from 'framer-motion';
import { GitBranch, Layers3 } from 'lucide-react';

type BlueprintNode = {
  id: string;
  label: string;
  x: number;
  y: number;
  status: 'fused' | 'roadmap' | 'core';
  radius?: number;
};

const nodes: BlueprintNode[] = [
  { id: 'vision', label: 'Vision', x: 42, y: 48, status: 'fused' },
  { id: 'audio', label: 'Audio', x: 112, y: 39, status: 'fused' },
  { id: 'language', label: 'Language', x: 188, y: 39, status: 'fused' },
  { id: 'emergency', label: 'Emergency', x: 258, y: 48, status: 'fused' },

  { id: 'context', label: 'Context', x: 38, y: 142, status: 'roadmap' },
  { id: 'dialectical', label: 'Dialectical', x: 92, y: 112, status: 'fused' },
  { id: 'orchestrator', label: 'Orchestrator', x: 150, y: 190, status: 'core', radius: 10 },
  { id: 'synthesizer', label: 'Synthesizer', x: 208, y: 112, status: 'fused' },
  { id: 'planner', label: 'Planner', x: 262, y: 142, status: 'fused' },

  { id: 'mood', label: 'Mood', x: 40, y: 286, status: 'fused' },
  { id: 'pattern', label: 'Pattern', x: 96, y: 328, status: 'roadmap' },
  { id: 'search', label: 'Search', x: 150, y: 356, status: 'roadmap' },
  { id: 'extractor', label: 'Extractor', x: 204, y: 328, status: 'roadmap' },
];

const connections: [string, string][] = [
  ['vision', 'orchestrator'],
  ['audio', 'orchestrator'],
  ['language', 'orchestrator'],
  ['emergency', 'orchestrator'],
  ['context', 'orchestrator'],
  ['dialectical', 'orchestrator'],
  ['synthesizer', 'orchestrator'],
  ['planner', 'orchestrator'],
  ['orchestrator', 'mood'],
  ['orchestrator', 'pattern'],
  ['orchestrator', 'search'],
  ['orchestrator', 'extractor'],
  ['context', 'dialectical'],
  ['dialectical', 'synthesizer'],
  ['synthesizer', 'planner'],
  ['mood', 'pattern'],
  ['pattern', 'search'],
  ['search', 'extractor'],
];

const nodeMap = new Map(nodes.map(node => [node.id, node]));

function nodeColor(status: BlueprintNode['status']) {
  if (status === 'core') return '#5eead4';
  if (status === 'fused') return '#67e8f9';
  return '#c4b5fd';
}

export default function AgentBlueprint() {
  return (
    <motion.section
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.26 }}
      className="glass-card min-h-fit flex-shrink-0 rounded-[28px] px-5 py-5 overflow-hidden"
      aria-labelledby="agent-blueprint-title"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-200/15 bg-cyan-300/[0.07]">
            <GitBranch size={14} className="text-cyan-200/65" />
          </div>
          <div>
            <p id="agent-blueprint-title" className="text-[9px] uppercase tracking-[0.3em] text-cyan-200/35">
              Agent Architecture
            </p>
            <p className="mt-1 text-[12px] font-light text-white/70">12-agent collaboration blueprint</p>
          </div>
        </div>
        <span className="rounded-full border border-violet-200/15 bg-violet-300/[0.07] px-2.5 py-1 text-[8px] uppercase tracking-[0.16em] text-violet-100/55">
          Design view
        </span>
      </div>

      <div className="relative mt-3 rounded-3xl border border-white/[0.055] bg-slate-950/15 px-1 py-2">
        <div
          className="pointer-events-none absolute inset-x-8 top-8 h-20 rounded-full opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(103,232,249,.4), transparent 68%)' }}
        />
        <svg
          viewBox="0 0 300 385"
          className="relative h-auto w-full"
          role="img"
          aria-label="Animated architecture diagram connecting twelve specialist agents to the Mind Mirror orchestrator"
        >
          <defs>
            <filter id="blueprint-node-glow" x="-200%" y="-200%" width="400%" height="400%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="orchestrator-core" cx="35%" cy="30%">
              <stop offset="0%" stopColor="#f0fdfa" />
              <stop offset="35%" stopColor="#5eead4" />
              <stop offset="100%" stopColor="#0f766e" />
            </radialGradient>
          </defs>

          <text x="150" y="13" textAnchor="middle" fill="rgba(165,243,252,.34)" fontSize="7" letterSpacing="2.2">
            PARALLEL SIGNAL LAYER
          </text>
          <text x="150" y="91" textAnchor="middle" fill="rgba(196,181,253,.3)" fontSize="7" letterSpacing="2.2">
            RESPONSE CALIBRATION
          </text>
          <text x="150" y="270" textAnchor="middle" fill="rgba(165,243,252,.3)" fontSize="7" letterSpacing="2.2">
            ASYNC INSIGHT LAYER
          </text>

          {connections.map(([fromId, toId], index) => {
            const from = nodeMap.get(fromId)!;
            const to = nodeMap.get(toId)!;
            return (
              <line
                key={`${fromId}-${toId}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={index % 3 === 0 ? 'rgba(196,181,253,.32)' : 'rgba(103,232,249,.28)'}
                strokeWidth="0.8"
                strokeDasharray="3 7"
                className="blueprint-flow"
                style={{ animationDelay: `${index * -0.16}s` }}
              />
            );
          })}

          {nodes.map((node, index) => {
            const color = nodeColor(node.status);
            const radius = node.radius ?? 5.5;
            return (
              <g key={node.id}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={radius * 2.6}
                  fill={color}
                  opacity={node.status === 'roadmap' ? 0.055 : 0.075}
                  className="blueprint-halo"
                  style={{ animationDelay: `${index * -0.22}s` }}
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={radius}
                  fill={node.status === 'core' ? 'url(#orchestrator-core)' : color}
                  opacity={node.status === 'roadmap' ? 0.68 : 0.92}
                  filter="url(#blueprint-node-glow)"
                  className="blueprint-node"
                  style={{ animationDelay: `${index * -0.18}s` }}
                />
                <circle
                  cx={node.x - radius * 0.28}
                  cy={node.y - radius * 0.3}
                  r={Math.max(1.1, radius * 0.2)}
                  fill="rgba(255,255,255,.85)"
                />
                <text
                  x={node.x}
                  y={node.y + radius + 11}
                  textAnchor="middle"
                  fill={node.status === 'core' ? 'rgba(240,253,250,.86)' : 'rgba(224,242,254,.58)'}
                  fontSize={node.status === 'core' ? 8.5 : 7.5}
                  fontWeight={node.status === 'core' ? 500 : 300}
                >
                  {node.label}
                </text>
                {node.status !== 'core' && (
                  <text
                    x={node.x}
                    y={node.y + radius + 20}
                    textAnchor="middle"
                    fill={node.status === 'fused' ? 'rgba(94,234,212,.5)' : 'rgba(196,181,253,.45)'}
                    fontSize="6.2"
                    letterSpacing=".45"
                  >
                    {node.status === 'fused' ? 'FUSED' : 'ROADMAP'}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[8px] uppercase tracking-[0.12em]">
          <span className="flex items-center gap-1.5 text-teal-100/45">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-300/75 shadow-[0_0_7px_rgba(103,232,249,.65)]" />
            Fused today
          </span>
          <span className="flex items-center gap-1.5 text-violet-100/45">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-300/65 shadow-[0_0_7px_rgba(196,181,253,.55)]" />
            Roadmap
          </span>
        </div>
        <Layers3 size={12} className="text-cyan-100/25" />
      </div>
      <p className="mt-2 text-[9px] leading-relaxed text-cyan-100/25">
        Architecture visualization—not live per-agent telemetry. Actual service health appears below.
      </p>
    </motion.section>
  );
}
