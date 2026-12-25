import type { LucideIcon } from 'lucide-react'
import { getIconAttrs, useIconStyle } from '../lib/iconStyle'

interface IconButtonProps {
  label: string
  icon: LucideIcon
  onClick: () => void
  active?: boolean
  variant?: 'default' | 'media'
  size?: 'sm' | 'md'
  defaultFocus?: boolean
  focusKey?: string
}

export function IconButton({
  label,
  icon: Icon,
  onClick,
  active,
  variant = 'default',
  size = 'md',
  defaultFocus = false,
  focusKey,
}: IconButtonProps) {
  const iconStyle = useIconStyle()
  const iconAttrs = getIconAttrs(iconStyle, variant)
  const sizeClass = size === 'sm' ? 'size-8' : 'size-9'

  return (
    <button
      type="button"
      data-focusable="true"
      data-default-focus={defaultFocus ? 'true' : undefined}
      data-focus-key={focusKey}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`grid ${sizeClass} shrink-0 place-items-center rounded-full transition-all duration-150 ${
        active
          ? 'zoun-accent-bg text-white hover:brightness-110'
          : 'bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]'
      }`}
    >
      <Icon aria-hidden="true" className="size-4" {...iconAttrs} />
    </button>
  )
}
