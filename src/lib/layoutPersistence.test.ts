import { describe, expect, it } from 'vitest'
import { DEFAULT_LAYOUT } from './layout'
import {
  applyPersistedLayout,
  loadLayout,
  moveWidget,
  ROW_SPAN_RANGES,
  saveLayout,
  setRowSpan,
  toggleWidget,
} from './layoutPersistence'
import type { EditableWidgetLayout, PersistedLayout } from './types'

describe('layoutPersistence', () => {
  const getInitialLayout = (): EditableWidgetLayout[] =>
    DEFAULT_LAYOUT.map((w) => ({ ...w, visible: true }))

  describe('loadLayout & saveLayout', () => {
    it('devuelve DEFAULT_LAYOUT con visible: true si no hay nada guardado', () => {
      const storage = { getItem: () => null }
      const layout = loadLayout(storage)
      expect(layout).toHaveLength(DEFAULT_LAYOUT.length)
      expect(layout.every((w) => w.visible)).toBe(true)
      expect(layout.map((w) => w.id)).toEqual(DEFAULT_LAYOUT.map((w) => w.id))
    })

    it('devuelve el default si el JSON en storage es inválido', () => {
      const storage = { getItem: () => 'json-roto{' }
      const layout = loadLayout(storage)
      expect(layout).toEqual(getInitialLayout())
    })

    it('guarda y recupera la disposición correctamente (round-trip)', () => {
      const data = new Map<string, string>()
      const storage = {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => {
          data.set(k, v)
        },
      }

      const initial = getInitialLayout()
      // Cambiamos orden de now-playing y discord, ocultamos audio, cambiamos rowSpan de now-playing
      let modified = moveWidget(initial, 'discord', 'up')
      modified = toggleWidget(modified, 'audio')
      modified = setRowSpan(modified, 'now-playing', 3)

      saveLayout(storage, modified)
      const loaded = loadLayout(storage)

      expect(loaded.map((w) => w.id)).toEqual(modified.map((w) => w.id))
      expect(loaded.find((w) => w.id === 'audio')?.visible).toBe(false)
      expect(loaded.find((w) => w.id === 'discord')?.visible).toBe(true)
      expect(loaded.find((w) => w.id === 'now-playing')?.rowSpan).toBe(3)
    })
  })

  describe('moveWidget', () => {
    it('sube un widget una posición', () => {
      const initial = getInitialLayout() // [header, now-playing, discord, audio]
      const moved = moveWidget(initial, 'audio', 'up')
      expect(moved.map((w) => w.id)).toEqual([
        'header',
        'now-playing',
        'audio',
        'discord',
      ])
    })

    it('baja un widget una posición', () => {
      const initial = getInitialLayout() // [header, now-playing, discord, audio]
      const moved = moveWidget(initial, 'now-playing', 'down')
      expect(moved.map((w) => w.id)).toEqual([
        'header',
        'discord',
        'now-playing',
        'audio',
      ])
    })

    it('no permite mover el header', () => {
      const initial = getInitialLayout()
      expect(moveWidget(initial, 'header', 'down')).toEqual(initial)
      expect(moveWidget(initial, 'header', 'up')).toEqual(initial)
    })

    it('no permite subir el primer widget editable más allá del header', () => {
      const initial = getInitialLayout() // now-playing está en índice 1 (justo después de header)
      expect(moveWidget(initial, 'now-playing', 'up')).toEqual(initial)
    })

    it('no permite bajar el último widget editable', () => {
      const initial = getInitialLayout() // audio está al final
      expect(moveWidget(initial, 'audio', 'down')).toEqual(initial)
    })
  })

  describe('toggleWidget', () => {
    it('alterna la visibilidad de un widget', () => {
      const initial = getInitialLayout()
      const toggled = toggleWidget(initial, 'discord')
      expect(toggled.find((w) => w.id === 'discord')?.visible).toBe(false)
      const restored = toggleWidget(toggled, 'discord')
      expect(restored.find((w) => w.id === 'discord')?.visible).toBe(true)
    })

    it('no permite ocultar el header', () => {
      const initial = getInitialLayout()
      const result = toggleWidget(initial, 'header')
      expect(result.find((w) => w.id === 'header')?.visible).toBe(true)
    })

    it('no permite ocultar el último widget visible', () => {
      let layout = getInitialLayout()
      layout = toggleWidget(layout, 'now-playing')
      layout = toggleWidget(layout, 'discord')
      // Ahora solo queda audio visible (además de header)
      const attempt = toggleWidget(layout, 'audio')
      expect(attempt.find((w) => w.id === 'audio')?.visible).toBe(true)
    })
  })

  describe('setRowSpan', () => {
    it('modifica el rowSpan dentro de los rangos permitidos', () => {
      const initial = getInitialLayout()
      const updated = setRowSpan(initial, 'discord', 5)
      expect(updated.find((w) => w.id === 'discord')?.rowSpan).toBe(5)
    })

    it('clampea al valor mínimo y máximo de ROW_SPAN_RANGES', () => {
      const initial = getInitialLayout()
      const [minAudio, maxAudio] = ROW_SPAN_RANGES['audio']
      const clampedLow = setRowSpan(initial, 'audio', minAudio - 5)
      expect(clampedLow.find((w) => w.id === 'audio')?.rowSpan).toBe(minAudio)

      const clampedHigh = setRowSpan(initial, 'audio', maxAudio + 5)
      expect(clampedHigh.find((w) => w.id === 'audio')?.rowSpan).toBe(maxAudio)
    })

    it('ignora cambios de rowSpan para header', () => {
      const initial = getInitialLayout()
      const attempt = setRowSpan(initial, 'header', 5)
      expect(attempt.find((w) => w.id === 'header')?.rowSpan).toBe(1)
    })
  })

  describe('applyPersistedLayout', () => {
    it('aplica orden, visibilidad oculta y rowSpans a la base', () => {
      const persisted: PersistedLayout = {
        version: 1,
        order: ['header', 'discord', 'now-playing', 'audio'],
        hidden: ['audio'],
        rowSpans: {
          'now-playing': 3,
        },
      }

      const applied = applyPersistedLayout(DEFAULT_LAYOUT, persisted)
      expect(applied.map((w) => w.id)).toEqual([
        'header',
        'discord',
        'now-playing',
        'audio',
      ])
      expect(applied.find((w) => w.id === 'audio')?.visible).toBe(false)
      expect(applied.find((w) => w.id === 'now-playing')?.rowSpan).toBe(3)
      expect(applied.find((w) => w.id === 'discord')?.visible).toBe(true)
    })

    it('descarta widgets eliminados como games al cargar un layout antiguo', () => {
      const legacy = {
        version: 1,
        order: ['header', 'games', 'discord', 'now-playing', 'audio'],
        hidden: ['games'],
        rowSpans: { games: 3 },
      } as unknown as PersistedLayout

      const applied = applyPersistedLayout(DEFAULT_LAYOUT, legacy)
      expect(applied.map((w) => w.id)).toEqual(['header', 'discord', 'now-playing', 'audio'])
    })
  })
})
