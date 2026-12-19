interface RadialGaugeProps {
  label: string;
  valuePercent: number;
  detail: string;
  subDetail: string;
  accent?: 'amber' | 'orange';
}

export function RadialGauge({
  label,
  valuePercent,
  detail,
  subDetail,
  accent = 'amber',
}: RadialGaugeProps) {
  const clamped = Math.max(0, Math.min(100, valuePercent));
  const size = 132;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 88 ? '#EF4444' : accent === 'orange' ? '#EA580C' : '#F59E0B';

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#252930"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-[stroke-dashoffset] duration-300 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono-tabular text-2xl font-semibold text-[#F1F3F5] leading-none">
            {clamped}%
          </span>
          <span className="mt-1 text-xs text-[#9197A3]">{label}</span>
        </div>
      </div>
      <div className="text-center">
        <div className="font-mono-tabular text-xs font-medium text-[#F1F3F5]">{detail}</div>
        <div className="mt-0.5 text-xs text-[#666D7A] max-w-[160px] truncate">{subDetail}</div>
      </div>
    </div>
  );
}
