import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { getIconAttrs, useIconStyle } from '../lib/iconStyle'

interface WidgetCardProps {
  title: string
  icon: LucideIcon
  headerRight?: ReactNode
  className?: string
  contentClassName?: string
  overflowVisible?: boolean
  children: ReactNode
}

export function WidgetCard({
  title,
  icon: Icon,
  headerRight,
  className = '',
  contentClassName = '',
  overflowVisible = false,
  children,
}: WidgetCardProps) {
  const iconStyle = useIconStyle()
  const iconAttrs = getIconAttrs(iconStyle)
  const overflowClass = overflowVisible ? 'overflow-visible' : 'overflow-hidden'

  return (
    <section
      className={`zoun-card flex min-h-0 flex-col ${overflowClass} rounded-2xl p-3.5 text-[var(--zoun-text)] transition-colors ${className}`}
    >
      <header className="mb-2.5 flex shrink-0 items-center justify-between gap-2 text-[var(--zoun-text-muted)]">
        <div className="flex min-w-0 items-center gap-2 text-[var(--zoun-accent)]">
          <Icon aria-hidden="true" className="size-3.5 shrink-0" {...iconAttrs} />
          <h2 className="truncate text-[11px] font-semibold uppercase tracking-[0.14em]">{title}</h2>
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </header>
      <div className={`min-h-0 ${overflowClass} ${contentClassName}`}>{children}</div>
    </section>
  )
}
