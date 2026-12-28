interface MoonPhaseSvgProps {
  /** 0 = New Moon, 0.5 = Full Moon, 1 = Next New Moon */
  phase: number;
  size?: number;
}

/**
 * Renders an astronomically proportioned waxing/waning Moon phase SVG.
 */
export function MoonPhaseSvg({ phase, size = 44 }: MoonPhaseSvgProps) {
  const r = 18;
  const cx = 22;
  const cy = 22;

  // Compute exact illuminated crescent/gibbous path
  // phase in [0, 0.5]: waxing (right side lit); phase in (0.5, 1): waning (left side lit)
  const p = ((phase % 1) + 1) % 1;
  const waxing = p <= 0.5;
  const cosAngle = Math.cos(p * 2 * Math.PI); // 1 at new, 0 at quarter, -1 at full
  const rx = Math.max(0.01, Math.abs(cosAngle) * r);

  // Outer semicircle sweep (right half for waxing, left half for waning)
  const outerSweep = waxing ? 1 : 0;
  // Inner terminator arc sweep flips between crescent (cos > 0) and gibbous (cos < 0)
  let innerSweep: number;
  if (waxing) {
    innerSweep = cosAngle >= 0 ? 0 : 1;
  } else {
    innerSweep = cosAngle >= 0 ? 1 : 0;
  }

  const litPath =
    p < 0.02 || p > 0.98
      ? '' // New moon
      : Math.abs(p - 0.5) < 0.02
        ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`
        : `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r} A ${rx} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <radialGradient id="lv-moon-lit" cx="35%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#FDF3D0" />
          <stop offset="65%" stopColor="#E9C77B" />
          <stop offset="100%" stopColor="#C99B43" />
        </radialGradient>
      </defs>

      {/* Dark side of lunar disc */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="#28231E"
        stroke="var(--lv-gold)"
        strokeOpacity={0.45}
        strokeWidth={1.25}
      />

      {/* Illuminated portion */}
      {litPath && <path d={litPath} fill="url(#lv-moon-lit)" />}

      {/* Subtle lunar maria texture on lit half */}
      {litPath && (
        <g opacity={0.14} fill="#5C441A">
          <circle cx={19} cy={17} r={3.2} />
          <circle cx={26} cy={22} r={2.4} />
          <circle cx={21} cy={28} r={2} />
        </g>
      )}
    </svg>
  );
}
