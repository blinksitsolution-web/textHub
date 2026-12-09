export function BarChart({
  points,
  label,
}: {
  points: Array<{ label: string; sent?: number; delivered?: number; value?: number }>;
  label: string;
}) {
  const max = Math.max(1, ...points.map((point) => point.sent ?? point.value ?? 0));
  const width = Math.max(320, points.length * 56);
  return (
    <svg viewBox={`0 0 ${width} 180`} role="img" aria-label={label} className="h-44 w-full">
      {points.map((point, index) => {
        const sent = point.sent ?? point.value ?? 0;
        const delivered = point.delivered ?? sent;
        const sentHeight = (sent / max) * 120;
        const deliveredHeight = (delivered / max) * 120;
        const x = index * 56 + 16;
        return (
          <g key={`${point.label}-${index}`}>
            <rect x={x} y={140 - sentHeight} width="16" height={sentHeight} fill="#274664" />
            <rect
              x={x + 18}
              y={140 - deliveredHeight}
              width="16"
              height={deliveredHeight}
              fill="#c9841a"
            />
            <text x={x + 16} y="162" textAnchor="middle" fontSize="9" fill="#526277">
              {point.label.length > 8 ? point.label.slice(5) : point.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
