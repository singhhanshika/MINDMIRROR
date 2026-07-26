import { useEffect, useRef } from 'react';

export default function OceanBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: -999, y: -999 });
  const clickRipples = useRef<{ x: number; y: number; r: number; alpha: number }[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let animId: number;
    let t = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const W = () => window.innerWidth;
    const H = () => window.innerHeight;

    // Floating particles
    const particles = Array.from({ length: 55 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vy: -(0.06 + Math.random() * 0.18),
      vx: (Math.random() - 0.5) * 0.08,
      r: 0.5 + Math.random() * 2,
      alpha: 0.1 + Math.random() * 0.35,
    }));

    // Bubbles
    const bubbles = Array.from({ length: 18 }, () => ({
      x: Math.random() * window.innerWidth,
      y: window.innerHeight + Math.random() * 200,
      vy: -(0.25 + Math.random() * 0.55),
      r: 1.2 + Math.random() * 3.5,
      alpha: 0.08 + Math.random() * 0.22,
      wobble: Math.random() * Math.PI * 2,
    }));

    // Sparkle glints — tiny bright twinkling points, concentrated toward the sunlit
    // upper-right, mimicking the photographic bokeh/sparkle you get on real sunlit water.
    const glints = Array.from({ length: 70 }, () => {
      const biasToward = Math.random();
      return {
        x: (0.15 + biasToward * 0.85) * window.innerWidth + (Math.random() - 0.5) * 200,
        y: Math.random() * window.innerHeight * 0.9,
        r: 0.6 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        speed: 1.2 + Math.random() * 2.5,
        baseAlpha: 0.25 + Math.random() * 0.55,
      };
    });

    const draw = () => {
      t += 0.003;
      const w = W(), h = H();
      ctx.clearRect(0, 0, w, h);

      // ── Deep ocean base gradient (bright teal-blue, not near-black) ──
      const bg = ctx.createLinearGradient(0, 0, w * 0.6, h);
      bg.addColorStop(0, '#0d3050');
      bg.addColorStop(0.18, '#0e3c5c');
      bg.addColorStop(0.45, '#124a70');
      bg.addColorStop(0.72, '#0e3860');
      bg.addColorStop(1, '#0a2848');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // ── Sunrise warm glow upper-right — blown-out hot core like a real photo ──
      const sunR = h * 1.15;
      const sunX = w * 0.80, sunY = h * 0.02;
      const sunGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
      const pulse = 0.04 + 0.025 * Math.sin(t * 0.45);
      sunGrad.addColorStop(0, `rgba(255, 253, 240, ${0.98})`);
      sunGrad.addColorStop(0.035, `rgba(255, 248, 220, ${0.88 + pulse})`);
      sunGrad.addColorStop(0.09, `rgba(255, 230, 165, ${0.55 + pulse})`);
      sunGrad.addColorStop(0.18, `rgba(255, 200, 110, ${0.30})`);
      sunGrad.addColorStop(0.34, `rgba(150, 195, 255, ${0.15})`);
      sunGrad.addColorStop(0.58, `rgba(90, 155, 230, ${0.07})`);
      sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, h);

      // ── Volumetric golden sun rays ──
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const rayCount = 12;
      for (let i = 0; i < rayCount; i++) {
        const ra = (0.05 + i * 0.01) * (0.75 + 0.25 * Math.sin(t * 0.7 + i * 0.55));
        const rg = ctx.createLinearGradient(sunX, sunY, w * 0.08 + i * 28, h * 0.95);
        rg.addColorStop(0, `rgba(255, 240, 190, ${ra * 2.2})`);
        rg.addColorStop(0.1, `rgba(255, 220, 170, ${ra * 1.4})`);
        rg.addColorStop(0.55, `rgba(120, 170, 230, ${ra * 0.5})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        const spread = 12 + i * 14;
        ctx.beginPath();
        ctx.moveTo(sunX - 5, sunY - 5);
        ctx.lineTo(sunX + spread, sunY - 5);
        ctx.lineTo(w * 0.06 + i * 42, h * 0.98);
        ctx.lineTo(w * 0.00 + i * 42, h * 0.98);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // ── Water surface shimmer lines ──
      ctx.save();
      for (let y = h * 0.12; y < h; y += 3.5) {
        const w1 = Math.sin(y * 0.022 + t * 1.6) * 3.5;
        const w2 = Math.sin(y * 0.013 + t * 0.8) * 5.5;
        const lineAlpha = 0.018 + 0.015 * Math.abs(Math.sin(y * 0.006 + t * 0.35));
        ctx.strokeStyle = `rgba(120, 210, 255, ${lineAlpha})`;
        ctx.lineWidth = 0.4;
        ctx.beginPath();
        ctx.moveTo(w1 + w2, y);
        ctx.lineTo(w + w1 + w2, y);
        ctx.stroke();
      }
      ctx.restore();

      // ── Caustic light patterns (underwater) ──
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let ci = 0; ci < 10; ci++) {
        const cx = w * (0.06 + ci * 0.09) + Math.sin(t * 0.55 + ci * 0.75) * 30;
        const cy = h * (0.22 + ci * 0.065) + Math.cos(t * 0.38 + ci * 0.9) * 22;
        const cr = 55 + ci * 28 + Math.sin(t * 0.8 + ci * 0.4) * 16;
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
        const ca = 0.04 + 0.025 * Math.sin(t * 0.65 + ci * 0.5);
        cg.addColorStop(0, `rgba(120, 220, 255, ${ca})`);
        cg.addColorStop(0.35, `rgba(80, 180, 240, ${ca * 0.5})`);
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cr, cr * 0.5, t * 0.12 + ci * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ── Moving golden reflections ──
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let ri = 0; ri < 16; ri++) {
        const rx = w * 0.06 + (ri / 16) * w * 0.88 + Math.sin(t * 0.65 + ri * 0.9) * 22;
        const ry = h * 0.25 + Math.sin(t * 0.42 + ri * 0.38) * 60;
        const rw = 20 + Math.sin(t * 0.9 + ri * 0.55) * 10;
        const ra = 0.025 + 0.02 * Math.sin(t * 0.75 + ri);
        const rg = ctx.createLinearGradient(rx - rw, ry, rx + rw, ry);
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(0.5, `rgba(220, 200, 130, ${ra})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rw, 2.5 + Math.sin(t + ri) * 1.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ── Sparkle glints (twinkling — the photographic texture the reference has) ──
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      glints.forEach(g => {
        const twinkle = Math.max(0, Math.sin(t * g.speed * 8 + g.phase));
        const a = g.baseAlpha * twinkle * twinkle;
        if (a < 0.02) return;
        const gg = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.r * 4);
        gg.addColorStop(0, `rgba(255, 250, 235, ${a})`);
        gg.addColorStop(0.4, `rgba(255, 230, 180, ${a * 0.4})`);
        gg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r * 4, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

      // ── Bubbles ──
      ctx.save();
      bubbles.forEach(b => {
        b.y += b.vy;
        b.wobble += 0.018;
        b.x += Math.sin(b.wobble) * 0.28;
        if (b.y < -20) { b.y = h + 20; b.x = Math.random() * w; }
        const bg2 = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, 0, b.x, b.y, b.r * 2);
        bg2.addColorStop(0, `rgba(210, 245, 255, ${b.alpha})`);
        bg2.addColorStop(0.5, `rgba(140, 210, 255, ${b.alpha * 0.4})`);
        bg2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bg2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(200, 240, 255, ${b.alpha * 0.55})`;
        ctx.lineWidth = 0.4;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.restore();

      // ── Floating particles ──
      ctx.save();
      particles.forEach(p => {
        p.y += p.vy;
        p.x += p.vx + Math.sin(t * 0.35 + p.y * 0.008) * 0.06;
        const dx = p.x - mouseRef.current.x;
        const dy = p.y - mouseRef.current.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < 100) { const f = (1 - d / 100) * 0.4; p.x += (dx / d) * f; p.y += (dy / d) * f; }
        if (p.y < -8) { p.y = h + 8; p.x = Math.random() * w; }
        const pg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.8);
        pg.addColorStop(0, `rgba(200, 235, 255, ${p.alpha})`);
        pg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 2.8, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

      // ── Click ripples ──
      clickRipples.current.forEach((rip, i) => {
        rip.r += 2.8;
        rip.alpha *= 0.965;
        if (rip.alpha < 0.01) { clickRipples.current.splice(i, 1); return; }
        ctx.strokeStyle = `rgba(130, 210, 255, ${rip.alpha})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(rip.x, rip.y, rip.r, rip.r * 0.38, 0, 0, Math.PI * 2);
        ctx.stroke();
      });

      // ── Cursor water glow ──
      const mx = mouseRef.current.x, my = mouseRef.current.y;
      if (mx > 0 && my > 0) {
        const mg = ctx.createRadialGradient(mx, my, 0, mx, my, 70);
        mg.addColorStop(0, 'rgba(103,232,249,0.05)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mx, my, 70, 0, Math.PI * 2);
        ctx.fill();
      }

      // ── Bottom depth haze (subtle) ──
      const hg = ctx.createLinearGradient(0, h * 0.7, 0, h);
      hg.addColorStop(0, 'rgba(6,20,38,0)');
      hg.addColorStop(1, 'rgba(4,14,28,0.22)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, w, h);

      // ── Vignette (light touch, keeps edges readable without darkening the scene) ──
      const vg = ctx.createRadialGradient(w * 0.5, h * 0.42, h * 0.4, w * 0.5, h * 0.5, h * 1.05);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,8,20,0.22)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      animId = requestAnimationFrame(draw);
    };
    draw();

    const onMove = (e: MouseEvent) => { mouseRef.current.x = e.clientX; mouseRef.current.y = e.clientY; };
    const onClick = (e: MouseEvent) => { clickRipples.current.push({ x: e.clientX, y: e.clientY, r: 4, alpha: 0.45 }); };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('click', onClick);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('click', onClick);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0"
      style={{ zIndex: 0, filter: 'brightness(1.14) contrast(1.08) saturate(1.2)' }}
    />
  );
}
