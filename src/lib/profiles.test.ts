import { describe, expect, it } from 'vitest'
import {
  createDefaultProfiles,
  createProfile,
  deleteProfile,
  duplicateProfile,
  getActiveProfile,
  loadProfiles,
  renameProfile,
  saveProfiles,
  setActiveProfile,
  STORAGE_KEY,
  updateActiveProfileData,
  type PersistedProfiles,
} from './profiles'

function createMockStorage(initialData: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initialData))
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    raw: store,
  }
}

describe('profiles', () => {
  it('createDefaultProfiles devuelve los perfiles base iniciales', () => {
    const defaults = createDefaultProfiles()
    expect(defaults.version).toBe(1)
    expect(defaults.profiles.length).toBe(2)
    expect(defaults.activeProfileId).toBe('default')
    expect(defaults.profiles[0].name).toBe('Por defecto')
    expect(defaults.profiles[0].settings.accent).toBe('dynamic')
    expect(defaults.profiles[1].name).toBe('Juego / Streaming')
    expect(defaults.profiles[1].settings.accent).toBe('dynamic')
  })

  it('loadProfiles devuelve perfiles por defecto si storage está vacío', () => {
    const storage = createMockStorage()
    const loaded = loadProfiles(storage)
    expect(loaded.profiles.length).toBe(2)
    expect(loaded.activeProfileId).toBe('default')
  })

  it('loadProfiles devuelve perfiles por defecto si los datos en storage son inválidos', () => {
    const storage = createMockStorage({ [STORAGE_KEY]: '{"corrupted": true}' })
    const loaded = loadProfiles(storage)
    expect(loaded.profiles.length).toBe(2)
  })

  it('loadProfiles corrige activeProfileId si no existe entre los perfiles', () => {
    const validData: PersistedProfiles = {
      version: 1,
      activeProfileId: 'inexistente',
      profiles: [
        {
          id: 'p1',
          name: 'Perfil 1',
          layout: [],
          settings: { version: 1, theme: 'light' },
        },
      ],
    }
    const storage = createMockStorage({ [STORAGE_KEY]: JSON.stringify(validData) })
    const loaded = loadProfiles(storage)
    expect(loaded.activeProfileId).toBe('p1')
  })

  it('saveProfiles guarda los datos serializados en storage', () => {
    const storage = createMockStorage()
    const state = createDefaultProfiles()
    saveProfiles(storage, state)
    expect(storage.raw.has(STORAGE_KEY)).toBe(true)
    const parsed = JSON.parse(storage.raw.get(STORAGE_KEY)!)
    expect(parsed.version).toBe(1)
    expect(parsed.activeProfileId).toBe('default')
  })

  it('getActiveProfile devuelve el perfil activo actual', () => {
    const state = createDefaultProfiles()
    const active = getActiveProfile(state)
    expect(active.id).toBe('default')
    expect(active.name).toBe('Por defecto')
  })

  it('setActiveProfile cambia el perfil activo existente e ignora si no existe', () => {
    const state = createDefaultProfiles()
    const switched = setActiveProfile(state, 'gaming')
    expect(switched.activeProfileId).toBe('gaming')

    const ignored = setActiveProfile(state, 'no-existe')
    expect(ignored.activeProfileId).toBe('default')
  })

  it('createProfile añade un nuevo perfil y lo activa', () => {
    const state = createDefaultProfiles()
    const updated = createProfile(state, 'Mi Config', [], { version: 1, theme: 'dark' })
    expect(updated.profiles.length).toBe(3)
    const created = getActiveProfile(updated)
    expect(created.name).toBe('Mi Config')
    expect(created.settings.theme).toBe('dark')
  })

  it('duplicateProfile clona el perfil seleccionado con sufijo (copia)', () => {
    const state = createDefaultProfiles()
    const duplicated = duplicateProfile(state, 'default')
    expect(duplicated.profiles.length).toBe(3)
    const active = getActiveProfile(duplicated)
    expect(active.name).toBe('Por defecto (copia)')
    expect(active.id).not.toBe('default')
  })

  it('renameProfile renombra el perfil indicado', () => {
    const state = createDefaultProfiles()
    const renamed = renameProfile(state, 'default', 'Principal')
    expect(renamed.profiles.find((p) => p.id === 'default')?.name).toBe('Principal')

    // Ignora strings vacíos o con solo espacios
    const ignored = renameProfile(state, 'default', '   ')
    expect(ignored.profiles.find((p) => p.id === 'default')?.name).toBe('Por defecto')
  })

  it('deleteProfile elimina el perfil seleccionado y actualiza el activo si era el borrado', () => {
    const state = createDefaultProfiles()
    const deleted = deleteProfile(state, 'default')
    expect(deleted.profiles.length).toBe(1)
    expect(deleted.activeProfileId).toBe('gaming')
  })

  it('deleteProfile no permite borrar el último perfil restante', () => {
    const singleProfileState: PersistedProfiles = {
      version: 1,
      activeProfileId: 'p1',
      profiles: [
        {
          id: 'p1',
          name: 'Único',
          layout: [],
          settings: { version: 1, theme: 'dark' },
        },
      ],
    }
    const result = deleteProfile(singleProfileState, 'p1')
    expect(result.profiles.length).toBe(1)
  })

  it('updateActiveProfileData actualiza el layout y settings del perfil activo', () => {
    const state = createDefaultProfiles()
    const updated = updateActiveProfileData(state, [], { version: 1, theme: 'light' })
    const active = getActiveProfile(updated)
    expect(active.layout).toEqual([])
    expect(active.settings.theme).toBe('light')
  })
})
