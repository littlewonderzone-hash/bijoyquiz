/** জাতীয় স্মৃতিসৌধের সরল ছায়া-ছবি (SVG) — হিরোর নিচে বসানো হয়। */
export default function MemorialArt({ className = "" }) {
  return (
    <svg viewBox="0 0 800 220" className={className} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="mem" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fbf4e4" stopOpacity="0.28" />
          <stop offset="1" stopColor="#fbf4e4" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      {/* মাঠ */}
      <rect x="0" y="196" width="800" height="24" fill="#03291d" opacity="0.55" />
      {/* সাতটি ত্রিভুজাকার স্তম্ভ — মাঝেরটা সবচেয়ে উঁচু */}
      <g fill="url(#mem)" stroke="#fbf4e4" strokeOpacity="0.35" strokeWidth="1.5">
        <polygon points="250,196 300,96 350,196" />
        <polygon points="450,196 500,96 550,196" />
        <polygon points="300,196 355,60 410,196" />
        <polygon points="390,196 445,60 500,196" />
        <polygon points="340,196 400,10 460,196" />
        <polygon points="205,196 240,140 275,196" />
        <polygon points="525,196 560,140 595,196" />
      </g>
      {/* ছোট গাছ */}
      <g fill="#fbf4e4" opacity="0.14">
        <circle cx="90" cy="182" r="16" /><rect x="88" y="190" width="4" height="10" />
        <circle cx="140" cy="186" r="12" /><rect x="138" y="192" width="4" height="8" />
        <circle cx="690" cy="182" r="16" /><rect x="688" y="190" width="4" height="10" />
        <circle cx="740" cy="186" r="12" /><rect x="738" y="192" width="4" height="8" />
      </g>
    </svg>
  );
}
