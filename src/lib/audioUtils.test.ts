import { describe, expect, it } from 'vitest'
import { formatAppName } from './audioUtils'

describe('formatAppName', () => {
  it('limpia extensiones .exe y formatea nombres conocidos', () => {
    expect(formatAppName('firefox.exe')).toBe('Firefox')
    expect(formatAppName('msedge.exe')).toBe('Edge')
    expect(formatAppName('spotify.exe')).toBe('Spotify')
    expect(formatAppName('Discord.exe')).toBe('Discord')
    expect(formatAppName('System Sounds')).toBe('Sistema')
  })

  it('pone mayuscula inicial a procesos no especificos', () => {
    expect(formatAppName('eldenring.exe')).toBe('Eldenring')
    expect(formatAppName('obs64.exe')).toBe('Obs64')
  })
})
