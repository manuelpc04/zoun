import { describe, expect, it } from 'vitest'
import {
  adaptColorForTheme,
  adaptDockSurfaceForTheme,
  extractDominantColorFromPixels,
  extractDominantColorsFromPixels,
  getAccentHex,
  getDynamicDockSurface,
  relativeLuminance,
  resolveAccentPalette,
} from './accentColor'

function hexToRgb(hex: string) {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  }
}

function rgbDistance(aHex: string, bHex: string): number {
  const a = hexToRgb(aHex)
  const b = hexToRgb(bHex)
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b)
}

describe('accentColor', () => {
  it('resuelve colores fijos para tema oscuro y claro', () => {
    expect(getAccentHex('violet', 'dark')).toBe('#8b5cf6')
    expect(getAccentHex('cyan', 'light')).toBe('#0284c7')
  })

  it('en modo dinámico vuelve a violeta si no hay pista activa', () => {
    const palette = resolveAccentPalette('dynamic')
    expect(palette.id).toBe('violet')
  })

  it('en modo dinámico devuelve un color estable para la misma pista', () => {
    const track = {
      title: 'Midnight City',
      artist: 'M83',
      album: 'Hurry Up',
      progress: 12,
      duration: 240,
      isPlaying: true,
    }
    const first = resolveAccentPalette('dynamic', track)
    const second = resolveAccentPalette('dynamic', track)
    expect(first.hex).toBe(second.hex)
    expect(first.hex).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('extrae el color dominante de píxeles ignorando grises y transparentes', () => {
    const pixels = new Uint8ClampedArray([
      10, 10, 10, 255, // casi negro (ignorado)
      200, 200, 200, 255, // gris (ignorado)
      255, 0, 0, 0, // transparente (ignorado)
      24, 180, 96, 255, // verde esmeralda dominante
      28, 190, 102, 255,
    ])
    const rgb = extractDominantColorFromPixels(pixels)
    expect(rgb).not.toBeNull()
    expect(rgb!.g).toBeGreaterThan(rgb!.r)
    expect(rgb!.g).toBeGreaterThan(rgb!.b)

    const darkHex = adaptColorForTheme(rgb!, 'dark')
    const lightHex = adaptColorForTheme(rgb!, 'light')
    expect(darkHex).toMatch(/^#[0-9a-f]{6}$/i)
    expect(lightHex).toMatch(/^#[0-9a-f]{6}$/i)
    expect(darkHex).not.toBe(lightHex)
    expect(getAccentHex('dynamic', 'dark', undefined, rgb)).toBe(darkHex)
  })

  it('extrae 1.º y 2.º color dominante separados en tono para acento y tarjeta Now Playing', () => {
    const pixels = new Uint8ClampedArray([
      // 3 píxeles azul cian (primario)
      30, 150, 235, 255,
      32, 154, 240, 255,
      28, 148, 230, 255,
      // 2 píxeles rojo coral (secundario, separado > 45°)
      225, 60, 80, 255,
      220, 56, 76, 255,
    ])
    const colors = extractDominantColorsFromPixels(pixels)
    expect(colors.primary).not.toBeNull()
    expect(colors.secondary).not.toBeNull()
    expect(colors.primary!.b).toBeGreaterThan(colors.primary!.r)
    expect(colors.secondary!.r).toBeGreaterThan(colors.secondary!.b)
  })

  it('deriva un color secundario armónico cuando la carátula es monocromática', () => {
    const monoPixels = new Uint8ClampedArray([
      140, 60, 230, 255,
      145, 65, 235, 255,
      138, 58, 228, 255,
    ])
    const colors = extractDominantColorsFromPixels(monoPixels)
    expect(colors.primary).not.toBeNull()
    expect(colors.secondary).not.toBeNull()
  })

  it('devuelve null en primario y secundario si la carátula solo contiene tonos grises o neutros', () => {
    const grayPixels = new Uint8ClampedArray([
      120, 120, 120, 255,
      240, 240, 240, 255,
      15, 15, 15, 255,
    ])
    expect(extractDominantColorFromPixels(grayPixels)).toBeNull()
    expect(extractDominantColorsFromPixels(grayPixels)).toEqual({ primary: null, secondary: null })
  })

  it('adapta el fondo sólido dinámico del panel con control WCAG y solo en modo dinámico', () => {
    const vibrantYellow = { r: 250, g: 225, b: 30 }
    const darkSurface = adaptDockSurfaceForTheme(vibrantYellow, 'dark')
    const lightSurface = adaptDockSurfaceForTheme(vibrantYellow, 'light')

    expect(darkSurface.color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(darkSurface.border).toMatch(/^#[0-9a-f]{6}$/i)
    expect(relativeLuminance(hexToRgb(darkSurface.color))).toBeLessThanOrEqual(0.13)

    const lightLum = relativeLuminance(hexToRgb(lightSurface.color))
    expect(lightLum).toBeGreaterThanOrEqual(0.33)
    expect(lightLum).toBeLessThanOrEqual(0.67)

    // Modo dinámico con 2.º color -> activo
    expect(getDynamicDockSurface('dynamic', 'dark', vibrantYellow)).toEqual(darkSurface)
    // Colores sólidos -> null (mantiene el panel azul/claro clásico)
    expect(getDynamicDockSurface('violet', 'dark', vibrantYellow)).toBeNull()
    expect(getDynamicDockSurface('cyan', 'light', vibrantYellow)).toBeNull()
    // Modo dinámico sin 2.º color -> null
    expect(getDynamicDockSurface('dynamic', 'dark', null)).toBeNull()
  })

  it('diferencia claramente carátulas con colores parecidos en modo oscuro y claro', () => {
    const mutedNavy = { r: 42, g: 64, b: 96 }
    const vividSky = { r: 56, g: 185, b: 250 }
    const deepWine = { r: 120, g: 24, b: 44 }
    const brightCoral = { r: 255, g: 112, b: 128 }

    // Fondos claramente distintos entre variantes del mismo grupo cromático
    const navyDock = adaptDockSurfaceForTheme(mutedNavy, 'dark')
    const skyDock = adaptDockSurfaceForTheme(vividSky, 'dark')
    expect(rgbDistance(navyDock.color, skyDock.color)).toBeGreaterThan(24)

    const wineDock = adaptDockSurfaceForTheme(deepWine, 'dark')
    const coralDock = adaptDockSurfaceForTheme(brightCoral, 'dark')
    expect(rgbDistance(wineDock.color, coralDock.color)).toBeGreaterThan(22)

    // En modo claro los colores también se aprecian claramente y se diferencian entre sí
    const navyLight = adaptDockSurfaceForTheme(mutedNavy, 'light')
    const coralLight = adaptDockSurfaceForTheme(brightCoral, 'light')
    expect(rgbDistance(navyLight.color, coralLight.color)).toBeGreaterThan(60)
    expect(rgbDistance(coralLight.color, '#ffffff')).toBeGreaterThan(70)

    // Acentos también preservan su personalidad (suave vs vibrante)
    const navyAccent = adaptColorForTheme(mutedNavy, 'dark')
    const skyAccent = adaptColorForTheme(vividSky, 'dark')
    expect(rgbDistance(navyAccent, skyAccent)).toBeGreaterThan(45)

    // Carátula con área dominante sobria y acento vivo separa ambos roles
    const coverPixels = new Uint8ClampedArray([
      // 6 píxeles azul marino profundo (fondo dominante por área)
      24, 42, 78, 255,
      26, 44, 80, 255,
      22, 40, 76, 255,
      25, 43, 79, 255,
      24, 42, 78, 255,
      25, 43, 79, 255,
      // 2 píxeles ámbar vivo (acento protagonista)
      240, 165, 32, 255,
      238, 162, 30, 255,
    ])
    const extracted = extractDominantColorsFromPixels(coverPixels)
    expect(extracted.primary).not.toBeNull()
    expect(extracted.secondary).not.toBeNull()
    expect(extracted.primary!.r).toBeGreaterThan(extracted.primary!.b)
    expect(extracted.secondary!.b).toBeGreaterThan(extracted.secondary!.r)
  })
})
