import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { mockTrack } from '../../lib/mockData'
import type { Track } from '../../lib/types'
import { NowPlayingWidget } from './NowPlayingWidget'

function setup(track: Track = mockTrack) {
  const onTogglePlay = vi.fn()
  const onNext = vi.fn()
  const onPrevious = vi.fn()
  const onVolumeChange = vi.fn()

  render(
    <NowPlayingWidget
      track={track}
      onTogglePlay={onTogglePlay}
      onNext={onNext}
      onPrevious={onPrevious}
      onVolumeChange={onVolumeChange}
    />,
  )

  return { onTogglePlay, onNext, onPrevious, onVolumeChange }
}

describe('NowPlayingWidget', () => {
  it('muestra el título y el artista', () => {
    setup()

    expect(screen.getByText('Midnight City')).toBeInTheDocument()
    expect(screen.getByText(/M83/)).toBeInTheDocument()
  })

  it('pausa con el botón Pausar cuando está reproduciendo', async () => {
    const user = userEvent.setup()
    const { onTogglePlay } = setup()

    await user.click(screen.getByRole('button', { name: /pausar/i }))

    expect(onTogglePlay).toHaveBeenCalledOnce()
  })

  it('muestra Reproducir cuando está en pausa', () => {
    setup({ ...mockTrack, isPlaying: false })

    expect(screen.getByRole('button', { name: /reproducir/i })).toBeInTheDocument()
  })

  it('pasa a la siguiente pista', async () => {
    const user = userEvent.setup()
    const { onNext } = setup()

    await user.click(screen.getByRole('button', { name: /siguiente/i }))

    expect(onNext).toHaveBeenCalledOnce()
  })

  it('vuelve a la pista anterior', async () => {
    const user = userEvent.setup()
    const { onPrevious } = setup()

    await user.click(screen.getByRole('button', { name: /anterior/i }))

    expect(onPrevious).toHaveBeenCalledOnce()
  })

  it('cambia el volumen desde el slider', () => {
    const { onVolumeChange } = setup()

    fireEvent.change(screen.getByRole('slider', { name: /volumen/i }), {
      target: { value: '55' },
    })

    expect(onVolumeChange).toHaveBeenCalledWith(55)
  })

  it('muestra el estado inactivo cuando no hay canción activa', () => {
    setup({
      title: '',
      artist: '',
      album: '',
      progress: 0,
      duration: 0,
      isPlaying: false,
    })

    expect(screen.getByText('Sin reproducción')).toBeInTheDocument()
    expect(screen.getByText('Ningún reproductor activo')).toBeInTheDocument()
  })

  it('muestra la carátula cuando viene informada y hace fallback si falla la carga', () => {
    setup({
      ...mockTrack,
      thumbnail: 'data:image/png;base64,AAAA',
    })

    const img = screen.getByRole('img', { name: /carátula de midnight city/i })
    expect(img).toHaveAttribute('src', 'data:image/png;base64,AAAA')

    fireEvent.error(img)
    expect(screen.queryByRole('img', { name: /carátula/i })).not.toBeInTheDocument()
  })
})
