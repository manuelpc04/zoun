import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SettingsPanel } from './SettingsPanel'
import type { QuickBarProfile } from '../lib/profiles'

const mockProfiles: QuickBarProfile[] = [
  {
    id: 'default',
    name: 'Por defecto',
    layout: [],
    settings: { version: 1, theme: 'system' },
  },
  {
    id: 'gaming',
    name: 'Juego / Streaming',
    layout: [],
    settings: { version: 1, theme: 'dark' },
  },
]

describe('SettingsPanel', () => {
  it('renderiza correctamente el título y opciones de tema', () => {
    const onChange = vi.fn()
    const onBack = vi.fn()
    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'system' }}
        onChange={onChange}
        onBack={onBack}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Volver' })).toBeInTheDocument()

    const darkBtn = screen.getByRole('button', { name: 'Oscuro' })
    fireEvent.click(darkBtn)
    expect(onChange).toHaveBeenCalledWith({ version: 1, theme: 'dark' })
  })

  it('permite cambiar la tipografía y restablecer la apariencia', () => {
    const onChange = vi.fn()
    render(
      <SettingsPanel
        settings={{
          version: 1,
          theme: 'dark',
          accent: 'cyan',
          iconStyle: 'thin',
          font: 'exo2',
          mediaSourceMode: 'selected',
        }}
        onChange={onChange}
        onBack={vi.fn()}
      />,
    )

    const fontGroup = screen.getByRole('group', { name: 'Tipografía' })
    const fontButtons = fontGroup.querySelectorAll('button')
    expect(fontButtons).toHaveLength(4)
    expect(fontButtons[0]).toHaveAccessibleName('Tipografía Sora')

    fireEvent.click(screen.getByRole('button', { name: 'Tipografía Geist' }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ font: 'geist' }))

    fireEvent.click(screen.getByRole('button', { name: 'Restablecer apariencia' }))
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        theme: 'system',
        accent: 'dynamic',
        iconStyle: 'tactile',
        font: 'sora',
        mediaSourceMode: 'selected',
      }),
    )
  })

  it('permite volver con Escape y guardar perfil nuevo con Enter', () => {
    const onBack = vi.fn()
    const onProfileCreate = vi.fn()
    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'dark' }}
        onChange={vi.fn()}
        onBack={onBack}
        profiles={mockProfiles}
        activeProfileId="default"
        onProfileCreate={onProfileCreate}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Nuevo perfil' }))
    const input = screen.getByPlaceholderText('Nombre del perfil')
    fireEvent.change(input, { target: { value: 'Noche' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onProfileCreate).toHaveBeenCalledWith('Noche')

    fireEvent.keyDown(screen.getByRole('button', { name: 'Volver' }), { key: 'Escape' })
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('muestra la sección de perfiles y permite cambiar el perfil activo', () => {
    const onProfileSelect = vi.fn()
    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'system' }}
        onChange={vi.fn()}
        onBack={vi.fn()}
        profiles={mockProfiles}
        activeProfileId="default"
        onProfileSelect={onProfileSelect}
      />,
    )

    expect(screen.getByText('Perfiles')).toBeInTheDocument()
    const select = screen.getByLabelText('Seleccionar perfil activo')
    expect(select).toBeInTheDocument()

    fireEvent.change(select, { target: { value: 'gaming' } })
    expect(onProfileSelect).toHaveBeenCalledWith('gaming')
  })

  it('permite duplicar el perfil activo', () => {
    const onProfileDuplicate = vi.fn()
    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'system' }}
        onChange={vi.fn()}
        onBack={vi.fn()}
        profiles={mockProfiles}
        activeProfileId="default"
        onProfileDuplicate={onProfileDuplicate}
      />,
    )

    const duplicateBtn = screen.getByRole('button', { name: 'Duplicar perfil' })
    fireEvent.click(duplicateBtn)
    expect(onProfileDuplicate).toHaveBeenCalledWith('default')
  })

  it('permite renombrar el perfil activo', () => {
    const onProfileRename = vi.fn()
    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'system' }}
        onChange={vi.fn()}
        onBack={vi.fn()}
        profiles={mockProfiles}
        activeProfileId="default"
        onProfileRename={onProfileRename}
      />,
    )

    const renameBtn = screen.getByRole('button', { name: 'Renombrar perfil' })
    fireEvent.click(renameBtn)

    const input = screen.getByPlaceholderText('Nuevo nombre')
    expect(input).toHaveValue('Por defecto')

    fireEvent.change(input, { target: { value: 'Estudio' } })
    const saveBtn = screen.getByRole('button', { name: 'Guardar' })
    fireEvent.click(saveBtn)

    expect(onProfileRename).toHaveBeenCalledWith('default', 'Estudio')
  })

  it('permite crear un nuevo perfil', () => {
    const onProfileCreate = vi.fn()
    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'system' }}
        onChange={vi.fn()}
        onBack={vi.fn()}
        profiles={mockProfiles}
        activeProfileId="default"
        onProfileCreate={onProfileCreate}
      />,
    )

    const newBtn = screen.getByRole('button', { name: 'Nuevo perfil' })
    fireEvent.click(newBtn)

    const input = screen.getByPlaceholderText('Nombre del perfil')
    fireEvent.change(input, { target: { value: 'Productividad' } })

    const createBtn = screen.getByRole('button', { name: 'Crear' })
    fireEvent.click(createBtn)

    expect(onProfileCreate).toHaveBeenCalledWith('Productividad')
  })

  it('deshabilita el botón de eliminar si solo hay un perfil', () => {
    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'system' }}
        onChange={vi.fn()}
        onBack={vi.fn()}
        profiles={[mockProfiles[0]]}
        activeProfileId="default"
        onProfileDelete={vi.fn()}
      />,
    )

    const deleteBtn = screen.getByRole('button', { name: 'Eliminar perfil' })
    expect(deleteBtn).toBeDisabled()
  })

  it('permite eliminar si hay más de un perfil', () => {
    const onProfileDelete = vi.fn()
    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'system' }}
        onChange={vi.fn()}
        onBack={vi.fn()}
        profiles={mockProfiles}
        activeProfileId="gaming"
        onProfileDelete={onProfileDelete}
      />,
    )

    const deleteBtn = screen.getByRole('button', { name: 'Eliminar perfil' })
    expect(deleteBtn).not.toBeDisabled()
    fireEvent.click(deleteBtn)
    expect(onProfileDelete).toHaveBeenCalledWith('gaming')
  })

  it('permite alternar el inicio con Windows', () => {
    const onToggleAutostart = vi.fn()
    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'system' }}
        onChange={vi.fn()}
        onBack={vi.fn()}
        autostartEnabled={false}
        onToggleAutostart={onToggleAutostart}
      />,
    )

    const toggle = screen.getByRole('switch', { name: 'Inicio con Windows' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(toggle)
    expect(onToggleAutostart).toHaveBeenCalledWith(true)
  })

  it('muestra un aviso si falla activar el inicio con Windows', () => {
    const errorMsg =
      'El inicio con Windows solo puede activarse desde el ejecutable compilado (release), no en modo desarrollo.'
    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'system' }}
        onChange={vi.fn()}
        onBack={vi.fn()}
        autostartEnabled={false}
        autostartError={errorMsg}
      />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent(errorMsg)
  })

  it('permite cambiar el modo de fuente de Now Playing (Detectable, Seleccionable, Prioridad)', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <SettingsPanel
        settings={{ version: 1, theme: 'dark', mediaSourceMode: 'auto' }}
        onChange={onChange}
        onBack={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Seleccionable' }))
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ mediaSourceMode: 'selected', mediaSelectedApp: 'spotify' }),
    )

    rerender(
      <SettingsPanel
        settings={{
          version: 1,
          theme: 'dark',
          mediaSourceMode: 'priority',
          mediaPriorityList: ['spotify', 'firefox'],
        }}
        onChange={onChange}
        onBack={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /subir prioridad de firefox/i }))
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ mediaPriorityList: ['firefox', 'spotify'] }),
    )
  })

  it('muestra Dinámico primero en acento y permite cambiar el idioma a inglés', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <SettingsPanel
        settings={{ version: 1, theme: 'system', accent: 'dynamic', language: 'es' }}
        onChange={onChange}
        onBack={vi.fn()}
      />,
    )

    const accentGroup = screen.getByRole('group', { name: 'Color de acento' })
    const accentButtons = accentGroup.querySelectorAll('button')
    expect(accentButtons[0]).toHaveTextContent('Dinámico')
    expect(accentButtons[0]).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ language: 'en' }))

    rerender(
      <SettingsPanel
        settings={{ version: 1, theme: 'system', accent: 'dynamic', language: 'en' }}
        onChange={onChange}
        onBack={vi.fn()}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Accent Dynamic' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})
