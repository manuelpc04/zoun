import { useEffect, useState } from 'react'
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import type { AudioApp } from '../../lib/types'
import { IconButton } from '../IconButton'
import { Slider } from '../Slider'
import { WidgetCard } from '../WidgetCard'

interface AudioWidgetProps {
  masterVolume: number
  masterMuted?: boolean
  apps: AudioApp[]
  onMasterVolumeChange: (value: number) => void
  onToggleMasterMute?: () => void
  onAppVolumeChange: (id: string, value: number) => void
  onToggleAppMute: (id: string) => void
}

function AppBadge({ app }: { app: AudioApp }) {
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [app.icon])

  const showIcon = Boolean(app.icon) && !imgFailed
  const initial = app.name.trim().charAt(0).toUpperCase() || '?'

  return (
    <div
      title={app.name}
      aria-label={app.name}
      className={`group relative grid size-8 shrink-0 place-items-center rounded-xl border border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] transition-opacity ${
        app.muted ? 'opacity-45 grayscale' : 'opacity-100'
      }`}
    >
      {showIcon ? (
        <img
          src={app.icon ?? undefined}
          alt=""
          onError={() => setImgFailed(true)}
          className="size-5 object-contain"
        />
      ) : (
        <span
          aria-hidden="true"
          className="text-xs font-semibold text-[var(--zoun-text-secondary)]"
        >
          {initial}
        </span>
      )}

      {/* Tooltip inmediato con estética de Zoun */}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-[var(--zoun-card-border)] bg-[var(--zoun-dock-color)] px-2 py-0.5 text-[11px] font-medium text-[var(--zoun-text)] opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100"
      >
        {app.name}
      </span>
    </div>
  )
}

export function AudioWidget({
  masterVolume,
  masterMuted = false,
  apps,
  onMasterVolumeChange,
  onToggleMasterMute,
  onAppVolumeChange,
  onToggleAppMute,
}: AudioWidgetProps) {
  const { t } = useI18n()

  return (
    <WidgetCard
      title={t.audio.title}
      icon={SlidersHorizontal}
      className="shrink-0"
      contentClassName="flex flex-col p-1 -m-1"
      headerRight={
        <span
          className={`font-mono text-xs font-semibold tabular-nums ${
            masterMuted ? 'text-rose-400 line-through' : 'zoun-accent-text'
          }`}
        >
          {masterVolume}%
        </span>
      }
    >
      <div className="zoun-surface flex shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-2">
        <span className="w-14 shrink-0 text-xs font-semibold text-[var(--zoun-text)]">
          {t.audio.master}
        </span>
        <Slider
          label={t.audio.masterVolume}
          value={masterVolume}
          suffix="%"
          onChange={onMasterVolumeChange}
        />
        {onToggleMasterMute && (
          <IconButton
            label={masterMuted ? t.audio.unmuteMaster : t.audio.muteMaster}
            icon={masterMuted ? VolumeX : Volume2}
            onClick={onToggleMasterMute}
            active={masterMuted}
            size="sm"
          />
        )}
      </div>

      {apps.length > 0 && (
        <ul className="zoun-scroll mt-2 max-h-[140px] space-y-1.5 overflow-y-auto px-1.5 py-1">
          {apps.map((app) => (
            <li
              key={app.id}
              className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 transition-colors hover:bg-[var(--zoun-surface-subtle)]"
            >
              <AppBadge app={app} />
              <Slider
                label={t.audio.appVolume(app.name)}
                value={app.volume}
                suffix="%"
                onChange={(value) => onAppVolumeChange(app.id, value)}
              />
              <IconButton
                label={app.muted ? t.audio.unmuteApp(app.name) : t.audio.muteApp(app.name)}
                icon={app.muted ? VolumeX : Volume2}
                onClick={() => onToggleAppMute(app.id)}
                active={app.muted}
                size="sm"
              />
            </li>
          ))}
        </ul>
      )}
    </WidgetCard>
  )
}
