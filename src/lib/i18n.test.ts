import { describe, expect, it } from 'vitest'
import { TRANSLATIONS } from './i18n'

describe('i18n', () => {
  it('mantiene las mismas secciones y claves en español e inglés', () => {
    const esSections = Object.keys(TRANSLATIONS.es).sort()
    const enSections = Object.keys(TRANSLATIONS.en).sort()
    expect(enSections).toEqual(esSections)

    for (const section of esSections as Array<keyof typeof TRANSLATIONS.es>) {
      const esKeys = Object.keys(TRANSLATIONS.es[section]).sort()
      const enKeys = Object.keys(TRANSLATIONS.en[section]).sort()
      expect(enKeys).toEqual(esKeys)
    }
  })

  it('traduce etiquetas clave e interpolaciones en ambos idiomas', () => {
    expect(TRANSLATIONS.es.settings.title).toBe('Ajustes')
    expect(TRANSLATIONS.en.settings.title).toBe('Settings')
    expect(TRANSLATIONS.es.discord.privateCall).toBe('Llamada privada')
    expect(TRANSLATIONS.en.discord.privateCall).toBe('Private call')
    expect(TRANSLATIONS.en.audio.muteApp('Spotify')).toBe('Mute Spotify')
    expect(TRANSLATIONS.es.audio.muteApp('Spotify')).toBe('Silenciar Spotify')
  })
})
