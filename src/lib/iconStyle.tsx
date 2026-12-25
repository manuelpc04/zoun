import { createContext, useContext, type ReactNode } from 'react'
import { DEFAULT_ICON_STYLE } from './settings'
import type { IconStyle } from './types'

const IconStyleContext = createContext<IconStyle>(DEFAULT_ICON_STYLE)

export function IconStyleProvider({
  style,
  children,
}: {
  style: IconStyle
  children: ReactNode
}) {
  return <IconStyleContext.Provider value={style}>{children}</IconStyleContext.Provider>
}

export function useIconStyle(): IconStyle {
  return useContext(IconStyleContext)
}

export interface ResolvedIconAttrs {
  strokeWidth: number
  fill: string
}

/**
 * Devuelve atributos consistentes para iconos Lucide según el estilo elegido:
 * - 'tactile': trazo grueso redondeado (2.35px), estilo Steam Deck.
 * - 'console': trazo medio (1.9px) + relleno sólido en controles multimedia.
 * - 'thin': trazo fino minimalista (1.45px).
 */
export function getIconAttrs(
  style: IconStyle,
  variant: 'default' | 'media' = 'default',
): ResolvedIconAttrs {
  if (style === 'thin') {
    return { strokeWidth: 1.45, fill: 'none' }
  }
  if (style === 'console') {
    return {
      strokeWidth: 1.9,
      fill: variant === 'media' ? 'currentColor' : 'none',
    }
  }
  return { strokeWidth: 2.35, fill: 'none' }
}
