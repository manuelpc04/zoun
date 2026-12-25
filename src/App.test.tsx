import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  it('muestra el nombre Zoun y el reloj en cabecera', () => {
    render(<App />)
    expect(screen.getByText('Zoun')).toBeInTheDocument()
    expect(screen.getByLabelText('Hora actual')).toHaveTextContent(/^\d{2}:\d{2}$/)
  })

  it('permite personalizar acento, estilo de iconos y tipografía desde ajustes', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Acento Cian' }))
    fireEvent.click(screen.getByRole('button', { name: 'Consola' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tipografía Exo 2' }))

    expect(document.documentElement).toHaveAttribute('data-font', 'exo2')
    expect(document.documentElement).toHaveAttribute('data-dynamic-dock', 'false')
    expect(document.documentElement.style.getPropertyValue('--zoun-dock-color')).toBe('')
    expect(document.documentElement.style.getPropertyValue('--zoun-accent')).toBe('#0284c7')
    expect(JSON.parse(localStorage.getItem('quickbar.settings.v1') ?? '{}')).toMatchObject({
      accent: 'cyan',
      iconStyle: 'console',
      font: 'exo2',
    })
  })

  it('abre ajustes y permite cambiar el tema', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }))
    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Claro' }))

    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(JSON.parse(localStorage.getItem('quickbar.settings.v1') ?? '{}')).toMatchObject({
      theme: 'light',
    })
  })

  it('entra en modo edición y permite salir restaurando los widgets', () => {
    render(<App />)

    // Entrar en modo edición pulsando el botón de lápiz en cabecera
    fireEvent.click(screen.getByRole('button', { name: 'Editar cuadrícula' }))
    expect(screen.getByRole('heading', { name: 'Editar cuadrícula' })).toBeInTheDocument()

    // Ocultar Chat desde el editor
    fireEvent.click(screen.getByRole('button', { name: /ocultar chat/i }))

    // Salir del modo edición con el botón Listo
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar edición' }))
    expect(screen.queryByRole('heading', { name: 'Editar cuadrícula' })).not.toBeInTheDocument()

    // Chat debe estar oculto en la vista normal
    expect(screen.queryByRole('heading', { name: 'Chat' })).not.toBeInTheDocument()
    // Los demás widgets siguen visibles
    expect(screen.getByRole('heading', { name: 'Now Playing' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Audio' })).toBeInTheDocument()
  })

  it('conserva los cambios de volumen y mute simulados', () => {
    render(<App />)

    const masterVolume = screen.getByRole('slider', { name: 'Volumen maestro' })
    fireEvent.change(masterVolume, { target: { value: '42' } })
    expect(masterVolume).toHaveValue('42')

    const muteSpotify = screen.getByRole('button', { name: 'Silenciar Spotify' })
    fireEvent.click(muteSpotify)
    expect(muteSpotify).toHaveAttribute('aria-pressed', 'true')
  })

  it('permite cambiar entre perfiles guardados desde ajustes', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }))
    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeInTheDocument()

    const select = screen.getByLabelText('Seleccionar perfil activo')
    expect(select).toHaveValue('default')

    fireEvent.change(select, { target: { value: 'gaming' } })
    expect(select).toHaveValue('gaming')

    // El perfil gaming tiene tema dark
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')

    const persisted = JSON.parse(localStorage.getItem('quickbar.profiles.v1') ?? '{}')
    expect(persisted.activeProfileId).toBe('gaming')
  })

  it('permite cambiar el idioma a inglés y lo mantiene en widgets y al cambiar de perfil', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }))
    fireEvent.click(screen.getByRole('button', { name: 'English' }))

    expect(document.documentElement).toHaveAttribute('lang', 'en')
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()

    // Cambiar de perfil mantiene el idioma inglés
    const select = screen.getByLabelText('Select active profile')
    fireEvent.change(select, { target: { value: 'gaming' } })
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()

    // Volver al panel principal y verificar widgets traducidos
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Master volume' })).toBeInTheDocument()
  })
})
