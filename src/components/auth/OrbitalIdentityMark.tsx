interface OrbitalIdentityMarkProps {
  compact?: boolean;
  className?: string;
}

export function OrbitalIdentityMark({
  compact = false,
  className = '',
}: OrbitalIdentityMarkProps) {
  if (compact) {
    return (
      <span
        className={`relative inline-flex w-7 h-7 shrink-0 items-center justify-center ${className}`}
        aria-hidden="true"
      >
        {/* Slow rotating orbital ring with single mineral-green node */}
        <svg
          viewBox="0 0 40 40"
          fill="none"
          className="absolute inset-0 w-full h-full anibeats-orbit-cw"
        >
          <circle
            cx="20"
            cy="20"
            r="17.5"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="0.9"
            strokeDasharray="24 6 4 6"
          />
          <path
            d="M 29.8 5.5 A 17.5 17.5 0 0 1 36.2 13.4"
            stroke="#2E9E5B"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="36.2" cy="13.4" r="1.8" fill="#3EB46D" />
        </svg>

        {/* Compact globe wearing headphones */}
        <svg viewBox="0 0 40 40" fill="none" className="relative w-full h-full">
          <circle
            cx="20"
            cy="20.5"
            r="8.8"
            fill="#0A0C0F"
            stroke="rgba(244,242,238,0.45)"
            strokeWidth="0.9"
          />
          <ellipse
            cx="20"
            cy="20.5"
            rx="4.2"
            ry="8.8"
            stroke="rgba(244,242,238,0.18)"
            strokeWidth="0.7"
          />
          <line
            x1="11.4"
            y1="20.5"
            x2="28.6"
            y2="20.5"
            stroke="rgba(244,242,238,0.18)"
            strokeWidth="0.7"
          />
          {/* Minimal Africa emblem centered inside globe */}
          <path
            d="M 17.2 16.4 L 20.6 15.8 L 22.8 17.8 L 23.8 19.6 L 22.1 22.2 L 21.1 25.1 L 19.5 25.3 L 18.7 22.6 L 16.5 20.6 L 16.3 18.2 Z"
            fill="rgba(46,158,91,0.55)"
            stroke="#3EB46D"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
          {/* Headband arch */}
          <path
            d="M 10.2 20 C 10.2 12.6 14.3 9.2 20 9.2 C 25.7 9.2 29.8 12.6 29.8 20"
            stroke="#F4F2EE"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Earcups */}
          <rect
            x="7.6"
            y="17.2"
            width="3.4"
            height="7.4"
            rx="1.6"
            fill="#12151B"
            stroke="#F4F2EE"
            strokeWidth="1"
          />
          <rect
            x="29"
            y="17.2"
            width="3.4"
            height="7.4"
            rx="1.6"
            fill="#12151B"
            stroke="#F4F2EE"
            strokeWidth="1"
          />
        </svg>
      </span>
    );
  }

  const ticks = Array.from({ length: 24 }, (_, index) => {
    const angleDeg = index * 15;
    const rad = (angleDeg * Math.PI) / 180;
    const isMajor = index % 3 === 0;
    const innerR = isMajor ? 86.5 : 89.2;
    const outerR = 92;
    return {
      index,
      isMajor,
      x1: 100 + innerR * Math.cos(rad),
      y1: 100 + innerR * Math.sin(rad),
      x2: 100 + outerR * Math.cos(rad),
      y2: 100 + outerR * Math.sin(rad),
    };
  });

  return (
    <div
      className={`relative w-[156px] h-[156px] select-none flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {/* Static faint outer crosshair registration frame */}
      <svg viewBox="0 0 200 200" fill="none" className="absolute inset-0 w-full h-full">
        <path d="M 10 20 V 10 H 20" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        <path d="M 180 10 H 190 V 20" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        <path d="M 10 180 V 190 H 20" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        <path d="M 180 190 H 190 V 180" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        <line x1="100" y1="2" x2="100" y2="8" stroke="rgba(46,158,91,0.75)" strokeWidth="1.2" />
        <line x1="100" y1="192" x2="100" y2="198" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <line x1="2" y1="100" x2="8" y2="100" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <line x1="192" y1="100" x2="198" y2="100" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
      </svg>

      {/* Outer calibrated orbital dial — slow smooth clockwise rotation */}
      <svg
        viewBox="0 0 200 200"
        fill="none"
        className="absolute inset-0 w-full h-full anibeats-orbit-cw"
      >
        <circle
          cx="100"
          cy="100"
          r="92"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="0.85"
        />
        <circle
          cx="100"
          cy="100"
          r="76"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="0.75"
          strokeDasharray="3 5"
        />
        {ticks.map((tick) => (
          <line
            key={tick.index}
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={tick.isMajor ? 'rgba(244,242,238,0.34)' : 'rgba(255,255,255,0.14)'}
            strokeWidth={tick.isMajor ? '1' : '0.75'}
          />
        ))}
        {/* Graded mineral-green active orbital arc + tracking node */}
        <defs>
          <linearGradient id="anibeatsOrbitArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#14532D" stopOpacity="0.2" />
            <stop offset="55%" stopColor="#2E9E5B" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#3EB46D" stopOpacity="1" />
          </linearGradient>
        </defs>
        <path
          d="M 100 8 A 92 92 0 0 1 174.4 45.9"
          stroke="url(#anibeatsOrbitArcGrad)"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <circle
          cx="174.4"
          cy="45.9"
          r="6.2"
          fill="#060709"
          stroke="rgba(46,158,91,0.5)"
          strokeWidth="0.9"
        />
        <circle cx="174.4" cy="45.9" r="2.7" fill="#3EB46D" />
      </svg>

      {/* Secondary inclined orbital trajectory — slower counter-rotation */}
      <svg
        viewBox="0 0 200 200"
        fill="none"
        className="absolute inset-0 w-full h-full anibeats-orbit-ccw"
      >
        <g transform="rotate(-24 100 100)">
          <ellipse
            cx="100"
            cy="100"
            rx="78"
            ry="29"
            stroke="rgba(244,242,238,0.15)"
            strokeWidth="0.85"
            strokeDasharray="110 14 18 14"
          />
          <circle cx="22" cy="100" r="2.1" fill="#F4F2EE" fillOpacity="0.72" />
        </g>
      </svg>

      {/* Core emblem: precision globe centered on Africa wearing studio headphones */}
      <svg viewBox="0 0 200 200" fill="none" className="relative w-full h-full">
        <defs>
          <clipPath id="anibeatsGlobeClip">
            <circle cx="100" cy="103" r="39" />
          </clipPath>
          <linearGradient id="anibeatsHeadbandGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#F4F2EE" />
            <stop offset="100%" stopColor="#A6ABB5" />
          </linearGradient>
        </defs>

        {/* Globe sphere */}
        <circle
          cx="100"
          cy="103"
          r="39"
          fill="#0B0D11"
          stroke="rgba(244,242,238,0.42)"
          strokeWidth="1.15"
        />

        {/* Meridians, parallels, and Africa silhouette */}
        <g clipPath="url(#anibeatsGlobeClip)">
          <ellipse
            cx="100"
            cy="103"
            rx="15"
            ry="39"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="0.8"
          />
          <ellipse
            cx="100"
            cy="103"
            rx="29"
            ry="39"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth="0.75"
          />
          <line
            x1="60"
            y1="103"
            x2="140"
            y2="103"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="0.8"
          />
          <path
            d="M 65 86 Q 100 92 135 86"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="0.75"
          />
          <path
            d="M 65 120 Q 100 114 135 120"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="0.75"
          />

          {/* Subtle stylized Africa landmass in matte mineral green */}
          <path
            d="M 88 83 L 98 80.5 L 107.5 82.5 L 111 87 L 114 91 L 118.5 92.5 L 117 98.5 L 113 103 L 112 109.5 L 108.5 114.5 L 106 121 L 101.5 126.5 L 97.5 126 L 94.8 119.5 L 93.2 112.5 L 90.5 107.5 L 85.2 106 L 81.2 101.5 L 81 94.5 L 84 88 Z"
            fill="rgba(46,158,91,0.34)"
            stroke="#3EB46D"
            strokeWidth="1.05"
            strokeLinejoin="round"
            strokeOpacity="0.85"
          />
          {/* Madagascar accent */}
          <path
            d="M 116.8 114.5 L 118.6 113.5 L 117.7 119.5 L 115.9 118.8 Z"
            fill="rgba(46,158,91,0.45)"
          />
        </g>

        {/* Studio headphone headband arch */}
        <path
          d="M 55.5 99 C 55.5 64 73.5 48 100 48 C 126.5 48 144.5 64 144.5 99"
          stroke="url(#anibeatsHeadbandGrad)"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <path
          d="M 61 95 C 62 67 77.5 53.5 100 53.5 C 122.5 53.5 138 67 139 95"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1"
          strokeLinecap="round"
        />
        {/* Crown acoustic notch */}
        <line x1="92" y1="48" x2="108" y2="48" stroke="#2E9E5B" strokeWidth="1.6" />

        {/* Left earcup */}
        <rect
          x="45.5"
          y="85.5"
          width="13"
          height="35"
          rx="6"
          fill="#12151B"
          stroke="#E4E2DD"
          strokeWidth="1.35"
        />
        <rect x="55" y="89.5" width="4.5" height="27" rx="2.2" fill="#1E232C" />
        <line x1="49.5" y1="94" x2="49.5" y2="112" stroke="#2E9E5B" strokeWidth="1.5" strokeLinecap="round" />

        {/* Right earcup */}
        <rect
          x="141.5"
          y="85.5"
          width="13"
          height="35"
          rx="6"
          fill="#12151B"
          stroke="#E4E2DD"
          strokeWidth="1.35"
        />
        <rect x="140.5" y="89.5" width="4.5" height="27" rx="2.2" fill="#1E232C" />
        <line x1="150.5" y1="94" x2="150.5" y2="112" stroke="#2E9E5B" strokeWidth="1.5" strokeLinecap="round" />

        {/* Precision pivot pins */}
        <circle cx="52" cy="85.5" r="1.4" fill="#3EB46D" />
        <circle cx="148" cy="85.5" r="1.4" fill="#3EB46D" />
      </svg>
    </div>
  );
}

interface AfricanGradedRuleProps {
  variant?: 'band' | 'hairline';
  className?: string;
}

export function AfricanGradedRule({
  variant = 'band',
  className = '',
}: AfricanGradedRuleProps) {
  if (variant === 'hairline') {
    return (
      <div
        className={`w-full h-[3px] flex items-center gap-[2px] ${className}`}
        aria-hidden="true"
      >
        <span className="h-full w-8 bg-[#3EB46D]" />
        <span className="h-full w-3 bg-[#2E9E5B]" />
        <span className="h-full w-1.5 bg-[#3EB46D]/75" />
        <span className="h-full w-10 bg-[#1F7A44]" />
        <span className="h-full w-2 bg-[#2E9E5B]/60" />
        <span className="h-full w-12 bg-[#14532D]" />
        <span className="h-px flex-1 bg-gradient-to-r from-[#14532D] via-[#0B331E] to-white/[0.08]" />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full h-[5px] overflow-hidden bg-[#061A10] shrink-0 ${className}`}
      aria-hidden="true"
    >
      <svg
        width="100%"
        height="5"
        preserveAspectRatio="none"
        className="block w-full h-full"
      >
        <defs>
          <linearGradient id="anibeatsAfricanGreenGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0D3B22" />
            <stop offset="18%" stopColor="#14532D" />
            <stop offset="38%" stopColor="#2E9E5B" />
            <stop offset="50%" stopColor="#3EB46D" />
            <stop offset="68%" stopColor="#1F7A44" />
            <stop offset="86%" stopColor="#14532D" />
            <stop offset="100%" stopColor="#0B2E1B" />
          </linearGradient>
          <pattern
            id="anibeatsAfricanWeave"
            width="56"
            height="5"
            patternUnits="userSpaceOnUse"
          >
            {/* Fine strip-cloth / bogolan-inspired negative-space geometry */}
            <rect x="0" y="0" width="56" height="1" fill="rgba(6,7,9,0.55)" />
            <rect x="10" y="0" width="1.5" height="5" fill="#060709" />
            <rect x="14" y="0" width="1.5" height="5" fill="#060709" />
            <polygon points="24,1 26.5,3 24,5 21.5,3" fill="#060709" />
            <rect x="33" y="0" width="1.5" height="5" fill="#060709" />
            <rect x="37" y="1" width="6" height="1.5" fill="rgba(244,242,238,0.22)" />
            <rect x="37" y="3.5" width="6" height="1.5" fill="#060709" />
            <rect x="46" y="0" width="1.5" height="5" fill="#060709" />
            <rect x="50" y="2" width="3" height="1.2" fill="#060709" />
          </pattern>
        </defs>
        <rect width="100%" height="5" fill="url(#anibeatsAfricanGreenGrad)" />
        <rect width="100%" height="5" fill="url(#anibeatsAfricanWeave)" />
      </svg>
    </div>
  );
}
