import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { mockAudioApps } from '../../lib/mockData'
import { AudioWidget } from './AudioWidget'

function setup() {
  const onMasterVolumeChange = vi.fn()
  const onAppVolumeChange = vi.fn()
  const onToggleAppMute = vi.fn()

  render(
    <AudioWidget
      masterVolume={68}
      apps={mockAudioApps}
      onMasterVolumeChange={onMasterVolumeChange}
      onAppVolumeChange={onAppVolumeChange}
      onToggleAppMute={onToggleAppMute}
    />,
  )

  return { onMasterVolumeChange, onAppVolumeChange, onToggleAppMute }
}

describe('AudioWidget', () => {
  it('muestra el volumen maestro y los iconos/tooltips de las apps', () => {
    setup()

    expect(screen.getByRole('slider', { name: /volumen maestro/i })).toBeInTheDocument()
    expect(screen.getByTitle('Spotify')).toBeInTheDocument()
    expect(screen.getByTitle('Chrome')).toBeInTheDocument()
    expect(screen.getByTitle('Discord')).toBeInTheDocument()
  })

  it('muestra la imagen del icono real cuando la app lo incluye', () => {
    const { container } = render(
      <AudioWidget
        masterVolume={68}
        apps={[{ id: '1', name: 'Edge', volume: 80, muted: false, icon: 'data:image/png;base64,AA==' }]}
        onMasterVolumeChange={vi.fn()}
        onAppVolumeChange={vi.fn()}
        onToggleAppMute={vi.fn()}
      />,
    )

    const img = container.querySelector('img')
    expect(img).not.toBeNull()
    expect(img).toHaveAttribute('src', 'data:image/png;base64,AA==')
  })

  it('cambia el volumen maestro', () => {
    const { onMasterVolumeChange } = setup()

    fireEvent.change(screen.getByRole('slider', { name: /volumen maestro/i }), {
      target: { value: '42' },
    })

    expect(onMasterVolumeChange).toHaveBeenCalledWith(42)
  })

  it('cambia el volumen de una app', () => {
    const { onAppVolumeChange } = setup()

    fireEvent.change(screen.getByRole('slider', { name: /volumen de chrome/i }), {
      target: { value: '30' },
    })

    expect(onAppVolumeChange).toHaveBeenCalledWith('chrome', 30)
  })

  it('silencia una app', async () => {
    const user = userEvent.setup()
    const { onToggleAppMute } = setup()

    await user.click(screen.getByRole('button', { name: /silenciar spotify/i }))

    expect(onToggleAppMute).toHaveBeenCalledWith('spotify')
  })
})
