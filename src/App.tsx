import { useEffect, useState } from 'react'
import { QuickBar } from './components/QuickBar'
import { SettingsPanel } from './components/SettingsPanel'
import { mockAudioApps, mockMembers, mockTrack } from './lib/mockData'
import {
  moveWidget,
  saveLayout,
  toggleWidget,
} from './lib/layoutPersistence'
import {
  extractColorsFromThumbnail,
  getAccentHex,
  getDynamicDockSurface,
  type ThumbnailColors,
} from './lib/accentColor'
import { IconStyleProvider } from './lib/iconStyle'
import { LanguageProvider, TRANSLATIONS } from './lib/i18n'
import {
  pruneDiscordRecentChannelLabels,
  pushDiscordRecentChannel,
  resolveAccent,
  resolveDiscordPinnedChannelIds,
  resolveDiscordRecentChannelIds,
  resolveDiscordRecentChannelLabels,
  resolveDiscordWatchedGuildIds,
  resolveFont,
  resolveIconStyle,
  resolveLanguage,
  resolveMediaPriorityList,
  resolveMediaSourceMode,
  resolveTheme,
  saveSettings,
  toggleDiscordPinnedChannel,
  upsertDiscordRecentChannelLabel,
} from './lib/settings'
import {
  isTauri,
  invokeIfTauri,
  listenIfTauri,
  getMediaTrack,
  toggleMediaPlay,
  nextMediaTrack,
  previousMediaTrack,
  listMediaSessions,
  setMediaSourceConfig,
  getMasterVolume,
  setMasterVolume as setMasterVolumeApi,
  getMasterMute,
  setMasterMute as setMasterMuteApi,
  getMediaSourcePid,
  getAppVolume,
  setAppVolume as setAppVolumeApi,
  getAudioSessions,
  setAppMute,
  getDiscordState,
  getDiscordAuthInfo,
  saveDiscordCredentials,
  authorizeDiscord,
  disconnectDiscord,
  setDiscordMute,
  setDiscordDeafen,
  leaveDiscordVoice,
  joinDiscordVoice,
  getDiscordChannelPreviews,
  getDiscordActiveChannels,
  setDiscordMemberVolume,
  setDiscordMemberMute,
  listDiscordGuilds,
  listDiscordGuildVoiceChannels,
  openDiscordDeveloperPortal,
  DISCORD_STATE_EVENT,
  setGamepadConfig,
  getGamepadStatus,
  setGamepadCaptureMode,
  getAutostartEnabled,
  setAutostartEnabled,
  setGlobalShortcuts,
  setTrayLanguage,
} from './lib/tauri'
import {
  loadGamepadSettings,
  resolveBindings,
  resolveTriggerButtons,
  saveGamepadSettings,
  type GamepadSettings,
} from './lib/gamepadSettings'
import {
  loadShortcutSettings,
  saveShortcutSettings,
  type GlobalShortcutSettings,
} from './lib/shortcutSettings'
import { GAMEPAD_STATUS_EVENT, type GamepadStatus } from './lib/gamepad'
import { useGamepadNavigation } from './hooks/useGamepadNavigation'
import { formatAppName } from './lib/audioUtils'
import {
  loadProfiles,
  saveProfiles,
  getActiveProfile,
  setActiveProfile,
  createProfile,
  duplicateProfile,
  renameProfile,
  deleteProfile,
  updateActiveProfileData,
  type PersistedProfiles,
} from './lib/profiles'
import { reduceVisibility, type VisibilityPhase } from './lib/visibility'
import type {
  AudioApp,
  DiscordAuthInfo,
  DiscordChannelPreview,
  DiscordState,
  DiscordStatus,
  EditableWidgetLayout,
  QuickBarSettings,
  Track,
  WidgetId,
} from './lib/types'

const CLOSE_ANIMATION_MS = 180

function prefersDarkTheme(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )
}

function areLabelRecordsEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  return keysA.every((key) => a[key] === b[key])
}

export default function App() {
  const [phase, setPhase] = useState<VisibilityPhase>(() => (isTauri() ? 'closed' : 'open'))
  const [profilesState, setProfilesState] = useState<PersistedProfiles>(() => loadProfiles(localStorage))
  const [settings, setSettings] = useState<QuickBarSettings>(() => {
    const initialProfiles = loadProfiles(localStorage)
    return getActiveProfile(initialProfiles).settings
  })
  const [layout, setLayout] = useState<EditableWidgetLayout[]>(() => {
    const initialProfiles = loadProfiles(localStorage)
    return getActiveProfile(initialProfiles).layout
  })
  const [showSettings, setShowSettings] = useState(false)
  const [autostartEnabled, setAutostartEnabledState] = useState(false)
  const [autostartError, setAutostartError] = useState<string | null>(null)
  const [gamepadSettings, setGamepadSettings] = useState<GamepadSettings>(() =>
    loadGamepadSettings(localStorage),
  )
  const [shortcutSettings, setShortcutSettings] = useState<GlobalShortcutSettings>(() =>
    loadShortcutSettings(localStorage),
  )
  const [shortcutWarnings, setShortcutWarnings] = useState<string[]>([])
  const [gamepadStatus, setGamepadStatus] = useState<GamepadStatus | null>(null)
  const [editMode, setEditMode] = useState(false)
  const [track, setTrack] = useState<Track>(mockTrack)
  const [members, setMembers] = useState(mockMembers)
  const [audio, setAudio] = useState<AudioApp[]>(mockAudioApps)
  const [masterVolume, setMasterVolume] = useState(68)
  const [masterMuted, setMasterMuted] = useState(false)
  const [trackVolume, setTrackVolume] = useState(80)
  const [mediaSourcePid, setMediaSourcePid] = useState<number | null>(null)
  const [selfMuted, setSelfMuted] = useState(false)
  const [selfDeafened, setSelfDeafened] = useState(false)
  const [discordStatus, setDiscordStatus] = useState<DiscordStatus>(() =>
    isTauri() ? 'disconnected' : 'connected',
  )
  const [discordChannelId, setDiscordChannelId] = useState<string | null>(null)
  const [discordChannelName, setDiscordChannelName] = useState<string | null>(() =>
    isTauri() ? null : 'Cena de los viernes',
  )
  const [discordGuildName, setDiscordGuildName] = useState<string | null>(null)
  const [discordIsPrivate, setDiscordIsPrivate] = useState(false)
  const [discordNameIsFallback, setDiscordNameIsFallback] = useState(false)
  const [discordConnectionState, setDiscordConnectionState] = useState<string | null>(null)
  const [discordPingMs, setDiscordPingMs] = useState<number | null>(null)
  const [quickChannelPreviews, setQuickChannelPreviews] = useState<DiscordChannelPreview[]>([])
  const [quickChannelsLoading, setQuickChannelsLoading] = useState(false)
  const [allRoomsOpen, setAllRoomsOpen] = useState(false)
  const [activeChannels, setActiveChannels] = useState<DiscordChannelPreview[]>([])
  const [activeChannelsLoading, setActiveChannelsLoading] = useState(false)
  const [activeChannelsCount, setActiveChannelsCount] = useState<number | null>(null)
  const [discordAuthInfo, setDiscordAuthInfo] = useState<DiscordAuthInfo | null>(null)
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => prefersDarkTheme())
  const [thumbnailColors, setThumbnailColors] = useState<ThumbnailColors | null>(null)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    setSystemPrefersDark(mediaQuery.matches)
    const onChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches)
    }
    mediaQuery.addEventListener?.('change', onChange)
    return () => {
      mediaQuery.removeEventListener?.('change', onChange)
    }
  }, [])

  const resolvedAccentSetting = resolveAccent(settings.accent)
  const resolvedLanguage = resolveLanguage(settings.language)
  const trackThumbnail = track.thumbnail ?? null

  useEffect(() => {
    document.documentElement.lang = resolvedLanguage
    if (isTauri()) {
      void setTrayLanguage(resolvedLanguage).catch(() => undefined)
    }
  }, [resolvedLanguage])

  useEffect(() => {
    if (resolvedAccentSetting !== 'dynamic' || !trackThumbnail) {
      setThumbnailColors(null)
      return
    }
    let cancelled = false
    void extractColorsFromThumbnail(trackThumbnail).then((colors) => {
      if (!cancelled) {
        setThumbnailColors(colors)
      }
    })
    return () => {
      cancelled = true
    }
  }, [resolvedAccentSetting, trackThumbnail])

  useEffect(() => {
    const resolvedTheme = resolveTheme(settings.theme, systemPrefersDark)
    const resolvedFont = resolveFont(settings.font)
    const resolvedAccent = resolveAccent(settings.accent)
    const root = document.documentElement
    root.dataset.theme = resolvedTheme
    root.dataset.font = resolvedFont
    root.style.setProperty(
      '--zoun-accent',
      getAccentHex(resolvedAccent, resolvedTheme, track, thumbnailColors?.primary ?? null),
    )

    const dockSurface = getDynamicDockSurface(
      resolvedAccent,
      resolvedTheme,
      thumbnailColors?.secondary ?? null,
    )
    if (dockSurface) {
      root.dataset.dynamicDock = 'true'
      root.style.setProperty('--zoun-dock-color', dockSurface.color)
      root.style.setProperty('--zoun-dock-tint-border', dockSurface.border)
    } else {
      root.dataset.dynamicDock = 'false'
      root.style.removeProperty('--zoun-dock-color')
      root.style.removeProperty('--zoun-dock-tint-border')
    }

    saveSettings(localStorage, settings)
  }, [settings, track, systemPrefersDark, thumbnailColors])

  useEffect(() => {
    saveGamepadSettings(localStorage, gamepadSettings)
    void setGamepadConfig(
      gamepadSettings.holdMs,
      gamepadSettings.vibration,
      resolveTriggerButtons(gamepadSettings.triggerButtons),
    ).catch(() => undefined)
  }, [gamepadSettings])

  useEffect(() => {
    if (!showSettings || !isTauri()) return
    let cancelled = false
    void getGamepadStatus()
      .then((status) => {
        if (!cancelled) setGamepadStatus(status)
      })
      .catch(() => undefined)
    void getDiscordAuthInfo()
      .then((info) => {
        if (!cancelled) setDiscordAuthInfo(info)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [showSettings])

  useGamepadNavigation(phase === 'open' || phase === 'entering')

  useEffect(() => {
    saveLayout(localStorage, layout)
  }, [layout])

  useEffect(() => {
    setProfilesState((current) => {
      const updated = updateActiveProfileData(current, layout, settings)
      saveProfiles(localStorage, updated)
      return updated
    })
  }, [layout, settings])

  function handleProfileSelect(id: string) {
    const next = setActiveProfile(profilesState, id)
    setProfilesState(next)
    saveProfiles(localStorage, next)
    const active = getActiveProfile(next)
    setLayout(active.layout)
    setSettings(active.settings)
  }

  function handleProfileCreate(name: string) {
    const next = createProfile(profilesState, name, layout, settings)
    setProfilesState(next)
    saveProfiles(localStorage, next)
  }

  function handleProfileDuplicate(id: string) {
    const next = duplicateProfile(profilesState, id)
    setProfilesState(next)
    saveProfiles(localStorage, next)
    const active = getActiveProfile(next)
    setLayout(active.layout)
    setSettings(active.settings)
  }

  function handleProfileRename(id: string, newName: string) {
    const next = renameProfile(profilesState, id, newName)
    setProfilesState(next)
    saveProfiles(localStorage, next)
  }

  function handleProfileDelete(id: string) {
    const next = deleteProfile(profilesState, id)
    setProfilesState(next)
    saveProfiles(localStorage, next)
    const active = getActiveProfile(next)
    setLayout(active.layout)
    setSettings(active.settings)
  }

  async function refreshTrack() {
    if (!isTauri()) return
    try {
      const realTrack = await getMediaTrack()
      if (realTrack) {
        setTrack(realTrack)
        const pid = await getMediaSourcePid()
        setMediaSourcePid(pid)
        if (pid !== null) {
          const appVol = await getAppVolume(pid)
          if (appVol !== null) {
            setTrackVolume(Math.round(appVol))
          }
        }
      } else {
        setTrack({
          title: '',
          artist: '',
          album: '',
          progress: 0,
          duration: 0,
          isPlaying: false,
          thumbnail: null,
        })
        setMediaSourcePid(null)
      }
    } catch {
      // Ignorar fallos de lectura de sesión de medios
    }
  }

  async function refreshVolume() {
    if (!isTauri()) return
    try {
      const [vol, muted] = await Promise.all([getMasterVolume(), getMasterMute()])
      if (vol !== null) {
        setMasterVolume(Math.round(vol))
      }
      if (muted !== null) {
        setMasterMuted(muted)
      }
    } catch {
      // Ignorar fallos al leer volumen
    }
  }

  async function refreshAudioSessions() {
    if (!isTauri()) return
    try {
      const sessions = await getAudioSessions()
      if (sessions.length > 0) {
        const validSessions = sessions.filter((s) => s.pid !== 0)
        const seenNames = new Set<string>()
        const apps: AudioApp[] = []
        for (const s of validSessions) {
          const appName = formatAppName(s.name)
          if (!seenNames.has(appName.toLowerCase())) {
            seenNames.add(appName.toLowerCase())
            apps.push({
              id: String(s.pid),
              name: appName,
              volume: Math.round(s.volume),
              muted: s.muted,
              icon: s.icon ?? null,
            })
          }
        }
        if (apps.length > 0) {
          setAudio(apps)
        }
      }
    } catch {
      // Ignorar fallos al leer sesiones de audio
    }
  }

  function applyDiscordState(discordState: DiscordState) {
    setDiscordStatus(discordState.status)
    setDiscordChannelId(discordState.channelId ?? null)
    setDiscordChannelName(discordState.channelName)
    setDiscordGuildName(discordState.guildName ?? null)
    setDiscordIsPrivate(Boolean(discordState.isPrivate))
    setDiscordNameIsFallback(Boolean(discordState.nameIsFallback))
    setDiscordConnectionState(discordState.connectionState ?? null)
    setDiscordPingMs(typeof discordState.pingMs === 'number' ? discordState.pingMs : null)
    if (discordState.status === 'connected' && discordState.channelId) {
      const joinedChannelId = discordState.channelId
      const resolvedLabel =
        discordState.isPrivate &&
        !discordState.nameIsFallback &&
        discordState.channelName?.trim()
          ? discordState.channelName.trim()
          : null
      setSettings((current) => {
        const prevRecent = resolveDiscordRecentChannelIds(current.discordRecentChannelIds)
        const nextRecent = pushDiscordRecentChannel(
          current.discordRecentChannelIds,
          joinedChannelId,
        )
        const recentChanged =
          nextRecent.length !== prevRecent.length ||
          nextRecent.some((id, index) => id !== prevRecent[index])

        const keepIds = [
          ...nextRecent,
          ...resolveDiscordPinnedChannelIds(current.discordPinnedChannelIds),
        ]
        const prevLabels = resolveDiscordRecentChannelLabels(current.discordRecentChannelLabels)
        const nextLabels = resolvedLabel
          ? upsertDiscordRecentChannelLabel(prevLabels, joinedChannelId, resolvedLabel, keepIds)
          : pruneDiscordRecentChannelLabels(prevLabels, keepIds)
        const labelsChanged = !areLabelRecordsEqual(prevLabels, nextLabels)

        if (!recentChanged && !labelsChanged) {
          return current
        }
        return {
          ...current,
          discordRecentChannelIds: nextRecent,
          discordRecentChannelLabels: nextLabels,
        }
      })
    }
    if (discordState.status === 'connected') {
      setMembers(discordState.members)
    } else if (isTauri()) {
      setMembers([])
    }
    setSelfMuted(discordState.selfMuted)
    setSelfDeafened(discordState.selfDeafened)
  }

  async function refreshDiscord() {
    if (!isTauri()) return
    try {
      const discordState = await getDiscordState()
      if (discordState) {
        applyDiscordState(discordState)
      }
    } catch {
      // Ignorar fallos al consultar discord
    }
  }

  async function refreshDiscordAuthInfo() {
    if (!isTauri()) return
    try {
      const info = await getDiscordAuthInfo()
      if (info) setDiscordAuthInfo(info)
    } catch {
      // Ignorar fallos al consultar auth de discord
    }
  }

  async function handleSaveDiscordCredentials(clientId: string, clientSecret?: string) {
    if (!isTauri()) return
    try {
      const info = await saveDiscordCredentials(clientId, clientSecret)
      if (info) setDiscordAuthInfo(info)
      window.setTimeout(() => void refreshDiscordAuthInfo(), 250)
    } catch {
      // Ignorar
    }
  }

  async function handleAuthorizeDiscord() {
    if (!isTauri()) return
    try {
      await authorizeDiscord()
      window.setTimeout(() => void refreshDiscordAuthInfo(), 250)
    } catch {
      // Ignorar
    }
  }

  async function handleDisconnectDiscord() {
    if (!isTauri()) return
    try {
      await disconnectDiscord()
      window.setTimeout(() => void refreshDiscordAuthInfo(), 250)
    } catch {
      // Ignorar
    }
  }

  async function handleMasterVolumeChange(val: number) {
    setMasterVolume(val)
    if (isTauri()) {
      try {
        await setMasterVolumeApi(val)
      } catch {
        // Ignorar fallos al asignar volumen
      }
    }
  }

  async function handleTrackVolumeChange(val: number) {
    setTrackVolume(val)
    if (!isTauri()) return
    try {
      let targetPid = mediaSourcePid
      if (targetPid === null) {
        targetPid = await getMediaSourcePid()
        if (targetPid !== null) {
          setMediaSourcePid(targetPid)
        }
      }
      if (targetPid !== null) {
        await setAppVolumeApi(targetPid, val)
      }
    } catch {
      // Ignorar fallos al asignar volumen de la app
    }
  }

  useEffect(() => {
    if (!isTauri()) return
    let active = true
    let unlisten: Array<() => void> = []
    void Promise.all([
      listenIfTauri('quickbar://opened', () => {
        if (!active) return
        setShowSettings(false)
        setEditMode(false)
        setAllRoomsOpen(false)
        setPhase((current) => reduceVisibility(current, 'show'))
        window.setTimeout(() => setPhase((current) => reduceVisibility(current, 'shown')), 0)
        void refreshTrack()
        void refreshVolume()
        void refreshAudioSessions()
        void refreshDiscord()
      }),
      listenIfTauri('quickbar://close-requested', requestClose),
      listenIfTauri('quickbar://navigate-settings', () => {
        setEditMode(false)
        setShowSettings(true)
      }),
      listenIfTauri('quickbar://enter-edit-mode', () => {
        setShowSettings(false)
        setEditMode(true)
      }),
      listenIfTauri<DiscordState>(DISCORD_STATE_EVENT, (discordState) => {
        if (!active) return
        applyDiscordState(discordState)
        void refreshDiscordAuthInfo()
      }),
      listenIfTauri<GamepadStatus>(GAMEPAD_STATUS_EVENT, (status) => {
        if (!active) return
        setGamepadStatus(status)
      }),
    ]).then((cleanups) => {
      unlisten = cleanups.filter((cleanup): cleanup is () => void => cleanup !== undefined)
    })
    return () => {
      active = false
      unlisten.forEach((cleanup) => cleanup())
    }
  }, [])

  useEffect(() => {
    if (!isTauri() || phase !== 'open') return
    const interval = window.setInterval(() => {
      void refreshTrack()
    }, 1000)
    return () => window.clearInterval(interval)
  }, [phase])

  useEffect(() => {
    if (!isTauri() || phase !== 'open') return
    const interval = window.setInterval(() => {
      void refreshAudioSessions()
    }, 3000)
    return () => window.clearInterval(interval)
  }, [phase])

  useEffect(() => {
    if (phase !== 'open' || !track.isPlaying) return
    const timer = window.setInterval(() => {
      setTrack((current) => {
        if (!current.isPlaying || current.duration <= 0) return current
        if (current.progress >= current.duration) return current
        return {
          ...current,
          progress: Math.min(current.duration, current.progress + 1),
        }
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [phase, track.isPlaying])

  async function handleTogglePlay() {
    setTrack((current) => ({ ...current, isPlaying: !current.isPlaying }))
    if (isTauri()) {
      try {
        await toggleMediaPlay()
        await refreshTrack()
      } catch {
        // Ignorar si el reproductor no respondió
      }
    }
  }

  async function handleNext() {
    if (isTauri()) {
      try {
        await nextMediaTrack()
        await refreshTrack()
      } catch {
        // Ignorar
      }
    }
  }

  async function handlePrevious() {
    if (isTauri()) {
      try {
        await previousMediaTrack()
        await refreshTrack()
      } catch {
        // Ignorar
      }
    }
  }

  function closeAllRooms() {
    setAllRoomsOpen(false)
  }

  function requestClose() {
    closeAllRooms()
    void setGamepadCaptureMode(false).catch(() => undefined)
    setPhase((current) => {
      if (current !== 'open' && current !== 'entering') return current
      return reduceVisibility(current, 'request-hide')
    })
    window.setTimeout(() => {
      void invokeIfTauri('hide_menu_command')
      setPhase((current) => reduceVisibility(current, 'hidden'))
    }, CLOSE_ANIMATION_MS)
  }

  function updateSettings(next: QuickBarSettings) {
    const prevLang = resolveLanguage(settings.language)
    const nextLang = resolveLanguage(next.language)
    setSettings(next)
    if (prevLang !== nextLang) {
      setProfilesState((current) => {
        const updated: PersistedProfiles = {
          ...current,
          profiles: current.profiles.map((p) => ({
            ...p,
            settings: { ...p.settings, language: nextLang },
          })),
        }
        saveProfiles(localStorage, updated)
        return updated
      })
    }
  }

  function handleMoveLayout(id: WidgetId, dir: 'up' | 'down') {
    setLayout((current) => moveWidget(current, id, dir))
  }

  function handleToggleLayout(id: WidgetId) {
    setLayout((current) => toggleWidget(current, id))
  }

  async function updateAudio(id: string, volume: number) {
    setAudio((current) => current.map((app) => (app.id === id ? { ...app, volume } : app)))
    const pid = Number(id)
    if (isTauri() && !isNaN(pid)) {
      try {
        await setAppVolumeApi(pid, volume)
      } catch {
        // Ignorar fallos al asignar volumen
      }
    }
  }

  async function toggleAppMute(id: string) {
    const target = audio.find((app) => app.id === id)
    if (!target) return
    const nextMuted = !target.muted
    setAudio((current) =>
      current.map((app) => (app.id === id ? { ...app, muted: nextMuted } : app)),
    )
    const pid = Number(id)
    if (isTauri() && !isNaN(pid)) {
      try {
        await setAppMute(pid, nextMuted)
      } catch {
        // Ignorar fallos al alternar mute
      }
    }
  }

  async function handleToggleMute() {
    const next = !selfMuted
    setSelfMuted(next)
    if (isTauri()) {
      try {
        await setDiscordMute(next)
      } catch {
        // Ignorar
      }
    }
  }

  async function handleToggleDeafen() {
    const next = !selfDeafened
    setSelfDeafened(next)
    if (next) setSelfMuted(true)
    if (isTauri()) {
      try {
        await setDiscordDeafen(next)
      } catch {
        // Ignorar
      }
    }
  }

  async function handleLeaveDiscordVoice() {
    if (!isTauri()) {
      setDiscordStatus('no-channel')
      setDiscordChannelName(null)
      setDiscordGuildName(null)
      setDiscordIsPrivate(false)
      setDiscordNameIsFallback(false)
      setMembers([])
      return
    }
    try {
      await leaveDiscordVoice()
    } catch {
      // Ignorar
    }
  }

  async function handleMemberVolumeChange(id: string, value: number) {
    setMembers((current) =>
      current.map((member) => (member.id === id ? { ...member, volume: value } : member)),
    )
    if (isTauri()) {
      try {
        await setDiscordMemberVolume(id, value)
      } catch {
        // Ignorar
      }
    }
  }

  async function handleMemberMuteToggle(id: string) {
    const target = members.find((member) => member.id === id)
    if (!target) return
    const nextMuted = !Boolean(target.localMuted)
    setMembers((current) =>
      current.map((member) => (member.id === id ? { ...member, localMuted: nextMuted } : member)),
    )
    if (isTauri()) {
      try {
        await setDiscordMemberMute(id, nextMuted)
      } catch {
        // Ignorar
      }
    }
  }

  const mediaSourceMode = resolveMediaSourceMode(settings.mediaSourceMode)
  const mediaSelectedApp = settings.mediaSelectedApp ?? null
  const mediaPriorityKey = resolveMediaPriorityList(settings.mediaPriorityList).join(',')

  useEffect(() => {
    if (!isTauri()) return
    const list = mediaPriorityKey ? mediaPriorityKey.split(',') : []
    void setMediaSourceConfig(mediaSourceMode, mediaSelectedApp, list)
      .then(() => {
        if (phase === 'open') {
          return refreshTrack()
        }
        return undefined
      })
      .catch(() => {
        // Ignorar fallos sincronizando fuente multimedia
      })
  }, [mediaSourceMode, mediaSelectedApp, mediaPriorityKey])

  const watchedGuildIds = resolveDiscordWatchedGuildIds(settings.discordWatchedGuildIds)
  const watchedGuildIdsKey = watchedGuildIds.join(',')
  const pinnedChannelIds = resolveDiscordPinnedChannelIds(settings.discordPinnedChannelIds)
  const recentChannelIds = resolveDiscordRecentChannelIds(settings.discordRecentChannelIds)
  const quickChannelIds = pinnedChannelIds.length > 0 ? pinnedChannelIds : recentChannelIds
  const quickChannelIdsKey = quickChannelIds.join(',')

  async function refreshActiveChannels(forceRefresh = false) {
    if (!isTauri()) return
    const ids = watchedGuildIdsKey ? watchedGuildIdsKey.split(',') : []
    if (ids.length === 0) {
      setActiveChannels([])
      setActiveChannelsCount(null)
      return
    }
    setActiveChannelsLoading(true)
    try {
      const result = await getDiscordActiveChannels(ids, forceRefresh)
      setActiveChannels(result)
      setActiveChannelsCount(result.length)
    } catch {
      // Ignorar fallos temporales escaneando salas activas
    } finally {
      setActiveChannelsLoading(false)
    }
  }

  function handleToggleAllRooms() {
    const nextOpen = !allRoomsOpen
    setAllRoomsOpen(nextOpen)
    if (nextOpen) {
      void refreshActiveChannels(false)
    }
  }

  function handleTogglePinChannel(channelId: string) {
    setSettings((current) => ({
      ...current,
      discordPinnedChannelIds: toggleDiscordPinnedChannel(
        current.discordPinnedChannelIds,
        channelId,
      ),
    }))
  }

  async function refreshQuickChannelPreviews(ids: string[] = quickChannelIds) {
    if (!isTauri()) return
    if (ids.length === 0 || (discordStatus !== 'no-channel' && discordStatus !== 'connected')) {
      setQuickChannelPreviews([])
      return
    }
    setQuickChannelsLoading(true)
    try {
      const previews = await getDiscordChannelPreviews(ids)
      setQuickChannelPreviews(previews)
      const discoveredPrivate = previews.filter(
        (ch) => ch.isPrivate && !ch.nameIsFallback && ch.name.trim().length > 0,
      )
      if (discoveredPrivate.length > 0) {
        setSettings((current) => {
          const prevLabels = resolveDiscordRecentChannelLabels(current.discordRecentChannelLabels)
          const keepIds = [
            ...resolveDiscordRecentChannelIds(current.discordRecentChannelIds),
            ...resolveDiscordPinnedChannelIds(current.discordPinnedChannelIds),
          ]
          let nextLabels = prevLabels
          for (const ch of discoveredPrivate) {
            nextLabels = upsertDiscordRecentChannelLabel(nextLabels, ch.id, ch.name, keepIds)
          }
          if (areLabelRecordsEqual(prevLabels, nextLabels)) {
            return current
          }
          return { ...current, discordRecentChannelLabels: nextLabels }
        })
      }
    } catch {
      // Ignorar fallos temporales consultando vistas previas
    } finally {
      setQuickChannelsLoading(false)
    }
  }

  useEffect(() => {
    if (!isTauri() || phase !== 'open') return
    if (discordStatus !== 'no-channel' && discordStatus !== 'connected') {
      setQuickChannelPreviews([])
      return
    }
    const ids = quickChannelIdsKey ? quickChannelIdsKey.split(',') : []
    if (ids.length === 0) {
      setQuickChannelPreviews([])
      return
    }
    void refreshQuickChannelPreviews(ids)
  }, [phase, discordStatus, quickChannelIdsKey])

  async function handleJoinDiscordVoice(channelId: string) {
    if (!channelId) return
    if (isTauri()) {
      try {
        await joinDiscordVoice(channelId)
      } catch {
        // Ignorar
      }
    }
  }

  async function handleToggleMasterMute() {
    const nextMuted = !masterMuted
    setMasterMuted(nextMuted)
    if (isTauri()) {
      try {
        await setMasterMuteApi(nextMuted)
      } catch {
        setMasterMuted(!nextMuted)
      }
    }
  }

  useEffect(() => {
    saveShortcutSettings(localStorage, shortcutSettings)
    if (!isTauri()) return
    let active = true
    void setGlobalShortcuts(shortcutSettings.primary, shortcutSettings.secondary)
      .then((warnings) => {
        if (active) setShortcutWarnings(warnings)
      })
      .catch(() => {
        // Ignorar si no se pudieron aplicar atajos
      })
    return () => {
      active = false
    }
  }, [shortcutSettings])

  async function handleToggleAutostart(nextEnabled: boolean) {
    setAutostartError(null)
    setAutostartEnabledState(nextEnabled)
    if (isTauri()) {
      try {
        const applied = await setAutostartEnabled(nextEnabled)
        setAutostartEnabledState(applied)
      } catch (error) {
        setAutostartEnabledState(!nextEnabled)
        const message =
          typeof error === 'string'
            ? error
            : error instanceof Error
              ? error.message
              : TRANSLATIONS[resolvedLanguage].settings.autostartFallbackError
        setAutostartError(message)
      }
    }
  }

  useEffect(() => {
    if (!showSettings) {
      setAutostartError(null)
      return
    }
    if (!isTauri()) return
    let active = true
    void getAutostartEnabled()
      .then((enabled) => {
        if (active) setAutostartEnabledState(enabled)
      })
      .catch(() => {
        // Ignorar fallos leyendo el registro de arranque
      })
    return () => {
      active = false
    }
  }, [showSettings])

  const resolvedIconStyle = resolveIconStyle(settings.iconStyle)
  const privateCallFallback = TRANSLATIONS[resolvedLanguage].discord.privateCall
  const recentChannelLabels = resolveDiscordRecentChannelLabels(settings.discordRecentChannelLabels)
  const resolvedDiscordChannelName =
    discordIsPrivate && discordNameIsFallback
      ? discordChannelId && recentChannelLabels[discordChannelId]
        ? recentChannelLabels[discordChannelId]
        : privateCallFallback
      : discordChannelName
  const resolvedQuickChannelPreviews = quickChannelPreviews.map((ch) =>
    ch.isPrivate && ch.nameIsFallback
      ? recentChannelLabels[ch.id]
        ? { ...ch, name: recentChannelLabels[ch.id], nameIsFallback: false }
        : { ...ch, name: privateCallFallback }
      : ch,
  )

  return (
    <LanguageProvider language={resolvedLanguage}>
      <IconStyleProvider style={resolvedIconStyle}>
      <div className="h-full overflow-hidden bg-transparent font-sans">
        {showSettings ? (
          <SettingsPanel
            settings={settings}
            onChange={updateSettings}
            onBack={() => setShowSettings(false)}
            onBackdropClick={requestClose}
            profiles={profilesState.profiles}
            activeProfileId={profilesState.activeProfileId}
            onProfileSelect={handleProfileSelect}
            onProfileCreate={handleProfileCreate}
            onProfileDuplicate={handleProfileDuplicate}
            onProfileRename={handleProfileRename}
            onProfileDelete={handleProfileDelete}
            gamepadSettings={gamepadSettings}
            onGamepadSettingsChange={setGamepadSettings}
            gamepadStatus={gamepadStatus}
            onSetGamepadCaptureMode={setGamepadCaptureMode}
            discordAuthInfo={discordAuthInfo}
            onSaveDiscordCredentials={handleSaveDiscordCredentials}
            onAuthorizeDiscord={handleAuthorizeDiscord}
            onDisconnectDiscord={handleDisconnectDiscord}
            onOpenDiscordPortal={openDiscordDeveloperPortal}
            onListDiscordGuilds={listDiscordGuilds}
            onListDiscordGuildChannels={listDiscordGuildVoiceChannels}
            onListMediaSessions={listMediaSessions}
            autostartEnabled={autostartEnabled}
            autostartError={autostartError}
            onToggleAutostart={handleToggleAutostart}
            shortcutSettings={shortcutSettings}
            onShortcutSettingsChange={setShortcutSettings}
            shortcutWarnings={shortcutWarnings}
          />
        ) : (
          <QuickBar
            phase={phase}
            track={track}
            members={members}
            audio={audio}
            settings={settings}
            masterVolume={masterVolume}
            masterMuted={masterMuted}
            gamepadBindings={resolveBindings(gamepadSettings.bindings)}
            selfMuted={selfMuted}
            selfDeafened={selfDeafened}
            discordStatus={discordStatus}
            discordChannelId={discordChannelId}
            discordChannelName={resolvedDiscordChannelName}
            discordGuildName={discordGuildName}
            discordIsPrivate={discordIsPrivate}
            discordConnectionState={discordConnectionState}
            discordPingMs={discordPingMs}
            quickChannelPreviews={resolvedQuickChannelPreviews}
            quickChannelsLoading={quickChannelsLoading}
            allRoomsOpen={allRoomsOpen}
            watchedGuildCount={watchedGuildIds.length}
            activeChannels={activeChannels}
            activeChannelsLoading={activeChannelsLoading}
            activeChannelsCount={activeChannelsCount}
            pinnedChannelIds={pinnedChannelIds}
            onJoinDiscordVoice={handleJoinDiscordVoice}
            onRefreshQuickChannels={() => void refreshQuickChannelPreviews()}
            onToggleAllRooms={handleToggleAllRooms}
            onCloseAllRooms={closeAllRooms}
            onRefreshActiveChannels={() => void refreshActiveChannels(true)}
            onTogglePinChannel={handleTogglePinChannel}
            layout={layout}
            editMode={editMode}
            onRequestClose={requestClose}
            onOpenSettings={() => {
              closeAllRooms()
              setShowSettings(true)
            }}
            onEnterEdit={() => {
              closeAllRooms()
              setEditMode(true)
            }}
            onEditDone={() => setEditMode(false)}
            onMoveLayout={handleMoveLayout}
            onToggleLayout={handleToggleLayout}
            onTogglePlay={handleTogglePlay}
            onNext={handleNext}
            onPrevious={handlePrevious}
            trackVolume={trackVolume}
            onTrackVolumeChange={handleTrackVolumeChange}
            onToggleMute={handleToggleMute}
            onToggleDeafen={handleToggleDeafen}
            onLeaveDiscordVoice={handleLeaveDiscordVoice}
            onMemberVolumeChange={handleMemberVolumeChange}
            onMemberMuteToggle={handleMemberMuteToggle}
            onMasterVolumeChange={handleMasterVolumeChange}
            onToggleMasterMute={handleToggleMasterMute}
            onAppVolumeChange={updateAudio}
            onToggleAppMute={toggleAppMute}
          />
        )}
      </div>
      </IconStyleProvider>
    </LanguageProvider>
  )
}
