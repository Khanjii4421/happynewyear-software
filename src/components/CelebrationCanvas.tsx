import { useEffect, useRef } from 'react';
import { playFireworkSound } from '../lib/fireworkAudio';

interface CelebrationCanvasProps {
  enabled: boolean;
  burstTrigger?: number;
  fireworks?: boolean;
  soundEnabled?: boolean;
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
  width: number;
}

interface Flash {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  color: string;
}

export function CelebrationCanvas({
  enabled,
  burstTrigger = 0,
  fireworks = true,
  soundEnabled = false,
}: CelebrationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const raysRef = useRef<FireworkRay[]>([]);
  const flashesRef = useRef<Flash[]>([]);
  const soundRef = useRef(soundEnabled);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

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
    const goldPalettes = [
      ['#F3DEAA', '#C6A66B', '#FFF5D9', '#E8CE94'],
      ['#FFD580', '#E8CE94', '#FFFFFF', '#D9A85B'],
      ['#F7D9D0', '#E8CE94', '#FFF5D9', '#C6A66B'],
    ];

    const dustCount = isMobile ? 24 : 44;
    for (let i = 0; i < dustCount; i++) {
      particlesRef.current.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -Math.random() * 0.3 - 0.08,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: Math.random() * 0.02 + 0.01,
        size: Math.random() * 2 + 0.7,
        alpha: Math.random() * 0.55 + 0.25,
        decay: 0,
        color: goldPalettes[0][i % goldPalettes[0].length],
        type: 'dust',
        rotation: 0,
        vr: 0,
        gravity: 0,
      });
    }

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

    const spawnFirework = (x: number, y: number, big = false, withSound = false) => {
      const palette = goldPalettes[Math.floor(Math.random() * goldPalettes.length)];
      const outerCount = big ? (isMobile ? 28 : 42) : isMobile ? 20 : 30;
      const innerCount = big ? 18 : 12;

      flashesRef.current.push({
        x,
        y,
        radius: big ? 68 : 42,
        alpha: 0.75,
        color: palette[2],
      });

      // Outer chrysanthemum burst
      for (let i = 0; i < outerCount; i++) {
        const angle = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.12;
        const speed = (big ? 3.3 : 2.3) + Math.random() * (big ? 2.2 : 1.5);
        raysRef.current.push({
          x,
          y,
          angle,
          speed,
          length: (big ? 32 : 20) + Math.random() * 14,
          alpha: 0.95,
          decay: 0.0085 + Math.random() * 0.006,
          color: palette[i % palette.length],
          dist: 5,
          width: big ? 2.2 : 1.6,
        });
      }

      // Inner glittering crown ring
      for (let i = 0; i < innerCount; i++) {
        const angle = (Math.PI * 2 * i) / innerCount + Math.random() * 0.2;
        const speed = 1.2 + Math.random() * 1.1;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          swayPhase: 0,
          swaySpeed: 0,
          size: Math.random() * 2.2 + 1.2,
          alpha: 1,
          decay: 0.015 + Math.random() * 0.008,
          color: palette[(i + 1) % palette.length],
          type: 'spark',
          rotation: 0,
          vr: 0,
          gravity: 0.028,
        });
      }

      if (withSound && soundRef.current) {
        playFireworkSound(big ? 'grand' : 'soft');
      }
    };

    let lastFw = 0;
    if (fireworks) {
      spawnFirework(canvas.width * 0.16, canvas.height * 0.15, true, false);
      spawnFirework(canvas.width * 0.84, canvas.height * 0.14, true, false);
      setTimeout(() => {
        if (canvasRef.current) {
          spawnFirework(canvas.width * 0.5, canvas.height * 0.11, false, false);
        }
      }, 600);
    }

    const render = (time: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (fireworks && time - lastFw > (isMobile ? 1900 : 1450)) {
        lastFw = time;
        const fx = canvas.width * (0.1 + Math.random() * 0.8);
        const fy = canvas.height * (0.08 + Math.random() * 0.24);
        spawnFirework(fx, fy, Math.random() > 0.45, true);
        if (!isMobile && Math.random() > 0.55) {
          const fx2 = canvas.width * (0.1 + Math.random() * 0.8);
          const fy2 = canvas.height * (0.09 + Math.random() * 0.22);
          setTimeout(() => {
            if (canvasRef.current) spawnFirework(fx2, fy2, false, false);
          }, 260);
        }
      }

      // Glow flashes
      flashesRef.current = flashesRef.current.filter((f) => {
        f.alpha -= 0.04;
        f.radius += 1.6;
        if (f.alpha <= 0) return false;
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
        grad.addColorStop(0, f.color);
        grad.addColorStop(1, 'rgba(198,166,107,0)');
        ctx.save();
        ctx.globalAlpha = Math.max(0, f.alpha * 0.45);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      // Firework rays
      raysRef.current = raysRef.current.filter((r) => {
        r.dist += r.speed;
        r.speed *= 0.982;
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
        ctx.lineWidth = r.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.fillStyle = '#FFF9E6';
        ctx.beginPath();
        ctx.arc(ex, ey, r.width * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      // Dust, petals, sparks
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
      flashesRef.current = [];
    };
  }, [enabled, fireworks]);

  // Grand multi-burst celebration salvo on button clicks / gift box open / submit
  useEffect(() => {
    if (!enabled || burstTrigger === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const palette = ['#F3DEAA', '#C6A66B', '#E8CE94', '#FFF5D9', '#C95A6E'];
    const origins = [
      [canvas.width * 0.5, canvas.height * 0.36],
      [canvas.width * 0.2, canvas.height * 0.22],
      [canvas.width * 0.8, canvas.height * 0.22],
    ];

    origins.forEach(([ox, oy], idx) => {
      setTimeout(() => {
        flashesRef.current.push({ x: ox, y: oy, radius: 75, alpha: 0.85, color: '#FFF5D9' });
        for (let i = 0; i < 36; i++) {
          const angle = (Math.PI * 2 * i) / 36 + (Math.random() - 0.5) * 0.16;
          raysRef.current.push({
            x: ox,
            y: oy,
            angle,
            speed: 2.2 + Math.random() * 2.5,
            length: 28 + Math.random() * 14,
            alpha: 1,
            decay: 0.011,
            color: palette[i % palette.length],
            dist: 6,
            width: 2.2,
          });
        }
        for (let i = 0; i < 24; i++) {
          const angle = (Math.PI * 2 * i) / 24;
          const speed = Math.random() * 4.2 + 1.5;
          particlesRef.current.push({
            x: ox,
            y: oy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 1.1,
            swayPhase: 0,
            swaySpeed: 0.02,
            size: i % 5 === 0 ? 5.5 : Math.random() * 2.4 + 1.2,
            alpha: 1,
            decay: 0.013 + Math.random() * 0.008,
            color: palette[i % palette.length],
            type: i % 5 === 0 ? 'petal' : 'spark',
            rotation: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.08,
            gravity: 0.035,
          });
        }
      }, idx * 200);
    });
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
