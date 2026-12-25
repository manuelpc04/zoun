import { DEFAULT_LAYOUT } from './layout'
import type { EditableWidgetLayout, PersistedLayout, WidgetId, WidgetLayout } from './types'

const STORAGE_KEY = 'quickbar.layout.v1'

export const ROW_SPAN_RANGES: Record<WidgetId, [number, number]> = {
  header: [1, 1],
  'now-playing': [2, 3],
  discord: [3, 6],
  audio: [2, 4],
}

function isPersistedLayout(value: unknown): value is PersistedLayout {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const candidate = value as Record<string, unknown>
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.order) &&
    Array.isArray(candidate.hidden) &&
    typeof candidate.rowSpans === 'object' &&
    candidate.rowSpans !== null
  )
}

export function applyPersistedLayout(
  base: readonly WidgetLayout[],
  persisted: PersistedLayout,
): EditableWidgetLayout[] {
  const baseMap = new Map(base.map((w) => [w.id, w]))
  const hiddenSet = new Set(persisted.hidden)

  const ordered: EditableWidgetLayout[] = []

  // Primero añadimos los que están en el orden guardado
  for (const id of persisted.order) {
    const baseItem = baseMap.get(id)
    if (baseItem) {
      const savedRowSpan = persisted.rowSpans[id]
      const [minSpan, maxSpan] = ROW_SPAN_RANGES[id] ?? [baseItem.rowSpan, baseItem.rowSpan]
      const clampedSpan =
        typeof savedRowSpan === 'number'
          ? Math.max(minSpan, Math.min(maxSpan, savedRowSpan))
          : baseItem.rowSpan

      ordered.push({
        ...baseItem,
        rowSpan: clampedSpan,
        visible: id === 'header' ? true : !hiddenSet.has(id),
      })
      baseMap.delete(id)
    }
  }

  // Por si hay algún widget base que no estaba en el orden guardado (nuevos widgets)
  for (const remaining of baseMap.values()) {
    ordered.push({
      ...remaining,
      visible: true,
    })
  }

  // Aseguramos que 'header' siempre esté en la posición 0
  const headerIdx = ordered.findIndex((w) => w.id === 'header')
  if (headerIdx > 0) {
    const [header] = ordered.splice(headerIdx, 1)
    ordered.unshift(header)
  }

  return ordered
}

export function loadLayout(storage: Pick<Storage, 'getItem'>): EditableWidgetLayout[] {
  const raw = storage.getItem(STORAGE_KEY)
  const defaultLayout: EditableWidgetLayout[] = DEFAULT_LAYOUT.map((w) => ({
    ...w,
    visible: true,
  }))

  if (raw === null) {
    return defaultLayout
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isPersistedLayout(parsed)) {
      return defaultLayout
    }
    return applyPersistedLayout(DEFAULT_LAYOUT, parsed)
  } catch {
    return defaultLayout
  }
}

export function saveLayout(
  storage: Pick<Storage, 'setItem'>,
  layout: EditableWidgetLayout[],
): void {
  const persisted: PersistedLayout = {
    version: 1,
    order: layout.map((w) => w.id),
    hidden: layout.filter((w) => !w.visible && w.id !== 'header').map((w) => w.id),
    rowSpans: Object.fromEntries(layout.map((w) => [w.id, w.rowSpan])),
  }

  storage.setItem(STORAGE_KEY, JSON.stringify(persisted))
}

export function moveWidget(
  layout: EditableWidgetLayout[],
  id: WidgetId,
  dir: 'up' | 'down',
): EditableWidgetLayout[] {
  if (id === 'header') {
    return layout
  }

  const idx = layout.findIndex((w) => w.id === id)
  if (idx === -1) {
    return layout
  }

  // Si intenta subir y ya está justo debajo de header (índice 1), no se puede
  if (dir === 'up' && idx <= 1) {
    return layout
  }

  // Si intenta bajar y ya está al final, no se puede
  if (dir === 'down' && idx >= layout.length - 1) {
    return layout
  }

  const targetIdx = dir === 'up' ? idx - 1 : idx + 1
  const copy = [...layout]
  const temp = copy[idx]
  copy[idx] = copy[targetIdx]
  copy[targetIdx] = temp

  return copy
}

export function toggleWidget(
  layout: EditableWidgetLayout[],
  id: WidgetId,
): EditableWidgetLayout[] {
  if (id === 'header') {
    return layout
  }

  const current = layout.find((w) => w.id === id)
  if (!current) {
    return layout
  }

  // Si se quiere ocultar, verificar que no sea el último widget visible (excluyendo header)
  if (current.visible) {
    const visibleNonHeaders = layout.filter((w) => w.id !== 'header' && w.visible)
    if (visibleNonHeaders.length <= 1) {
      return layout
    }
  }

  return layout.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w))
}

export function setRowSpan(
  layout: EditableWidgetLayout[],
  id: WidgetId,
  rowSpan: number,
): EditableWidgetLayout[] {
  if (id === 'header') {
    return layout
  }

  const [minSpan, maxSpan] = ROW_SPAN_RANGES[id] ?? [1, 12]
  const clamped = Math.max(minSpan, Math.min(maxSpan, rowSpan))

  return layout.map((w) => (w.id === id ? { ...w, rowSpan: clamped } : w))
}
