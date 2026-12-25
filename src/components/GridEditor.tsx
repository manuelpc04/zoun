import { Check, ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react'
import { getIconAttrs, useIconStyle } from '../lib/iconStyle'
import { useI18n } from '../lib/i18n'
import type { EditableWidgetLayout, WidgetId } from '../lib/types'

interface GridEditorProps {
  layout: EditableWidgetLayout[]
  onMove: (id: WidgetId, dir: 'up' | 'down') => void
  onToggle: (id: WidgetId) => void
  onDone: () => void
}

export function GridEditor({ layout, onMove, onToggle, onDone }: GridEditorProps) {
  const iconStyle = useIconStyle()
  const iconAttrs = getIconAttrs(iconStyle)
  const { t } = useI18n()
  const visibleNonHeaders = layout.filter((w) => w.id !== 'header' && w.visible)
  const isOnlyOneVisible = visibleNonHeaders.length <= 1

  return (
    <section className="zoun-dock flex max-h-full w-full flex-col overflow-hidden px-[26px] py-7">
      <div className="flex shrink-0 items-center justify-between px-2">
        <div>
          <h1 className="text-base font-semibold text-[var(--zoun-text)]">{t.gridEditor.title}</h1>
          <p className="text-xs text-[var(--zoun-text-muted)]">{t.gridEditor.subtitle}</p>
        </div>
        <button
          type="button"
          data-focusable="true"
          aria-label={t.gridEditor.doneAria}
          onClick={onDone}
          className="zoun-accent-bg flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white hover:brightness-110"
        >
          <Check size={14} {...iconAttrs} />
          {t.gridEditor.done}
        </button>
      </div>

      <div className="zoun-scroll -mx-2 mt-4 flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-5 pt-1">
        {layout.map((widget, idx) => {
          const isHeader = widget.id === 'header'
          const Icon = widget.icon
          const isFirstEditable = idx === 1
          const isLastEditable = idx === layout.length - 1

          if (isHeader) {
            return (
              <div
                key={widget.id}
                className="zoun-surface flex items-center justify-between rounded-xl px-3 py-2 text-xs text-[var(--zoun-text-muted)]"
              >
                <div className="flex items-center gap-2 font-medium text-[var(--zoun-text-secondary)]">
                  <Icon size={16} {...iconAttrs} />
                  <span>{widget.title}</span>
                </div>
                <span className="text-[10px] text-[var(--zoun-text-faint)]">
                  {t.gridEditor.pinnedHeader}
                </span>
              </div>
            )
          }

          return (
            <div
              key={widget.id}
              className={`zoun-card flex items-center justify-between rounded-xl p-2.5 transition-opacity ${
                widget.visible ? 'opacity-100' : 'opacity-45'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div className="grid size-8 place-items-center rounded-lg bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-secondary)]">
                  <Icon size={16} {...iconAttrs} />
                </div>
                <span className="text-sm font-medium text-[var(--zoun-text)]">{widget.title}</span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={t.gridEditor.moveUp(widget.title)}
                  disabled={isFirstEditable}
                  onClick={() => onMove(widget.id, 'up')}
                  className="grid size-7 place-items-center rounded-lg bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)] disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronUp size={15} {...iconAttrs} />
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={t.gridEditor.moveDown(widget.title)}
                  disabled={isLastEditable}
                  onClick={() => onMove(widget.id, 'down')}
                  className="grid size-7 place-items-center rounded-lg bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)] disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronDown size={15} {...iconAttrs} />
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={
                    widget.visible
                      ? t.gridEditor.hide(widget.title)
                      : t.gridEditor.show(widget.title)
                  }
                  disabled={widget.visible && isOnlyOneVisible}
                  onClick={() => onToggle(widget.id)}
                  className={`ml-1 grid size-7 place-items-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                    widget.visible
                      ? 'zoun-accent-soft hover:brightness-110'
                      : 'bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)]'
                  }`}
                >
                  {widget.visible ? (
                    <Eye size={14} {...iconAttrs} />
                  ) : (
                    <EyeOff size={14} {...iconAttrs} />
                  )}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
