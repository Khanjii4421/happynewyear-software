import { useEffect, useRef } from 'react';

interface CelebrationCanvasProps {
  enabled: boolean;
  burstTrigger?: number;
  fireworks?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  swayPhase: number;
  swaySpeed: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  type: 'petal' | 'dust' | 'spark';
  rotation: number;
  vr: number;
  gravity: number;
}

interface FireworkRay {
  x: number;
  y: number;
  angle: number;
  speed: number;
  length: number;
  alpha: number;
  decay: number;
  color: string;
  dist: number;
}

export function CelebrationCanvas({
  enabled,
  burstTrigger = 0,
  fireworks = true,
}: CelebrationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const raysRef = useRef<FireworkRay[]>([]);

  useEffect(() => {
    if (!enabled) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const isMobile = window.innerWidth < 640;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const petalColors = ['#B5485D', '#C95A6E', '#D97B8C', '#8F3044'];
    const goldColors = ['#F3DEAA', '#C6A66B', '#E8CE94', '#FFF5D9'];

    // Seed floating gold dust
    const dustCount = isMobile ? 22 : 38;
    for (let i = 0; i < dustCount; i++) {
      particlesRef.current.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -Math.random() * 0.28 - 0.08,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: Math.random() * 0.02 + 0.01,
        size: Math.random() * 1.9 + 0.7,
        alpha: Math.random() * 0.55 + 0.25,
        decay: 0,
        color: goldColors[i % goldColors.length],
        type: 'dust',
        rotation: 0,
        vr: 0,
        gravity: 0,
      });
    }

    // Seed falling rose petals
    const petalCount = isMobile ? 10 : 18;
    for (let i = 0; i < petalCount; i++) {
      particlesRef.current.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.45,
        vy: Math.random() * 0.65 + 0.35,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: Math.random() * 0.024 + 0.012,
        size: Math.random() * 5 + 4.5,
        alpha: Math.random() * 0.45 + 0.45,
        decay: 0,
        color: petalColors[i % petalColors.length],
        type: 'petal',
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.03,
        gravity: 0,
      });
    }

    // Periodic ambient golden fireworks in upper corners
    const spawnAmbientFirework = (x: number, y: number, count = 26) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = Math.random() * 2.2 + 0.9;
        raysRef.current.push({
          x,
          y,
          angle,
          speed,
          length: Math.random() * 22 + 12,
          alpha: 0.9,
          decay: 0.008 + Math.random() * 0.006,
          color: goldColors[i % goldColors.length],
          dist: 4,
        });
      }
    };

    let lastFw = 0;
    if (fireworks) {
      spawnAmbientFirework(canvas.width * 0.14, canvas.height * 0.14, 24);
      spawnAmbientFirework(canvas.width * 0.86, canvas.height * 0.12, 24);
    }

    const render = (time: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (fireworks && time - lastFw > 3400) {
        lastFw = time;
        const leftSide = Math.random() > 0.5;
        const fx = leftSide
          ? canvas.width * (0.08 + Math.random() * 0.18)
          : canvas.width * (0.74 + Math.random() * 0.18);
        const fy = canvas.height * (0.08 + Math.random() * 0.18);
        spawnAmbientFirework(fx, fy, isMobile ? 18 : 28);
      }

      // Render firework rays
      raysRef.current = raysRef.current.filter((r) => {
        r.dist += r.speed;
        r.speed *= 0.985;
        r.alpha -= r.decay;
        if (r.alpha <= 0) return false;

        const sx = r.x + Math.cos(r.angle) * Math.max(0, r.dist - r.length);
        const sy = r.y + Math.sin(r.angle) * Math.max(0, r.dist - r.length);
        const ex = r.x + Math.cos(r.angle) * r.dist;
        const ey = r.y + Math.sin(r.angle) * r.dist;

        const grad = ctx.createLinearGradient(sx, sy, ex, ey);
        grad.addColorStop(0, 'rgba(198,166,107,0)');
        grad.addColorStop(1, r.color);

        ctx.save();
        ctx.globalAlpha = Math.max(0, r.alpha);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.fillStyle = '#FFF5D9';
        ctx.beginPath();
        ctx.arc(ex, ey, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      // Render dust, petals, burst sparks
      particlesRef.current = particlesRef.current.filter((p) => {
        p.swayPhase += p.swaySpeed;
        p.x += p.vx + (p.type === 'spark' ? 0 : Math.sin(p.swayPhase) * 0.35);
        p.y += p.vy;
        p.vy += p.gravity;
        p.rotation += p.vr;

        if (p.type === 'spark') {
          p.alpha -= p.decay;
        } else if (p.type === 'dust') {
          if (p.y < -15) {
            p.y = canvas.height + 15;
            p.x = Math.random() * canvas.width;
          }
          if (p.x > canvas.width + 15) p.x = -10;
          if (p.x < -15) p.x = canvas.width + 10;
        } else {
          if (p.y > canvas.height + 24) {
            p.y = -20;
            p.x = Math.random() * canvas.width;
          }
          if (p.x > canvas.width + 24) p.x = -16;
          if (p.x < -24) p.x = canvas.width + 16;
        }

        if (p.alpha <= 0) return false;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        if (p.type === 'petal') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.bezierCurveTo(p.size * 0.9, -p.size * 0.4, p.size * 0.7, p.size * 0.9, 0, p.size);
          ctx.bezierCurveTo(-p.size * 0.7, p.size * 0.7, -p.size * 0.8, -p.size * 0.5, 0, -p.size);
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
        return true;
      });

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      particlesRef.current = [];
      raysRef.current = [];
    };
  }, [enabled, fireworks]);

  // Extra golden celebration burst on message submission / transition
  useEffect(() => {
    if (!enabled || burstTrigger === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const cx = canvas.width / 2;
    const cy = canvas.height * 0.36;
    const goldColors = ['#F3DEAA', '#C6A66B', '#E8CE94', '#FFF5D9', '#C95A6E'];

    for (let i = 0; i < 48; i++) {
      const angle = (Math.PI * 2 * i) / 48 + (Math.random() - 0.5) * 0.2;
      const speed = Math.random() * 4.5 + 1.5;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        swayPhase: 0,
        swaySpeed: 0.02,
        size: i % 6 === 0 ? 5.5 : Math.random() * 2.5 + 1.2,
        alpha: 0.95,
        decay: 0.014 + Math.random() * 0.008,
        color: goldColors[i % goldColors.length],
        type: i % 6 === 0 ? 'petal' : 'spark',
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.08,
        gravity: 0.04,
      });
    }

    for (let i = 0; i < 32; i++) {
      const angle = (Math.PI * 2 * i) / 32;
      raysRef.current.push({
        x: cx,
        y: cy,
        angle,
        speed: Math.random() * 2.8 + 1.4,
        length: 26,
        alpha: 0.95,
        decay: 0.012,
        color: '#F3DEAA',
        dist: 8,
      });
    }
  }, [burstTrigger, enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-10 h-full w-full"
      aria-hidden="true"
    />
  );
}
