import type { Language } from './types'

export type ControllerFamily = 'xbox' | 'playstation' | 'nintendo' | 'generic'
export type GamepadBackend = 'xinput' | 'hid'

export type CanonicalButtonBase =
  | 'Guide'
  | 'Lb'
  | 'Rb'
  | 'Lt'
  | 'Rt'
  | 'Back'
  | 'Start'
  | 'L3'
  | 'R3'
  | 'Touchpad'
  | 'Mute'
  | 'Capture'
  | 'North'
  | 'West'
  | 'South'
  | 'East'
  | 'DpadUp'
  | 'DpadDown'
  | 'DpadLeft'
  | 'DpadRight'

export type GamepadTriggerButton = CanonicalButtonBase | `Extra${number}`

export type GamepadButtonId =
  | 'Y'
  | 'X'
  | 'LB'
  | 'RB'
  | 'LT'
  | 'RT'
  | 'L3'
  | 'R3'
  | 'Back'
  | 'Touchpad'

export type GamepadButtonAction =
  | 'btn-y'
  | 'btn-x'
  | 'btn-lb'
  | 'btn-rb'
  | 'btn-lt'
  | 'btn-rt'
  | 'btn-l3'
  | 'btn-r3'
  | 'btn-back'
  | 'btn-touchpad'

export type GamepadAction =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'select'
  | 'back'
  | 'media-previous'
  | 'media-toggle'
  | 'media-next'
  | GamepadButtonAction

export interface GamepadAnalogEvent {
  type: 'analog-x'
  value: number
}

export interface GamepadStatus {
  connected: boolean
  guideAvailable: boolean
  deviceName?: string | null
  family?: ControllerFamily
  backend?: GamepadBackend | null
  rumbleSupported?: boolean
  connectedCount?: number
}

export interface GamepadCaptureResult {
  buttons: GamepadTriggerButton[] | null
  timedOut: boolean
}

const ACTION_TO_BUTTON: Partial<Record<GamepadAction, GamepadButtonId>> = {
  'btn-y': 'Y',
  'btn-x': 'X',
  'btn-lb': 'LB',
  'btn-rb': 'RB',
  'btn-lt': 'LT',
  'btn-rt': 'RT',
  'btn-l3': 'L3',
  'btn-r3': 'R3',
  'btn-back': 'Back',
  'btn-touchpad': 'Touchpad',
}

const BIND_ID_TO_CANONICAL: Record<GamepadButtonId, CanonicalButtonBase> = {
  Y: 'North',
  X: 'West',
  LB: 'Lb',
  RB: 'Rb',
  LT: 'Lt',
  RT: 'Rt',
  L3: 'L3',
  R3: 'R3',
  Back: 'Back',
  Touchpad: 'Touchpad',
}

export function gamepadActionToButtonId(action: GamepadAction): GamepadButtonId | null {
  return ACTION_TO_BUTTON[action] ?? null
}

export function formatTriggerButtonLabel(
  button: GamepadTriggerButton,
  family: ControllerFamily = 'generic',
  language: Language = 'es',
  compact = false,
): string {
  if (button.startsWith('Extra')) {
    const num = button.slice(5)
    return language === 'en' ? `Button ${num}` : `Botón ${num}`
  }

  switch (button) {
    case 'Guide':
      if (family === 'playstation') return 'PS'
      if (family === 'xbox') return 'Xbox'
      if (family === 'nintendo') return 'Home'
      return compact ? 'Guide' : 'PS / Xbox / Home'
    case 'Lb':
      if (family === 'playstation') return 'L1'
      if (family === 'nintendo') return 'L'
      if (family === 'xbox') return 'LB'
      return compact ? 'LB/L1' : 'LB / L1'
    case 'Rb':
      if (family === 'playstation') return 'R1'
      if (family === 'nintendo') return 'R'
      if (family === 'xbox') return 'RB'
      return compact ? 'RB/R1' : 'RB / R1'
    case 'Lt':
      if (family === 'playstation') return 'L2'
      if (family === 'nintendo') return 'ZL'
      if (family === 'xbox') return 'LT'
      return compact ? 'LT/L2' : 'LT / L2'
    case 'Rt':
      if (family === 'playstation') return 'R2'
      if (family === 'nintendo') return 'ZR'
      if (family === 'xbox') return 'RT'
      return compact ? 'RT/R2' : 'RT / R2'
    case 'Back':
      if (family === 'playstation') return 'Share'
      if (family === 'nintendo') return '-'
      if (family === 'xbox') return 'View'
      return compact ? 'View/Share' : 'View / Share'
    case 'Start':
      if (family === 'playstation') return 'Options'
      if (family === 'nintendo') return '+'
      if (family === 'xbox') return 'Menu'
      return compact ? 'Menu/Opt' : 'Menu / Options'
    case 'L3':
      return 'L3'
    case 'R3':
      return 'R3'
    case 'Touchpad':
      return 'Touchpad'
    case 'Mute':
      return 'Mute'
    case 'Capture':
      return 'Capture'
    case 'North':
      if (family === 'playstation') return '△'
      if (family === 'nintendo') return 'X'
      return 'Y'
    case 'West':
      if (family === 'playstation') return '□'
      if (family === 'nintendo') return 'Y'
      return 'X'
    case 'South':
      if (family === 'playstation') return '✕'
      if (family === 'nintendo') return 'B'
      return 'A'
    case 'East':
      if (family === 'playstation') return '○'
      if (family === 'nintendo') return 'A'
      return 'B'
    case 'DpadUp':
      return 'D-Pad ↑'
    case 'DpadDown':
      return 'D-Pad ↓'
    case 'DpadLeft':
      return 'D-Pad ←'
    case 'DpadRight':
      return 'D-Pad →'
    default:
      return button
  }
}

export function formatTriggerCombo(
  buttons: GamepadTriggerButton[],
  family: ControllerFamily = 'generic',
  language: Language = 'es',
): string {
  if (buttons.length === 0) {
    return language === 'en' ? 'Disabled' : 'Desactivado'
  }
  const compact = buttons.length > 1
  return buttons
    .map((btn) => formatTriggerButtonLabel(btn, family, language, compact))
    .join(' + ')
}

export function formatBindButtonLabel(
  buttonId: GamepadButtonId,
  family: ControllerFamily = 'xbox',
  language: Language = 'es',
): string {
  const canonical = BIND_ID_TO_CANONICAL[buttonId]
  return formatTriggerButtonLabel(canonical, family, language, true)
}

/** Evento de Tauri con la navegación del mando, emitido por el hilo de Rust. */
export const GAMEPAD_EVENT = 'quickbar://gamepad'

/** Evento de Tauri emitido cuando cambia el mando conectado o activo. */
export const GAMEPAD_STATUS_EVENT = 'quickbar://gamepad-status'

/** Evento de Tauri emitido durante el modo grabación con los botones pulsados. */
export const GAMEPAD_CAPTURE_PREVIEW_EVENT = 'quickbar://gamepad-capture-preview'

/** Evento de Tauri emitido al concluir o expirar la grabación en el mando. */
export const GAMEPAD_CAPTURE_RESULT_EVENT = 'quickbar://gamepad-capture-result'

/** Evento DOM al que se reenvía para `useFocusNavigation`. */
export const GAMEPAD_DOM_EVENT = 'quickbar:gamepad'
