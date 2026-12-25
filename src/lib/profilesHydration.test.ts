import { describe, expect, it } from 'vitest'
import { createDefaultProfiles, hydrateLayout, loadProfiles, saveProfiles } from './profiles'

describe('persistencia de iconos en perfiles', () => {
  it('restaura los iconos tras guardar y recargar (JSON los descarta)', () => {
    let stored = ''
    saveProfiles({ setItem: (_k, v) => (stored = v) }, createDefaultProfiles())

    const loaded = loadProfiles({ getItem: () => stored })
    for (const profile of loaded.profiles) {
      for (const widget of profile.layout) {
        expect(widget.icon, `${profile.id}/${widget.id}`).toBeTruthy()
      }
    }
  })

  it('hydrateLayout conserva orden, visibilidad y alto, y descarta ids desconocidos', () => {
    const result = hydrateLayout([
      { id: 'audio', rowSpan: 4, visible: false },
      { id: 'header', rowSpan: 1, visible: true },
      { id: 'inexistente', rowSpan: 1, visible: true },
    ])
    expect(result[0].id).toBe('header')
    const audio = result.find((w) => w.id === 'audio')
    expect(audio).toMatchObject({ rowSpan: 4, visible: false })
    expect(result.some((w) => (w.id as string) === 'inexistente')).toBe(false)
    expect(result.length).toBeGreaterThanOrEqual(4)
  })

  it('hydrateLayout con datos corruptos devuelve el layout base completo', () => {
    expect(hydrateLayout(null).length).toBeGreaterThanOrEqual(4)
    expect(hydrateLayout('x').every((w) => w.visible)).toBe(true)
  })
})
