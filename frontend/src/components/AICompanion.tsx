import { useEffect, useRef } from 'react';

interface Props {
  state: 'idle' | 'listening' | 'thinking' | 'speaking';
  mouseX?: number;
  mouseY?: number;
}

export default function AICompanion({ state, mouseX, mouseY }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const W = 320, H = 320;
    canvas.width = W;
    canvas.height = H;

    let t = 0;
    let animId: number;
    let blinkTimer = 0;
    let blinkAlpha = 1;

    const draw = () => {
      t += 0.016;
      blinkTimer += 0.016;
      ctx.clearRect(0, 0, W, H);

      const cx = W / 2;
      const cy = H / 2 + Math.sin(t * 0.5) * 7;
      const baseR = 72 + Math.sin(t * 0.6) * 3;

      // Eye tracking
      let eyeOffX = 0, eyeOffY = 0;
      if (mouseX !== undefined && mouseY !== undefined) {
        const rect = canvas.getBoundingClientRect();
        const sx = rect.left + cx, sy = rect.top + cy;
        const dx = mouseX - sx, dy = mouseY - sy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 0) { eyeOffX = (dx / d) * Math.min(3.5, d * 0.02); eyeOffY = (dy / d) * Math.min(3.5, d * 0.02); }
      }

      // State colors
      let aura1 = 'rgba(103,232,249,0.18)', aura2 = 'rgba(45,212,191,0.06)';
      let core = 'rgba(220,245,255,0.88)', mid = 'rgba(130,210,255,0.62)';
      let edge = 'rgba(20,80,170,0.48)', dissolve = 'rgba(5,40,110,0.38)';
      let spec = 'rgba(255,255,255,0.72)';
      let fin = 'rgba(120,200,255,0.42)', finEdge = 'rgba(160,220,255,0.32)';
      let eyeC1 = 'rgba(30,70,170,1)', eyeC2 = 'rgba(12,35,110,0.9)';
      let smileC = 'rgba(160,230,255,0.7)';
      let extraGlow = 0;

      if (state === 'listening') {
        aura1 = 'rgba(103,232,249,0.24)'; aura2 = 'rgba(45,212,191,0.10)'; extraGlow = 0.10;
      } else if (state === 'speaking') {
        aura1 = 'rgba(255,200,110,0.22)'; aura2 = 'rgba(255,180,90,0.08)';
        core = 'rgba(255,240,220,0.90)'; mid = 'rgba(255,210,140,0.58)';
        edge = 'rgba(180,130,60,0.42)'; dissolve = 'rgba(120,80,30,0.32)';
        spec = 'rgba(255,255,240,0.78)'; fin = 'rgba(255,210,140,0.38)'; finEdge = 'rgba(255,230,170,0.28)';
        smileC = 'rgba(255,220,160,0.88)'; extraGlow = 0.14;
      } else if (state === 'thinking') {
        aura1 = 'rgba(196,181,253,0.22)'; aura2 = 'rgba(160,130,240,0.08)';
        core = 'rgba(230,220,255,0.85)'; mid = 'rgba(170,140,250,0.58)';
        edge = 'rgba(90,50,160,0.42)'; dissolve = 'rgba(50,20,100,0.32)';
        spec = 'rgba(240,230,255,0.72)'; fin = 'rgba(180,150,255,0.40)'; finEdge = 'rgba(200,180,255,0.30)';
        eyeC1 = 'rgba(80,50,160,1)'; eyeC2 = 'rgba(50,30,120,0.9)'; smileC = 'rgba(200,180,255,0.5)';
        extraGlow = 0.07;
      }

      // Aura
      const auraR = 115 + Math.sin(t * 0.35) * 7;
      const ag = ctx.createRadialGradient(cx, cy, 18, cx, cy, auraR);
      ag.addColorStop(0, aura1);
      ag.addColorStop(0.5, aura2);
      ag.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(cx, cy, auraR, 0, Math.PI * 2); ctx.fill();

      if (extraGlow > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'screen';
        const eg = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseR + 35);
        eg.addColorStop(0, aura1); eg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = eg;
        ctx.beginPath(); ctx.arc(cx, cy, baseR + 35, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Ripples around body
      for (let ri = 0; ri < 3; ri++) {
        const rr = 82 + ri * 26 + Math.sin(t * 0.3 + ri) * 5;
        const ra = (0.18 - ri * 0.05) * (0.6 + 0.4 * Math.sin(t * 0.6 + ri));
        ctx.strokeStyle = `rgba(130,210,255,${ra})`;
        ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.ellipse(cx, cy + 36, rr, rr * 0.19, 0, 0, Math.PI * 2); ctx.stroke();
      }

      // Listening sound waves
      if (state === 'listening') {
        for (let si = 0; si < 3; si++) {
          const sr = 85 + si * 18 + Math.sin(t * 2 + si) * 5;
          const sa = 0.16 * (1 - si * 0.3) * (0.5 + 0.5 * Math.sin(t * 2 + si));
          ctx.strokeStyle = `rgba(103,232,249,${sa})`;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(cx, cy, sr, 0, Math.PI * 2); ctx.stroke();
        }
      }

      // Thinking orbiting particles
      if (state === 'thinking') {
        for (let pi = 0; pi < 10; pi++) {
          const ang = t * 0.7 + (pi / 10) * Math.PI * 2;
          const oR = 88 + Math.sin(t + pi) * 9;
          const px = cx + Math.cos(ang) * oR;
          const py = cy + Math.sin(ang) * oR * 0.48;
          const pg = ctx.createRadialGradient(px, py, 0, px, py, 4.5);
          pg.addColorStop(0, 'rgba(196,181,253,0.75)'); pg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = pg;
          ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Speaking pulses
      if (state === 'speaking') {
        for (let pi = 0; pi < 3; pi++) {
          const pr = baseR + 12 + pi * 16 + Math.sin(t * 3 + pi) * 6;
          const pa = 0.14 * (1 - pi * 0.3) * (0.5 + 0.5 * Math.sin(t * 3 + pi * 0.5));
          ctx.strokeStyle = `rgba(255,210,140,${pa})`;
          ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.arc(cx, cy, pr, 0, Math.PI * 2); ctx.stroke();
        }
      }

      // Body — liquid crystal sphere
      const bg = ctx.createRadialGradient(cx - 18, cy - 22, 6, cx, cy, baseR);
      bg.addColorStop(0, core);
      bg.addColorStop(0.10, mid);
      bg.addColorStop(0.40, mid.replace(/0\.\d+\)/, '0.52)'));
      bg.addColorStop(0.72, edge);
      bg.addColorStop(1, dissolve);
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(cx, cy, baseR, 0, Math.PI * 2); ctx.fill();

      // Inner refraction
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      for (let wi = 0; wi < 6; wi++) {
        const wx = cx - 26 + wi * 11 + Math.sin(t * 0.45 + wi) * 8;
        const wy = cy - 4 + Math.cos(t * 0.35 + wi * 0.55) * 12;
        const wg = ctx.createRadialGradient(wx, wy, 0, wx, wy, 20);
        wg.addColorStop(0, 'rgba(180,230,255,0.10)'); wg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = wg;
        ctx.beginPath(); ctx.ellipse(wx, wy, 22, 10, t * 0.18 + wi, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      // Specular highlight (big glossy)
      const sg = ctx.createRadialGradient(cx - 20, cy - 26, 1, cx - 14, cy - 20, 30);
      sg.addColorStop(0, spec);
      sg.addColorStop(0.3, spec.replace(/0\.\d+\)/, '0.22)'));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(cx - 14, cy - 22, 26, 17, -0.4, 0, Math.PI * 2); ctx.fill();

      // Secondary highlight
      ctx.fillStyle = spec.replace(/0\.\d+\)/, '0.50)');
      ctx.beginPath(); ctx.arc(cx + 26, cy - 30, 4, 0, Math.PI * 2); ctx.fill();

      // Ear fins
      drawFin(ctx, cx - 66, cy - 8, -1, t, fin, finEdge);
      drawFin(ctx, cx + 66, cy - 8, 1, t, fin, finEdge);

      // Blink
      if (blinkTimer > 3.2 + Math.random() * 2.5) {
        blinkAlpha -= 0.18;
        if (blinkAlpha < 0.1) { blinkAlpha = 1; blinkTimer = 0; }
      } else {
        blinkAlpha = Math.min(1, blinkAlpha + 0.12);
      }

      // Eyes — big, glossy, expressive
      const eyeAlpha = state === 'idle' ? (0.45 + 0.3 * Math.sin(t * 0.25)) * blinkAlpha : blinkAlpha;
      const eyeSize = state === 'listening' ? 11 : state === 'speaking' ? 10 : 9;
      const eyeYOff = state === 'thinking' ? -3 : 0;

      drawEye(ctx, cx - 22, cy - 12 + eyeYOff, eyeSize, eyeAlpha, eyeC1, eyeC2, eyeOffX, eyeOffY);
      drawEye(ctx, cx + 22, cy - 12 + eyeYOff, eyeSize, eyeAlpha, eyeC1, eyeC2, eyeOffX, eyeOffY);

      // Smile
      let smileAlpha = state === 'speaking' ? 0.88 + 0.08 * Math.sin(t * 4) : state === 'idle' ? 0.32 + 0.1 * Math.sin(t * 0.5) : 0.58;
      let smileR = state === 'speaking' ? 14 + Math.sin(t * 4) * 1.5 : 15;
      let smileW = state === 'speaking' ? 0.22 + 0.04 * Math.sin(t * 4) : 0.25;

      ctx.save();
      ctx.strokeStyle = smileC.replace(/[\d.]+\)$/, `${smileAlpha})`);
      ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + 4, smileR, smileW * Math.PI, (1 - smileW) * Math.PI);
      ctx.stroke();
      ctx.restore();

      // Water dissolve edge
      ctx.save(); ctx.globalCompositeOperation = 'destination-out';
      const dg = ctx.createRadialGradient(cx, cy, baseR * 0.76, cx, cy, baseR * 1.12);
      dg.addColorStop(0, 'rgba(0,0,0,0)');
      dg.addColorStop(0.6, `rgba(0,0,0,${0.05 + 0.04 * Math.sin(t * 0.3)})`);
      dg.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = dg;
      ctx.beginPath(); ctx.arc(cx, cy, baseR * 1.14, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      animId = requestAnimationFrame(draw);
    };

    function drawEye(
      ctx: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number,
      c1: string, c2: string, offX: number, offY: number
    ) {
      ctx.save();
      ctx.translate(x + offX, y + offY);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
      g.addColorStop(0, c1.replace(/[\d.]+\)$/, `${alpha})`));
      g.addColorStop(0.5, c2.replace(/[\d.]+\)$/, `${alpha * 0.9})`));
      g.addColorStop(1, c2.replace(/[\d.]+\)$/, `${alpha * 0.6})`));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, size, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${alpha * 0.80})`;
      ctx.beginPath(); ctx.arc(-3.5, -3.5, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${alpha * 0.38})`;
      ctx.beginPath(); ctx.arc(3.5, 3.5, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawFin(
      ctx: CanvasRenderingContext2D, tx: number, ty: number, side: number, t: number,
      color: string, edgeColor: string
    ) {
      ctx.save();
      ctx.translate(tx, ty); ctx.scale(side, 1);
      ctx.rotate(Math.sin(t * 0.9) * 0.12 - 0.08);
      const g = ctx.createLinearGradient(0, 0, 30, -24);
      g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0.12)'));
      ctx.fillStyle = g;
      ctx.strokeStyle = edgeColor; ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(22, 12); ctx.quadraticCurveTo(-8, -6, 0, -30);
      ctx.quadraticCurveTo(14, -22, 24, -10); ctx.quadraticCurveTo(28, 2, 22, 12);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = edgeColor.replace(/[\d.]+\)$/, '0.18)'); ctx.lineWidth = 0.4;
      for (let v = 0; v < 3; v++) {
        ctx.beginPath();
        ctx.moveTo(22, 12);
        ctx.quadraticCurveTo(4 + v * 5, -8 - v * 4, 2 + v * 2, -20 - v * 4);
        ctx.stroke();
      }
      ctx.restore();
    }

    draw();
    return () => cancelAnimationFrame(animId);
  }, [state, mouseX, mouseY]);

  return (
    <div className="relative flex items-center justify-center" style={{ width: 320, height: 320 }}>
      {/* Water ripple base */}
      <div className="absolute" style={{ width: 160, height: 36, bottom: 34, left: '50%', transform: 'translateX(-50%)' }}>
        <div className="ripple-ring" style={{ width: 160, height: 36, bottom: 0, left: 0 }} />
        <div className="ripple-ring-2" style={{ width: 172, height: 38, bottom: -1, left: -6 }} />
        <div className="ripple-ring" style={{ width: 184, height: 40, bottom: -2, left: -12, animationDelay: '1.8s' }} />
      </div>

      {/* Tiny bubbles */}
      {Array.from({ length: 7 }).map((_, i) => (
        <div
          key={i}
          className="absolute rounded-full"
          style={{
            width: 2 + Math.random() * 3, height: 2 + Math.random() * 3,
            left: `calc(50% + ${-35 + i * 11 + Math.random() * 6}px)`,
            bottom: 72,
            background: 'rgba(180,230,255,0.35)',
            border: '0.5px solid rgba(220,245,255,0.5)',
            animation: `bubble-up ${2.5 + i * 0.4}s ease-out infinite`,
            animationDelay: `${i * 0.8}s`,
          }}
        />
      ))}

      <canvas ref={canvasRef} className="animate-companion" style={{ width: 320, height: 320, position: 'relative', zIndex: 1 }} />
    </div>
  );
}
