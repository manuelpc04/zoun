const STORAGE_KEY = 'quickbar.shortcuts.v1'

export interface GlobalShortcutSettings {
  primary: string
  secondary: string
}

export const DEFAULT_SHORTCUT_SETTINGS: GlobalShortcutSettings = {
  primary: 'Ctrl+Shift+Space',
  secondary: 'F8',
}

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta'])

export function loadShortcutSettings(
  storage: Pick<Storage, 'getItem'>,
): GlobalShortcutSettings {
  const raw = storage.getItem(STORAGE_KEY)
  if (raw === null) return { ...DEFAULT_SHORTCUT_SETTINGS }
  try {
    const parsed = JSON.parse(raw) as Partial<GlobalShortcutSettings> | null
    return {
      primary:
        typeof parsed?.primary === 'string'
          ? parsed.primary.trim()
          : DEFAULT_SHORTCUT_SETTINGS.primary,
      secondary:
        typeof parsed?.secondary === 'string'
          ? parsed.secondary.trim()
          : DEFAULT_SHORTCUT_SETTINGS.secondary,
    }
  } catch {
    return { ...DEFAULT_SHORTCUT_SETTINGS }
  }
}

export function saveShortcutSettings(
  storage: Pick<Storage, 'setItem'>,
  settings: GlobalShortcutSettings,
): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(settings))
}

function normalizeMainKey(key: string, code: string): string | null {
  if (key === 'Escape' || MODIFIER_KEYS.has(key)) return null
  if (code === 'Space' || key === ' ') return 'Space'
  if (/^F([1-9]|1[0-2])$/i.test(key)) return key.toUpperCase()
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit[0-9]$/.test(code)) return code.slice(5)
  if (key.length === 1 && /^[a-zA-Z0-9]$/.test(key)) return key.toUpperCase()
  if (['Tab', 'Enter', 'Backspace', 'Insert', 'Delete', 'Home', 'End', 'PageUp', 'PageDown'].includes(key)) {
    return key
  }
  return null
}

/**
 * Convierte un evento de teclado en una especificación compatible con
 * `tauri-plugin-global-shortcut` (ej. `Ctrl+Shift+Space`, `F8`, `Alt+Z`).
 * Devuelve `null` si solo se pulsó un modificador o `Escape`.
 */
export function formatKeyboardEventToShortcut(
  event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>,
): string | null {
  const mainKey = normalizeMainKey(event.key, event.code)
  if (!mainKey) return null

  const parts: string[] = []
  if (event.ctrlKey) parts.push('Ctrl')
  if (event.altKey) parts.push('Alt')
  if (event.shiftKey) parts.push('Shift')
  if (event.metaKey) parts.push('Super')

  // Exigir al menos un modificador salvo para teclas de función (F1–F12)
  const isFunctionKey = /^F([1-9]|1[0-2])$/.test(mainKey)
  if (parts.length === 0 && !isFunctionKey) {
    return null
  }

  parts.push(mainKey)
  return parts.join('+')
}
