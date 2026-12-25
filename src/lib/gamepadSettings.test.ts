import { describe, expect, it } from 'vitest'
import { formatBindButtonLabel, formatTriggerCombo } from './gamepad'
import {
  DEFAULT_GAMEPAD_BINDINGS,
  DEFAULT_GAMEPAD_SETTINGS,
  DEFAULT_TRIGGER_BUTTONS,
  clampHoldMs,
  loadGamepadSettings,
  resolveBoundAction,
  resolveTriggerButtons,
  sanitizeTriggerButtons,
  saveGamepadSettings,
  updateGamepadBinding,
} from './gamepadSettings'

function storageWith(value: string | null) {
  return { getItem: () => value }
}

describe('gamepadSettings', () => {
  it('devuelve los valores por defecto sin datos o con datos corruptos', () => {
    expect(loadGamepadSettings(storageWith(null))).toEqual(DEFAULT_GAMEPAD_SETTINGS)
    expect(loadGamepadSettings(storageWith('{no json'))).toEqual(DEFAULT_GAMEPAD_SETTINGS)
  })

  it('limita el tiempo de pulsación al rango permitido incluyendo 0 ms instantáneo', () => {
    expect(clampHoldMs(-100)).toBe(0)
    expect(clampHoldMs(0)).toBe(0)
    expect(clampHoldMs(250)).toBe(250)
    expect(clampHoldMs(99999)).toBe(3000)
    expect(clampHoldMs(NaN)).toBe(1000)
  })

  it('migra ajustes antiguos añadiendo Guide por defecto y conserva desactivación explícita', () => {
    expect(loadGamepadSettings(storageWith('{"holdMs":2000,"vibration":false}'))).toEqual({
      holdMs: 2000,
      vibration: false,
      triggerButtons: DEFAULT_TRIGGER_BUTTONS,
      bindings: DEFAULT_GAMEPAD_BINDINGS,
    })
    expect(
      loadGamepadSettings(storageWith('{"holdMs":0,"vibration":true,"triggerButtons":[]}')),
    ).toEqual({
      holdMs: 0,
      vibration: true,
      triggerButtons: [],
      bindings: DEFAULT_GAMEPAD_BINDINGS,
    })
    expect(loadGamepadSettings(storageWith('{"holdMs":"x","vibration":1}'))).toEqual(
      DEFAULT_GAMEPAD_SETTINGS,
    )
  })

  it('sanitiza combinaciones, elimina duplicados y admite botones Extra', () => {
    expect(sanitizeTriggerButtons(['Lb', 'Lb', 'Rb', 'Touchpad', 'Start'])).toEqual([
      'Lb',
      'Rb',
      'Touchpad',
    ])
    expect(sanitizeTriggerButtons(['Extra15', 'Invalid', 'Extra99'])).toEqual(['Extra15'])
    expect(resolveTriggerButtons(undefined)).toEqual(['Guide'])
    expect(resolveTriggerButtons([])).toEqual([])
  })

  it('guarda y recupera combinaciones personalizadas', () => {
    let stored = ''
    saveGamepadSettings(
      { setItem: (_k, v) => (stored = v) },
      { holdMs: 500, vibration: true, triggerButtons: ['Lb', 'Rb'] },
    )
    expect(loadGamepadSettings(storageWith(stored))).toEqual({
      holdMs: 500,
      vibration: true,
      triggerButtons: ['Lb', 'Rb'],
      bindings: DEFAULT_GAMEPAD_BINDINGS,
    })
  })

  it('evita duplicados al reasignar un botón y resuelve la acción correctamente', () => {
    const updated = updateGamepadBinding(DEFAULT_GAMEPAD_BINDINGS, 'discordLeave', 'Y')
    expect(updated.discordLeave).toBe('Y')
    expect(updated.mediaToggle).toBeNull()
    expect(resolveBoundAction(updated, 'Y')).toBe('discordLeave')
    expect(resolveBoundAction(updated, 'X')).toBe('discordMute')
  })

  it('formatea etiquetas según la familia del mando (PlayStation, Xbox, Nintendo, Genérico)', () => {
    expect(formatTriggerCombo(['Guide'], 'playstation', 'es')).toBe('PS')
    expect(formatTriggerCombo(['Lb', 'Rb'], 'playstation', 'es')).toBe('L1 + R1')
    expect(formatTriggerCombo(['Guide'], 'xbox', 'es')).toBe('Xbox')
    expect(formatTriggerCombo(['Lb', 'Rb'], 'xbox', 'es')).toBe('LB + RB')
    expect(formatTriggerCombo(['Guide'], 'nintendo', 'es')).toBe('Home')
    expect(formatTriggerCombo(['Extra14'], 'generic', 'es')).toBe('Botón 14')
    expect(formatTriggerCombo(['Extra14'], 'generic', 'en')).toBe('Button 14')
    expect(formatTriggerCombo([], 'generic', 'es')).toBe('Desactivado')
    expect(formatBindButtonLabel('Y', 'playstation', 'es')).toBe('△')
    expect(formatBindButtonLabel('LB', 'playstation', 'es')).toBe('L1')
    expect(formatBindButtonLabel('Y', 'xbox', 'es')).toBe('Y')
  })
})
