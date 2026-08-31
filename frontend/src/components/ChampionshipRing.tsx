"use client";

import { useId } from "react";

// SPEC.md Section 22: a per-season championship ring graphic replaces the plain 💍 emoji
// for the actual "you won it all" moment -- styled like a traditional pro
// sports ring (gold band, dark enamel bezel, center gem, engraved year +
// "FANTASY CHAMPION"), hand-built in SVG/CSS rather than a raster image so
// all 16 seasons (2010-2025) are covered by one parameterized component.
export default function ChampionshipRing({
  season,
  size = 140,
  spin = true,
}: {
  season: number;
  size?: number;
  spin?: boolean;
}) {
  const uid = useId();
  const gold = `ring-gold-${uid}`;
  const face = `ring-face-${uid}`;
  const gem = `ring-gem-${uid}`;
  const arc = `ring-arc-${uid}`;
  const clip = `ring-clip-${uid}`;

  return (
    <div style={{ perspective: 700 }}>
      <div
        className={`ring-entrance ${spin ? "ring-turn" : ""}`}
        style={{ width: size, height: size }}
      >
        <svg viewBox="0 0 200 200" width={size} height={size} className="drop-shadow-xl">
          <defs>
            <linearGradient id={gold} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fff3c4" />
              <stop offset="30%" stopColor="#e8bd52" />
              <stop offset="60%" stopColor="#a9761f" />
              <stop offset="100%" stopColor="#7a5613" />
            </linearGradient>
            <linearGradient id={face} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#20233b" />
              <stop offset="100%" stopColor="#0a0b16" />
            </linearGradient>
            <radialGradient id={gem} cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor="#ff8f8f" />
              <stop offset="45%" stopColor="#d21f3c" />
              <stop offset="100%" stopColor="#6e0f1f" />
            </radialGradient>
            <path id={arc} d="M 48 60 A 70 70 0 0 1 152 60" fill="none" />
            <clipPath id={clip}>
              <rect x="34" y="28" width="132" height="118" rx="16" />
            </clipPath>
          </defs>

          {/* band, peeking out from behind the bezel */}
          <path
            d="M 25 150 Q 20 195 100 195 Q 180 195 175 150"
            fill="none"
            stroke={`url(#${gold})`}
            strokeWidth="16"
            strokeLinecap="round"
          />

          {/* bezel border + face */}
          <rect x="28" y="22" width="144" height="130" rx="20" fill={`url(#${gold})`} />
          <rect x="34" y="28" width="132" height="118" rx="16" fill={`url(#${face})`} />

          {/* shine sweep, clipped to the face so it never spills outside the bezel */}
          <g clipPath={`url(#${clip})`}>
            <rect x="0" y="0" width="18" height="200" fill="white" opacity="0.35" className="ring-shine" />
          </g>

          <text fill={`url(#${gold})`} fontSize="9" fontWeight="700" letterSpacing="1" textAnchor="middle">
            <textPath href={`#${arc}`} startOffset="50%">
              FANTASY CHAMPION
            </textPath>
          </text>

          {/* center gem */}
          <polygon points="100,58 118,72 111,94 89,94 82,72" fill={`url(#${gem})`} stroke="#fff5cc" strokeWidth="1.5" />
          <polygon points="100,58 118,72 100,78 82,72" fill="white" opacity="0.25" />

          <text
            x="100"
            y="130"
            textAnchor="middle"
            fontSize="30"
            fontWeight="800"
            fill={`url(#${gold})`}
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
          >
            {season}
          </text>

          <circle cx="46" cy="88" r="4" fill={`url(#${gem})`} />
          <circle cx="154" cy="88" r="4" fill={`url(#${gem})`} />
        </svg>
      </div>
    </div>
  );
}
