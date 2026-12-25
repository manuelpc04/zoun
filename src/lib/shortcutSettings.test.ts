import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SHORTCUT_SETTINGS,
  formatKeyboardEventToShortcut,
  loadShortcutSettings,
  saveShortcutSettings,
} from './shortcutSettings'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('shortcutSettings', () => {
  it('devuelve los atajos por defecto si no hay nada guardado', () => {
    const storage = createMemoryStorage()
    expect(loadShortcutSettings(storage)).toEqual(DEFAULT_SHORTCUT_SETTINGS)
  })

  it('persiste y recarga atajos personalizados (incluido desactivado)', () => {
    const storage = createMemoryStorage()
    saveShortcutSettings(storage, { primary: 'Alt+Z', secondary: '' })
    expect(loadShortcutSettings(storage)).toEqual({ primary: 'Alt+Z', secondary: '' })
  })

  it('formatea combinaciones válidas y teclas de función', () => {
    expect(
      formatKeyboardEventToShortcut({
        key: ' ',
        code: 'Space',
        ctrlKey: true,
        shiftKey: true,
        altKey: false,
        metaKey: false,
      }),
    ).toBe('Ctrl+Shift+Space')

    expect(
      formatKeyboardEventToShortcut({
        key: 'F9',
        code: 'F9',
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        metaKey: false,
      }),
    ).toBe('F9')

    expect(
      formatKeyboardEventToShortcut({
        key: 'm',
        code: 'KeyM',
        ctrlKey: true,
        shiftKey: false,
        altKey: true,
        metaKey: false,
      }),
    ).toBe('Ctrl+Alt+M')
  })

  it('rechaza modificadores solos, Escape o letras sin modificador', () => {
    expect(
      formatKeyboardEventToShortcut({
        key: 'Control',
        code: 'ControlLeft',
        ctrlKey: true,
        shiftKey: false,
        altKey: false,
        metaKey: false,
      }),
    ).toBeNull()

    expect(
      formatKeyboardEventToShortcut({
        key: 'Escape',
        code: 'Escape',
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        metaKey: false,
      }),
    ).toBeNull()

    expect(
      formatKeyboardEventToShortcut({
        key: 'a',
        code: 'KeyA',
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        metaKey: false,
      }),
    ).toBeNull()
  })
})
