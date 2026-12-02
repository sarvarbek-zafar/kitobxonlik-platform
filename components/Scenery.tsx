// Shablondagi "osmon, tog'lar va bulutlar" manzarasi — rasm o'rniga SVG (litsenziya muammosisiz, tez yuklanadi).
export function Cloud({ className }: { className?: string }) {
  return (
    <svg className={`cloud ${className ?? ""}`} viewBox="0 0 220 110" aria-hidden="true">
      <g fill="#fff">
        <ellipse cx="60" cy="72" rx="52" ry="30" />
        <ellipse cx="110" cy="52" rx="48" ry="42" />
        <ellipse cx="160" cy="70" rx="50" ry="32" />
        <ellipse cx="112" cy="84" rx="92" ry="24" />
      </g>
    </svg>
  );
}

export function Mountains() {
  return (
    <svg className="mountains" viewBox="0 0 1440 420" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fb6c4" />
          <stop offset="1" stopColor="#5f8a86" />
        </linearGradient>
        <linearGradient id="mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3f6b55" />
          <stop offset="1" stopColor="#24432f" />
        </linearGradient>
        <linearGradient id="front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f3a26" />
          <stop offset="1" stopColor="#0d1a12" />
        </linearGradient>
      </defs>
      <path fill="url(#haze)" opacity=".75"
        d="M0 250 L120 205 L230 228 L360 170 L470 210 L600 160 L720 196 L860 150 L980 192 L1110 158 L1240 200 L1360 172 L1440 190 V420 H0Z" />
      <path fill="url(#mid)"
        d="M0 300 L80 262 L150 280 L240 220 L300 250 L380 236 L470 276 L560 258 L660 296 L780 280 L900 300 L1010 262 L1090 236 L1160 258 L1250 214 L1330 246 L1440 230 V420 H0Z" />
      <path fill="url(#front)"
        d="M0 330 L60 300 L110 316 L150 270 L190 300 L230 288 L300 340 L420 360 L560 372 L700 380 L860 376 L1000 360 L1120 340 L1200 300 L1240 312 L1290 262 L1330 292 L1380 280 L1440 300 V420 H0Z" />
    </svg>
  );
}
