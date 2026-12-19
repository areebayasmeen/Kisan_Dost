export function ConfidenceRing({
  value,
  label,
  size = 100,
  accent = '#2B8A5F',
}: {
  value: number;
  label: string;
  size?: number;
  accent?: string;
}) {
  const clamped = Math.max(0, Math.min(1, value));
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped);
  return (
    <div className="confidence-ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="rgba(23,36,28,0.08)" strokeWidth="7" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={accent}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 50 50)"
          className="confidence-ring-progress"
        />
      </svg>
      <span className="confidence-ring-value">
        <strong>{Math.round(clamped * 100)}%</strong>
        <small>{label}</small>
      </span>
    </div>
  );
}
