import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface ScratchCardProps {
  pickupCode: string;
  revealTitle?: string;
  revealSubtitle?: string;
  alreadyRevealed?: boolean;
  onRevealComplete: () => void;
}

const REVEAL_THRESHOLD = 0.45;

export function ScratchCard({
  pickupCode,
  revealTitle = 'Your Golden Surprise',
  revealSubtitle = 'Present this code at the celebration desk to receive your hamper.',
  alreadyRevealed = false,
  onRevealComplete,
}: ScratchCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const revealedRef = useRef(alreadyRevealed);

  const [revealed, setRevealed] = useState(alreadyRevealed);
  const [scratchPercent, setScratchPercent] = useState(alreadyRevealed ? 100 : 0);

  const finishReveal = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    setRevealed(true);
    setScratchPercent(100);
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([30, 40, 50]);
    }
    onRevealComplete();
  }, [onRevealComplete]);

  const drawFoilLayer = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || revealedRef.current) return;

    const rect = container.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width));
    const h = Math.max(180, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Rich metallic gold foil gradient
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#D4B26A');
    grad.addColorStop(0.28, '#F6E6BD');
    grad.addColorStop(0.55, '#C6A15B');
    grad.addColorStop(0.8, '#EAD094');
    grad.addColorStop(1, '#A9823C');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle diagonal brushed-foil sheen
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.16)';
    ctx.lineWidth = 1.5;
    for (let x = -h; x < w + h; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h * 0.65, h);
      ctx.stroke();
    }

    // Subtle golden speckles
    for (let i = 0; i < 65; i++) {
      const sx = ((i * 73) % 97) / 97 * w;
      const sy = ((i * 41) % 89) / 89 * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(130,96,38,0.22)';
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3) + 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Inner hairline frame
    ctx.strokeStyle = 'rgba(120, 88, 32, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // Prompt text on foil
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2B200D';
    ctx.font = "700 15px 'Poppins', sans-serif";
    ctx.fillText('SCRATCH HERE TO REVEAL', w / 2, h / 2 - 10);

    ctx.fillStyle = 'rgba(43, 32, 13, 0.72)';
    ctx.font = "500 12px 'Calibri', 'Segoe UI', sans-serif";
    ctx.fillText('Rub with your finger or mouse', w / 2, h / 2 + 16);
  }, []);

  useEffect(() => {
    if (alreadyRevealed) return;
    drawFoilLayer();
    const onResize = () => {
      if (!revealedRef.current) drawFoilLayer();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [alreadyRevealed, drawFoilLayer]);

  const computeScratchedRatio = () => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;

    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    let cleared = 0;
    let sampled = 0;
    // Sample every 8th pixel for fast, smooth mobile performance
    for (let i = 3; i < data.length; i += 32) {
      sampled++;
      if (data[i] < 64) cleared++;
    }
    return sampled > 0 ? cleared / sampled : 0;
  };

  const getLocalPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const scratchAt = (x: number, y: number, prev: { x: number; y: number } | null) => {
    const canvas = canvasRef.current;
    if (!canvas || revealedRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const brushRadius = 26;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushRadius * 2;

    if (prev) {
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(x, y, brushRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (revealedRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getLocalPoint(e.clientX, e.clientY);
    lastPointRef.current = pt;
    scratchAt(pt.x, pt.y, null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || revealedRef.current) return;
    const pt = getLocalPoint(e.clientX, e.clientY);
    scratchAt(pt.x, pt.y, lastPointRef.current);
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || revealedRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;

    const ratio = computeScratchedRatio();
    const pct = Math.min(100, Math.round((ratio / REVEAL_THRESHOLD) * 100));
    setScratchPercent(pct);

    if (ratio >= REVEAL_THRESHOLD) {
      finishReveal();
    }
  };

  return (
    <div className="w-full max-w-sm mx-auto">
      <div
        ref={containerRef}
        className="midnight-glass relative h-52 sm:h-56 w-full overflow-hidden rounded-3xl select-none"
      >
        {/* Revealed Content Underneath */}
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 py-5 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E8CE94]/35 bg-[#C6A66B]/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E8CE94]">
            <Sparkles className="h-3 w-3" />
            <span>{revealTitle}</span>
          </div>

          <p className="mt-3 font-heading text-4xl sm:text-5xl font-bold tracking-[0.14em] gold-shine-text select-all">
            {pickupCode}
          </p>

          <p className="mt-2.5 max-w-xs text-xs text-[#F7F5F0]/80 leading-relaxed">
            {revealSubtitle}
          </p>
        </div>

        {/* Scratchable Gold Foil Canvas */}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ touchAction: 'none' }}
          className={`absolute inset-0 h-full w-full cursor-crosshair transition-opacity duration-500 ${
            revealed ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        />
      </div>

      {/* Progress & Accessibility Fallback */}
      {!revealed && (
        <div className="mt-3 flex items-center justify-between gap-3 px-1">
          <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#C6A66B] to-[#FFF5D9] transition-all duration-200"
              style={{ width: `${scratchPercent}%` }}
            />
          </div>
          <button
            type="button"
            onClick={finishReveal}
            className="text-[11px] font-medium text-[#E8CE94]/80 hover:text-[#F3DEAA] underline underline-offset-2 cursor-pointer"
          >
            Tap to reveal
          </button>
        </div>
      )}
    </div>
  );
}
