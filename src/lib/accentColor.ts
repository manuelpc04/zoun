import type { AccentColor, Track } from './types'

export interface AccentPalette {
  id: AccentColor
  label: string
  hex: string
  hexLight: string
  gradient: [string, string]
}

export const ACCENT_PALETTES: Record<Exclude<AccentColor, 'dynamic'>, AccentPalette> = {
  violet: {
    id: 'violet',
    label: 'Violeta',
    hex: '#8b5cf6',
    hexLight: '#7c3aed',
    gradient: ['#a855f7', '#6366f1'],
  },
  cyan: {
    id: 'cyan',
    label: 'Cian',
    hex: '#38bdf8',
    hexLight: '#0284c7',
    gradient: ['#38bdf8', '#2563eb'],
  },
  emerald: {
    id: 'emerald',
    label: 'Esmeralda',
    hex: '#10b981',
    hexLight: '#059669',
    gradient: ['#34d399', '#0d9488'],
  },
  amber: {
    id: 'amber',
    label: 'Ámbar',
    hex: '#f59e0b',
    hexLight: '#d97706',
    gradient: ['#fbbf24', '#ea580c'],
  },
  rose: {
    id: 'rose',
    label: 'Coral',
    hex: '#f43f5e',
    hexLight: '#e11d48',
    gradient: ['#fb7185', '#db2777'],
  },
}

const DYNAMIC_PRESETS: AccentPalette[] = [
  ACCENT_PALETTES.violet,
  ACCENT_PALETTES.cyan,
  ACCENT_PALETTES.emerald,
  ACCENT_PALETTES.amber,
  ACCENT_PALETTES.rose,
  {
    id: 'dynamic',
    label: 'Dinámico',
    hex: '#ec4899',
    hexLight: '#db2777',
    gradient: ['#ec4899', '#f97316'],
  },
]

function hashString(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export interface RgbColor {
  r: number
  g: number
  b: number
}

export interface ThumbnailColors {
  primary: RgbColor | null
  secondary: RgbColor | null
}

export interface DockSurfaceColors {
  color: string
  border: string
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2

  if (max === min) {
    return [0, 0, l]
  }

  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) {
    h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
  } else if (max === gn) {
    h = ((bn - rn) / d + 2) / 6
  } else {
    h = ((rn - gn) / d + 4) / 6
  }
  return [h * 360, s, l]
}

function hslToRgb(hDeg: number, s: number, l: number): RgbColor {
  const h = (((hDeg % 360) + 360) % 360) / 360
  const hue2rgb = (p: number, q: number, t: number): number => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }

  let r: number
  let g: number
  let b: number
  if (s === 0) {
    r = l
    g = l
    b = l
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s
    const p = 2 * l - q
    r = hue2rgb(p, q, h + 1 / 3)
    g = hue2rgb(p, q, h)
    b = hue2rgb(p, q, h - 1 / 3)
  }

  return {
    r: Math.round(Math.min(1, Math.max(0, r)) * 255),
    g: Math.round(Math.min(1, Math.max(0, g)) * 255),
    b: Math.round(Math.min(1, Math.max(0, b)) * 255),
  }
}

function hslToHex(hDeg: number, s: number, l: number): string {
  const { r, g, b } = hslToRgb(hDeg, s, l)
  const toHex = (value: number) => value.toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs((((a - b) % 360) + 360) % 360)
  return Math.min(diff, 360 - diff)
}

function srgbToLinear(channel: number): number {
  const c = channel / 255
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

export function relativeLuminance(rgb: RgbColor): number {
  return (
    0.2126 * srgbToLinear(rgb.r) +
    0.7152 * srgbToLinear(rgb.g) +
    0.0722 * srgbToLinear(rgb.b)
  )
}

/**
 * Ajusta la luminosidad HSL únicamente lo mínimo imprescindible para cumplir
 * los límites de luminancia relativa WCAG [minLum, maxLum], preservando el
 * brillo original de la carátula siempre que ya sea legible.
 */
function tuneLightnessToLuminanceBounds(
  h: number,
  s: number,
  initialL: number,
  minLum: number,
  maxLum: number,
): number {
  const clampedInit = Math.min(0.96, Math.max(0.04, initialL))
  const currentLum = relativeLuminance(hslToRgb(h, s, clampedInit))
  if (currentLum >= minLum && currentLum <= maxLum) {
    return clampedInit
  }

  let lo = currentLum < minLum ? clampedInit : 0.04
  let hi = currentLum < minLum ? 0.96 : clampedInit
  const target = currentLum < minLum ? minLum : maxLum

  for (let i = 0; i < 14; i += 1) {
    const mid = (lo + hi) / 2
    const lum = relativeLuminance(hslToRgb(h, s, mid))
    if (lum < target) {
      lo = mid
    } else {
      hi = mid
    }
  }

  return currentLum < minLum ? hi : lo
}

interface ColorBucket {
  score: number
  rSum: number
  gSum: number
  bSum: number
  weightSum: number
}

function createBuckets(count: number): ColorBucket[] {
  return Array.from({ length: count }, () => ({
    score: 0,
    rSum: 0,
    gSum: 0,
    bSum: 0,
    weightSum: 0,
  }))
}

function addToBucket(bucket: ColorBucket, r: number, g: number, b: number, weight: number): void {
  bucket.score += weight
  bucket.rSum += r * weight
  bucket.gSum += g * weight
  bucket.bSum += b * weight
  bucket.weightSum += weight
}

function bucketToRgb(bucket: ColorBucket): RgbColor {
  return {
    r: Math.round(bucket.rSum / bucket.weightSum),
    g: Math.round(bucket.gSum / bucket.weightSum),
    b: Math.round(bucket.bSum / bucket.weightSum),
  }
}

/**
 * Extrae en una sola pasada con alta resolución tonal (48 cubetas de 7.5°) el
 * color protagonista de acento (`primary`, para botones y detalles) y el color
 * dominante de ambiente/fondo (`secondary`, para el panel dinámico), respetando
 * los matices reales de cada carátula.
 */
export function extractDominantColorsFromPixels(pixels: Uint8ClampedArray): ThumbnailColors {
  const bucketCount = 48
  const accentBuckets = createBuckets(bucketCount)
  const areaBuckets = createBuckets(bucketCount)

  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const a = pixels[i + 3]
    if (a < 128) continue
    const r = pixels[i]
    const g = pixels[i + 1]
    const b = pixels[i + 2]
    const [h, s, l] = rgbToHsl(r, g, b)
    const idx = Math.floor((h % 360) / (360 / bucketCount)) % bucketCount

    // Cubetas de ambiente/fondo: pesan principalmente por área real (incluyendo tonos oscuros y pastel)
    if (s >= 0.08 && l >= 0.05 && l <= 0.92) {
      const midtoneFactor = Math.max(0.25, 1 - Math.abs(l - 0.48) * 0.55)
      const areaWeight = (0.45 + s * 0.85) * midtoneFactor
      addToBucket(areaBuckets[idx], r, g, b, areaWeight)
    }

    // Cubetas de acento: pesan por expresividad cromática sin dejar que 1 píxel neón secuestre todo
    if (s >= 0.14 && l >= 0.1 && l <= 0.91) {
      const lightnessBalance = Math.max(0.22, 1 - Math.abs(l - 0.5) * 1.25)
      const accentWeight = Math.pow(s, 1.45) * lightnessBalance
      addToBucket(accentBuckets[idx], r, g, b, accentWeight)
    }
  }

  let bestAccent = accentBuckets[0]
  for (const bucket of accentBuckets) {
    if (bucket.score > bestAccent.score) {
      bestAccent = bucket
    }
  }

  let bestArea = areaBuckets[0]
  for (const bucket of areaBuckets) {
    if (bucket.score > bestArea.score) {
      bestArea = bucket
    }
  }

  if (bestAccent.weightSum <= 0 && bestArea.weightSum <= 0) {
    return { primary: null, secondary: null }
  }

  const primary = bucketToRgb(bestAccent.weightSum > 0 ? bestAccent : bestArea)
  const [primaryH, primaryS, primaryL] = rgbToHsl(primary.r, primary.g, primary.b)

  // Color 2 (fondo del panel): tono dominante por área separado al menos 28° del acento
  let bestSecondary: ColorBucket | null = null
  const minAreaScore = bestArea.score * 0.06
  for (const bucket of areaBuckets) {
    if (bucket.weightSum <= 0 || bucket.score < minAreaScore) continue
    const candidate = bucketToRgb(bucket)
    const [candidateH] = rgbToHsl(candidate.r, candidate.g, candidate.b)
    if (hueDistance(candidateH, primaryH) < 28) continue
    if (!bestSecondary || bucket.score > bestSecondary.score) {
      bestSecondary = bucket
    }
  }

  if (bestSecondary) {
    return { primary, secondary: bucketToRgb(bestSecondary) }
  }

  // Fallback para carátulas análogas o monocromáticas: si el área dominante tiene
  // distinto brillo/saturación real que el acento, usarla; si no, derivar variante profunda
  if (bestArea.weightSum > 0) {
    const areaRgb = bucketToRgb(bestArea)
    const [, areaS, areaL] = rgbToHsl(areaRgb.r, areaRgb.g, areaRgb.b)
    if (Math.abs(areaL - primaryL) >= 0.12 || Math.abs(areaS - primaryS) >= 0.16) {
      return { primary, secondary: areaRgb }
    }
  }

  const secondary = hslToRgb(
    (primaryH + 14) % 360,
    Math.min(0.75, Math.max(0.18, primaryS * 0.8)),
    Math.min(0.55, Math.max(0.16, primaryL * 0.82)),
  )
  return { primary, secondary }
}

/**
 * Extrae el color dominante más vibrante de un buffer RGBA (ignorando píxeles
 * transparentes, grises, casi negros o casi blancos).
 */
export function extractDominantColorFromPixels(pixels: Uint8ClampedArray): RgbColor | null {
  return extractDominantColorsFromPixels(pixels).primary
}

/**
 * Ajusta el color de acento preservando al máximo su saturación y matiz real,
 * corrigiendo la luminosidad solo lo mínimo para mantener legibilidad WCAG.
 */
export function adaptColorForTheme(rgb: RgbColor, resolvedTheme: 'light' | 'dark'): string {
  const [h, s, l] = rgbToHsl(rgb.r, rgb.g, rgb.b)
  if (resolvedTheme === 'light') {
    const clampedS = Math.min(0.96, Math.max(0.42, s))
    const tunedL = tuneLightnessToLuminanceBounds(h, clampedS, Math.min(0.54, l), 0.06, 0.28)
    return hslToHex(h, clampedS, tunedL)
  }

  const clampedS = Math.min(0.95, Math.max(0.34, s))
  const tunedL = tuneLightnessToLuminanceBounds(h, clampedS, Math.max(0.42, l), 0.21, 0.72)
  return hslToHex(h, clampedS, tunedL)
}

/**
 * Adapta el 2.º color dominante de la carátula como fondo sólido uniforme del
 * panel completo (dock) en modo Dinámico. Mantiene diferencias reales de
 * saturación y brillo entre carátulas, acotado por luminancia WCAG.
 */
export function adaptDockSurfaceForTheme(
  rgb: RgbColor,
  resolvedTheme: 'light' | 'dark',
): DockSurfaceColors {
  const [h, s, l] = rgbToHsl(rgb.r, rgb.g, rgb.b)
  if (resolvedTheme === 'light') {
    const clampedS = Math.min(0.76, Math.max(0.28, s * 0.92))
    const rawL = 0.68 + Math.min(1, Math.max(0, l)) * 0.14
    const colorL = tuneLightnessToLuminanceBounds(h, clampedS, rawL, 0.34, 0.66)
    const borderS = Math.min(0.78, clampedS + 0.06)
    const borderL = tuneLightnessToLuminanceBounds(h, borderS, 0.56, 0.2, 0.45)
    return {
      color: hslToHex(h, clampedS, colorL),
      border: hslToHex(h, borderS, borderL),
    }
  }

  const clampedS = Math.min(0.64, Math.max(0.16, s * 0.85))
  const rawL = 0.1 + Math.min(1, Math.max(0, l)) * 0.14
  const colorL = tuneLightnessToLuminanceBounds(h, clampedS, rawL, 0.012, 0.125)
  const borderS = Math.min(0.7, clampedS + 0.08)
  const borderL = tuneLightnessToLuminanceBounds(h, borderS, 0.44, 0.12, 0.34)
  return {
    color: hslToHex(h, clampedS, colorL),
    border: hslToHex(h, borderS, borderL),
  }
}

const thumbnailColorsCache = new Map<string, ThumbnailColors | null>()
const MAX_CACHE_ENTRIES = 24

/**
 * Extrae el color principal y secundario de la carátula (`data:` URL o imagen
 * accesible) usando un canvas reducido 32×32 con caché en memoria.
 */
export async function extractColorsFromThumbnail(
  thumbnailUrl?: string | null,
): Promise<ThumbnailColors | null> {
  if (!thumbnailUrl || typeof document === 'undefined' || typeof Image === 'undefined') {
    return null
  }
  if (thumbnailColorsCache.has(thumbnailUrl)) {
    return thumbnailColorsCache.get(thumbnailUrl) ?? null
  }

  const extracted = await new Promise<ThumbnailColors | null>((resolve) => {
    const img = new Image()
    if (!thumbnailUrl.startsWith('data:') && !thumbnailUrl.startsWith('blob:')) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => {
      try {
        const size = 32
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0, size, size)
        const data = ctx.getImageData(0, 0, size, size).data
        resolve(extractDominantColorsFromPixels(data))
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = thumbnailUrl
  })

  if (thumbnailColorsCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = thumbnailColorsCache.keys().next().value
    if (oldest !== undefined) thumbnailColorsCache.delete(oldest)
  }
  thumbnailColorsCache.set(thumbnailUrl, extracted)
  return extracted
}

/**
 * Resuelve el color de acento efectivo. En modo 'dynamic', deriva un tono
 * vibrante estable a partir de la pista actual (o vuelve a violeta si no hay pista).
 */
export function resolveAccentPalette(accent: AccentColor, track?: Track): AccentPalette {
  if (accent !== 'dynamic') {
    return ACCENT_PALETTES[accent]
  }

  const seed = `${track?.title ?? ''}|${track?.artist ?? ''}|${track?.album ?? ''}`.trim()
  if (!seed || seed === '||') {
    return ACCENT_PALETTES.violet
  }

  const idx = hashString(seed) % DYNAMIC_PRESETS.length
  return DYNAMIC_PRESETS[idx]
}

export function getAccentHex(
  accent: AccentColor,
  resolvedTheme: 'light' | 'dark',
  track?: Track,
  thumbnailRgb?: RgbColor | null,
): string {
  if (accent === 'dynamic' && thumbnailRgb) {
    return adaptColorForTheme(thumbnailRgb, resolvedTheme)
  }
  const palette = resolveAccentPalette(accent, track)
  return resolvedTheme === 'light' ? palette.hexLight : palette.hex
}

/**
 * Resuelve el fondo dinámico del panel principal a partir del 2.º color
 * dominante. Solo se activa en modo 'dynamic' cuando hay carátula válida;
 * con colores sólidos devuelve null para mantener el panel clásico azul/claro.
 */
export function getDynamicDockSurface(
  accent: AccentColor,
  resolvedTheme: 'light' | 'dark',
  secondaryRgb?: RgbColor | null,
): DockSurfaceColors | null {
  if (accent !== 'dynamic' || !secondaryRgb) {
    return null
  }
  return adaptDockSurfaceForTheme(secondaryRgb, resolvedTheme)
}
