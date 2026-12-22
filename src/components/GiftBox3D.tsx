import { useEffect, useRef } from 'react';
import gsap from 'gsap';

interface GiftBox3DProps {
  animationsEnabled: boolean;
}

/**
 * Strictly decorative matte-black & champagne-gold 3D celebration gift box.
 * Does NOT open, reveal, or reference any employee gift data.
 */
export function GiftBox3D({ animationsEnabled }: GiftBox3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const bowRef = useRef<HTMLDivElement | null>(null);
  const raysRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animationsEnabled || prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        boxRef.current,
        { opacity: 0, y: 28, scale: 0.9 },
        { opacity: 1, y: 0, scale: 1, duration: 1, ease: 'power3.out' }
      );

      gsap.to(boxRef.current, {
        y: -11,
        duration: 2.6,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      gsap.to(bowRef.current, {
        scale: 1.05,
        rotation: 1.5,
        duration: 2,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      gsap.to(raysRef.current, {
        opacity: 0.65,
        scale: 1.08,
        duration: 2.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, containerRef);

    return () => ctx.revert();
  }, [animationsEnabled]);

  return (
    <div ref={containerRef} className="relative flex flex-col items-center justify-center py-6 select-none">
      {/* Radiant champagne-gold halo backlight */}
      <div
        ref={raysRef}
        className="pointer-events-none absolute h-64 w-64 sm:h-80 sm:w-80 rounded-full bg-[radial-gradient(circle,rgba(232,206,148,0.42)_0%,rgba(198,166,107,0.16)_42%,transparent_72%)] blur-xl opacity-45"
        aria-hidden="true"
      />

      {/* Luxury 3D matte-black & champagne-gold gift box */}
      <div className="perspective-1000 relative" aria-hidden="true">
        <div
          ref={boxRef}
          className="preserve-3d relative flex h-48 w-48 sm:h-56 sm:w-56 items-center justify-center"
        >
          {/* Ground shadow */}
          <div className="absolute -bottom-5 h-6 w-40 rounded-full bg-black/65 blur-lg" />

          {/* Box Body */}
          <div className="relative h-36 w-40 sm:h-44 sm:w-48 rounded-2xl bg-gradient-to-br from-[#232830] via-[#12161D] to-[#080B0F] shadow-[0_28px_50px_-10px_rgba(0,0,0,0.85)] border border-[#C6A66B]/35 overflow-hidden">
            {/* Subtle gold dust speckle texture */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_24%_22%,rgba(232,206,148,0.28)_0,transparent_18%),radial-gradient(circle_at_76%_72%,rgba(198,166,107,0.2)_0,transparent_22%),radial-gradient(circle_at_30%_75%,rgba(232,206,148,0.16)_0,transparent_12%)]" />
            {/* Vertical Satin Gold Ribbon */}
            <div className="absolute inset-y-0 left-1/2 w-7 sm:w-8 -translate-x-1/2 bg-gradient-to-r from-[#9D7B3E] via-[#F2DCA6] to-[#A68446] shadow-[0_0_18px_rgba(198,166,107,0.35)]" />
            {/* Horizontal Satin Gold Ribbon */}
            <div className="absolute inset-x-0 top-1/2 h-6 sm:h-7 -translate-y-1/2 bg-gradient-to-b from-[#9D7B3E] via-[#F2DCA6] to-[#A68446] shadow-[0_0_14px_rgba(198,166,107,0.28)]" />
            {/* Subtle edge specular highlight */}
            <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#F3DEAA]/55 to-transparent" />
          </div>

          {/* Box Lid */}
          <div className="absolute top-3 sm:top-4 h-11 w-44 sm:w-52 rounded-xl bg-gradient-to-br from-[#2B323C] via-[#171C24] to-[#0A0E13] shadow-[0_12px_26px_rgba(0,0,0,0.65)] border border-[#E8CE94]/45 overflow-hidden">
            <div className="absolute inset-y-0 left-1/2 w-7 sm:w-8 -translate-x-1/2 bg-gradient-to-r from-[#9D7B3E] via-[#F2DCA6] to-[#A68446]" />
            <div className="absolute inset-x-0 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-[#E8CE94]/40 to-transparent" />
          </div>

          {/* Sculpted Satin Champagne Bow */}
          <div
            ref={bowRef}
            className="absolute -top-4 left-1/2 -translate-x-1/2 flex items-end justify-center"
          >
            <div className="h-9 w-12 -rotate-[18deg] rounded-[50%_50%_50%_18%] border-[5px] border-[#F0D89F] bg-gradient-to-br from-[#C6A66B]/65 to-[#8C6B32]/50 shadow-[0_6px_16px_rgba(0,0,0,0.5)]" />
            <div className="z-10 -mx-3 mb-1 h-5 w-5 rounded-full bg-gradient-to-br from-[#FFF2CA] via-[#D9B979] to-[#9B7A3E] shadow-[0_2px_10px_rgba(232,206,148,0.65)]" />
            <div className="h-9 w-12 rotate-[18deg] rounded-[50%_50%_18%_50%] border-[5px] border-[#F0D89F] bg-gradient-to-bl from-[#C6A66B]/65 to-[#8C6B32]/50 shadow-[0_6px_16px_rgba(0,0,0,0.5)]" />
          </div>
        </div>
      </div>
    </div>
  );
}
