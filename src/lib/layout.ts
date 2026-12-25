import { Menu, MessagesSquare, Music2, Volume2 } from 'lucide-react'
import type { WidgetLayout } from './types'

export const DEFAULT_LAYOUT: readonly WidgetLayout[] = [
  { id: 'header', title: 'Zoun', icon: Menu, rowSpan: 1 },
  { id: 'now-playing', title: 'Now Playing', icon: Music2, rowSpan: 2 },
  { id: 'discord', title: 'Chat', icon: MessagesSquare, rowSpan: 4 },
  { id: 'audio', title: 'Audio', icon: Volume2, rowSpan: 3 },
]

export function rowRanges(layout: readonly WidgetLayout[]): Array<[number, number]> {
  let row = 0

  return layout.map((widget) => {
    const range: [number, number] = [row, row + widget.rowSpan]
    row += widget.rowSpan
    return range
  })
}
