import { describe, expect, it } from 'vitest'
import { DEFAULT_LAYOUT, rowRanges } from './layout'

describe('DEFAULT_LAYOUT', () => {
  it('ordena los widgets y reparte diez filas sin solaparse', () => {
    expect(DEFAULT_LAYOUT.map((widget) => widget.id)).toEqual([
      'header',
      'now-playing',
      'discord',
      'audio',
    ])
    expect(DEFAULT_LAYOUT.reduce((total, widget) => total + widget.rowSpan, 0)).toBe(10)
    expect(rowRanges(DEFAULT_LAYOUT)).toEqual([
      [0, 1],
      [1, 3],
      [3, 7],
      [7, 10],
    ])
  })
})
