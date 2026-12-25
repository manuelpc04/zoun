import { DEFAULT_LAYOUT } from './layout'
import { DEFAULT_ACCENT, DEFAULT_SETTINGS } from './settings'
import type { EditableWidgetLayout, QuickBarSettings } from './types'

export interface QuickBarProfile {
  id: string
  name: string
  layout: EditableWidgetLayout[]
  settings: QuickBarSettings
}

export interface PersistedProfiles {
  version: 1
  activeProfileId: string
  profiles: QuickBarProfile[]
}

export const STORAGE_KEY = 'quickbar.profiles.v1'

export function createDefaultProfiles(): PersistedProfiles {
  const baseLayout: EditableWidgetLayout[] = DEFAULT_LAYOUT.map((w) => ({
    ...w,
    visible: true,
  }))

  const header = baseLayout.find((w) => w.id === 'header')!
  const audio = baseLayout.find((w) => w.id === 'audio')!
  const discord = baseLayout.find((w) => w.id === 'discord')!
  const nowPlaying = baseLayout.find((w) => w.id === 'now-playing')!

  const gamingLayout: EditableWidgetLayout[] = [
    header,
    audio,
    discord,
    nowPlaying,
  ]

  return {
    version: 1,
    activeProfileId: 'default',
    profiles: [
      {
        id: 'default',
        name: 'Por defecto',
        layout: baseLayout,
        settings: { ...DEFAULT_SETTINGS },
      },
      {
        id: 'gaming',
        name: 'Juego / Streaming',
        layout: gamingLayout,
        settings: { version: 1, theme: 'dark', accent: DEFAULT_ACCENT },
      },
    ],
  }
}

function isPersistedProfiles(value: unknown): value is PersistedProfiles {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    candidate.version === 1 &&
    typeof candidate.activeProfileId === 'string' &&
    Array.isArray(candidate.profiles) &&
    candidate.profiles.length > 0 &&
    candidate.profiles.every(
      (p) =>
        typeof p === 'object' &&
        p !== null &&
        typeof (p as Record<string, unknown>).id === 'string' &&
        typeof (p as Record<string, unknown>).name === 'string' &&
        Array.isArray((p as Record<string, unknown>).layout) &&
        typeof (p as Record<string, unknown>).settings === 'object',
    )
  )
}

/**
 * Recompone un layout guardado: los iconos son componentes y `JSON.stringify`
 * los descarta, así que se restauran (junto al título) desde `DEFAULT_LAYOUT`.
 * Conserva orden, visibilidad y alto; descarta widgets desconocidos y añade
 * los que falten.
 */
export function hydrateLayout(saved: unknown): EditableWidgetLayout[] {
  const base = new Map(DEFAULT_LAYOUT.map((w) => [w.id, w]))
  const result: EditableWidgetLayout[] = []

  if (Array.isArray(saved)) {
    for (const item of saved) {
      if (typeof item !== 'object' || item === null) continue
      const entry = item as Partial<EditableWidgetLayout>
      const baseItem = entry.id ? base.get(entry.id) : undefined
      if (!baseItem) continue
      result.push({
        ...baseItem,
        rowSpan: typeof entry.rowSpan === 'number' ? entry.rowSpan : baseItem.rowSpan,
        visible: baseItem.id === 'header' ? true : entry.visible !== false,
      })
      base.delete(baseItem.id)
    }
  }

  for (const remaining of base.values()) {
    result.push({ ...remaining, visible: true })
  }

  const headerIdx = result.findIndex((w) => w.id === 'header')
  if (headerIdx > 0) {
    const [header] = result.splice(headerIdx, 1)
    result.unshift(header)
  }
  return result
}

export function loadProfiles(storage: Pick<Storage, 'getItem'>): PersistedProfiles {
  const raw = storage.getItem(STORAGE_KEY)
  const fallback = createDefaultProfiles()
  if (raw === null) return fallback

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isPersistedProfiles(parsed)) return fallback

    const hydrated: PersistedProfiles = {
      ...parsed,
      profiles: parsed.profiles.map((p) => ({ ...p, layout: hydrateLayout(p.layout) })),
    }

    // Asegurar que activeProfileId existe entre los perfiles
    const activeExists = hydrated.profiles.some((p) => p.id === hydrated.activeProfileId)
    if (!activeExists) {
      return {
        ...hydrated,
        activeProfileId: hydrated.profiles[0].id,
      }
    }

    return hydrated
  } catch {
    return fallback
  }
}

export function saveProfiles(
  storage: Pick<Storage, 'setItem'>,
  state: PersistedProfiles,
): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(state))
}

export function getActiveProfile(state: PersistedProfiles): QuickBarProfile {
  const found = state.profiles.find((p) => p.id === state.activeProfileId)
  return found ?? state.profiles[0]
}

export function setActiveProfile(state: PersistedProfiles, id: string): PersistedProfiles {
  if (!state.profiles.some((p) => p.id === id)) return state
  return {
    ...state,
    activeProfileId: id,
  }
}

export function createProfile(
  state: PersistedProfiles,
  name: string,
  layout: EditableWidgetLayout[],
  settings: QuickBarSettings,
): PersistedProfiles {
  const trimmed = name.trim()
  const finalName = trimmed.length > 0 ? trimmed : `Perfil ${state.profiles.length + 1}`
  const id = `profile-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`

  const newProfile: QuickBarProfile = {
    id,
    name: finalName,
    layout: layout.map((w) => ({ ...w })),
    settings: { ...settings },
  }

  return {
    ...state,
    activeProfileId: id,
    profiles: [...state.profiles, newProfile],
  }
}

export function duplicateProfile(state: PersistedProfiles, id: string): PersistedProfiles {
  const target = state.profiles.find((p) => p.id === id)
  if (!target) return state

  const duplicateName = `${target.name} (copia)`
  const newId = `profile-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`

  const cloned: QuickBarProfile = {
    id: newId,
    name: duplicateName,
    layout: target.layout.map((w) => ({ ...w })),
    settings: { ...target.settings },
  }

  return {
    ...state,
    activeProfileId: newId,
    profiles: [...state.profiles, cloned],
  }
}

export function renameProfile(
  state: PersistedProfiles,
  id: string,
  newName: string,
): PersistedProfiles {
  const trimmed = newName.trim()
  if (trimmed.length === 0) return state

  return {
    ...state,
    profiles: state.profiles.map((p) => (p.id === id ? { ...p, name: trimmed } : p)),
  }
}

export function deleteProfile(state: PersistedProfiles, id: string): PersistedProfiles {
  // No permitir borrar si solo queda un perfil
  if (state.profiles.length <= 1) return state

  const remaining = state.profiles.filter((p) => p.id !== id)
  if (remaining.length === state.profiles.length) return state

  const nextActiveId =
    state.activeProfileId === id ? remaining[0].id : state.activeProfileId

  return {
    ...state,
    activeProfileId: nextActiveId,
    profiles: remaining,
  }
}

export function updateActiveProfileData(
  state: PersistedProfiles,
  layout: EditableWidgetLayout[],
  settings: QuickBarSettings,
): PersistedProfiles {
  return {
    ...state,
    profiles: state.profiles.map((p) =>
      p.id === state.activeProfileId
        ? {
            ...p,
            layout: layout.map((w) => ({ ...w })),
            settings: { ...settings },
          }
        : p,
    ),
  }
}
