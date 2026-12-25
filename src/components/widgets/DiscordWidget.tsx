import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRightLeft,
  HeadphoneOff,
  Headphones,
  MessagesSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Pin,
  RefreshCw,
  Settings,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { getIconAttrs, useIconStyle } from '../../lib/iconStyle'
import { useI18n } from '../../lib/i18n'
import { MAX_DISCORD_PINNED_CHANNELS } from '../../lib/settings'
import type {
  DiscordChannelPreview,
  DiscordChannelPreviewMember,
  DiscordMember,
  DiscordStatus,
} from '../../lib/types'
import { Slider } from '../Slider'
import { WidgetCard } from '../WidgetCard'

interface DiscordWidgetProps {
  status?: DiscordStatus
  channelId?: string | null
  channelName: string | null
  guildName?: string | null
  isPrivate?: boolean
  connectionState?: string | null
  pingMs?: number | null
  members: DiscordMember[]
  quickChannels?: DiscordChannelPreview[]
  quickChannelsLoading?: boolean
  selfMuted: boolean
  selfDeafened: boolean
  onToggleMute: () => void
  onToggleDeafen: () => void
  onLeaveVoice?: () => void
  onJoinChannel?: (channelId: string) => void
  onRefreshQuickChannels?: () => void
  onMemberVolumeChange: (id: string, value: number) => void
  onMemberMuteToggle?: (id: string) => void
  onOpenSettings?: () => void
  allRoomsOpen?: boolean
  watchedGuildCount?: number
  activeChannels?: DiscordChannelPreview[]
  activeChannelsLoading?: boolean
  activeChannelsCount?: number | null
  pinnedChannelIds?: string[]
  onToggleAllRooms?: () => void
  onCloseAllRooms?: () => void
  onRefreshActiveChannels?: () => void
  onTogglePinChannel?: (channelId: string) => void
}

function MemberAvatar({ member }: { member: DiscordMember }) {
  const [imgFailed, setImgFailed] = useState(false)
  const initial = member.name.trim().charAt(0).toUpperCase() || '?'
  const showImage = Boolean(member.avatarUrl) && !imgFailed

  return (
    <div
      className={`relative grid size-7 shrink-0 place-items-center overflow-hidden rounded-full text-xs font-semibold text-white transition-shadow ${
        member.speaking ? 'zoun-speaking-ring' : 'ring-1 ring-[var(--zoun-card-border)]'
      }`}
      style={showImage ? undefined : { backgroundColor: member.color }}
    >
      {showImage ? (
        <img
          src={member.avatarUrl ?? undefined}
          alt=""
          onError={() => setImgFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </div>
  )
}

function isReconnectingState(connectionState?: string | null): boolean {
  if (!connectionState) return false
  const upper = connectionState.toUpperCase()
  return upper !== 'RTC_CONNECTED' && upper !== 'CONNECTED' && upper !== 'VOICE_CONNECTED'
}

function getPingBadgeClass(pingMs: number | null | undefined, reconnecting: boolean): string {
  if (reconnecting || (typeof pingMs === 'number' && pingMs > 150)) {
    return 'zoun-discord-ping-bad'
  }
  if (typeof pingMs === 'number' && pingMs >= 80) {
    return 'zoun-discord-ping-warn'
  }
  return 'zoun-discord-ping-good'
}

function MiniAvatar({ member }: { member: DiscordChannelPreviewMember }) {
  const [imgFailed, setImgFailed] = useState(false)
  const initial = member.name.trim().charAt(0).toUpperCase() || '?'
  const showImage = Boolean(member.avatarUrl) && !imgFailed

  return (
    <span
      title={member.name}
      className="grid size-5 shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--zoun-card-bg)] text-[10px] font-semibold text-white"
      style={showImage ? undefined : { backgroundColor: member.color }}
    >
      {showImage ? (
        <img
          src={member.avatarUrl ?? undefined}
          alt=""
          onError={() => setImgFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </span>
  )
}

function QuickChannelRow({
  channel,
  onJoin,
}: {
  channel: DiscordChannelPreview
  onJoin?: (channelId: string) => void
}) {
  const iconStyle = useIconStyle()
  const iconAttrs = getIconAttrs(iconStyle)
  const { t } = useI18n()
  const isPrivate = Boolean(channel.isPrivate)
  const displayName =
    isPrivate && (channel.nameIsFallback || channel.name === 'Llamada privada')
      ? t.discord.privateCall
      : channel.name
  const secondaryLabel = channel.guildName
    ? channel.guildName
    : isPrivate && displayName !== t.discord.privateCall
      ? t.discord.privateCall
      : null
  const visibleMembers = channel.members.slice(0, 4)
  const namesSummary =
    channel.members.length === 0
      ? t.discord.empty
      : channel.members
          .slice(0, 3)
          .map((m) => m.name)
          .join(', ') + (channel.members.length > 3 ? ` +${channel.members.length - 3}` : '')

  return (
    <button
      type="button"
      data-focusable="true"
      aria-label={t.discord.joinChannelAria(displayName)}
      onClick={() => onJoin?.(channel.id)}
      className="zoun-surface zoun-channel-row group flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-all hover:bg-[var(--zoun-surface-hover)]"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {isPrivate ? (
            <Phone
              aria-hidden="true"
              className="size-3.5 shrink-0 text-[var(--zoun-accent)]"
              {...iconAttrs}
            />
          ) : (
            <Volume2
              aria-hidden="true"
              className="size-3.5 shrink-0 text-[var(--zoun-accent)]"
              {...iconAttrs}
            />
          )}
          <span className="truncate text-xs font-medium text-[var(--zoun-text)]">
            {displayName}
          </span>
          {secondaryLabel && (
            <span className="truncate text-[10px] text-[var(--zoun-text-faint)]">
              · {secondaryLabel}
            </span>
          )}
        </div>
        <div className="mt-1 flex items-center gap-1.5 pl-5">
          {visibleMembers.length > 0 && (
            <div className="flex -space-x-1.5">
              {visibleMembers.map((m) => (
                <MiniAvatar key={m.id} member={m} />
              ))}
            </div>
          )}
          <span className="truncate text-[11px] text-[var(--zoun-text-muted)]">{namesSummary}</span>
        </div>
      </div>

      <span
        className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
          channel.members.length > 0
            ? 'zoun-accent-soft'
            : 'bg-[var(--zoun-card-bg)] text-[var(--zoun-text-faint)]'
        }`}
      >
        {channel.members.length}
      </span>
    </button>
  )
}

export function DiscordWidget({
  status = 'disconnected',
  channelId,
  channelName,
  guildName,
  isPrivate = false,
  connectionState,
  pingMs,
  members,
  quickChannels = [],
  quickChannelsLoading = false,
  selfMuted,
  selfDeafened,
  onToggleMute,
  onToggleDeafen,
  onLeaveVoice,
  onJoinChannel,
  onRefreshQuickChannels,
  onMemberVolumeChange,
  onMemberMuteToggle,
  onOpenSettings,
  allRoomsOpen = false,
  watchedGuildCount = 0,
  activeChannels = [],
  activeChannelsLoading = false,
  activeChannelsCount = null,
  pinnedChannelIds = [],
  onToggleAllRooms,
  onCloseAllRooms,
  onRefreshActiveChannels,
  onTogglePinChannel,
}: DiscordWidgetProps) {
  const [showSwitcher, setShowSwitcher] = useState(false)
  const iconStyle = useIconStyle()
  const iconAttrs = getIconAttrs(iconStyle)
  const { t } = useI18n()
  const reconnecting = isReconnectingState(connectionState)
  const showPingBadge = status === 'connected' && (reconnecting || typeof pingMs === 'number')
  const otherQuickChannels = quickChannels.filter((ch) => ch.id !== channelId)
  const displayActiveChannelName =
    isPrivate && channelName === 'Llamada privada'
      ? t.discord.privateCall
      : (channelName ?? t.discord.voiceChannelFallback)
  const activeSubtitle =
    guildName ||
    (isPrivate && displayActiveChannelName !== t.discord.privateCall
      ? t.discord.privateCall
      : null)

  const canShowAllRooms =
    (status === 'connected' || status === 'no-channel') && Boolean(onToggleAllRooms)
  const showingAllRooms = allRoomsOpen && canShowAllRooms

  const voiceControls = (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        data-focusable="true"
        aria-label={selfMuted ? t.discord.unmuteMic : t.discord.muteMic}
        aria-pressed={selfMuted}
        onClick={onToggleMute}
        className={`grid size-8 place-items-center rounded-lg transition-colors ${
          selfMuted ? 'zoun-discord-btn-danger' : 'zoun-discord-btn'
        }`}
      >
        {selfMuted ? (
          <MicOff aria-hidden="true" className="size-3.5" {...iconAttrs} />
        ) : (
          <Mic aria-hidden="true" className="size-3.5" {...iconAttrs} />
        )}
      </button>

      <button
        type="button"
        data-focusable="true"
        aria-label={selfDeafened ? t.discord.undeafen : t.discord.deafen}
        aria-pressed={selfDeafened}
        onClick={onToggleDeafen}
        className={`grid size-8 place-items-center rounded-lg transition-colors ${
          selfDeafened ? 'zoun-discord-btn-danger' : 'zoun-discord-btn'
        }`}
      >
        {selfDeafened ? (
          <HeadphoneOff aria-hidden="true" className="size-3.5" {...iconAttrs} />
        ) : (
          <Headphones aria-hidden="true" className="size-3.5" {...iconAttrs} />
        )}
      </button>

      {status === 'connected' && onLeaveVoice && (
        <button
          type="button"
          data-focusable="true"
          aria-label={t.discord.leaveCall}
          onClick={onLeaveVoice}
          className="zoun-discord-btn-leave grid size-8 place-items-center rounded-lg transition-colors"
        >
          <PhoneOff aria-hidden="true" className="size-3.5" {...iconAttrs} />
        </button>
      )}
    </div>
  )

  const shouldExpand =
    showingAllRooms ||
    status === 'connected' ||
    (status === 'no-channel' && (quickChannels.length > 0 || quickChannelsLoading))

  // Agrupar salas activas por comunidad cuando está abierta la vista «Todos»
  const activeGroups: { guildName: string; items: DiscordChannelPreview[] }[] = []
  if (showingAllRooms) {
    for (const ch of activeChannels) {
      const label = ch.guildName?.trim() || t.activeDrawer.serverFallback
      const existing = activeGroups.find((g) => g.guildName === label)
      if (existing) {
        existing.items.push(ch)
      } else {
        activeGroups.push({ guildName: label, items: [ch] })
      }
    }
  }

  const headerRight = showingAllRooms ? (
    <div className="flex items-center gap-1.5">
      {watchedGuildCount > 0 && onRefreshActiveChannels && (
        <button
          type="button"
          data-focusable="true"
          aria-label={t.activeDrawer.refreshAria}
          onClick={onRefreshActiveChannels}
          className="zoun-discord-btn grid size-6 place-items-center rounded-lg transition-colors"
        >
          <RefreshCw
            aria-hidden="true"
            className={`size-3 ${activeChannelsLoading ? 'animate-spin' : ''}`}
            {...iconAttrs}
          />
        </button>
      )}
      <button
        type="button"
        data-focusable="true"
        aria-label={t.activeDrawer.backToChatAria}
        onClick={onCloseAllRooms ?? onToggleAllRooms}
        className="zoun-accent-soft inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-medium transition-colors hover:brightness-110"
      >
        <ArrowLeft aria-hidden="true" className="size-2.5" {...iconAttrs} />
        <span>{t.activeDrawer.backBtn}</span>
      </button>
    </div>
  ) : canShowAllRooms ? (
    <button
      type="button"
      data-focusable="true"
      aria-label={t.discord.openAllPanel}
      aria-expanded={false}
      onClick={onToggleAllRooms}
      className="zoun-discord-btn inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-medium transition-colors"
    >
      <Users aria-hidden="true" className="size-2.5" {...iconAttrs} />
      <span>{t.discord.allBtn}</span>
      {activeChannelsCount !== null && activeChannelsCount > 0 && (
        <span className="font-mono text-[10px] tabular-nums">({activeChannelsCount})</span>
      )}
    </button>
  ) : undefined

  const cardTitle = showingAllRooms
    ? activeChannels.length > 0
      ? `${t.activeDrawer.title} (${activeChannels.length})`
      : t.activeDrawer.title
    : t.discord.title

  return (
    <WidgetCard
      title={cardTitle}
      icon={showingAllRooms ? Users : MessagesSquare}
      headerRight={headerRight}
      className={shouldExpand ? 'min-h-[220px] flex-1' : 'shrink-0'}
      contentClassName={shouldExpand ? 'flex flex-1 flex-col p-1 -m-1' : 'flex flex-col p-1 -m-1'}
    >
      {showingAllRooms ? (
        <div className="zoun-scroll flex min-h-0 flex-1 flex-col space-y-2.5 overflow-y-auto p-1">
          {watchedGuildCount === 0 ? (
            <div className="zoun-surface space-y-2 rounded-xl px-3 py-3 text-center">
              <p className="text-xs font-medium text-[var(--zoun-text)]">
                {t.activeDrawer.noGuildsTitle}
              </p>
              <p className="text-[11px] leading-snug text-[var(--zoun-text-muted)]">
                {t.activeDrawer.noGuildsHint}
              </p>
              {onOpenSettings && (
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={t.activeDrawer.selectGuildsAria}
                  onClick={() => {
                    onCloseAllRooms?.()
                    onOpenSettings()
                  }}
                  className="zoun-accent-bg inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-white hover:brightness-110"
                >
                  <Settings aria-hidden="true" className="size-3.5" {...iconAttrs} />
                  {t.activeDrawer.openSettingsBtn}
                </button>
              )}
            </div>
          ) : activeChannelsLoading && activeChannels.length === 0 ? (
            <div className="zoun-surface rounded-xl px-3 py-3 text-center">
              <p className="text-xs text-[var(--zoun-text-muted)]">{t.activeDrawer.loading}</p>
            </div>
          ) : activeChannels.length === 0 ? (
            <div className="zoun-surface rounded-xl px-3 py-3 text-center">
              <p className="text-xs font-medium text-[var(--zoun-text-secondary)]">
                {t.activeDrawer.emptyTitle}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-[var(--zoun-text-faint)]">
                {t.activeDrawer.emptyHint}
              </p>
            </div>
          ) : (
            activeGroups.map((group) => (
              <section key={group.guildName} className="space-y-1.5">
                <h3 className="truncate px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--zoun-accent)]">
                  {group.guildName}
                </h3>

                <ul className="space-y-1.5">
                  {group.items.map((ch) => {
                    const pinned = pinnedChannelIds.includes(ch.id)
                    const pinDisabled =
                      !pinned && pinnedChannelIds.length >= MAX_DISCORD_PINNED_CHANNELS
                    const isCurrent = channelId === ch.id
                    const namesSummary =
                      ch.members
                        .slice(0, 3)
                        .map((m) => m.name)
                        .join(', ') + (ch.members.length > 3 ? ` +${ch.members.length - 3}` : '')

                    return (
                      <li
                        key={ch.id}
                        className={`zoun-surface zoun-channel-row space-y-1.5 rounded-xl px-2.5 py-2 transition-all ${
                          isCurrent ? 'zoun-discord-current-channel' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <Volume2
                              aria-hidden="true"
                              className={`size-3.5 shrink-0 ${
                                isCurrent
                                  ? 'text-[var(--discord-green)]'
                                  : 'text-[var(--zoun-accent)]'
                              }`}
                              {...iconAttrs}
                            />
                            <span className="truncate text-xs font-medium text-[var(--zoun-text)]">
                              {ch.name}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {onTogglePinChannel && (
                              <button
                                type="button"
                                data-focusable="true"
                                disabled={pinDisabled}
                                aria-label={
                                  pinned
                                    ? t.activeDrawer.unpinChannelAria(ch.name)
                                    : t.activeDrawer.pinChannelAria(ch.name)
                                }
                                aria-pressed={pinned}
                                onClick={() => onTogglePinChannel(ch.id)}
                                className={`grid size-6 place-items-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                                  pinned ? 'zoun-accent-soft' : 'zoun-discord-btn'
                                }`}
                              >
                                <Pin aria-hidden="true" className="size-3" {...iconAttrs} />
                              </button>
                            )}

                            <button
                              type="button"
                              data-focusable="true"
                              disabled={isCurrent}
                              aria-label={t.activeDrawer.joinChannelAria(ch.name)}
                              onClick={() => {
                                onJoinChannel?.(ch.id)
                                onCloseAllRooms?.()
                              }}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                isCurrent
                                  ? 'zoun-discord-ping-good border'
                                  : 'zoun-accent-bg text-white hover:brightness-110'
                              }`}
                            >
                              {isCurrent ? t.activeDrawer.here : t.activeDrawer.join}
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <div className="flex -space-x-1.5">
                            {ch.members.slice(0, 4).map((m) => (
                              <MiniAvatar key={m.id} member={m} />
                            ))}
                          </div>
                          <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--zoun-text-muted)]">
                            {namesSummary}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--zoun-text-faint)]">
                            {ch.members.length}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
      ) : (
        <>
          {status === 'disconnected' && (
            <div className="zoun-surface rounded-xl px-3 py-2.5">
              <p className="text-xs font-medium text-[var(--zoun-text-secondary)]">
                {t.discord.disconnectedTitle}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--zoun-text-muted)]">
                {t.discord.disconnectedHint}
              </p>
            </div>
          )}

          {(status === 'unconfigured' || status === 'needs-auth') && (
            <div className="zoun-accent-soft flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold">
                  {status === 'unconfigured'
                    ? t.discord.unconfiguredTitle
                    : t.discord.needsAuthTitle}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--zoun-text-muted)]">
                  {status === 'unconfigured'
                    ? t.discord.unconfiguredHint
                    : t.discord.needsAuthHint}
                </p>
              </div>
              {onOpenSettings && (
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={t.discord.openSettingsAria}
                  onClick={onOpenSettings}
                  className="zoun-accent-bg flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white hover:brightness-110"
                >
                  <Settings aria-hidden="true" className="size-3.5" {...iconAttrs} />
                  {t.discord.settingsBtn}
                </button>
              )}
            </div>
          )}

          {status === 'authorizing' && (
            <div className="zoun-accent-soft rounded-xl px-3 py-2.5">
              <p className="text-xs font-semibold">{t.discord.authorizingTitle}</p>
              <p className="mt-0.5 text-[11px] text-[var(--zoun-text-muted)]">
                {t.discord.authorizingHint}
              </p>
            </div>
          )}

          {status === 'no-channel' && (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
              <div className="zoun-surface flex shrink-0 items-center justify-between gap-3 rounded-xl px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--zoun-text)]">
                    {t.discord.noChannelTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--zoun-text-muted)]">
                    {quickChannels.length > 0
                      ? t.discord.noChannelPickHint
                      : t.discord.noChannelJoinHint}
                  </p>
                </div>
                {voiceControls}
              </div>

              {(quickChannels.length > 0 || quickChannelsLoading) && (
                <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
                  <div className="flex shrink-0 items-center justify-between px-0.5">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--zoun-text-faint)]">
                      {t.discord.quickChannels}
                    </span>
                    {onRefreshQuickChannels && (
                      <button
                        type="button"
                        data-focusable="true"
                        aria-label={t.discord.refreshQuickChannels}
                        onClick={onRefreshQuickChannels}
                        className="grid size-6 place-items-center rounded-full text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
                      >
                        <RefreshCw
                          aria-hidden="true"
                          className={`size-3 ${quickChannelsLoading ? 'animate-spin' : ''}`}
                          {...iconAttrs}
                        />
                      </button>
                    )}
                  </div>

                  {quickChannels.length > 0 && (
                    <div className="zoun-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto p-1">
                      {quickChannels.map((ch) => (
                        <QuickChannelRow key={ch.id} channel={ch} onJoin={onJoinChannel} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {status === 'connected' && (
            <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
              <div className="zoun-discord-voice-bar flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full bg-[var(--discord-green-dot)]"
                    />
                    <p className="truncate text-xs font-semibold text-[var(--discord-green)]">
                      {displayActiveChannelName}
                    </p>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--zoun-text-muted)]">
                      ({members.length})
                    </span>
                    {showPingBadge && (
                      <span
                        aria-label={
                          reconnecting ? t.discord.reconnectingAria : t.discord.pingAria(pingMs)
                        }
                        className={`shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums leading-none ${getPingBadgeClass(
                          pingMs,
                          reconnecting,
                        )}`}
                      >
                        {reconnecting ? t.discord.reconnecting : `${pingMs} ms`}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 pl-3.5">
                    {activeSubtitle && (
                      <p className="truncate text-[11px] text-[var(--zoun-text-muted)]">
                        {activeSubtitle}
                      </p>
                    )}
                    {otherQuickChannels.length > 0 && onJoinChannel && (
                      <button
                        type="button"
                        data-focusable="true"
                        aria-label={t.discord.switchChannelAria}
                        aria-expanded={showSwitcher}
                        onClick={() => setShowSwitcher((v) => !v)}
                        className="zoun-discord-btn inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors"
                      >
                        <ArrowRightLeft aria-hidden="true" className="size-2.5" {...iconAttrs} />
                        {t.discord.switchBtn}
                      </button>
                    )}
                  </div>
                </div>
                {voiceControls}
              </div>

              {showSwitcher && otherQuickChannels.length > 0 && (
                <div className="zoun-scroll max-h-36 shrink-0 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] p-2">
                  {otherQuickChannels.map((ch) => (
                    <QuickChannelRow
                      key={ch.id}
                      channel={ch}
                      onJoin={(id) => {
                        setShowSwitcher(false)
                        onJoinChannel?.(id)
                      }}
                    />
                  ))}
                </div>
              )}

              {members.length > 0 && (
                <ul className="zoun-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto p-1">
                  {members.map((member) => (
                    <li
                      key={member.id}
                      className="zoun-surface grid grid-cols-2 items-center gap-2 rounded-xl px-2.5 py-1.5"
                    >
                      {/* Mitad izquierda: avatar + nombre + badges/estado */}
                      <div className="flex min-w-0 items-center gap-2">
                        <MemberAvatar member={member} />
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <span className="truncate text-xs font-medium text-[var(--zoun-text)]">
                            {member.name}
                          </span>
                          {member.isSelf && (
                            <span className="shrink-0 rounded bg-[var(--zoun-surface-hover)] px-1.5 py-0.5 text-[10px] text-[var(--zoun-text-muted)]">
                              {t.discord.you}
                            </span>
                          )}
                        </div>

                        {(member.muted || member.deafened) && (
                          <div className="flex shrink-0 items-center gap-1 text-[var(--zoun-text-muted)]">
                            {member.muted && (
                              <MicOff
                                aria-label={t.discord.memberMuted(member.name)}
                                className="size-3.5 text-[var(--discord-red)]"
                                {...iconAttrs}
                              />
                            )}
                            {member.deafened && (
                              <HeadphoneOff
                                aria-label={t.discord.memberDeafened(member.name)}
                                className="size-3.5 text-[var(--discord-red)]"
                                {...iconAttrs}
                              />
                            )}
                          </div>
                        )}
                      </div>

                      {/* Mitad derecha: mute local + slider de volumen */}
                      {!member.isSelf ? (
                        <div className="flex min-w-0 items-center gap-1.5">
                          {onMemberMuteToggle && (
                            <button
                              type="button"
                              data-focusable="true"
                              aria-label={
                                member.localMuted
                                  ? t.discord.unmuteMember(member.name)
                                  : t.discord.muteMember(member.name)
                              }
                              aria-pressed={Boolean(member.localMuted)}
                              onClick={() => onMemberMuteToggle(member.id)}
                              className={`grid size-6 shrink-0 place-items-center rounded-md transition-colors ${
                                member.localMuted ? 'zoun-discord-btn-danger' : 'zoun-discord-btn'
                              }`}
                            >
                              {member.localMuted ? (
                                <VolumeX aria-hidden="true" className="size-3.5" {...iconAttrs} />
                              ) : (
                                <Volume2 aria-hidden="true" className="size-3.5" {...iconAttrs} />
                              )}
                            </button>
                          )}
                          <Slider
                            label={t.discord.memberVolume(member.name)}
                            value={member.volume}
                            min={0}
                            max={200}
                            step={5}
                            suffix="%"
                            onChange={(value) => onMemberVolumeChange(member.id, value)}
                          />
                        </div>
                      ) : (
                        <div aria-hidden="true" />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </WidgetCard>
  )
}
