import { Music2, Pause, Play, SkipBack, SkipForward, Volume2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getIconAttrs, useIconStyle } from '../../lib/iconStyle'
import { useI18n } from '../../lib/i18n'
import type { Track } from '../../lib/types'
import { IconButton } from '../IconButton'
import { Slider } from '../Slider'
import { WidgetCard } from '../WidgetCard'

interface NowPlayingWidgetProps {
  track: Track
  volume?: number
  onTogglePlay: () => void
  onNext: () => void
  onPrevious: () => void
  onVolumeChange: (value: number) => void
}

function formatTime(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(safeSeconds / 60)
  return `${minutes}:${String(safeSeconds % 60).padStart(2, '0')}`
}

export function NowPlayingWidget({
  track,
  volume: volumeProp,
  onTogglePlay,
  onNext,
  onPrevious,
  onVolumeChange,
}: NowPlayingWidgetProps) {
  const [volume, setVolume] = useState(volumeProp ?? 100)
  const [imgFailed, setImgFailed] = useState(false)
  const iconStyle = useIconStyle()
  const iconAttrs = getIconAttrs(iconStyle)
  const { t } = useI18n()

  useEffect(() => {
    if (volumeProp !== undefined) {
      setVolume(volumeProp)
    }
  }, [volumeProp])

  useEffect(() => {
    setImgFailed(false)
  }, [track.thumbnail])

  const showThumbnail = Boolean(track.thumbnail) && !imgFailed

  const progress =
    track.duration > 0
      ? Math.min(100, Math.max(0, (track.progress / track.duration) * 100))
      : 0

  function handleVolumeChange(value: number) {
    setVolume(value)
    onVolumeChange(value)
  }

  const equalizer = track.isPlaying ? (
    <div aria-hidden="true" className="flex h-3 items-end gap-0.5">
      <span className="zoun-eq-1 h-3 w-0.5 rounded-full bg-[var(--zoun-accent)]" />
      <span className="zoun-eq-2 h-3 w-0.5 rounded-full bg-[var(--zoun-accent)]" />
      <span className="zoun-eq-3 h-3 w-0.5 rounded-full bg-[var(--zoun-accent)]" />
    </div>
  ) : null

  return (
    <WidgetCard
      title={t.nowPlaying.title}
      icon={Music2}
      headerRight={equalizer}
      className="shrink-0"
      overflowVisible
    >
      <div className="flex items-center gap-3">
        <div
          className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-[var(--zoun-card-border)] shadow-sm"
          style={
            showThumbnail
              ? undefined
              : {
                  background:
                    'linear-gradient(135deg, var(--zoun-accent), color-mix(in srgb, var(--zoun-accent) 45%, #0ea5e9))',
                }
          }
        >
          {showThumbnail ? (
            <img
              src={track.thumbnail ?? undefined}
              alt={t.nowPlaying.coverArtAlt(track.title)}
              onError={() => setImgFailed(true)}
              className="size-full object-cover"
            />
          ) : (
            <>
              <div className="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent" />
              <Music2 aria-hidden="true" className="relative size-5 text-white" {...iconAttrs} />
            </>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="zoun-track-title font-display truncate text-sm font-semibold text-[var(--zoun-text)]">
            {track.title || t.nowPlaying.nothingPlaying}
          </p>
          <p className="truncate text-xs text-[var(--zoun-text-muted)]">
            {track.artist
              ? `${track.artist}${track.album ? ` · ${track.album}` : ''}`
              : t.nowPlaying.noActivePlayer}
          </p>

          <div className="mt-2">
            <div
              role="progressbar"
              aria-label={t.nowPlaying.trackProgress}
              aria-valuemin={0}
              aria-valuemax={track.duration}
              aria-valuenow={track.progress}
              className="h-1 overflow-hidden rounded-full bg-[var(--zoun-track-bg)]"
            >
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${progress}%`,
                  background: 'var(--zoun-accent)',
                }}
              />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-[var(--zoun-text-faint)]">
              <span>{formatTime(track.progress)}</span>
              <span>{formatTime(track.duration)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3 py-1">
        <div className="flex items-center gap-1.5">
          <IconButton
            label={t.nowPlaying.previousTrack}
            icon={SkipBack}
            onClick={onPrevious}
            variant="media"
            size="sm"
          />
          <IconButton
            label={track.isPlaying ? t.nowPlaying.pause : t.nowPlaying.play}
            icon={track.isPlaying ? Pause : Play}
            onClick={onTogglePlay}
            active
            variant="media"
            size="md"
            defaultFocus
            focusKey="now-playing-toggle"
          />
          <IconButton
            label={t.nowPlaying.nextTrack}
            icon={SkipForward}
            onClick={onNext}
            variant="media"
            size="sm"
          />
        </div>

        <div className="flex flex-1 items-center gap-2">
          <Volume2
            aria-hidden="true"
            className="size-3.5 shrink-0 text-[var(--zoun-text-muted)]"
            {...iconAttrs}
          />
          <Slider label={t.nowPlaying.volume} value={volume} onChange={handleVolumeChange} />
        </div>
      </div>
    </WidgetCard>
  )
}
