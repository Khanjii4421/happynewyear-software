interface LuxuryBackdropProps {
  showSkyline?: boolean;
}

export function LuxuryBackdrop({ showSkyline = false }: LuxuryBackdropProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Subtle golden glow behind top center */}
      <div className="absolute -top-24 left-1/2 h-80 w-[680px] -translate-x-1/2 rounded-full bg-[#C6A66B]/12 blur-[110px]" />

      {/* Optional golden glowing city skyline silhouette at bottom horizon */}
      {showSkyline && (
        <svg
          viewBox="0 0 1440 200"
          preserveAspectRatio="none"
          className="absolute bottom-8 left-0 w-full h-36 sm:h-48 opacity-35"
        >
          <defs>
            <linearGradient id="skylineGold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E8CE94" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#111820" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <path
            d="M0 200 V140 H45 V110 H70 V140 H110 V75 H140 V140 H175 V95 H225 V140 H265 V55 H295 V140 H335 V115 H380 V140 H415 V80 H455 V140 H495 V40 H525 V140 H565 V100 H610 V140 H655 V70 H690 V140 H730 V25 H755 V140 H790 V88 H845 V140 H885 V60 H918 V140 H960 V105 H1005 V140 H1040 V50 H1072 V140 H1115 V92 H1165 V140 H1200 V72 H1238 V140 H1280 V108 H1325 V62 H1355 V140 H1395 V118 H1440 V200 Z"
            fill="url(#skylineGold)"
          />
        </svg>
      )}

      {/* Flowing champagne-gold silky waves at bottom */}
      <svg
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 w-full h-36 sm:h-52"
      >
        <defs>
          <linearGradient id="waveGoldA" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#C6A66B" stopOpacity="0.1" />
            <stop offset="30%" stopColor="#E8CE94" stopOpacity="0.45" />
            <stop offset="65%" stopColor="#C6A66B" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#F3DEAA" stopOpacity="0.14" />
          </linearGradient>
          <linearGradient id="waveGoldB" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E8CE94" stopOpacity="0.32" />
            <stop offset="50%" stopColor="#9E7E43" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#E8CE94" stopOpacity="0.38" />
          </linearGradient>
        </defs>
        <path
          d="M0,175 C240,120 420,215 720,160 C1020,105 1200,195 1440,145 L1440,240 L0,240 Z"
          fill="url(#waveGoldA)"
        />
        <path
          d="M0,195 C300,140 520,235 840,180 C1140,128 1280,205 1440,170 L1440,240 L0,240 Z"
          fill="url(#waveGoldB)"
        />
        <path
          d="M0,176 C260,128 450,210 740,158 C1030,106 1220,188 1440,144"
          fill="none"
          stroke="#E8CE94"
          strokeWidth="1.5"
          strokeOpacity="0.55"
        />
        <path
          d="M0,198 C300,148 540,226 860,176 C1150,130 1300,198 1440,168"
          fill="none"
          stroke="#C6A66B"
          strokeWidth="1"
          strokeOpacity="0.4"
        />
      </svg>
    </div>
  );
}
