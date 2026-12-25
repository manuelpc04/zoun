import type { CanonicalButtonBase, GamepadButtonId, GamepadTriggerButton } from './gamepad'

const STORAGE_KEY = 'quickbar.gamepad.v1'

export const MIN_HOLD_MS = 0
export const MAX_HOLD_MS = 3000
export const HOLD_STEP_MS = 250
const MAX_TRIGGER_BUTTONS = 3

export const DEFAULT_TRIGGER_BUTTONS: GamepadTriggerButton[] = ['Guide']

export type GamepadBindAction =
  | 'mediaToggle'
  | 'mediaPrevious'
  | 'mediaNext'
  | 'discordMute'
  | 'discordDeafen'
  | 'discordLeave'
  | 'masterMute'

export type GamepadBindings = Record<GamepadBindAction, GamepadButtonId | null>

export const GAMEPAD_BUTTON_OPTIONS: { id: GamepadButtonId; label: string }[] = [
  { id: 'Y', label: 'Y' },
  { id: 'X', label: 'X' },
  { id: 'LB', label: 'LB' },
  { id: 'RB', label: 'RB' },
  { id: 'LT', label: 'LT' },
  { id: 'RT', label: 'RT' },
  { id: 'L3', label: 'L3' },
  { id: 'R3', label: 'R3' },
  { id: 'Back', label: 'View / Back' },
  { id: 'Touchpad', label: 'Touchpad' },
]

export const GAMEPAD_BIND_METADATA: {
  action: GamepadBindAction
  group: 'Now Playing' | 'Discord' | 'Audio maestro'
  label: string
}[] = [
  { action: 'mediaToggle', group: 'Now Playing', label: 'Pausar / continuar' },
  { action: 'mediaPrevious', group: 'Now Playing', label: 'Pista anterior' },
  { action: 'mediaNext', group: 'Now Playing', label: 'Pista siguiente' },
  { action: 'discordMute', group: 'Discord', label: 'Mutear micrófono' },
  { action: 'discordDeafen', group: 'Discord', label: 'Ensordecer' },
  { action: 'discordLeave', group: 'Discord', label: 'Colgar llamada' },
  { action: 'masterMute', group: 'Audio maestro', label: 'Silenciar / activar audio' },
]

export const GAMEPAD_TRIGGER_PRESETS: { id: string; buttons: GamepadTriggerButton[] }[] = [
  { id: 'guide', buttons: ['Guide'] },
  { id: 'bumpers', buttons: ['Lb', 'Rb'] },
  { id: 'center', buttons: ['Back', 'Start'] },
  { id: 'sticks', buttons: ['L3', 'R3'] },
]

const VALID_BUTTON_IDS = new Set<string>(GAMEPAD_BUTTON_OPTIONS.map((b) => b.id))

const VALID_CANONICAL_BUTTONS = new Set<CanonicalButtonBase>([
  'Guide',
  'Lb',
  'Rb',
  'Lt',
  'Rt',
  'Back',
  'Start',
  'L3',
  'R3',
  'Touchpad',
  'Mute',
  'Capture',
  'North',
  'West',
  'South',
  'East',
  'DpadUp',
  'DpadDown',
  'DpadLeft',
  'DpadRight',
])

const EXTRA_BUTTON_RE = /^Extra([1-9]|[12]\d|3[0-2])$/

function isValidTriggerButton(value: unknown): value is GamepadTriggerButton {
  if (typeof value !== 'string') return false
  return (
    VALID_CANONICAL_BUTTONS.has(value as CanonicalButtonBase) || EXTRA_BUTTON_RE.test(value)
  )
}

export function sanitizeTriggerButtons(value: unknown): GamepadTriggerButton[] {
  if (!Array.isArray(value)) return [...DEFAULT_TRIGGER_BUTTONS]
  const seen = new Set<GamepadTriggerButton>()
  const result: GamepadTriggerButton[] = []
  for (const item of value) {
    if (!isValidTriggerButton(item) || seen.has(item)) continue
    seen.add(item)
    result.push(item)
    if (result.length >= MAX_TRIGGER_BUTTONS) break
  }
  return result
}

export function resolveTriggerButtons(
  buttons?: GamepadTriggerButton[] | null,
): GamepadTriggerButton[] {
  if (buttons === undefined || buttons === null) {
    return [...DEFAULT_TRIGGER_BUTTONS]
  }
  return sanitizeTriggerButtons(buttons)
}

export const DEFAULT_GAMEPAD_BINDINGS: GamepadBindings = {
  mediaToggle: 'Y',
  mediaPrevious: 'LB',
  mediaNext: 'RB',
  discordMute: 'X',
  discordDeafen: 'LT',
  discordLeave: null,
  masterMute: 'RT',
}

export interface GamepadSettings {
  /** Milisegundos que hay que mantener el disparador (0 = pulsación instantánea). */
  holdMs: number
  /** Vibración corta al abrir o cerrar con mandos compatibles (XInput). */
  vibration: boolean
  /** Botón único o combinación de hasta 3 botones para abrir/cerrar ([] = desactivado). */
  triggerButtons?: GamepadTriggerButton[]
  /** Asignación de botones del mando cuando el menú está abierto. */
  bindings?: GamepadBindings
}

export const DEFAULT_GAMEPAD_SETTINGS: GamepadSettings = {
  holdMs: 1000,
  vibration: true,
  triggerButtons: [...DEFAULT_TRIGGER_BUTTONS],
  bindings: { ...DEFAULT_GAMEPAD_BINDINGS },
}

export function clampHoldMs(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_GAMEPAD_SETTINGS.holdMs
  return Math.min(MAX_HOLD_MS, Math.max(MIN_HOLD_MS, Math.round(value)))
}

export function resolveBindings(bindings?: Partial<GamepadBindings> | null): GamepadBindings {
  const result: GamepadBindings = { ...DEFAULT_GAMEPAD_BINDINGS }
  if (!bindings) return result

  for (const { action } of GAMEPAD_BIND_METADATA) {
    if (action in bindings) {
      const candidate = bindings[action]
      if (candidate === null) {
        result[action] = null
      } else if (typeof candidate === 'string' && VALID_BUTTON_IDS.has(candidate)) {
        result[action] = candidate as GamepadButtonId
      }
    }
  }
  return result
}

export function updateGamepadBinding(
  current: GamepadBindings,
  action: GamepadBindAction,
  button: GamepadButtonId | null,
): GamepadBindings {
  const next: GamepadBindings = { ...current }
  if (button !== null) {
    for (const key of Object.keys(next) as GamepadBindAction[]) {
      if (key !== action && next[key] === button) {
        next[key] = null
      }
    }
  }
  next[action] = button
  return next
}

export function resolveBoundAction(
  bindings: GamepadBindings,
  button: GamepadButtonId,
): GamepadBindAction | null {
  for (const { action } of GAMEPAD_BIND_METADATA) {
    if (bindings[action] === button) {
      return action
    }
  }
  return null
}

export function loadGamepadSettings(storage: Pick<Storage, 'getItem'>): GamepadSettings {
  const raw = storage.getItem(STORAGE_KEY)
  if (raw === null) {
    return {
      holdMs: DEFAULT_GAMEPAD_SETTINGS.holdMs,
      vibration: DEFAULT_GAMEPAD_SETTINGS.vibration,
      triggerButtons: [...DEFAULT_TRIGGER_BUTTONS],
      bindings: { ...DEFAULT_GAMEPAD_BINDINGS },
    }
  }
  try {
    const parsed = JSON.parse(raw) as Partial<GamepadSettings> | null
    return {
      holdMs:
        typeof parsed?.holdMs === 'number'
          ? clampHoldMs(parsed.holdMs)
          : DEFAULT_GAMEPAD_SETTINGS.holdMs,
      vibration:
        typeof parsed?.vibration === 'boolean'
          ? parsed.vibration
          : DEFAULT_GAMEPAD_SETTINGS.vibration,
      triggerButtons:
        parsed && 'triggerButtons' in parsed
          ? sanitizeTriggerButtons(parsed.triggerButtons)
          : [...DEFAULT_TRIGGER_BUTTONS],
      bindings: resolveBindings(parsed?.bindings),
    }
  } catch {
    return {
      holdMs: DEFAULT_GAMEPAD_SETTINGS.holdMs,
      vibration: DEFAULT_GAMEPAD_SETTINGS.vibration,
      triggerButtons: [...DEFAULT_TRIGGER_BUTTONS],
      bindings: { ...DEFAULT_GAMEPAD_BINDINGS },
    }
  }
}

export function saveGamepadSettings(
  storage: Pick<Storage, 'setItem'>,
  settings: GamepadSettings,
): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(settings))
}
