import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  Monitor,
  Moon,
  Pin,
  Play,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react'
import { useFocusNavigation } from '../hooks/useFocusNavigation'
import { ACCENT_PALETTES } from '../lib/accentColor'
import { TRANSLATIONS, useI18n } from '../lib/i18n'
import { getIconAttrs, useIconStyle } from '../lib/iconStyle'
import {
  DEFAULT_ACCENT,
  DEFAULT_FONT,
  DEFAULT_ICON_STYLE,
  FONT_MONO_STACKS,
  FONT_STACKS,
  KNOWN_MEDIA_SOURCES,
  MAX_DISCORD_PINNED_CHANNELS,
  MAX_DISCORD_WATCHED_GUILDS,
  addMediaPriorityItem,
  getMediaSourceLabel,
  moveMediaPriorityItem,
  removeMediaPriorityItem,
  resolveAccent,
  resolveDiscordPinnedChannelIds,
  resolveDiscordWatchedGuildIds,
  resolveFont,
  resolveIconStyle,
  resolveLanguage,
  resolveMediaPriorityList,
  resolveMediaSourceMode,
  toggleDiscordPinnedChannel,
  toggleDiscordWatchedGuild,
} from '../lib/settings'
import type {
  AccentColor,
  DiscordAuthInfo,
  DiscordGuild,
  DiscordVoiceChannelSummary,
  FontFamily,
  IconStyle,
  Language,
  MediaSessionInfo,
  MediaSourceMode,
  QuickBarSettings,
} from '../lib/types'
import type { QuickBarProfile } from '../lib/profiles'
import {
  GAMEPAD_CAPTURE_PREVIEW_EVENT,
  GAMEPAD_CAPTURE_RESULT_EVENT,
  formatBindButtonLabel,
  formatTriggerCombo,
  type ControllerFamily,
  type GamepadButtonId,
  type GamepadCaptureResult,
  type GamepadStatus,
  type GamepadTriggerButton,
} from '../lib/gamepad'
import {
  DEFAULT_GAMEPAD_BINDINGS,
  DEFAULT_GAMEPAD_SETTINGS,
  DEFAULT_TRIGGER_BUTTONS,
  GAMEPAD_BIND_METADATA,
  GAMEPAD_BUTTON_OPTIONS,
  GAMEPAD_TRIGGER_PRESETS,
  HOLD_STEP_MS,
  MAX_HOLD_MS,
  MIN_HOLD_MS,
  clampHoldMs,
  resolveBindings,
  resolveTriggerButtons,
  updateGamepadBinding,
  type GamepadBindAction,
  type GamepadSettings,
} from '../lib/gamepadSettings'
import { listenIfTauri } from '../lib/tauri'
import {
  DEFAULT_SHORTCUT_SETTINGS,
  formatKeyboardEventToShortcut,
  type GlobalShortcutSettings,
} from '../lib/shortcutSettings'

interface SettingsPanelProps {
  settings: QuickBarSettings
  onChange: (settings: QuickBarSettings) => void
  onBack: () => void
  onBackdropClick?: () => void
  gamepadSettings?: GamepadSettings
  onGamepadSettingsChange?: (settings: GamepadSettings) => void
  gamepadStatus?: GamepadStatus | null
  onSetGamepadCaptureMode?: (enabled: boolean) => Promise<void> | void
  discordAuthInfo?: DiscordAuthInfo | null
  onSaveDiscordCredentials?: (clientId: string, clientSecret?: string) => Promise<void> | void
  onAuthorizeDiscord?: () => Promise<void> | void
  onDisconnectDiscord?: () => Promise<void> | void
  onOpenDiscordPortal?: () => Promise<void> | void
  onListDiscordGuilds?: () => Promise<DiscordGuild[]>
  onListDiscordGuildChannels?: (
    guildId: string,
    guildName?: string,
  ) => Promise<DiscordVoiceChannelSummary[]>
  onListMediaSessions?: () => Promise<MediaSessionInfo[]>
  profiles?: QuickBarProfile[]
  activeProfileId?: string
  onProfileSelect?: (id: string) => void
  onProfileCreate?: (name: string) => void
  onProfileDuplicate?: (id: string) => void
  onProfileRename?: (id: string, newName: string) => void
  onProfileDelete?: (id: string) => void
  autostartEnabled?: boolean
  autostartError?: string | null
  onToggleAutostart?: (enabled: boolean) => Promise<void> | void
  shortcutSettings?: GlobalShortcutSettings
  onShortcutSettingsChange?: (settings: GlobalShortcutSettings) => void
  shortcutWarnings?: string[]
}

const ACCENT_OPTIONS: { id: AccentColor; swatch: string }[] = [
  {
    id: 'dynamic',
    swatch: 'linear-gradient(135deg, #ec4899, #8b5cf6 52%, #f97316)',
  },
  { id: 'violet', swatch: ACCENT_PALETTES.violet.hex },
  { id: 'cyan', swatch: ACCENT_PALETTES.cyan.hex },
  { id: 'emerald', swatch: ACCENT_PALETTES.emerald.hex },
  { id: 'amber', swatch: ACCENT_PALETTES.amber.hex },
  { id: 'rose', swatch: ACCENT_PALETTES.rose.hex },
]

const LANGUAGE_OPTIONS: { id: Language }[] = [{ id: 'es' }, { id: 'en' }]

const THEME_OPTIONS: {
  id: QuickBarSettings['theme']
  icon: typeof Monitor
}[] = [
  { id: 'system', icon: Monitor },
  { id: 'light', icon: Sun },
  { id: 'dark', icon: Moon },
]

const ICON_STYLE_OPTIONS: { id: IconStyle }[] = [
  { id: 'tactile' },
  { id: 'console' },
  { id: 'thin' },
]

const FONT_OPTIONS: {
  id: FontFamily
  label: string
  stack: string
  monoStack: string
  bodyStack?: string
}[] = [
  { id: 'sora', label: 'Sora', stack: FONT_STACKS.sora, monoStack: FONT_MONO_STACKS.sora },
  { id: 'exo2', label: 'Exo 2', stack: FONT_STACKS.exo2, monoStack: FONT_MONO_STACKS.exo2 },
  {
    id: 'michroma',
    label: 'Michroma',
    stack: FONT_STACKS.michroma,
    monoStack: FONT_MONO_STACKS.michroma,
    bodyStack: '"Inter", "Segoe UI Variable", system-ui, sans-serif',
  },
  { id: 'geist', label: 'Geist', stack: FONT_STACKS.geist, monoStack: FONT_MONO_STACKS.geist },
]

const MEDIA_MODE_OPTIONS: { id: MediaSourceMode }[] = [
  { id: 'auto' },
  { id: 'selected' },
  { id: 'priority' },
]

export function SettingsPanel({
  settings,
  onChange,
  onBack,
  onBackdropClick,
  gamepadSettings = DEFAULT_GAMEPAD_SETTINGS,
  onGamepadSettingsChange,
  gamepadStatus = null,
  onSetGamepadCaptureMode,
  discordAuthInfo = null,
  onSaveDiscordCredentials,
  onAuthorizeDiscord,
  onDisconnectDiscord,
  onOpenDiscordPortal,
  onListDiscordGuilds,
  onListDiscordGuildChannels,
  onListMediaSessions,
  profiles = [],
  activeProfileId = '',
  onProfileSelect,
  onProfileCreate,
  onProfileDuplicate,
  onProfileRename,
  onProfileDelete,
  autostartEnabled = false,
  autostartError = null,
  onToggleAutostart,
  shortcutSettings = DEFAULT_SHORTCUT_SETTINGS,
  onShortcutSettingsChange,
  shortcutWarnings = [],
}: SettingsPanelProps) {
  const containerRef = useRef<HTMLElement>(null)
  const iconStyle = useIconStyle()
  const iconAttrs = getIconAttrs(iconStyle)
  const i18n = useI18n()
  const currentLanguage = resolveLanguage(settings.language ?? i18n.language)
  const t = TRANSLATIONS[currentLanguage]
  const s = t.settings
  const [capturingShortcut, setCapturingShortcut] = useState<'primary' | 'secondary' | null>(null)
  const [capturingGamepad, setCapturingGamepad] = useState(false)
  const [gamepadCapturePreview, setGamepadCapturePreview] = useState<GamepadTriggerButton[]>([])
  const [gamepadCaptureFeedback, setGamepadCaptureFeedback] = useState<string | null>(null)
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameText, setRenameText] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [newProfileName, setNewProfileName] = useState('')
  const [discordClientId, setDiscordClientId] = useState(discordAuthInfo?.clientId ?? '')
  const [discordClientSecret, setDiscordClientSecret] = useState('')
  const [discordFeedback, setDiscordFeedback] = useState<string | null>(null)
  const [showDiscordGuide, setShowDiscordGuide] = useState(false)
  const [copiedRedirect, setCopiedRedirect] = useState(false)
  const [showCommunities, setShowCommunities] = useState(false)
  const [guildsLoading, setGuildsLoading] = useState(false)
  const [guildsError, setGuildsError] = useState<string | null>(null)
  const [guilds, setGuilds] = useState<DiscordGuild[]>([])
  const [expandedGuildId, setExpandedGuildId] = useState<string | null>(null)
  const [channelsByGuild, setChannelsByGuild] = useState<
    Record<string, DiscordVoiceChannelSummary[]>
  >({})
  const [loadingChannelsGuildId, setLoadingChannelsGuildId] = useState<string | null>(null)
  const [detectedMediaSessions, setDetectedMediaSessions] = useState<MediaSessionInfo[]>([])
  const [mediaSessionsLoading, setMediaSessionsLoading] = useState(false)

  useFocusNavigation(containerRef, {
    enabled: !capturingShortcut && !capturingGamepad,
    onEscape: () => {
      if (isRenaming) {
        setIsRenaming(false)
        return
      }
      if (isCreating) {
        setIsCreating(false)
        return
      }
      onBack()
    },
  })

  useEffect(() => {
    if (!discordAuthInfo) return
    setShowDiscordGuide(!discordAuthInfo.authorized)
  }, [discordAuthInfo?.authorized])

  const currentAccent = resolveAccent(settings.accent)
  const currentIconStyle = resolveIconStyle(settings.iconStyle)
  const currentFont = resolveFont(settings.font)
  const currentBindings = resolveBindings(gamepadSettings.bindings)
  const currentTriggerButtons = resolveTriggerButtons(gamepadSettings.triggerButtons)
  const controllerFamily: ControllerFamily = gamepadStatus?.connected
    ? (gamepadStatus.family ?? 'generic')
    : 'generic'
  const bindLabelFamily: ControllerFamily = gamepadStatus?.connected
    ? (gamepadStatus.family ?? 'xbox')
    : 'xbox'
  const triggerComboLabel = formatTriggerCombo(
    currentTriggerButtons,
    controllerFamily,
    currentLanguage,
  )
  const holdShortLabel =
    gamepadSettings.holdMs === 0
      ? s.holdInstant
      : `${(gamepadSettings.holdMs / 1000).toFixed(2).replace(/\.?0+$/, '')} s`
  const triggerPresets =
    controllerFamily === 'playstation'
      ? [...GAMEPAD_TRIGGER_PRESETS, { id: 'touchpad', buttons: ['Touchpad'] as GamepadTriggerButton[] }]
      : GAMEPAD_TRIGGER_PRESETS
  const watchedGuildIds = resolveDiscordWatchedGuildIds(settings.discordWatchedGuildIds)
  const pinnedChannelIds = resolveDiscordPinnedChannelIds(settings.discordPinnedChannelIds)
  const mediaSourceMode = resolveMediaSourceMode(settings.mediaSourceMode)
  const mediaSelectedApp = settings.mediaSelectedApp ?? ''
  const mediaPriorityList = resolveMediaPriorityList(settings.mediaPriorityList)

  const availableMediaSources = [
    ...detectedMediaSessions.map((session) => ({
      key: session.key,
      label: session.isPlaying
        ? `${session.label} (${s.mediaPlayingTag})`
        : `${session.label} (${s.mediaDetectedTag})`,
    })),
    ...KNOWN_MEDIA_SOURCES.filter(
      (known) => !detectedMediaSessions.some((session) => session.key === known.key),
    ),
  ]

  async function refreshDetectedMediaSessions() {
    if (!onListMediaSessions) return
    setMediaSessionsLoading(true)
    try {
      const list = await onListMediaSessions()
      setDetectedMediaSessions(list)
    } catch {
      // Ignorar fallos temporales listando sesiones SMTC
    } finally {
      setMediaSessionsLoading(false)
    }
  }

  useEffect(() => {
    if (mediaSourceMode !== 'auto' && onListMediaSessions && detectedMediaSessions.length === 0) {
      void refreshDetectedMediaSessions()
    }
  }, [mediaSourceMode])

  useEffect(() => {
    if (!capturingShortcut) return
    function onKeyDown(event: KeyboardEvent) {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') {
        setCapturingShortcut(null)
        return
      }
      const formatted = formatKeyboardEventToShortcut(event)
      if (!formatted) return
      onShortcutSettingsChange?.({
        ...shortcutSettings,
        [capturingShortcut!]: formatted,
      })
      setCapturingShortcut(null)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [capturingShortcut, shortcutSettings, onShortcutSettingsChange])

  useEffect(() => {
    if (!capturingGamepad) return
    let active = true
    let unlistenPreview: (() => void) | undefined
    let unlistenResult: (() => void) | undefined

    setGamepadCapturePreview([])
    setGamepadCaptureFeedback(null)
    void onSetGamepadCaptureMode?.(true)

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setCapturingGamepad(false)
        setGamepadCapturePreview([])
        void onSetGamepadCaptureMode?.(false)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)

    void Promise.all([
      listenIfTauri<GamepadTriggerButton[]>(GAMEPAD_CAPTURE_PREVIEW_EVENT, (buttons) => {
        if (!active) return
        setGamepadCapturePreview(buttons)
      }),
      listenIfTauri<GamepadCaptureResult>(GAMEPAD_CAPTURE_RESULT_EVENT, (result) => {
        if (!active) return
        setCapturingGamepad(false)
        setGamepadCapturePreview([])
        if (result.buttons && result.buttons.length > 0) {
          onGamepadSettingsChange?.({
            ...gamepadSettings,
            triggerButtons: result.buttons,
          })
          setGamepadCaptureFeedback(null)
        } else if (result.timedOut) {
          setGamepadCaptureFeedback(s.gamepadRecordTimedOut)
        }
      }),
    ]).then(([uPreview, uResult]) => {
      if (!active) {
        uPreview?.()
        uResult?.()
        return
      }
      unlistenPreview = uPreview
      unlistenResult = uResult
    })

    return () => {
      active = false
      window.removeEventListener('keydown', onKeyDown, true)
      unlistenPreview?.()
      unlistenResult?.()
      void onSetGamepadCaptureMode?.(false)
    }
  }, [capturingGamepad, gamepadSettings, onGamepadSettingsChange, onSetGamepadCaptureMode, s.gamepadRecordTimedOut])

  function handleBindingChange(action: GamepadBindAction, rawValue: string) {
    const button = (rawValue || null) as GamepadButtonId | null
    onGamepadSettingsChange?.({
      ...gamepadSettings,
      bindings: updateGamepadBinding(currentBindings, action, button),
    })
  }

  useEffect(() => {
    if (discordAuthInfo?.clientId) {
      setDiscordClientId((current) => (current ? current : discordAuthInfo.clientId))
    }
  }, [discordAuthInfo?.clientId])

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0]

  const discordStatusText = !discordAuthInfo
    ? s.discordNoData
    : discordAuthInfo.status === 'connected' || discordAuthInfo.status === 'no-channel'
      ? discordAuthInfo.userName
        ? s.discordConnectedUser(discordAuthInfo.userName)
        : s.discordConnected
      : discordAuthInfo.status === 'authorizing'
        ? s.discordAuthorizing
        : discordAuthInfo.status === 'needs-auth'
          ? s.discordNeedsAuth
          : discordAuthInfo.status === 'unconfigured'
            ? s.discordUnconfigured
            : s.discordClosed

  const discordConfigured =
    discordClientId.trim().length > 0 &&
    (Boolean(discordAuthInfo?.hasClientSecret) || discordClientSecret.trim().length > 0)

  async function handleSaveDiscord() {
    const trimmedId = discordClientId.trim()
    if (!trimmedId) {
      setDiscordFeedback(s.feedbackMissingClientId)
      return
    }
    if (!/^\d+$/.test(trimmedId)) {
      setDiscordFeedback(s.feedbackNumericClientId)
      return
    }
    if (!discordAuthInfo?.hasClientSecret && !discordClientSecret.trim()) {
      setDiscordFeedback(s.feedbackMissingSecret)
      return
    }
    setDiscordFeedback(null)
    await onSaveDiscordCredentials?.(trimmedId, discordClientSecret.trim() || undefined)
    setDiscordClientSecret('')
    setDiscordFeedback(s.feedbackSavedEncrypted)
  }

  async function handleCopyRedirectUri() {
    try {
      await navigator.clipboard?.writeText('http://localhost')
      setCopiedRedirect(true)
      window.setTimeout(() => setCopiedRedirect(false), 1800)
    } catch {
      setDiscordFeedback(s.feedbackCopyManually)
    }
  }

  async function loadGuildsList() {
    if (!onListDiscordGuilds) return
    setGuildsLoading(true)
    setGuildsError(null)
    try {
      const result = await onListDiscordGuilds()
      setGuilds(result)
    } catch (error) {
      setGuildsError(error instanceof Error ? error.message : s.guildsLoadError)
    } finally {
      setGuildsLoading(false)
    }
  }

  async function handleToggleCommunities() {
    const nextOpen = !showCommunities
    setShowCommunities(nextOpen)
    if (nextOpen && guilds.length === 0 && !guildsLoading) {
      await loadGuildsList()
    }
  }

  async function handleExpandGuildChannels(guild: DiscordGuild) {
    if (expandedGuildId === guild.id) {
      setExpandedGuildId(null)
      return
    }
    setExpandedGuildId(guild.id)
    if (channelsByGuild[guild.id] || !onListDiscordGuildChannels) return
    setLoadingChannelsGuildId(guild.id)
    try {
      const channels = await onListDiscordGuildChannels(guild.id, guild.name)
      setChannelsByGuild((prev) => ({ ...prev, [guild.id]: channels }))
    } catch {
      setChannelsByGuild((prev) => ({ ...prev, [guild.id]: [] }))
    } finally {
      setLoadingChannelsGuildId(null)
    }
  }

  const gamepadStatusText = !gamepadStatus
    ? s.gamepadNoData
    : !gamepadStatus.connected
      ? s.gamepadDisconnected
      : !gamepadStatus.guideAvailable && gamepadStatus.backend !== 'hid'
        ? s.gamepadGuideUnavailable
        : gamepadStatus.deviceName
          ? `${gamepadStatus.deviceName}${
              gamepadStatus.backend
                ? ` · ${gamepadStatus.backend === 'hid' ? 'HID' : 'XInput'}`
                : ''
            }${
              gamepadStatus.connectedCount && gamepadStatus.connectedCount > 1
                ? ` (+${gamepadStatus.connectedCount - 1})`
                : ''
            }`
          : s.gamepadConnected

  function handleStartRename() {
    if (!activeProfile) return
    setRenameText(activeProfile.name)
    setIsRenaming(true)
    setIsCreating(false)
  }

  function handleSaveRename() {
    if (!activeProfile || !renameText.trim()) return
    onProfileRename?.(activeProfile.id, renameText.trim())
    setIsRenaming(false)
    setRenameText('')
  }

  function handleStartCreate() {
    setNewProfileName('')
    setIsCreating(true)
    setIsRenaming(false)
  }

  function handleSaveCreate() {
    if (!newProfileName.trim()) return
    onProfileCreate?.(newProfileName.trim())
    setIsCreating(false)
    setNewProfileName('')
  }

  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) onBackdropClick?.()
      }}
      className="flex h-full w-full items-center justify-end p-3"
    >
      <section
        ref={containerRef}
        className="zoun-dock flex max-h-full w-full max-w-[456px] flex-col overflow-hidden px-[26px] py-7"
      >
        <div className="flex shrink-0 items-center justify-between px-2 py-0.5">
          <h1 className="text-base font-semibold text-[var(--zoun-text)]">{s.title}</h1>
          <button
            type="button"
            data-focusable="true"
            data-default-focus="true"
            aria-label={s.back}
            onClick={onBack}
            className="zoun-pill rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--zoun-text-secondary)] transition-colors hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
          >
            {s.back}
          </button>
        </div>

        <div className="zoun-scroll -mx-2 mt-4 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2 pb-5 pt-1">
        {/* Sección Apariencia */}
        <div className="zoun-card space-y-3.5 rounded-2xl p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--zoun-accent)]">
              {s.appearance}
            </h2>
            <button
              type="button"
              data-focusable="true"
              aria-label={s.resetAppearanceAria}
              onClick={() =>
                onChange({
                  ...settings,
                  theme: 'system',
                  accent: DEFAULT_ACCENT,
                  iconStyle: DEFAULT_ICON_STYLE,
                  font: DEFAULT_FONT,
                })
              }
              className="text-[11px] text-[var(--zoun-text-muted)] transition-colors hover:text-[var(--zoun-text)]"
            >
              {s.reset}
            </button>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--zoun-text-secondary)]">
              {s.language}
            </span>
            <div className="mt-2 grid grid-cols-2 gap-1.5" role="group" aria-label={s.language}>
              {LANGUAGE_OPTIONS.map((option) => {
                const selected = currentLanguage === option.id
                const label = option.id === 'es' ? s.spanish : s.english
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-focusable="true"
                    aria-pressed={selected}
                    onClick={() => onChange({ ...settings, language: option.id })}
                    className={`flex items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all ${
                      selected
                        ? 'zoun-accent-soft'
                        : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--zoun-text-secondary)]">
              {s.theme}
            </span>
            <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label={s.theme}>
              {THEME_OPTIONS.map((option) => {
                const selected = settings.theme === option.id
                const Icon = option.icon
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-focusable="true"
                    aria-pressed={selected}
                    onClick={() => onChange({ ...settings, theme: option.id })}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all ${
                      selected
                        ? 'zoun-accent-soft'
                        : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]'
                    }`}
                  >
                    <Icon aria-hidden="true" className="size-3.5 shrink-0" {...iconAttrs} />
                    {s.themes[option.id]}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--zoun-text-secondary)]">
              {s.accentColor}
            </span>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={s.accentColor}>
              {ACCENT_OPTIONS.map((option) => {
                const selected = currentAccent === option.id
                const label = s.accents[option.id]
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-focusable="true"
                    aria-label={s.accentAria(label)}
                    aria-pressed={selected}
                    onClick={() => onChange({ ...settings, accent: option.id })}
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all ${
                      selected
                        ? 'zoun-accent-soft'
                        : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="size-3 rounded-full"
                      style={{ background: option.swatch }}
                    />
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--zoun-text-secondary)]">
              {s.iconStyle}
            </span>
            <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label={s.iconStyle}>
              {ICON_STYLE_OPTIONS.map((option) => {
                const selected = currentIconStyle === option.id
                const sampleAttrs = getIconAttrs(option.id, 'media')
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-focusable="true"
                    aria-pressed={selected}
                    onClick={() => onChange({ ...settings, iconStyle: option.id })}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all ${
                      selected
                        ? 'zoun-accent-soft'
                        : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]'
                    }`}
                  >
                    <Play aria-hidden="true" className="size-3 shrink-0" {...sampleAttrs} />
                    {s.iconStyles[option.id]}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--zoun-text-secondary)]">
              {s.typography}
            </span>
            <div className="mt-2 grid grid-cols-2 gap-1.5" role="group" aria-label={s.typography}>
              {FONT_OPTIONS.map((option) => {
                const selected = currentFont === option.id
                const textStack = option.bodyStack ?? option.stack
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-focusable="true"
                    aria-label={s.typographyAria(option.label)}
                    aria-pressed={selected}
                    onClick={() => onChange({ ...settings, font: option.id })}
                    style={{ fontFamily: textStack }}
                    className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center transition-all ${
                      selected
                        ? 'zoun-accent-soft'
                        : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]'
                    }`}
                  >
                    <div className="flex items-baseline gap-1.5">
                      <span
                        aria-hidden="true"
                        className="text-base font-semibold leading-tight"
                        style={{ fontFamily: option.stack }}
                      >
                        Aa
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-[11px] tabular-nums opacity-75"
                        style={{ fontFamily: option.monoStack }}
                      >
                        01:48
                      </span>
                    </div>
                    <span className="mt-1 text-[11px] font-medium leading-tight">
                      {option.label}
                    </span>
                    <span className="text-[10px] opacity-70">{s.fontSubtitles[option.id]}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Sección Now Playing (Fuente multimedia) */}
        <div className="zoun-card mt-4 space-y-3 rounded-2xl p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--zoun-accent)]">
              {s.nowPlaying}
            </h2>
            {onListMediaSessions && mediaSourceMode !== 'auto' && (
              <button
                type="button"
                data-focusable="true"
                aria-label={s.detectPlayersAria}
                onClick={() => void refreshDetectedMediaSessions()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`size-3 ${mediaSessionsLoading ? 'animate-spin' : ''}`}
                />
                {s.detect}
              </button>
            )}
          </div>

          <div
            className="grid grid-cols-3 gap-1.5"
            role="group"
            aria-label={s.mediaSourceModeAria}
          >
            {MEDIA_MODE_OPTIONS.map((option) => {
              const selected = mediaSourceMode === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  data-focusable="true"
                  aria-pressed={selected}
                  onClick={() =>
                    onChange({
                      ...settings,
                      mediaSourceMode: option.id,
                      mediaSelectedApp:
                        option.id === 'selected' && !settings.mediaSelectedApp
                          ? (detectedMediaSessions[0]?.key ?? 'spotify')
                          : settings.mediaSelectedApp,
                      mediaPriorityList:
                        option.id === 'priority' && mediaPriorityList.length === 0
                          ? ['spotify', 'firefox']
                          : settings.mediaPriorityList,
                    })
                  }
                  className={`rounded-xl border px-2 py-1.5 text-xs font-medium transition-all ${
                    selected
                      ? 'zoun-accent-soft'
                      : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]'
                  }`}
                >
                  {s.mediaModes[option.id].label}
                </button>
              )
            })}
          </div>

          <p className="text-[11px] leading-snug text-[var(--zoun-text-faint)]">
            {s.mediaModes[mediaSourceMode].hint}
          </p>

          {mediaSourceMode === 'selected' && (
            <div>
              <label
                htmlFor="media-selected-app"
                className="block text-xs font-medium text-[var(--zoun-text-secondary)]"
              >
                {s.fixedApp}
              </label>
              <select
                id="media-selected-app"
                aria-label={s.fixedAppAria}
                data-focusable="true"
                value={mediaSelectedApp}
                onChange={(event) =>
                  onChange({
                    ...settings,
                    mediaSelectedApp: event.target.value || null,
                  })
                }
                className="zoun-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs outline-none"
              >
                {availableMediaSources.map((source) => (
                  <option key={source.key} value={source.key}>
                    {source.label}
                  </option>
                ))}
                {mediaSelectedApp &&
                  !availableMediaSources.some((source) => source.key === mediaSelectedApp) && (
                    <option value={mediaSelectedApp}>
                      {getMediaSourceLabel(mediaSelectedApp)}
                    </option>
                  )}
              </select>
            </div>
          )}

          {mediaSourceMode === 'priority' && (
            <div className="space-y-2">
              {mediaPriorityList.length === 0 ? (
                <p className="text-[11px] text-[var(--zoun-text-faint)]">
                  {s.priorityEmptyHint}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {mediaPriorityList.map((key, idx) => (
                    <li
                      key={key}
                      className="zoun-surface flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5"
                    >
                      <span className="min-w-0 truncate text-xs text-[var(--zoun-text)]">
                        <span className="mr-1.5 font-mono text-[10px] text-[var(--zoun-text-faint)]">
                          {idx + 1}.
                        </span>
                        {getMediaSourceLabel(key)}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          data-focusable="true"
                          aria-label={s.movePriorityUp(getMediaSourceLabel(key))}
                          disabled={idx === 0}
                          onClick={() =>
                            onChange({
                              ...settings,
                              mediaPriorityList: moveMediaPriorityItem(
                                settings.mediaPriorityList,
                                key,
                                'up',
                              ),
                            })
                          }
                          className="grid size-6 place-items-center rounded-md text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)] disabled:opacity-30"
                        >
                          <ChevronUp aria-hidden="true" className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          data-focusable="true"
                          aria-label={s.movePriorityDown(getMediaSourceLabel(key))}
                          disabled={idx === mediaPriorityList.length - 1}
                          onClick={() =>
                            onChange({
                              ...settings,
                              mediaPriorityList: moveMediaPriorityItem(
                                settings.mediaPriorityList,
                                key,
                                'down',
                              ),
                            })
                          }
                          className="grid size-6 place-items-center rounded-md text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)] disabled:opacity-30"
                        >
                          <ChevronDown aria-hidden="true" className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          data-focusable="true"
                          aria-label={s.removePriority(getMediaSourceLabel(key))}
                          onClick={() =>
                            onChange({
                              ...settings,
                              mediaPriorityList: removeMediaPriorityItem(
                                settings.mediaPriorityList,
                                key,
                              ),
                            })
                          }
                          className="grid size-6 place-items-center rounded-md text-rose-400 hover:bg-rose-500/15"
                        >
                          <X aria-hidden="true" className="size-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div>
                <select
                  aria-label={s.addPriorityAria}
                  data-focusable="true"
                  value=""
                  onChange={(event) => {
                    const key = event.target.value
                    if (!key) return
                    onChange({
                      ...settings,
                      mediaPriorityList: addMediaPriorityItem(settings.mediaPriorityList, key),
                    })
                  }}
                  className="zoun-input w-full rounded-xl px-3 py-1.5 text-xs outline-none"
                >
                  <option value="">{s.addPriorityPlaceholder}</option>
                  {availableMediaSources
                    .filter((source) => !mediaPriorityList.includes(source.key))
                    .map((source) => (
                      <option key={source.key} value={source.key}>
                        {source.label}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Sección Perfiles */}
        {profiles.length > 0 && (
          <div className="zoun-card mt-4 rounded-2xl p-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--zoun-accent)]">
                {s.profiles}
              </h2>
              <span className="text-[11px] text-[var(--zoun-text-faint)]">
                {s.profilesSaved(profiles.length)}
              </span>
            </div>

            <label
              className="mt-2.5 block text-xs font-medium text-[var(--zoun-text-secondary)]"
              htmlFor="profile-select"
            >
              {s.activeProfile}
            </label>
            <select
              id="profile-select"
              data-focusable="true"
              aria-label={s.selectActiveProfileAria}
              value={activeProfileId}
              onChange={(e) => onProfileSelect?.(e.target.value)}
              className="zoun-input mt-1.5 w-full rounded-xl px-3 py-2 text-sm outline-none"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            {isRenaming && (
              <div className="mt-3 flex items-center gap-2">
                <input
                  type="text"
                  data-focusable="true"
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleSaveRename()
                    } else if (e.key === 'Escape') {
                      e.preventDefault()
                      setIsRenaming(false)
                    }
                  }}
                  placeholder={s.newNamePlaceholder}
                  className="zoun-input flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  data-focusable="true"
                  onClick={handleSaveRename}
                  className="zoun-accent-bg rounded-lg px-2.5 py-1.5 text-xs font-medium text-white hover:brightness-110"
                >
                  {s.save}
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setIsRenaming(false)}
                  className="zoun-surface rounded-lg px-2.5 py-1.5 text-xs text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]"
                >
                  {s.cancel}
                </button>
              </div>
            )}

            {isCreating && (
              <div className="mt-3 flex items-center gap-2">
                <input
                  type="text"
                  data-focusable="true"
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleSaveCreate()
                    } else if (e.key === 'Escape') {
                      e.preventDefault()
                      setIsCreating(false)
                    }
                  }}
                  placeholder={s.profileNamePlaceholder}
                  className="zoun-input flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  data-focusable="true"
                  onClick={handleSaveCreate}
                  className="zoun-accent-bg rounded-lg px-2.5 py-1.5 text-xs font-medium text-white hover:brightness-110"
                >
                  {s.create}
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setIsCreating(false)}
                  className="zoun-surface rounded-lg px-2.5 py-1.5 text-xs text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]"
                >
                  {s.cancel}
                </button>
              </div>
            )}

            {!isRenaming && !isCreating && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={s.newProfileAria}
                  onClick={handleStartCreate}
                  className="zoun-surface rounded-lg px-2.5 py-1.5 text-xs text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]"
                >
                  {s.newProfileBtn}
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={s.duplicateProfileAria}
                  onClick={() => activeProfile && onProfileDuplicate?.(activeProfile.id)}
                  className="zoun-surface rounded-lg px-2.5 py-1.5 text-xs text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]"
                >
                  {s.duplicate}
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={s.renameProfileAria}
                  onClick={handleStartRename}
                  className="zoun-surface rounded-lg px-2.5 py-1.5 text-xs text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]"
                >
                  {s.rename}
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={s.deleteProfileAria}
                  disabled={profiles.length <= 1}
                  onClick={() => activeProfile && onProfileDelete?.(activeProfile.id)}
                  className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-400 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {s.delete}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Sección Atajos */}
        <div className="zoun-card mt-4 rounded-2xl p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--zoun-accent)]">
              {s.globalShortcuts}
            </h2>
            {onShortcutSettingsChange && (
              <button
                type="button"
                data-focusable="true"
                aria-label={s.resetShortcutsAria}
                onClick={() => {
                  setCapturingShortcut(null)
                  onShortcutSettingsChange({ ...DEFAULT_SHORTCUT_SETTINGS })
                }}
                className="text-[11px] text-[var(--zoun-text-muted)] transition-colors hover:text-[var(--zoun-text)]"
              >
                {s.reset}
              </button>
            )}
          </div>

          <div className="mt-2.5 space-y-2 text-xs">
            {(
              [
                { slot: 'primary', label: s.openMenu, value: shortcutSettings.primary },
                { slot: 'secondary', label: s.alternative, value: shortcutSettings.secondary },
              ] as const
            ).map(({ slot, label, value }) => {
              const isCapturing = capturingShortcut === slot
              return (
                <div key={slot} className="flex items-center justify-between gap-2">
                  <span className="text-[var(--zoun-text-muted)]">{label}</span>
                  <div className="flex items-center gap-1.5">
                    {onShortcutSettingsChange ? (
                      <>
                        <button
                          type="button"
                          data-focusable="true"
                          aria-label={s.changeShortcutAria(label)}
                          onClick={() => setCapturingShortcut(isCapturing ? null : slot)}
                          className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                            isCapturing
                              ? 'zoun-accent-soft'
                              : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text)] hover:bg-[var(--zoun-surface-hover)]'
                          }`}
                        >
                          {isCapturing ? s.pressKeys : value || s.disabled}
                        </button>
                        {value && (
                          <button
                            type="button"
                            data-focusable="true"
                            aria-label={s.disableShortcutAria(label)}
                            onClick={() =>
                              onShortcutSettingsChange({ ...shortcutSettings, [slot]: '' })
                            }
                            className="rounded-lg border border-[var(--zoun-card-border)] px-1.5 py-1 text-[10px] text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
                          >
                            {s.clear}
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="font-mono text-[var(--zoun-text)]">
                        {value || s.disabled}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
            <div className="flex justify-between pt-0.5">
              <span className="text-[var(--zoun-text-muted)]">{s.gamepad}</span>
              <span className="font-mono text-[var(--zoun-text)]">
                {currentTriggerButtons.length === 0
                  ? s.disabled
                  : s.gamepadTriggerSummary(triggerComboLabel, holdShortLabel)}
              </span>
            </div>
          </div>

          {capturingShortcut && (
            <p className="zoun-accent-text mt-2 text-[11px]">{s.captureShortcutHint}</p>
          )}

          {shortcutWarnings.length > 0 && (
            <p className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-400">
              {shortcutWarnings.join(' · ')}
            </p>
          )}
        </div>

        {/* Sección Mando */}
        <div className="zoun-card mt-4 rounded-2xl p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--zoun-accent)]">
              {s.gamepad}
            </h2>
            <span className="truncate text-[11px] text-[var(--zoun-text-faint)]">
              {gamepadStatusText}
            </span>
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--zoun-text-secondary)]">
                {s.gamepadTriggerLabel}
              </span>
              <button
                type="button"
                data-focusable="true"
                aria-label={s.gamepadResetTriggerAria}
                onClick={() => {
                  setCapturingGamepad(false)
                  setGamepadCaptureFeedback(null)
                  onGamepadSettingsChange?.({
                    ...gamepadSettings,
                    triggerButtons: [...DEFAULT_TRIGGER_BUTTONS],
                  })
                }}
                className="text-[11px] text-[var(--zoun-text-muted)] transition-colors hover:text-[var(--zoun-text)]"
              >
                {s.reset}
              </button>
            </div>

            <div className="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                data-focusable="true"
                aria-label={
                  capturingGamepad ? s.gamepadCancelRecordAria : s.gamepadChangeTriggerAria
                }
                onClick={() => {
                  setGamepadCaptureFeedback(null)
                  setCapturingGamepad((prev) => !prev)
                }}
                className={`flex-1 rounded-lg border px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors ${
                  capturingGamepad
                    ? 'zoun-accent-soft'
                    : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text)] hover:bg-[var(--zoun-surface-hover)]'
                }`}
              >
                {capturingGamepad
                  ? gamepadCapturePreview.length > 0
                    ? formatTriggerCombo(gamepadCapturePreview, controllerFamily, currentLanguage)
                    : s.gamepadRecording
                  : triggerComboLabel}
              </button>

              {capturingGamepad ? (
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={s.gamepadCancelRecordAria}
                  onClick={() => {
                    setCapturingGamepad(false)
                    setGamepadCapturePreview([])
                  }}
                  className="rounded-lg border border-[var(--zoun-card-border)] px-2 py-1.5 text-[11px] text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
                >
                  {s.cancel}
                </button>
              ) : (
                currentTriggerButtons.length > 0 && (
                  <button
                    type="button"
                    data-focusable="true"
                    aria-label={s.gamepadDisableTriggerAria}
                    onClick={() => {
                      setGamepadCaptureFeedback(null)
                      onGamepadSettingsChange?.({
                        ...gamepadSettings,
                        triggerButtons: [],
                      })
                    }}
                    className="rounded-lg border border-[var(--zoun-card-border)] px-2 py-1.5 text-[11px] text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
                  >
                    {s.clear}
                  </button>
                )
              )}
            </div>

            {capturingGamepad && (
              <p className="zoun-accent-text mt-1.5 text-[11px] leading-snug">
                {s.gamepadRecordHint}
              </p>
            )}

            {gamepadCaptureFeedback && !capturingGamepad && (
              <p className="mt-1.5 text-[11px] leading-snug text-amber-400">
                {gamepadCaptureFeedback}
              </p>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-[var(--zoun-text-faint)]">
                {s.gamepadPresetsLabel}:
              </span>
              {triggerPresets.map((preset) => {
                const isSelected =
                  currentTriggerButtons.length === preset.buttons.length &&
                  preset.buttons.every((b, idx) => currentTriggerButtons[idx] === b)
                const label = formatTriggerCombo(preset.buttons, controllerFamily, currentLanguage)
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-focusable="true"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setCapturingGamepad(false)
                      setGamepadCaptureFeedback(null)
                      onGamepadSettingsChange?.({
                        ...gamepadSettings,
                        triggerButtons: [...preset.buttons],
                      })
                    }}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                      isSelected
                        ? 'zoun-accent-soft'
                        : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <label
            className="mt-3.5 flex items-center justify-between text-xs text-[var(--zoun-text-secondary)]"
            htmlFor="gamepad-hold"
          >
            <span>{s.holdTriggerLabel}</span>
            <span className="font-mono tabular-nums text-[var(--zoun-text)]">
              {gamepadSettings.holdMs === 0
                ? s.holdInstant
                : `${(gamepadSettings.holdMs / 1000).toFixed(2)} s`}
            </span>
          </label>
          <input
            id="gamepad-hold"
            type="range"
            data-focusable="true"
            min={MIN_HOLD_MS}
            max={MAX_HOLD_MS}
            step={HOLD_STEP_MS}
            value={gamepadSettings.holdMs}
            onChange={(event) =>
              onGamepadSettingsChange?.({
                ...gamepadSettings,
                holdMs: clampHoldMs(Number(event.target.value)),
              })
            }
            style={{
              background: `linear-gradient(90deg, var(--zoun-accent) 0%, var(--zoun-accent) ${((gamepadSettings.holdMs - MIN_HOLD_MS) / (MAX_HOLD_MS - MIN_HOLD_MS)) * 100}%, var(--zoun-track-bg) ${((gamepadSettings.holdMs - MIN_HOLD_MS) / (MAX_HOLD_MS - MIN_HOLD_MS)) * 100}%, var(--zoun-track-bg) 100%)`,
            }}
            className="zoun-slider mt-2 w-full"
          />
          {gamepadSettings.holdMs === 0 && (
            <p className="mt-1 text-[11px] leading-snug text-[var(--zoun-text-faint)]">
              {s.holdInstantHint}
            </p>
          )}

          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <label
                className="block text-xs text-[var(--zoun-text-secondary)]"
                htmlFor="gamepad-vibration"
              >
                {s.vibrationLabel}
              </label>
              {gamepadStatus?.connected && gamepadStatus.rumbleSupported === false && (
                <p className="mt-0.5 text-[10px] text-[var(--zoun-text-faint)]">
                  {s.vibrationUnsupportedHint}
                </p>
              )}
            </div>
            <button
              id="gamepad-vibration"
              type="button"
              role="switch"
              aria-checked={gamepadSettings.vibration}
              data-focusable="true"
              onClick={() =>
                onGamepadSettingsChange?.({
                  ...gamepadSettings,
                  vibration: !gamepadSettings.vibration,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                gamepadSettings.vibration
                  ? 'zoun-accent-bg border-transparent'
                  : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block size-4 rounded-full bg-white shadow-sm transition-transform ${
                  gamepadSettings.vibration ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="mt-4 border-t border-[var(--zoun-card-border)] pt-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold text-[var(--zoun-text-secondary)]">
                {s.gamepadBindsTitle}
              </h3>
              <button
                type="button"
                data-focusable="true"
                aria-label={s.resetGamepadBindsAria}
                onClick={() =>
                  onGamepadSettingsChange?.({
                    ...gamepadSettings,
                    bindings: { ...DEFAULT_GAMEPAD_BINDINGS },
                  })
                }
                className="text-[11px] text-[var(--zoun-text-muted)] transition-colors hover:text-[var(--zoun-text)]"
              >
                {s.reset}
              </button>
            </div>

            <div className="mt-2.5 space-y-2">
              {GAMEPAD_BIND_METADATA.map((item) => {
                const groupLabel = s.gamepadGroups[item.group]
                const actionLabel = s.gamepadActions[item.action]
                return (
                  <div key={item.action} className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`bind-${item.action}`}
                      className="min-w-0 truncate text-xs text-[var(--zoun-text-secondary)]"
                    >
                      <span className="text-[10px] text-[var(--zoun-text-faint)]">
                        {groupLabel} ·{' '}
                      </span>
                      {actionLabel}
                    </label>
                    <select
                      id={`bind-${item.action}`}
                      aria-label={`${groupLabel}: ${actionLabel}`}
                      data-focusable="true"
                      value={currentBindings[item.action] ?? ''}
                      onChange={(event) => handleBindingChange(item.action, event.target.value)}
                      className="zoun-input w-28 shrink-0 rounded-lg px-2 py-1 font-mono text-[11px] outline-none"
                    >
                      <option value="">{s.unassigned}</option>
                      {GAMEPAD_BUTTON_OPTIONS.map((btn) => (
                        <option key={btn.id} value={btn.id}>
                          {formatBindButtonLabel(btn.id, bindLabelFamily, currentLanguage)}
                        </option>
                      ))}
                    </select>
                  </div>
                )
              })}
            </div>
          </div>

          <p className="mt-3 text-[11px] leading-snug text-[var(--zoun-text-faint)]">
            {s.gamepadOverlapHint}
          </p>
        </div>

        {/* Sección Discord */}
        <div className="zoun-card mt-4 rounded-2xl p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--zoun-accent)]">
              Discord
            </h2>
            <span className="truncate text-[11px] text-[var(--zoun-text-muted)]">
              {discordStatusText}
            </span>
          </div>

          <div className="mt-3">
            <button
              type="button"
              data-focusable="true"
              aria-expanded={showDiscordGuide}
              onClick={() => setShowDiscordGuide((v) => !v)}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] px-2.5 py-2 text-left text-[11px] font-medium text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]"
            >
              <span>{s.discordGuideToggle}</span>
              {showDiscordGuide ? (
                <ChevronDown aria-hidden="true" className="size-3.5 shrink-0" />
              ) : (
                <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
              )}
            </button>

            {showDiscordGuide && (
              <ol className="mt-2 space-y-2 rounded-xl border border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] p-2.5 text-[11px] leading-snug text-[var(--zoun-text-muted)]">
                <li className="flex flex-wrap items-center justify-between gap-2">
                  <span>{s.discordGuideStep1}</span>
                  <button
                    type="button"
                    data-focusable="true"
                    aria-label={s.openPortalAria}
                    onClick={() => void onOpenDiscordPortal?.()}
                    className="zoun-accent-soft inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium hover:brightness-110"
                  >
                    <ExternalLink aria-hidden="true" className="size-3" />
                    {s.openPortal}
                  </button>
                </li>
                <li className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {s.discordGuideStep2Prefix}
                    <strong className="text-[var(--zoun-text-secondary)]">OAuth2 → Redirects</strong>
                    {s.discordGuideStep2Middle}
                    <span className="font-mono text-[var(--zoun-text)]">http://localhost</span>.
                  </span>
                  <button
                    type="button"
                    data-focusable="true"
                    aria-label={s.copyLocalhostAria}
                    onClick={() => void handleCopyRedirectUri()}
                    className="zoun-surface inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]"
                  >
                    {copiedRedirect ? (
                      <>
                        <Check aria-hidden="true" className="size-3 text-emerald-400" />
                        {s.copied}
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden="true" className="size-3" />
                        {s.copyUrl}
                      </>
                    )}
                  </button>
                </li>
                <li>
                  {s.discordGuideStep3Prefix}
                  <strong className="text-[var(--zoun-text-secondary)]">Client ID</strong>
                  {s.discordGuideStep3And}
                  <strong className="text-[var(--zoun-text-secondary)]">Client Secret</strong>
                  {s.discordGuideStep3Suffix}
                </li>
              </ol>
            )}
          </div>

          <div className="mt-3 space-y-2.5">
            <div>
              <label
                className="block text-[11px] text-[var(--zoun-text-muted)]"
                htmlFor="discord-client-id"
              >
                Client ID
              </label>
              <input
                id="discord-client-id"
                type="text"
                data-focusable="true"
                value={discordClientId}
                onChange={(event) => setDiscordClientId(event.target.value)}
                placeholder={s.clientIdPlaceholder}
                className="zoun-input mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono text-xs outline-none placeholder:text-[var(--zoun-text-faint)]"
              />
            </div>

            <div>
              <label
                className="block text-[11px] text-[var(--zoun-text-muted)]"
                htmlFor="discord-client-secret"
              >
                Client Secret
              </label>
              <input
                id="discord-client-secret"
                type="password"
                data-focusable="true"
                value={discordClientSecret}
                onChange={(event) => setDiscordClientSecret(event.target.value)}
                placeholder={
                  discordAuthInfo?.hasClientSecret
                    ? s.clientSecretSavedPlaceholder
                    : s.clientSecretPlaceholder
                }
                className="zoun-input mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono text-xs outline-none placeholder:text-[var(--zoun-text-faint)]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                data-focusable="true"
                aria-label={s.saveDiscordAria}
                onClick={() => void handleSaveDiscord()}
                className="zoun-surface rounded-lg px-2.5 py-1.5 text-xs text-[var(--zoun-text-secondary)] hover:bg-[var(--zoun-surface-hover)]"
              >
                {s.save}
              </button>

              <button
                type="button"
                data-focusable="true"
                aria-label={s.connectDiscordAria}
                disabled={!discordConfigured || discordAuthInfo?.status === 'authorizing'}
                onClick={() => {
                  setDiscordFeedback(null)
                  void onAuthorizeDiscord?.()
                }}
                className="zoun-accent-bg rounded-lg px-2.5 py-1.5 text-xs font-medium text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {discordAuthInfo?.status === 'authorizing'
                  ? s.authorizingShort
                  : discordAuthInfo?.authorized
                    ? s.reauthorize
                    : s.connectDiscord}
              </button>

              {discordAuthInfo?.authorized && (
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={s.disconnectDiscordAria}
                  onClick={() => {
                    setDiscordFeedback(null)
                    void onDisconnectDiscord?.()
                  }}
                  className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-400 hover:bg-rose-500/20"
                >
                  {s.disconnect}
                </button>
              )}
            </div>

            {discordFeedback && (
              <p className="zoun-accent-text text-[11px] leading-snug">{discordFeedback}</p>
            )}

            {discordAuthInfo?.lastError && (
              <p className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] leading-snug text-rose-400">
                {discordAuthInfo.lastError}
              </p>
            )}
          </div>

          {discordAuthInfo?.authorized && (
            <div className="mt-3.5 border-t border-[var(--zoun-card-border)] pt-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-focusable="true"
                  aria-label={s.selectCommunities}
                  aria-expanded={showCommunities}
                  onClick={() => void handleToggleCommunities()}
                  className="zoun-surface flex flex-1 items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--zoun-text)] hover:bg-[var(--zoun-surface-hover)]"
                >
                  <span>{s.selectCommunities}</span>
                  <span className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--zoun-text-muted)]">
                    <span>
                      {watchedGuildIds.length} / {MAX_DISCORD_WATCHED_GUILDS}
                    </span>
                    {showCommunities ? (
                      <ChevronDown aria-hidden="true" className="size-3.5" />
                    ) : (
                      <ChevronRight aria-hidden="true" className="size-3.5" />
                    )}
                  </span>
                </button>

                {showCommunities && onListDiscordGuilds && (
                  <button
                    type="button"
                    data-focusable="true"
                    aria-label={s.reloadCommunitiesAria}
                    onClick={() => void loadGuildsList()}
                    className="zoun-surface grid size-8 shrink-0 place-items-center rounded-xl text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
                  >
                    <RefreshCw
                      aria-hidden="true"
                      className={`size-3.5 ${guildsLoading ? 'animate-spin' : ''}`}
                    />
                  </button>
                )}
              </div>

              <p className="mt-1.5 text-[11px] text-[var(--zoun-text-faint)]">
                {s.pinnedQuickChannels}{' '}
                <span className="font-mono text-[var(--zoun-text-secondary)]">
                  {pinnedChannelIds.length} / {MAX_DISCORD_PINNED_CHANNELS}
                </span>
              </p>

              {showCommunities && (
                <div className="mt-2 space-y-1.5">
                  {guildsLoading && (
                    <p className="text-[11px] text-[var(--zoun-text-muted)]">
                      {s.loadingCommunities}
                    </p>
                  )}
                  {guildsError && (
                    <p className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-400">
                      {guildsError}
                    </p>
                  )}
                  {!guildsLoading && !guildsError && guilds.length === 0 && (
                    <p className="text-[11px] text-[var(--zoun-text-faint)]">
                      {s.noCommunitiesFound}
                    </p>
                  )}
                  {guilds.map((guild) => {
                    const checked = watchedGuildIds.includes(guild.id)
                    const atLimit =
                      !checked && watchedGuildIds.length >= MAX_DISCORD_WATCHED_GUILDS
                    const isExpanded = expandedGuildId === guild.id
                    const guildChannels = channelsByGuild[guild.id] ?? []

                    return (
                      <div
                        key={guild.id}
                        className="rounded-xl border border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)] p-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              data-focusable="true"
                              checked={checked}
                              disabled={atLimit}
                              aria-label={s.watchCommunityAria(guild.name)}
                              onChange={() =>
                                onChange({
                                  ...settings,
                                  discordWatchedGuildIds: toggleDiscordWatchedGuild(
                                    settings.discordWatchedGuildIds,
                                    guild.id,
                                  ),
                                })
                              }
                              className="size-3.5 accent-[var(--zoun-accent)]"
                            />
                            <span className="truncate text-xs font-medium text-[var(--zoun-text)]">
                              {guild.name}
                            </span>
                          </label>

                          <button
                            type="button"
                            data-focusable="true"
                            aria-label={s.viewChannelsAria(guild.name)}
                            aria-expanded={isExpanded}
                            onClick={() => void handleExpandGuildChannels(guild)}
                            className="rounded-lg border border-[var(--zoun-card-border)] px-2 py-0.5 text-[11px] text-[var(--zoun-text-muted)] hover:bg-[var(--zoun-surface-hover)] hover:text-[var(--zoun-text)]"
                          >
                            {s.channels}
                          </button>
                        </div>

                        {isExpanded && (
                          <div className="mt-2 space-y-1 border-t border-[var(--zoun-card-border)] pt-2">
                            {loadingChannelsGuildId === guild.id ? (
                              <p className="text-[11px] text-[var(--zoun-text-muted)]">
                                {s.loadingVoiceChannels}
                              </p>
                            ) : guildChannels.length === 0 ? (
                              <p className="text-[11px] text-[var(--zoun-text-faint)]">
                                {s.noVoiceChannels}
                              </p>
                            ) : (
                              guildChannels.map((ch) => {
                                const pinned = pinnedChannelIds.includes(ch.id)
                                const pinDisabled =
                                  !pinned &&
                                  pinnedChannelIds.length >= MAX_DISCORD_PINNED_CHANNELS
                                return (
                                  <div
                                    key={ch.id}
                                    className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1 hover:bg-[var(--zoun-surface-hover)]"
                                  >
                                    <span className="truncate text-[11px] text-[var(--zoun-text-secondary)]">
                                      {ch.name}
                                    </span>
                                    <button
                                      type="button"
                                      data-focusable="true"
                                      disabled={pinDisabled}
                                      aria-label={
                                        pinned
                                          ? s.unpinChannelAria(ch.name)
                                          : s.pinChannelAria(ch.name)
                                      }
                                      aria-pressed={pinned}
                                      onClick={() =>
                                        onChange({
                                          ...settings,
                                          discordPinnedChannelIds: toggleDiscordPinnedChannel(
                                            settings.discordPinnedChannelIds,
                                            ch.id,
                                          ),
                                        })
                                      }
                                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                                        pinned
                                          ? 'zoun-accent-soft'
                                          : 'text-[var(--zoun-text-muted)] hover:text-[var(--zoun-text)]'
                                      }`}
                                    >
                                      <Pin aria-hidden="true" className="size-3" />
                                      {pinned ? s.pinned : s.pin}
                                    </button>
                                  </div>
                                )
                              })
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          <p className="mt-3 text-[11px] leading-snug text-[var(--zoun-text-faint)]">
            {s.dpapiHint}
          </p>
        </div>

        <div className="zoun-card mt-4 rounded-2xl p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--zoun-text)]">{s.autostartTitle}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-[var(--zoun-text-faint)]">
                {s.autostartHint}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              data-focusable="true"
              aria-label={s.autostartTitle}
              aria-checked={autostartEnabled}
              onClick={() => void onToggleAutostart?.(!autostartEnabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                autostartEnabled
                  ? 'zoun-accent-bg border-transparent'
                  : 'border-[var(--zoun-card-border)] bg-[var(--zoun-surface-subtle)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block size-4 rounded-full bg-white shadow-sm transition-transform ${
                  autostartEnabled ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          {autostartError && (
            <p
              role="alert"
              className="mt-2.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] leading-snug text-rose-400"
            >
              {autostartError}
            </p>
          )}
        </div>
        </div>
      </section>
    </div>
  )
}
