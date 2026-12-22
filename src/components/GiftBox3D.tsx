import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Sparkles } from 'lucide-react';

interface GiftBox3DProps {
  pickupCode: string;
  animationsEnabled: boolean;
  alreadyRevealed?: boolean;
  onRevealComplete: () => void;
}

/**
 * Interactive luxury black & champagne-gold 3D gift box.
 * Clicking opens the lid and launches + 3D-flips a golden code card (e.g. "BY-002").
 * NEVER reveals or references any assigned gift name, description, price, or image.
 */
export function GiftBox3D({
  pickupCode,
  animationsEnabled,
  alreadyRevealed = false,
  onRevealComplete,
}: GiftBox3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const lidRef = useRef<HTMLDivElement | null>(null);
  const ribbonVRef = useRef<HTMLDivElement | null>(null);
  const ribbonHRef = useRef<HTMLDivElement | null>(null);
  const bowRef = useRef<HTMLDivElement | null>(null);
  const raysRef = useRef<HTMLDivElement | null>(null);
  const flipCardRef = useRef<HTMLDivElement | null>(null);

  const [isOpening, setIsOpening] = useState(false);
  const [revealed, setRevealed] = useState(alreadyRevealed);

  useEffect(() => {
    if (revealed) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animationsEnabled || prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        boxRef.current,
        { opacity: 0, y: 28, scale: 0.9 },
        { opacity: 1, y: 0, scale: 1, duration: 0.9, ease: 'power3.out' }
      );
      gsap.to(boxRef.current, {
        y: -10,
        duration: 2.3,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to(bowRef.current, {
        scale: 1.05,
        rotation: 1.6,
        duration: 1.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to(raysRef.current, {
        opacity: 0.72,
        scale: 1.1,
        duration: 2.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, containerRef);

    return () => ctx.revert();
  }, [animationsEnabled, revealed]);

  useEffect(() => {
    if (!revealed || !flipCardRef.current) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animationsEnabled || prefersReduced) {
      gsap.set(flipCardRef.current, { rotateY: 0, scale: 1, y: 0, opacity: 1 });
      return;
    }

    const tl = gsap.timeline();
    tl.fromTo(
      flipCardRef.current,
      { y: 90, scale: 0.35, opacity: 0, rotateY: 180 },
      {
        y: -14,
        scale: 1.05,
        opacity: 1,
        rotateY: 0,
        duration: 1.05,
        ease: 'back.out(1.45)',
      }
    ).to(flipCardRef.current, {
      y: 0,
      scale: 1,
      duration: 0.35,
      ease: 'power2.out',
    });
  }, [revealed, animationsEnabled]);

  const handleOpenBox = () => {
    if (isOpening || revealed) return;
    setIsOpening(true);

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animationsEnabled || prefersReduced) {
      setRevealed(true);
      onRevealComplete();
      return;
    }

    gsap.killTweensOf(boxRef.current);
    gsap.killTweensOf(bowRef.current);

    const tl = gsap.timeline({
      onComplete: () => {
        setRevealed(true);
        onRevealComplete();
      },
    });

    tl.to(boxRef.current, {
      rotation: -4,
      duration: 0.07,
      repeat: 5,
      yoyo: true,
      ease: 'power1.inOut',
    })
      .to(boxRef.current, { rotation: 0, duration: 0.06 })
      .to([ribbonVRef.current, ribbonHRef.current], {
        scaleX: 1.35,
        opacity: 0,
        duration: 0.38,
        ease: 'power2.out',
      })
      .to(
        bowRef.current,
        {
          y: -70,
          scale: 0.55,
          opacity: 0,
          duration: 0.4,
          ease: 'back.in(1.4)',
        },
        '<'
      )
      .to(lidRef.current, {
        y: -105,
        x: 24,
        rotationX: 40,
        rotationZ: 18,
        opacity: 0,
        duration: 0.62,
        ease: 'power3.out',
      })
      .to(
        boxRef.current,
        {
          scale: 0.85,
          opacity: 0,
          duration: 0.32,
          ease: 'power2.in',
        },
        '-=0.2'
      );
  };

  return (
    <div ref={containerRef} className="relative flex flex-col items-center justify-center py-6">
      {/* Radiant champagne-gold halo backlight */}
      <div
        ref={raysRef}
        className="pointer-events-none absolute h-64 w-64 sm:h-80 sm:w-80 rounded-full bg-[radial-gradient(circle,rgba(232,206,148,0.45)_0%,rgba(198,166,107,0.18)_42%,transparent_72%)] blur-xl opacity-45"
        aria-hidden="true"
      />

      {!revealed ? (
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={handleOpenBox}
            disabled={isOpening}
            aria-label="Tap the gift box to reveal your secret pickup code"
            className="perspective-1000 group relative cursor-pointer focus:outline-none"
          >
            <div
              ref={boxRef}
              className="preserve-3d relative flex h-48 w-48 sm:h-56 sm:w-56 items-center justify-center"
            >
              {/* Ground shadow */}
              <div className="absolute -bottom-5 h-6 w-40 rounded-full bg-black/65 blur-lg transition-transform duration-300 group-hover:scale-110" />

              {/* Box Body */}
              <div className="relative h-36 w-40 sm:h-44 sm:w-48 rounded-2xl bg-gradient-to-br from-[#232830] via-[#12161D] to-[#080B0F] shadow-[0_28px_50px_-10px_rgba(0,0,0,0.85)] border border-[#C6A66B]/35 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_24%_22%,rgba(232,206,148,0.28)_0,transparent_18%),radial-gradient(circle_at_76%_72%,rgba(198,166,107,0.2)_0,transparent_22%)]" />
                <div
                  ref={ribbonVRef}
                  className="absolute inset-y-0 left-1/2 w-7 sm:w-8 -translate-x-1/2 bg-gradient-to-r from-[#9D7B3E] via-[#F2DCA6] to-[#A68446] shadow-[0_0_18px_rgba(198,166,107,0.35)]"
                />
                <div
                  ref={ribbonHRef}
                  className="absolute inset-x-0 top-1/2 h-6 sm:h-7 -translate-y-1/2 bg-gradient-to-b from-[#9D7B3E] via-[#F2DCA6] to-[#A68446] shadow-[0_0_14px_rgba(198,166,107,0.28)]"
                />
                <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#F3DEAA]/55 to-transparent" />
              </div>

              {/* Box Lid */}
              <div
                ref={lidRef}
                className="absolute top-3 sm:top-4 h-11 w-44 sm:w-52 rounded-xl bg-gradient-to-br from-[#2B323C] via-[#171C24] to-[#0A0E13] shadow-[0_12px_26px_rgba(0,0,0,0.65)] border border-[#E8CE94]/45 overflow-hidden"
              >
                <div className="absolute inset-y-0 left-1/2 w-7 sm:w-8 -translate-x-1/2 bg-gradient-to-r from-[#9D7B3E] via-[#F2DCA6] to-[#A68446]" />
              </div>

              {/* Luxury Bow */}
              <div
                ref={bowRef}
                className="absolute -top-4 left-1/2 -translate-x-1/2 flex items-end justify-center"
              >
                <div className="h-9 w-12 -rotate-[18deg] rounded-[50%_50%_50%_18%] border-[5px] border-[#F0D89F] bg-gradient-to-br from-[#C6A66B]/65 to-[#8C6B32]/50 shadow-[0_6px_16px_rgba(0,0,0,0.5)]" />
                <div className="z-10 -mx-3 mb-1 h-5 w-5 rounded-full bg-gradient-to-br from-[#FFF2CA] via-[#D9B979] to-[#9B7A3E] shadow-[0_2px_10px_rgba(232,206,148,0.65)]" />
                <div className="h-9 w-12 rotate-[18deg] rounded-[50%_50%_18%_50%] border-[5px] border-[#F0D89F] bg-gradient-to-bl from-[#C6A66B]/65 to-[#8C6B32]/50 shadow-[0_6px_16px_rgba(0,0,0,0.5)]" />
              </div>
            </div>
          </button>

          <p className="mt-7 text-xs sm:text-sm font-semibold uppercase tracking-[0.22em] text-[#E8CE94] animate-pulse">
            {isOpening ? 'Opening your surprise...' : 'Tap the box to reveal your code'}
          </p>
        </div>
      ) : (
        <div className="perspective-1000 w-full max-w-sm">
          <div
            ref={flipCardRef}
            className="preserve-3d midnight-glass relative rounded-[2rem] p-7 sm:p-8 text-center border-2 border-[#C6A66B]/70 shadow-[0_26px_70px_-14px_rgba(198,166,107,0.42)]"
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#F3DEAA] via-[#C6A66B] to-[#9E7E43] text-[#111820] shadow-lg">
              <Sparkles className="h-6 w-6" />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#E8CE94]">
              Your Secret Gift Code
            </p>
            <div className="mt-4 rounded-2xl border border-[#C6A66B]/55 bg-[#0B1016]/80 px-6 py-5 shadow-inner">
              <p className="font-heading text-4xl sm:text-5xl font-bold tracking-[0.14em] gold-text select-all">
                {pickupCode}
              </p>
            </div>
            <p className="mt-4 text-xs sm:text-sm text-[#F7F5F0]/80 leading-relaxed">
              Show this code when collecting your New Year hamper!
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
