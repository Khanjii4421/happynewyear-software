import { useEffect, useRef } from 'react';

interface CelebrationCanvasProps {
  enabled: boolean;
  burstTrigger?: number;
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
  type: 'flower' | 'petal' | 'spark';
  rotation: number;
  vr: number;
  tilt: number;
  vtilt: number;
}

function drawFlower(ctx: CanvasRenderingContext2D, size: number, color: string) {
  ctx.fillStyle = color;
  const petals = 5;
  for (let i = 0; i < petals; i++) {
    ctx.save();
    ctx.rotate((Math.PI * 2 * i) / petals);
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.65, size * 0.36, size * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Golden flower center
  ctx.fillStyle = '#C6A66B';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.24, 0, Math.PI * 2);
  ctx.fill();
}

export function CelebrationCanvas({ enabled, burstTrigger = 0 }: CelebrationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);

  useEffect(() => {
    if (!enabled) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const flowerColors = ['#E9E2D5', '#DFC389', '#F5EFE6', '#C6A66B'];

    // Seed falling 5-petal flowers and swaying petals
    for (let i = 0; i < 36; i++) {
      const isFlower = i % 2 === 0;
      particlesRef.current.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: Math.random() * 0.7 + 0.35,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: Math.random() * 0.02 + 0.01,
        size: isFlower ? Math.random() * 6 + 7 : Math.random() * 4 + 4,
        alpha: Math.random() * 0.45 + 0.35,
        decay: 0,
        color: flowerColors[i % flowerColors.length],
        type: isFlower ? 'flower' : 'petal',
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.025,
        tilt: Math.random() * Math.PI,
        vtilt: Math.random() * 0.03 + 0.01,
      });
    }

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      particlesRef.current = particlesRef.current.filter((p) => {
        p.swayPhase += p.swaySpeed;
        p.x += p.vx + Math.sin(p.swayPhase) * 0.45;
        p.y += p.vy;
        p.rotation += p.vr;
        p.tilt += p.vtilt;

        if (p.type === 'spark') {
          p.vy += 0.045;
          p.alpha -= p.decay;
        } else {
          if (p.y > canvas.height + 30) {
            p.y = -25;
            p.x = Math.random() * canvas.width;
          }
          if (p.x > canvas.width + 30) p.x = -20;
          if (p.x < -30) p.x = canvas.width + 20;
        }

        if (p.alpha <= 0) return false;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        if (p.type === 'flower') {
          ctx.scale(1, 0.75 + Math.sin(p.tilt) * 0.25);
          drawFlower(ctx, p.size, p.color);
        } else if (p.type === 'petal') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 1.5, p.size * 0.7, 0, 0, Math.PI * 2);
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
    };
  }, [enabled]);

  // Golden firework + flower burst on gift reveal / claim
  useEffect(() => {
    if (!enabled || burstTrigger === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const cx = canvas.width / 2;
    const cy = canvas.height * 0.42;
    const burstColors = ['#C6A66B', '#E9E2D5', '#DFC389', '#F7F5F0'];

    for (let i = 0; i < 55; i++) {
      const angle = (Math.PI * 2 * i) / 55 + (Math.random() - 0.5) * 0.25;
      const speed = Math.random() * 5 + 1.8;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.4,
        swayPhase: 0,
        swaySpeed: 0.02,
        size: i % 5 === 0 ? 7 : Math.random() * 3 + 1.8,
        alpha: 0.95,
        decay: 0.012 + Math.random() * 0.008,
        color: burstColors[i % burstColors.length],
        type: i % 5 === 0 ? 'flower' : 'spark',
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.1,
        tilt: 0,
        vtilt: 0.04,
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
