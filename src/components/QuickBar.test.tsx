import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { mockAudioApps, mockMembers, mockTrack } from '../lib/mockData'
import { DEFAULT_SETTINGS } from '../lib/settings'
import { QuickBar } from './QuickBar'

function setup() {
  const onRequestClose = vi.fn()
  const onOpenSettings = vi.fn()

  render(
    <QuickBar
      phase="open"
      track={mockTrack}
      members={mockMembers}
      audio={mockAudioApps}
      settings={DEFAULT_SETTINGS}
      masterVolume={68}
      selfMuted={false}
      selfDeafened={false}
      onRequestClose={onRequestClose}
      onOpenSettings={onOpenSettings}
      onTogglePlay={vi.fn()}
      onNext={vi.fn()}
      onPrevious={vi.fn()}
      onTrackVolumeChange={vi.fn()}
      onToggleMute={vi.fn()}
      onToggleDeafen={vi.fn()}
      onMemberVolumeChange={vi.fn()}
      onMasterVolumeChange={vi.fn()}
      onAppVolumeChange={vi.fn()}
      onToggleAppMute={vi.fn()}
    />,
  )

  return { onRequestClose, onOpenSettings }
}

describe('QuickBar', () => {
  it('renderiza las tres tarjetas', () => {
    setup()

    expect(screen.getByRole('heading', { name: 'Now Playing' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Chat' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Audio' })).toBeInTheDocument()
  })

  it('responde a LB, Y y RB del mando para controlar la música', () => {
    const onPrevious = vi.fn()
    const onTogglePlay = vi.fn()
    const onNext = vi.fn()
    render(
      <QuickBar
        phase="open"
        track={mockTrack}
        members={mockMembers}
        audio={mockAudioApps}
        settings={DEFAULT_SETTINGS}
        masterVolume={68}
        selfMuted={false}
        selfDeafened={false}
        onRequestClose={vi.fn()}
        onOpenSettings={vi.fn()}
        onTogglePlay={onTogglePlay}
        onNext={onNext}
        onPrevious={onPrevious}
        onTrackVolumeChange={vi.fn()}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onMemberVolumeChange={vi.fn()}
        onMasterVolumeChange={vi.fn()}
        onAppVolumeChange={vi.fn()}
        onToggleAppMute={vi.fn()}
      />,
    )

    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'media-previous' }))
    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'media-toggle' }))
    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'media-next' }))

    expect(onPrevious).toHaveBeenCalledOnce()
    expect(onTogglePlay).toHaveBeenCalledOnce()
    expect(onNext).toHaveBeenCalledOnce()
  })

  it('deja transparente el fondo alrededor de los widgets', () => {
    setup()

    expect(screen.queryByTestId('quickbar-background-blur')).not.toBeInTheDocument()
  })

  it('enfoca por defecto el botón Pausar/Reproducir de Now Playing al abrirse', () => {
    setup()

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Pausar' }))
  })

  it('abre ajustes y solicita el cierre', async () => {
    const user = userEvent.setup()
    const { onRequestClose, onOpenSettings } = setup()

    await user.click(screen.getByRole('button', { name: 'Ajustes' }))
    await user.click(screen.getByRole('button', { name: 'Cerrar menú' }))

    expect(onOpenSettings).toHaveBeenCalledOnce()
    expect(onRequestClose).toHaveBeenCalledOnce()
  })

  it('navega al siguiente control con ArrowDown y escapa', async () => {
    const user = userEvent.setup()
    const { onRequestClose } = setup()
    const settingsButton = screen.getByRole('button', { name: 'Ajustes' })
    const closeButton = screen.getByRole('button', { name: 'Cerrar menú' })

    settingsButton.focus()
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(closeButton)

    await user.keyboard('{Escape}')
    expect(onRequestClose).toHaveBeenCalledOnce()
  })

  it('navega con el evento gamepad y activa el control enfocado', () => {
    const { onOpenSettings } = setup()
    const settingsButton = screen.getByRole('button', { name: 'Ajustes' })
    const closeButton = screen.getByRole('button', { name: 'Cerrar menú' })

    settingsButton.focus()
    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'down' }))
    expect(document.activeElement).toBe(closeButton)

    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'up' }))
    expect(document.activeElement).toBe(settingsButton)
    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'select' }))
    expect(onOpenSettings).toHaveBeenCalledOnce()
  })

  it('ajusta un slider con izquierda y derecha', () => {
    setup()
    const volume = screen.getByRole('slider', { name: 'Volumen' }) as HTMLInputElement
    volume.focus()

    fireEvent.change(volume, { target: { value: '50' } })
    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'right' }))
    expect(volume.value).toBe('51')

    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'left' }))
    expect(volume.value).toBe('50')
  })

  it('usa back como Escape', () => {
    const { onRequestClose } = setup()
    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'back' }))
    expect(onRequestClose).toHaveBeenCalledOnce()
  })
})
