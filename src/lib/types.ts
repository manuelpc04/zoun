import type { LucideIcon } from 'lucide-react'

export type WidgetId = 'header' | 'now-playing' | 'discord' | 'audio'

export interface WidgetLayout {
  id: WidgetId
  title: string
  icon: LucideIcon
  rowSpan: number
}

export interface EditableWidgetLayout {
  id: WidgetId
  title: string
  icon: LucideIcon
  rowSpan: number
  visible: boolean
}

export interface PersistedLayout {
  version: 1
  order: WidgetId[]
  hidden: WidgetId[]
  rowSpans: Partial<Record<WidgetId, number>>
}

export interface Track {
  title: string
  artist: string
  album: string
  progress: number
  duration: number
  isPlaying: boolean
  sourceAppId?: string
  thumbnail?: string | null
}

export interface AudioSessionInfo {
  pid: number
  name: string
  volume: number
  muted: boolean
  icon?: string | null
}

export type DiscordStatus =
  | 'disconnected'
  | 'unconfigured'
  | 'needs-auth'
  | 'authorizing'
  | 'no-channel'
  | 'connected'

export interface DiscordAuthInfo {
  clientId: string
  hasClientSecret: boolean
  authorized: boolean
  userName: string | null
  status: DiscordStatus
  lastError: string | null
}

export interface DiscordState {
  status: DiscordStatus
  channelId?: string | null
  channelName: string | null
  guildName?: string | null
  isPrivate?: boolean
  nameIsFallback?: boolean
  members: DiscordMember[]
  selfMuted: boolean
  selfDeafened: boolean
  connectionState?: string | null
  pingMs?: number | null
  userName?: string | null
  lastError?: string | null
}

export interface DiscordMember {
  id: string
  name: string
  color: string
  avatarUrl?: string | null
  speaking: boolean
  muted: boolean
  deafened?: boolean
  localMuted?: boolean
  isSelf?: boolean
  volume: number
}

export interface DiscordGuild {
  id: string
  name: string
  iconUrl?: string | null
}

export interface DiscordVoiceChannelSummary {
  id: string
  name: string
  guildId: string
  guildName: string
}

export interface DiscordChannelPreviewMember {
  id: string
  name: string
  color: string
  avatarUrl?: string | null
}

export interface DiscordChannelPreview {
  id: string
  name: string
  guildId?: string | null
  guildName?: string | null
  isPrivate?: boolean
  nameIsFallback?: boolean
  members: DiscordChannelPreviewMember[]
}

export interface AudioApp {
  id: string
  name: string
  volume: number
  muted: boolean
  icon?: string | null
}

export type AccentColor = 'violet' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'dynamic'
export type IconStyle = 'tactile' | 'console' | 'thin'
export type FontFamily = 'sora' | 'exo2' | 'michroma' | 'geist'
export type Language = 'es' | 'en'
export type MediaSourceMode = 'auto' | 'selected' | 'priority'

export interface MediaSessionInfo {
  key: string
  appId: string
  label: string
  isPlaying: boolean
}

export interface QuickBarSettings {
  version: 1
  theme: 'system' | 'light' | 'dark'
  language?: Language
  accent?: AccentColor
  iconStyle?: IconStyle
  font?: FontFamily
  mediaSourceMode?: MediaSourceMode
  mediaSelectedApp?: string | null
  mediaPriorityList?: string[]
  discordWatchedGuildIds?: string[]
  discordPinnedChannelIds?: string[]
  discordRecentChannelIds?: string[]
  discordRecentChannelLabels?: Record<string, string>
}
