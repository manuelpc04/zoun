import { describe, expect, it } from 'vitest'
import { reduceVisibility } from './visibility'

describe('reduceVisibility', () => {
  it('entra, se abre, se cierra y vuelve a cerrado', () => {
    expect(reduceVisibility('closed', 'show')).toBe('entering')
    expect(reduceVisibility('entering', 'shown')).toBe('open')
    expect(reduceVisibility('open', 'request-hide')).toBe('leaving')
    expect(reduceVisibility('leaving', 'hidden')).toBe('closed')
  })

  it('mantiene el estado ante eventos inválidos', () => {
    expect(reduceVisibility('closed', 'hidden')).toBe('closed')
    expect(reduceVisibility('open', 'shown')).toBe('open')
  })
})
