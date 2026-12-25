import { LayoutGrid, Settings, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  GAMEPAD_DOM_EVENT,
  gamepadActionToButtonId,
  type GamepadAction,
  type GamepadAnalogEvent,
} from '../lib/gamepad'
import {
  DEFAULT_GAMEPAD_BINDINGS,
  resolveBoundAction,
  type GamepadBindings,
} from '../lib/gamepadSettings'
import { getIconAttrs, useIconStyle } from '../lib/iconStyle'
import { useI18n } from '../lib/i18n'
import { DEFAULT_LAYOUT } from '../lib/layout'
import type {
  AudioApp,
  DiscordChannelPreview,
  DiscordMember,
  DiscordStatus,
  EditableWidgetLayout,
  QuickBarSettings,
  Track,
  WidgetId,
} from '../lib/types'
import type { VisibilityPhase } from '../lib/visibility'
import { useFocusNavigation } from '../hooks/useFocusNavigation'
import { GridEditor } from './GridEditor'
import { ZounLogo } from './ZounLogo'
import { AudioWidget } from './widgets/AudioWidget'
import { DiscordWidget } from './widgets/DiscordWidget'
import { NowPlayingWidget } from './widgets/NowPlayingWidget'

interface QuickBarProps {
  phase: VisibilityPhase
  track: Track
  members: DiscordMember[]
  audio: AudioApp[]
  settings: QuickBarSettings
  masterVolume: number
  masterMuted?: boolean
  trackVolume?: number
  gamepadBindings?: GamepadBindings
  selfMuted: boolean
  selfDeafened: boolean
  discordStatus?: DiscordStatus
  discordChannelId?: string | null
  discordChannelName?: string | null
  discordGuildName?: string | null
  discordIsPrivate?: boolean
  discordConnectionState?: string | null
  discordPingMs?: number | null
  quickChannelPreviews?: DiscordChannelPreview[]
  quickChannelsLoading?: boolean
  allRoomsOpen?: boolean
  watchedGuildCount?: number
  activeChannels?: DiscordChannelPreview[]
  activeChannelsLoading?: boolean
  activeChannelsCount?: number | null
  pinnedChannelIds?: string[]
  onJoinDiscordVoice?: (channelId: string) => void
  onRefreshQuickChannels?: () => void
  onToggleAllRooms?: () => void
  onCloseAllRooms?: () => void
  onRefreshActiveChannels?: () => void
  onTogglePinChannel?: (channelId: string) => void
  layout?: EditableWidgetLayout[]
  editMode?: boolean
  onRequestClose: () => void
  onOpenSettings: () => void
  onEnterEdit?: () => void
  onEditDone?: () => void
  onMoveLayout?: (id: WidgetId, dir: 'up' | 'down') => void
  onToggleLayout?: (id: WidgetId) => void
  onTogglePlay: () => void
  onNext: () => void
  onPrevious: () => void
  onTrackVolumeChange: (value: number) => void
  onToggleMute: () => void
  onToggleDeafen: () => void
  onLeaveDiscordVoice?: () => void
  onMemberVolumeChange: (id: string, value: number) => void
  onMemberMuteToggle?: (id: string) => void
  onMasterVolumeChange: (value: number) => void
  onToggleMasterMute?: () => void
  onAppVolumeChange: (id: string, value: number) => void
  onToggleAppMute: (id: string) => void
}

function formatClock(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

export function QuickBar({
  phase,
  track,
  members,
  audio,
  selfMuted,
  selfDeafened,
  discordStatus,
  discordChannelId,
  discordChannelName,
  discordGuildName,
  discordIsPrivate = false,
  discordConnectionState,
  discordPingMs,
  quickChannelPreviews = [],
  quickChannelsLoading = false,
  allRoomsOpen = false,
  watchedGuildCount = 0,
  activeChannels = [],
  activeChannelsLoading = false,
  activeChannelsCount = null,
  pinnedChannelIds = [],
  onJoinDiscordVoice,
  onRefreshQuickChannels,
  onToggleAllRooms,
  onCloseAllRooms,
  onRefreshActiveChannels,
  onTogglePinChannel,
  masterVolume,
  masterMuted = false,
  trackVolume,
  gamepadBindings = DEFAULT_GAMEPAD_BINDINGS,
  layout,
  editMode = false,
  onRequestClose,
  onOpenSettings,
  onEnterEdit,
  onEditDone,
  onMoveLayout,
  onToggleLayout,
  onTogglePlay,
  onNext,
  onPrevious,
  onTrackVolumeChange,
  onToggleMute,
  onToggleDeafen,
  onLeaveDiscordVoice,
  onMemberVolumeChange,
  onMemberMuteToggle,
  onMasterVolumeChange,
  onToggleMasterMute,
  onAppVolumeChange,
  onToggleAppMute,
}: QuickBarProps) {
  const containerRef = useRef<HTMLElement>(null)
  const iconStyle = useIconStyle()
  const iconAttrs = getIconAttrs(iconStyle)
  const { t } = useI18n()
  const [clock, setClock] = useState(() => formatClock(new Date()))
  const navigationEnabled = phase === 'open' || phase === 'entering'

  useFocusNavigation(containerRef, {
    enabled: navigationEnabled,
    onEscape:
      editMode && onEditDone
        ? onEditDone
        : allRoomsOpen && onCloseAllRooms
          ? onCloseAllRooms
          : onRequestClose,
  })

  useEffect(() => {
    if (!navigationEnabled) return
    setClock(formatClock(new Date()))
    const id = window.setInterval(() => {
      setClock(formatClock(new Date()))
    }, 10_000)
    return () => window.clearInterval(id)
  }, [navigationEnabled])

  useEffect(() => {
    if (!navigationEnabled || editMode) return
    function onGamepadBind(event: Event) {
      const detail = (event as CustomEvent<GamepadAction | GamepadAnalogEvent>).detail
      if (typeof detail !== 'string') return

      if (detail === 'media-previous') {
        onPrevious()
        return
      }
      if (detail === 'media-toggle') {
        onTogglePlay()
        return
      }
      if (detail === 'media-next') {
        onNext()
        return
      }

      const buttonId = gamepadActionToButtonId(detail)
      if (!buttonId) return
      const boundAction = resolveBoundAction(gamepadBindings, buttonId)
      if (!boundAction) return

      switch (boundAction) {
        case 'mediaToggle':
          onTogglePlay()
          break
        case 'mediaPrevious':
          onPrevious()
          break
        case 'mediaNext':
          onNext()
          break
        case 'discordMute':
          onToggleMute()
          break
        case 'discordDeafen':
          onToggleDeafen()
          break
        case 'discordLeave':
          onLeaveDiscordVoice?.()
          break
        case 'masterMute':
          onToggleMasterMute?.()
          break
      }
    }
    window.addEventListener(GAMEPAD_DOM_EVENT, onGamepadBind)
    return () => window.removeEventListener(GAMEPAD_DOM_EVENT, onGamepadBind)
  }, [
    navigationEnabled,
    editMode,
    gamepadBindings,
    onPrevious,
    onTogglePlay,
    onNext,
    onToggleMute,
    onToggleDeafen,
    onLeaveDiscordVoice,
    onToggleMasterMute,
  ])

  if (phase === 'closed') return null

  const effectiveLayout =
    layout ?? DEFAULT_LAYOUT.map((w) => ({ ...w, visible: true }))

  const transitionClass =
    phase === 'leaving'
      ? 'translate-x-6 scale-[0.98] opacity-0 pointer-events-none'
      : 'translate-x-0 scale-100 opacity-100'

  if (editMode) {
    return (
      <main
        ref={containerRef}
        aria-label="Zoun"
        onClick={(event) => {
          if (event.target === event.currentTarget) onRequestClose()
        }}
        className={`flex h-full w-full items-center justify-end p-3 transition-all duration-200 ease-out ${transitionClass}`}
      >
        <div className="flex h-full w-full max-w-[456px] items-center">
          <GridEditor
            layout={effectiveLayout}
            onMove={onMoveLayout ?? (() => undefined)}
            onToggle={onToggleLayout ?? (() => undefined)}
            onDone={onEditDone ?? (() => undefined)}
          />
        </div>
      </main>
    )
  }

  return (
    <main
      ref={containerRef}
      aria-label="Zoun"
      onClick={(event) => {
        if (event.target === event.currentTarget) onRequestClose()
      }}
      className={`flex h-full w-full items-center justify-end p-3 transition-all duration-200 ease-out ${transitionClass}`}
    >
      <div className="zoun-dock relative z-10 flex max-h-full w-full max-w-[456px] shrink-0 flex-col overflow-hidden px-[26px] py-7">
        <header className="mb-3 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 py-0.5">
          {/* Izquierda: Logo + marca Zoun a la altura de la píldora de acciones */}
          <div className="flex min-w-0 items-center gap-2">
            <ZounLogo size={36} className="shrink-0" />
            <h1 className="zoun-brand-title font-display text-[28px] font-bold leading-none tracking-tight text-[var(--zoun-text)]">
              Zoun
            </h1>
          </div>

          {/* Centro: Reloj en vivo sin píldora a la altura de la píldora de acciones */}
          <time
            aria-label={t.quickBar.currentTime}
            className="zoun-clock flex h-9 items-center justify-center font-mono text-[26px] font-bold leading-none tabular-nums tracking-tight text-[var(--zoun-text)]"
          >
            {clock}
          </time>

          {/* Derecha: Píldora translúcida de acciones */}
          <div className="flex justify-end">
            <div className="zoun-pill flex h-9 items-center gap-0.5 rounded-full p-1">
              <button
                type="button"
                data-focusable="true"
                aria-label={t.quickBar.settings}
                onClick={onOpenSettings}
                className="grid size-7 place-items-center rounded-full text-[var(--zoun-text-muted)] transition-colors hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
              >
                <Settings aria-hidden="true" className="size-3.5" {...iconAttrs} />
              </button>
              {onEnterEdit && (
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={t.quickBar.editGrid}
                  onClick={onEnterEdit}
                  className="grid size-7 place-items-center rounded-full text-[var(--zoun-text-muted)] transition-colors hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
                >
                  <LayoutGrid aria-hidden="true" className="size-3.5" {...iconAttrs} />
                </button>
              )}
              <button
                type="button"
                data-focusable="true"
                aria-label={t.quickBar.closeMenu}
                onClick={onRequestClose}
                className="grid size-7 place-items-center rounded-full text-[var(--zoun-text-muted)] transition-colors hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
              >
                <X aria-hidden="true" className="size-3.5" {...iconAttrs} />
              </button>
            </div>
          </div>
        </header>

        <div className="zoun-dock-cards -mx-3 -mb-5 -mt-1 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-3 pb-5 pt-1">
          {effectiveLayout
            .filter((w) => w.id !== 'header' && w.visible)
            .map((widget) => {
              switch (widget.id) {
                case 'now-playing':
                  return (
                    <NowPlayingWidget
                      key={widget.id}
                      track={track}
                      volume={trackVolume ?? masterVolume}
                      onTogglePlay={onTogglePlay}
                      onNext={onNext}
                      onPrevious={onPrevious}
                      onVolumeChange={onTrackVolumeChange}
                    />
                  )
                case 'discord':
                  return (
                    <DiscordWidget
                      key={widget.id}
                      status={discordStatus}
                      channelId={discordChannelId}
                      channelName={discordChannelName ?? null}
                      guildName={discordGuildName}
                      isPrivate={discordIsPrivate}
                      connectionState={discordConnectionState}
                      pingMs={discordPingMs}
                      members={members}
                      quickChannels={quickChannelPreviews}
                      quickChannelsLoading={quickChannelsLoading}
                      selfMuted={selfMuted}
                      selfDeafened={selfDeafened}
                      onToggleMute={onToggleMute}
                      onToggleDeafen={onToggleDeafen}
                      onLeaveVoice={onLeaveDiscordVoice}
                      onJoinChannel={onJoinDiscordVoice}
                      onRefreshQuickChannels={onRefreshQuickChannels}
                      allRoomsOpen={allRoomsOpen}
                      watchedGuildCount={watchedGuildCount}
                      activeChannels={activeChannels}
                      activeChannelsLoading={activeChannelsLoading}
                      activeChannelsCount={activeChannelsCount}
                      pinnedChannelIds={pinnedChannelIds}
                      onToggleAllRooms={onToggleAllRooms}
                      onCloseAllRooms={onCloseAllRooms}
                      onRefreshActiveChannels={onRefreshActiveChannels}
                      onTogglePinChannel={onTogglePinChannel}
                      onMemberVolumeChange={onMemberVolumeChange}
                      onMemberMuteToggle={onMemberMuteToggle}
                      onOpenSettings={onOpenSettings}
                    />
                  )
                case 'audio':
                  return (
                    <AudioWidget
                      key={widget.id}
                      masterVolume={masterVolume}
                      masterMuted={masterMuted}
                      apps={audio}
                      onMasterVolumeChange={onMasterVolumeChange}
                      onToggleMasterMute={onToggleMasterMute}
                      onAppVolumeChange={onAppVolumeChange}
                      onToggleAppMute={onToggleAppMute}
                    />
                  )
                default:
                  return null
              }
            })}
        </div>
      </div>
    </main>
  )
}
