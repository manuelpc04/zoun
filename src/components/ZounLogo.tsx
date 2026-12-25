import { useId } from 'react'

interface ZounLogoProps {
  size?: number
  className?: string
}

export function ZounLogo({ size = 20, className }: ZounLogoProps) {
  const uid = useId()
  const bgId = `${uid}-bg`
  const glowId = `${uid}-glow`
  const pillId = `${uid}-pill`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={bgId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#262c40" />
          <stop offset="100%" stopColor="#0f1320" />
        </linearGradient>
        <radialGradient id={glowId} cx="60%" cy="50%" r="38%">
          <stop offset="0%" stopColor="var(--zoun-accent, #8b5cf6)" stopOpacity="0.85" />
          <stop offset="100%" stopColor="var(--zoun-accent, #8b5cf6)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={pillId} x1="38" y1="12" x2="54" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5f3ff" stopOpacity="0.72" />
          <stop offset="50%" stopColor="var(--zoun-accent, #8b5cf6)" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.45" />
        </linearGradient>
      </defs>

      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill={`url(#${bgId})`}
        stroke="rgba(255, 255, 255, 0.22)"
        strokeWidth="2"
      />
      <circle cx="38" cy="32" r="21" fill={`url(#${glowId})`} />

      <rect x="13" y="25" width="5.5" height="14" rx="2.75" fill="#f1f5f9" />
      <rect x="21.5" y="17.5" width="5.5" height="29" rx="2.75" fill="#ffffff" />
      <rect x="30" y="22" width="5.5" height="20" rx="2.75" fill="#e9d5ff" />
      <rect
        x="39"
        y="12.5"
        width="12.5"
        height="39"
        rx="6.25"
        fill={`url(#${pillId})`}
        stroke="rgba(255, 255, 255, 0.72)"
        strokeWidth="1.5"
      />
    </svg>
  )
}
