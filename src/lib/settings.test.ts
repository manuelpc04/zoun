import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  MAX_DISCORD_PINNED_CHANNELS,
  MAX_DISCORD_RECENT_CHANNELS,
  MAX_DISCORD_WATCHED_GUILDS,
  addMediaPriorityItem,
  loadSettings,
  moveMediaPriorityItem,
  pruneDiscordRecentChannelLabels,
  pushDiscordRecentChannel,
  removeMediaPriorityItem,
  resolveAccent,
  resolveDiscordRecentChannelLabels,
  resolveFont,
  resolveIconStyle,
  resolveLanguage,
  resolveMediaSourceMode,
  resolveTheme,
  saveSettings,
  toggleDiscordPinnedChannel,
  toggleDiscordWatchedGuild,
  upsertDiscordRecentChannelLabel,
} from './settings'

describe('settings', () => {
  it('devuelve los ajustes por defecto si no hay nada guardado', () => {
    expect(loadSettings({ getItem: () => null })).toEqual(DEFAULT_SETTINGS)
  })

  it('guarda y recupera los ajustes', () => {
    const data = new Map<string, string>()
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value)
      },
    }

    saveSettings(storage, { version: 1, theme: 'dark' })
    expect(loadSettings(storage)).toEqual({ version: 1, theme: 'dark' })
  })

  it('ignora un JSON roto', () => {
    expect(loadSettings({ getItem: () => '{roto' })).toEqual(DEFAULT_SETTINGS)
  })

  it('resuelve el tema del sistema', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
  })

  it('resuelve defaults de acento dinámico, idioma, iconos y tipografía y persiste personalizaciones', () => {
    expect(DEFAULT_SETTINGS.accent).toBe('dynamic')
    expect(resolveAccent(undefined)).toBe('dynamic')
    expect(resolveLanguage(undefined)).toBe('es')
    expect(resolveLanguage('en')).toBe('en')
    expect(resolveIconStyle(undefined)).toBe('tactile')
    expect(resolveFont(undefined)).toBe('sora')

    const data = new Map<string, string>()
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value)
      },
    }

    saveSettings(storage, {
      version: 1,
      theme: 'dark',
      language: 'en',
      accent: 'dynamic',
      iconStyle: 'console',
      font: 'geist',
    })
    expect(loadSettings(storage)).toEqual({
      version: 1,
      theme: 'dark',
      language: 'en',
      accent: 'dynamic',
      iconStyle: 'console',
      font: 'geist',
    })

    // Migra valores legacy sin descartar los demás ajustes
    for (const legacyFont of ['manrope', 'jakarta', 'outfit', 'mono']) {
      data.set(
        'quickbar.settings.v1',
        JSON.stringify({ version: 1, theme: 'light', font: legacyFont, accent: 'cyan' }),
      )
      expect(loadSettings(storage)).toEqual({
        version: 1,
        theme: 'light',
        font: 'sora',
        accent: 'cyan',
      })
    }
  })

  it('respeta los límites de comunidades vigiladas (8), canales fijados (5) y recientes (3)', () => {
    let guilds: string[] = []
    for (let i = 1; i <= 10; i++) {
      guilds = toggleDiscordWatchedGuild(guilds, `g${i}`)
    }
    expect(guilds).toHaveLength(MAX_DISCORD_WATCHED_GUILDS)
    expect(toggleDiscordWatchedGuild(guilds, 'g1')).toHaveLength(7)

    let pinned: string[] = []
    for (let i = 1; i <= 7; i++) {
      pinned = toggleDiscordPinnedChannel(pinned, `c${i}`)
    }
    expect(pinned).toHaveLength(MAX_DISCORD_PINNED_CHANNELS)
    expect(toggleDiscordPinnedChannel(pinned, 'c2')).toHaveLength(4)

    let recent: string[] = []
    for (const id of ['r1', 'r2', 'r3', 'r4', 'r2']) {
      recent = pushDiscordRecentChannel(recent, id)
    }
    expect(recent).toEqual(['r2', 'r4', 'r3'])
    expect(recent).toHaveLength(MAX_DISCORD_RECENT_CHANNELS)

    const data = new Map<string, string>()
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value)
      },
    }
    saveSettings(storage, {
      version: 1,
      theme: 'dark',
      discordWatchedGuildIds: guilds,
      discordPinnedChannelIds: pinned,
      discordRecentChannelIds: recent,
    })
    expect(loadSettings(storage).discordWatchedGuildIds).toEqual(guilds)
    expect(loadSettings(storage).discordPinnedChannelIds).toEqual(pinned)
    expect(loadSettings(storage).discordRecentChannelIds).toEqual(recent)
  })

  it('gestiona los modos de fuente de Now Playing y el orden de la lista de prioridad', () => {
    expect(resolveMediaSourceMode(undefined)).toBe('auto')
    expect(resolveMediaSourceMode('selected')).toBe('selected')
    expect(resolveMediaSourceMode('priority')).toBe('priority')

    let list = addMediaPriorityItem([], 'spotify')
    list = addMediaPriorityItem(list, 'firefox')
    list = addMediaPriorityItem(list, 'chrome')
    list = addMediaPriorityItem(list, 'spotify') // sin duplicar
    expect(list).toEqual(['spotify', 'firefox', 'chrome'])

    list = moveMediaPriorityItem(list, 'chrome', 'up')
    expect(list).toEqual(['spotify', 'chrome', 'firefox'])

    list = removeMediaPriorityItem(list, 'chrome')
    expect(list).toEqual(['spotify', 'firefox'])

    const data = new Map<string, string>()
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value)
      },
    }
    saveSettings(storage, {
      version: 1,
      theme: 'dark',
      mediaSourceMode: 'priority',
      mediaSelectedApp: 'spotify',
      mediaPriorityList: list,
    })
    expect(loadSettings(storage)).toMatchObject({
      mediaSourceMode: 'priority',
      mediaSelectedApp: 'spotify',
      mediaPriorityList: ['spotify', 'firefox'],
    })
  })

  it('guarda, poda y recupera etiquetas recordadas de llamadas privadas recientes', () => {
    let labels = upsertDiscordRecentChannelLabel(undefined, 'dm1', 'Fer', ['dm1', 'dm2'])
    labels = upsertDiscordRecentChannelLabel(labels, 'dm2', 'Ana, Luis', ['dm1', 'dm2'])
    expect(labels).toEqual({ dm1: 'Fer', dm2: 'Ana, Luis' })

    // Al añadir dm3 y quedarse solo con dm2 y dm3 activos, poda dm1 automáticamente
    labels = upsertDiscordRecentChannelLabel(labels, 'dm3', 'Marta', ['dm2', 'dm3'])
    expect(labels).toEqual({ dm2: 'Ana, Luis', dm3: 'Marta' })

    // Poda manual dejando solo dm3
    expect(pruneDiscordRecentChannelLabels(labels, ['dm3'])).toEqual({ dm3: 'Marta' })

    const data = new Map<string, string>()
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value)
      },
    }
    saveSettings(storage, {
      version: 1,
      theme: 'dark',
      discordRecentChannelIds: ['dm2', 'dm3'],
      discordRecentChannelLabels: labels,
    })
    expect(resolveDiscordRecentChannelLabels(loadSettings(storage).discordRecentChannelLabels)).toEqual({
      dm2: 'Ana, Luis',
      dm3: 'Marta',
    })
  })
})
