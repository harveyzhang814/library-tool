export default function ProgressBar({ value }: { value: number }) {
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <div
      className="flex items-center gap-2"
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="flex-1 h-1 bg-[var(--line)]">
        <div className="h-1 bg-[var(--ink)] transition-all" style={{ width: `${clamped}%` }} />
      </div>
      <span className="text-xs text-[var(--muted)] tabular-nums">{clamped}%</span>
    </div>
  )
}
