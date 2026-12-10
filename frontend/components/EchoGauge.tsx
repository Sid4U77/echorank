/** Concentric echo arcs that fill with the score. */
export default function EchoGauge({ score }: { score: number }) {
  const rings = [72, 54, 36];
  return (
    <svg
      viewBox="0 0 100 100"
      className="h-28 w-28 shrink-0"
      role="img"
      aria-label={`Visibility score ${score} out of 100`}
    >
      <circle cx="18" cy="82" r="7" fill="#7f77dd" />
      {rings.map((r, i) => {
        const circumference = (Math.PI / 2) * r;
        const filled = circumference * Math.min(1, Math.max(0, score / 100));
        return (
          <g key={r}>
            <path
              d={`M ${18 + r} 82 A ${r} ${r} 0 0 0 18 ${82 - r}`}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d={`M ${18 + r} 82 A ${r} ${r} 0 0 0 18 ${82 - r}`}
              fill="none"
              stroke="#7f77dd"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${filled} ${circumference}`}
              opacity={1 - i * 0.22}
            />
          </g>
        );
      })}
    </svg>
  );
}
