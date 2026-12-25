import { useEffect } from 'react'
import {
  GAMEPAD_DOM_EVENT,
  GAMEPAD_EVENT,
  type GamepadAction,
  type GamepadAnalogEvent,
} from '../lib/gamepad'
import { listenIfTauri } from '../lib/tauri'

/**
 * Reenvía la navegación del mando (leída en Rust vía XInput, sin depender del
 * foco de la ventana) como evento DOM para `useFocusNavigation`.
 */
export function useGamepadNavigation(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return

    let disposed = false
    let unlisten: (() => void) | undefined

    void listenIfTauri<GamepadAction | GamepadAnalogEvent>(GAMEPAD_EVENT, (payload) => {
      window.dispatchEvent(new CustomEvent(GAMEPAD_DOM_EVENT, { detail: payload }))
    }).then((fn) => {
      if (disposed) fn?.()
      else unlisten = fn
    })

    return () => {
      disposed = true
      unlisten?.()
    }
  }, [enabled])
}
