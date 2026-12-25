interface SliderProps {
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  suffix?: string
}

export function Slider({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  suffix = '',
}: SliderProps) {
  const span = max - min
  const percent = span > 0 ? Math.min(100, Math.max(0, ((value - min) / span) * 100)) : 0

  return (
    <div className="flex flex-1 items-center gap-2.5">
      <input
        type="range"
        data-focusable="true"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{
          background: `linear-gradient(90deg, var(--zoun-accent) 0%, var(--zoun-accent) ${percent}%, var(--zoun-track-bg) ${percent}%, var(--zoun-track-bg) 100%)`,
        }}
        className="zoun-slider w-full"
      />
      <span
        aria-hidden="true"
        className="zoun-slider-value w-10 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--zoun-text-muted)]"
      >
        {value}
        {suffix}
      </span>
    </div>
  )
}
