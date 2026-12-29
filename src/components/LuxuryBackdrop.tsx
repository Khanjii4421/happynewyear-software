interface LuxuryBackdropProps {
  showSkyline?: boolean;
}

export function LuxuryBackdrop({ showSkyline = false }: LuxuryBackdropProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Warm champagne-gold ambient glow behind header & title */}
      <div className="absolute -top-28 left-1/2 h-96 w-[720px] -translate-x-1/2 rounded-full bg-[#D4AF6A]/14 blur-[120px]" />

      {/* Soft golden aura behind center stage */}
      <div className="absolute top-1/3 left-1/2 h-72 w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#C6A66B]/08 blur-[130px]" />

      {/* Bottom warm golden glow */}
      <div className="absolute -bottom-32 left-1/2 h-72 w-[640px] -translate-x-1/2 rounded-full bg-[#C6A66B]/12 blur-[120px]" />

      {/* Subtle golden stardust arcs & 4-point sparkles */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full opacity-55"
      >
        <defs>
          <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF5D9" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#E8CE94" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#C6A66B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="arcGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E8CE94" stopOpacity="0" />
            <stop offset="50%" stopColor="#E8CE94" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#C6A66B" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Sweeping stardust ribbon arcs */}
        <path
          d="M-80,140 Q260,40 520,210"
          fill="none"
          stroke="url(#arcGold)"
          strokeWidth="1.2"
          strokeDasharray="2 7"
        />
        <path
          d="M960,180 Q1220,40 1520,160"
          fill="none"
          stroke="url(#arcGold)"
          strokeWidth="1.2"
          strokeDasharray="2 7"
        />
        {showSkyline && (
          <>
            <path
              d="M-60,820 Q280,710 620,860"
              fill="none"
              stroke="url(#arcGold)"
              strokeWidth="1.2"
              strokeDasharray="2 8"
            />
            <path
              d="M840,860 Q1160,720 1500,820"
              fill="none"
              stroke="url(#arcGold)"
              strokeWidth="1.2"
              strokeDasharray="2 8"
            />
          </>
        )}

        {/* 4-point twinkling golden stars */}
        {[
          { x: 180, y: 240, s: 12, o: 0.7 },
          { x: 1260, y: 210, s: 10, o: 0.65 },
          { x: 250, y: 420, s: 8, o: 0.5 },
          { x: 1190, y: 430, s: 11, o: 0.6 },
          { x: 140, y: 690, s: 9, o: 0.45 },
          { x: 1300, y: 710, s: 12, o: 0.55 },
        ].map((star, idx) => (
          <g key={idx} transform={`translate(${star.x}, ${star.y})`} opacity={star.o}>
            <circle r={star.s * 1.4} fill="url(#starGlow)" />
            <path
              d={`M0,${-star.s} Q0,0 ${star.s},0 Q0,0 0,${star.s} Q0,0 ${-star.s},0 Q0,0 0,${-star.s} Z`}
              fill="#F3DEAA"
            />
          </g>
        ))}
      </svg>

      {/* Soft edge vignette for depth */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, transparent 45%, rgba(5, 4, 3, 0.55) 100%)',
        }}
      />
    </div>
  );
}
