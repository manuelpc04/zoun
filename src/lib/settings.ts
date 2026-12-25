import type {
  AccentColor,
  FontFamily,
  IconStyle,
  Language,
  MediaSourceMode,
  QuickBarSettings,
} from './types'

const STORAGE_KEY = 'quickbar.settings.v1'

export const DEFAULT_ACCENT: AccentColor = 'dynamic'
export const DEFAULT_ICON_STYLE: IconStyle = 'tactile'
export const DEFAULT_FONT: FontFamily = 'sora'
const DEFAULT_LANGUAGE: Language = 'es'
const DEFAULT_MEDIA_SOURCE_MODE: MediaSourceMode = 'auto'

export const FONT_STACKS: Record<FontFamily, string> = {
  sora: '"Sora", "Segoe UI Variable", system-ui, sans-serif',
  exo2: '"Exo 2", "Segoe UI Variable", system-ui, sans-serif',
  michroma: '"Michroma", "Inter", system-ui, sans-serif',
  geist: '"Geist", "Segoe UI Variable", system-ui, sans-serif',
}

export const FONT_MONO_STACKS: Record<FontFamily, string> = {
  sora: '"Sora", "Segoe UI Variable", system-ui, sans-serif',
  exo2: '"Exo 2", "Segoe UI Variable", system-ui, sans-serif',
  michroma: '"Michroma", "Inter", system-ui, sans-serif',
  geist: '"Geist Mono", "Cascadia Mono", Consolas, monospace',
}

export const MAX_DISCORD_WATCHED_GUILDS = 8
export const MAX_DISCORD_PINNED_CHANNELS = 5
export const MAX_DISCORD_RECENT_CHANNELS = 3
const MAX_DISCORD_CHANNEL_LABELS = 10
const MAX_DISCORD_CHANNEL_LABEL_LEN = 80
const MAX_MEDIA_PRIORITY_ITEMS = 10

export const KNOWN_MEDIA_SOURCES: { key: string; label: string }[] = [
  { key: 'spotify', label: 'Spotify' },
  { key: 'firefox', label: 'Firefox' },
  { key: 'chrome', label: 'Chrome' },
  { key: 'edge', label: 'Edge' },
  { key: 'brave', label: 'Brave' },
  { key: 'opera', label: 'Opera' },
  { key: 'vlc', label: 'VLC' },
  { key: 'apple-music', label: 'Apple Music' },
  { key: 'tidal', label: 'TIDAL' },
  { key: 'youtube-music', label: 'YouTube Music' },
]

export const DEFAULT_SETTINGS: QuickBarSettings = {
  version: 1,
  theme: 'system',
  accent: DEFAULT_ACCENT,
}

const THEMES: readonly QuickBarSettings['theme'][] = ['system', 'light', 'dark']
const LANGUAGES: readonly Language[] = ['es', 'en']
const ACCENTS: readonly AccentColor[] = ['violet', 'cyan', 'emerald', 'amber', 'rose', 'dynamic']
const ICON_STYLES: readonly IconStyle[] = ['tactile', 'console', 'thin']
const FONTS: readonly FontFamily[] = ['sora', 'exo2', 'michroma', 'geist']
const LEGACY_FONTS = ['manrope', 'jakarta', 'outfit', 'mono'] as const
const MEDIA_MODES: readonly MediaSourceMode[] = ['auto', 'selected', 'priority']

function sanitizeIdList(value: unknown, max: number): string[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) return undefined
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    result.push(trimmed)
    if (result.length >= max) break
  }
  return result
}

function isStringArrayOrUndefined(value: unknown): boolean {
  return value === undefined || (Array.isArray(value) && value.every((v) => typeof v === 'string'))
}

function isStringRecordOrUndefined(value: unknown): boolean {
  if (value === undefined) return true
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return Object.values(value as Record<string, unknown>).every((v) => typeof v === 'string')
}

function sanitizeChannelLabels(value: unknown): Record<string, string> | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const result: Record<string, string> = {}
  let count = 0
  for (const [rawKey, rawVal] of Object.entries(value as Record<string, unknown>)) {
    if (typeof rawVal !== 'string') continue
    const key = rawKey.trim()
    const label = rawVal.trim().slice(0, MAX_DISCORD_CHANNEL_LABEL_LEN)
    if (!key || !label) continue
    result[key] = label
    count += 1
    if (count >= MAX_DISCORD_CHANNEL_LABELS) break
  }
  return result
}

function isSettings(value: unknown): value is QuickBarSettings {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const candidate = value as Record<string, unknown>
  if (
    candidate.version !== 1 ||
    typeof candidate.theme !== 'string' ||
    !THEMES.includes(candidate.theme as QuickBarSettings['theme'])
  ) {
    return false
  }

  if (
    candidate.language !== undefined &&
    (typeof candidate.language !== 'string' || !LANGUAGES.includes(candidate.language as Language))
  ) {
    return false
  }

  if (
    candidate.accent !== undefined &&
    (typeof candidate.accent !== 'string' || !ACCENTS.includes(candidate.accent as AccentColor))
  ) {
    return false
  }

  if (
    candidate.iconStyle !== undefined &&
    (typeof candidate.iconStyle !== 'string' ||
      !ICON_STYLES.includes(candidate.iconStyle as IconStyle))
  ) {
    return false
  }

  if (
    candidate.font !== undefined &&
    (typeof candidate.font !== 'string' ||
      (!FONTS.includes(candidate.font as FontFamily) &&
        !(LEGACY_FONTS as readonly string[]).includes(candidate.font)))
  ) {
    return false
  }

  if (
    candidate.mediaSourceMode !== undefined &&
    (typeof candidate.mediaSourceMode !== 'string' ||
      !MEDIA_MODES.includes(candidate.mediaSourceMode as MediaSourceMode))
  ) {
    return false
  }

  if (
    candidate.mediaSelectedApp !== undefined &&
    candidate.mediaSelectedApp !== null &&
    typeof candidate.mediaSelectedApp !== 'string'
  ) {
    return false
  }

  if (
    !isStringArrayOrUndefined(candidate.mediaPriorityList) ||
    !isStringArrayOrUndefined(candidate.discordWatchedGuildIds) ||
    !isStringArrayOrUndefined(candidate.discordPinnedChannelIds) ||
    !isStringArrayOrUndefined(candidate.discordRecentChannelIds) ||
    !isStringRecordOrUndefined(candidate.discordRecentChannelLabels)
  ) {
    return false
  }

  return true
}

export function loadSettings(storage: Pick<Storage, 'getItem'>): QuickBarSettings {
  const raw = storage.getItem(STORAGE_KEY)

  if (raw === null) {
    return DEFAULT_SETTINGS
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isSettings(parsed)) return DEFAULT_SETTINGS
    const next: QuickBarSettings = { ...parsed }
    if (next.font !== undefined && !FONTS.includes(next.font)) {
      next.font = DEFAULT_FONT
    }
    if (parsed.mediaPriorityList !== undefined) {
      next.mediaPriorityList = sanitizeIdList(parsed.mediaPriorityList, MAX_MEDIA_PRIORITY_ITEMS)
    }
    if (parsed.discordWatchedGuildIds !== undefined) {
      next.discordWatchedGuildIds = sanitizeIdList(
        parsed.discordWatchedGuildIds,
        MAX_DISCORD_WATCHED_GUILDS,
      )
    }
    if (parsed.discordPinnedChannelIds !== undefined) {
      next.discordPinnedChannelIds = sanitizeIdList(
        parsed.discordPinnedChannelIds,
        MAX_DISCORD_PINNED_CHANNELS,
      )
    }
    if (parsed.discordRecentChannelIds !== undefined) {
      next.discordRecentChannelIds = sanitizeIdList(
        parsed.discordRecentChannelIds,
        MAX_DISCORD_RECENT_CHANNELS,
      )
    }
    if (parsed.discordRecentChannelLabels !== undefined) {
      next.discordRecentChannelLabels = sanitizeChannelLabels(parsed.discordRecentChannelLabels)
    }
    return next
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(
  storage: Pick<Storage, 'setItem'>,
  settings: QuickBarSettings,
): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(settings))
}

export function resolveTheme(
  theme: QuickBarSettings['theme'],
  prefersDark: boolean,
): 'light' | 'dark' {
  if (theme === 'light') {
    return 'light'
  }

  if (theme === 'dark') {
    return 'dark'
  }

  return prefersDark ? 'dark' : 'light'
}

export function resolveAccent(accent?: AccentColor): AccentColor {
  return accent && ACCENTS.includes(accent) ? accent : DEFAULT_ACCENT
}

export function resolveIconStyle(iconStyle?: IconStyle): IconStyle {
  return iconStyle && ICON_STYLES.includes(iconStyle) ? iconStyle : DEFAULT_ICON_STYLE
}

export function resolveFont(font?: FontFamily): FontFamily {
  return font && FONTS.includes(font) ? font : DEFAULT_FONT
}

export function resolveLanguage(language?: Language): Language {
  return language && LANGUAGES.includes(language) ? language : DEFAULT_LANGUAGE
}

export function resolveDiscordWatchedGuildIds(ids?: string[]): string[] {
  return sanitizeIdList(ids, MAX_DISCORD_WATCHED_GUILDS) ?? []
}

export function resolveDiscordPinnedChannelIds(ids?: string[]): string[] {
  return sanitizeIdList(ids, MAX_DISCORD_PINNED_CHANNELS) ?? []
}

export function resolveDiscordRecentChannelIds(ids?: string[]): string[] {
  return sanitizeIdList(ids, MAX_DISCORD_RECENT_CHANNELS) ?? []
}

export function toggleDiscordWatchedGuild(current: string[] | undefined, guildId: string): string[] {
  const list = resolveDiscordWatchedGuildIds(current)
  const trimmed = guildId.trim()
  if (!trimmed) return list
  if (list.includes(trimmed)) {
    return list.filter((id) => id !== trimmed)
  }
  if (list.length >= MAX_DISCORD_WATCHED_GUILDS) {
    return list
  }
  return [...list, trimmed]
}

export function toggleDiscordPinnedChannel(
  current: string[] | undefined,
  channelId: string,
): string[] {
  const list = resolveDiscordPinnedChannelIds(current)
  const trimmed = channelId.trim()
  if (!trimmed) return list
  if (list.includes(trimmed)) {
    return list.filter((id) => id !== trimmed)
  }
  if (list.length >= MAX_DISCORD_PINNED_CHANNELS) {
    return list
  }
  return [...list, trimmed]
}

export function pushDiscordRecentChannel(
  current: string[] | undefined,
  channelId: string,
): string[] {
  const list = resolveDiscordRecentChannelIds(current)
  const trimmed = channelId.trim()
  if (!trimmed) return list
  return [trimmed, ...list.filter((id) => id !== trimmed)].slice(0, MAX_DISCORD_RECENT_CHANNELS)
}

export function resolveDiscordRecentChannelLabels(
  labels?: Record<string, string>,
): Record<string, string> {
  return sanitizeChannelLabels(labels) ?? {}
}

export function upsertDiscordRecentChannelLabel(
  current: Record<string, string> | undefined,
  channelId: string,
  label: string,
  keepIds?: string[],
): Record<string, string> {
  const base = resolveDiscordRecentChannelLabels(current)
  const trimmedId = channelId.trim()
  const trimmedLabel = label.trim().slice(0, MAX_DISCORD_CHANNEL_LABEL_LEN)
  const next: Record<string, string> = { ...base }
  if (trimmedId && trimmedLabel) {
    next[trimmedId] = trimmedLabel
  }
  if (!keepIds) {
    return sanitizeChannelLabels(next) ?? {}
  }
  const allowed = new Set(keepIds.map((id) => id.trim()).filter(Boolean))
  if (trimmedId) allowed.add(trimmedId)
  const pruned: Record<string, string> = {}
  for (const [id, value] of Object.entries(next)) {
    if (allowed.has(id)) {
      pruned[id] = value
    }
  }
  return sanitizeChannelLabels(pruned) ?? {}
}

export function pruneDiscordRecentChannelLabels(
  current: Record<string, string> | undefined,
  keepIds: string[],
): Record<string, string> {
  const base = resolveDiscordRecentChannelLabels(current)
  const allowed = new Set(keepIds.map((id) => id.trim()).filter(Boolean))
  const pruned: Record<string, string> = {}
  for (const [id, value] of Object.entries(base)) {
    if (allowed.has(id)) {
      pruned[id] = value
    }
  }
  return pruned
}

export function resolveMediaSourceMode(mode?: MediaSourceMode): MediaSourceMode {
  return mode && MEDIA_MODES.includes(mode) ? mode : DEFAULT_MEDIA_SOURCE_MODE
}

export function resolveMediaPriorityList(list?: string[]): string[] {
  return sanitizeIdList(list, MAX_MEDIA_PRIORITY_ITEMS) ?? []
}

export function getMediaSourceLabel(key: string): string {
  const known = KNOWN_MEDIA_SOURCES.find((item) => item.key === key.toLowerCase())
  if (known) return known.label
  const clean = key.trim()
  if (!clean) return 'Desconocido'
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

export function addMediaPriorityItem(current: string[] | undefined, key: string): string[] {
  const list = resolveMediaPriorityList(current)
  const trimmed = key.trim().toLowerCase()
  if (!trimmed || list.includes(trimmed) || list.length >= MAX_MEDIA_PRIORITY_ITEMS) {
    return list
  }
  return [...list, trimmed]
}

export function removeMediaPriorityItem(current: string[] | undefined, key: string): string[] {
  return resolveMediaPriorityList(current).filter((item) => item !== key)
}

export function moveMediaPriorityItem(
  current: string[] | undefined,
  key: string,
  dir: 'up' | 'down',
): string[] {
  const list = [...resolveMediaPriorityList(current)]
  const idx = list.indexOf(key)
  if (idx < 0) return list
  const target = dir === 'up' ? idx - 1 : idx + 1
  if (target < 0 || target >= list.length) return list
  const [item] = list.splice(idx, 1)
  list.splice(target, 0, item)
  return list
}
