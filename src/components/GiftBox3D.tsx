import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Sparkles } from 'lucide-react';

interface GiftBox3DProps {
  giftName: string;
  giftDescription: string;
  giftImageUrl?: string;
  alreadyRevealed?: boolean;
  animationsEnabled: boolean;
  onRevealComplete: () => void;
}

export function GiftBox3D({
  giftName,
  giftDescription,
  giftImageUrl,
  alreadyRevealed = false,
  animationsEnabled,
  onRevealComplete,
}: GiftBox3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const lidRef = useRef<HTMLDivElement | null>(null);
  const ribbonVRef = useRef<HTMLDivElement | null>(null);
  const ribbonHRef = useRef<HTMLDivElement | null>(null);
  const bowRef = useRef<HTMLDivElement | null>(null);
  const revealCardRef = useRef<HTMLDivElement | null>(null);

  const [isOpening, setIsOpening] = useState(false);
  const [isRevealed, setIsRevealed] = useState(alreadyRevealed);

  useEffect(() => {
    if (alreadyRevealed) {
      setIsRevealed(true);
      return;
    }

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animationsEnabled || prefersReduced) return;

    const ctx = gsap.context(() => {
      // 1. Gift box smoothly appears
      gsap.fromTo(
        boxRef.current,
        { opacity: 0, y: 30, scale: 0.9 },
        { opacity: 1, y: 0, scale: 1, duration: 0.9, ease: 'power3.out' }
      );

      // 2. Gift box gently floats
      gsap.to(boxRef.current, {
        y: -10,
        duration: 2.4,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 3. Ribbon has subtle realistic movement
      gsap.to(bowRef.current, {
        scale: 1.04,
        rotation: 1.5,
        duration: 1.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, containerRef);

    return () => ctx.revert();
  }, [alreadyRevealed, animationsEnabled]);

  const handleOpenGift = () => {
    if (isOpening || isRevealed) return;
    setIsOpening(true);

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animationsEnabled || prefersReduced) {
      setIsRevealed(true);
      onRevealComplete();
      return;
    }

    const tl = gsap.timeline({
      onComplete: () => {
        setIsRevealed(true);
        onRevealComplete();
      },
    });

    // Kill floating tween before opening
    gsap.killTweensOf(boxRef.current);
    gsap.killTweensOf(bowRef.current);

    // 4. Gently shakes
    tl.to(boxRef.current, {
      rotation: -3,
      duration: 0.08,
      repeat: 5,
      yoyo: true,
      ease: 'power1.inOut',
    })
      .to(boxRef.current, { rotation: 0, duration: 0.08 })
      // 5. Ribbon unties and opens
      .to([ribbonVRef.current, ribbonHRef.current], {
        scaleX: 1.25,
        opacity: 0,
        duration: 0.45,
        ease: 'power2.out',
      })
      // 6. Bow moves away
      .to(
        bowRef.current,
        {
          y: -50,
          scale: 0.6,
          opacity: 0,
          duration: 0.45,
          ease: 'back.in(1.4)',
        },
        '<'
      )
      // 7. Gift box lid opens
      .to(lidRef.current, {
        y: -75,
        rotationX: 35,
        rotationZ: -8,
        opacity: 0,
        duration: 0.65,
        ease: 'power3.out',
      })
      // 8. Box fades down slightly as reveal card rises
      .to(
        boxRef.current,
        {
          scale: 0.9,
          opacity: 0.15,
          duration: 0.5,
          ease: 'power2.out',
        },
        '-=0.3'
      );
  };

  useEffect(() => {
    if (!isRevealed || !revealCardRef.current) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animationsEnabled || prefersReduced) return;

    gsap.fromTo(
      revealCardRef.current,
      { opacity: 0, y: 24, scale: 0.94 },
      { opacity: 1, y: 0, scale: 1, duration: 0.75, ease: 'power3.out' }
    );
  }, [isRevealed, animationsEnabled]);

  return (
    <div ref={containerRef} className="relative flex flex-col items-center justify-center py-6">
      {!isRevealed ? (
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={handleOpenGift}
            disabled={isOpening}
            aria-label="Open your personalized New Year gift"
            className="perspective-1000 group relative cursor-pointer focus:outline-none"
          >
            <div
              ref={boxRef}
              className="preserve-3d relative flex h-44 w-44 sm:h-52 sm:w-52 items-center justify-center"
            >
              {/* Shadow */}
              <div className="absolute -bottom-6 h-5 w-36 rounded-full bg-[#111820]/15 blur-md transition-transform duration-300 group-hover:scale-110" />

              {/* Box Base */}
              <div className="relative h-36 w-40 sm:h-42 sm:w-48 rounded-2xl bg-gradient-to-br from-[#1B2632] via-[#111820] to-[#0B1016] shadow-2xl border border-[#C6A66B]/30 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(198,166,107,0.18),transparent_60%)]" />
                {/* Vertical Ribbon */}
                <div
                  ref={ribbonVRef}
                  className="absolute inset-y-0 left-1/2 w-7 -translate-x-1/2 bg-gradient-to-r from-[#B39256] via-[#DFC389] to-[#B39256] shadow-inner"
                />
                {/* Horizontal Ribbon */}
                <div
                  ref={ribbonHRef}
                  className="absolute inset-x-0 top-1/2 h-7 -translate-y-1/2 bg-gradient-to-b from-[#B39256] via-[#DFC389] to-[#B39256] shadow-inner"
                />
              </div>

              {/* Box Lid */}
              <div
                ref={lidRef}
                className="absolute top-2 sm:top-3 h-10 w-44 sm:w-52 rounded-xl bg-gradient-to-br from-[#233140] via-[#151E28] to-[#0E151C] shadow-lg border border-[#C6A66B]/40"
              >
                <div className="absolute inset-y-0 left-1/2 w-7 -translate-x-1/2 bg-gradient-to-r from-[#B39256] via-[#DFC389] to-[#B39256]" />
              </div>

              {/* Luxury Bow */}
              <div
                ref={bowRef}
                className="absolute -top-3 left-1/2 -translate-x-1/2 flex items-center justify-center"
              >
                <div className="h-7 w-9 -rotate-12 rounded-full border-4 border-[#DFC389] bg-[#C6A66B]/30 shadow-md" />
                <div className="h-4 w-4 rounded-full bg-[#DFC389] shadow-sm z-10 -mx-2" />
                <div className="h-7 w-9 rotate-12 rounded-full border-4 border-[#DFC389] bg-[#C6A66B]/30 shadow-md" />
              </div>
            </div>
          </button>

          <p className="mt-8 text-sm tracking-widest uppercase text-[#111820]/60 font-medium animate-pulse">
            Tap the gift box to unwrap
          </p>
        </div>
      ) : (
        <div
          ref={revealCardRef}
          className="luxury-glass w-full max-w-md rounded-3xl p-7 sm:p-9 text-center"
        >
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#C6A66B]/15 text-[#C6A66B]">
            <Sparkles className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C6A66B]">
            Your Assigned Gift
          </p>
          <h3 className="mt-2 font-heading text-3xl sm:text-4xl font-semibold text-[#111820]">
            {giftName}
          </h3>
          {giftImageUrl && (
            <div className="mt-5 overflow-hidden rounded-2xl border border-[#C6A66B]/20 bg-[#E9E2D5]/40">
              <img
                src={giftImageUrl}
                alt={giftName}
                className="mx-auto max-h-52 w-full object-cover"
                loading="lazy"
              />
            </div>
          )}
          {giftDescription && (
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#111820]/75">
              {giftDescription}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
