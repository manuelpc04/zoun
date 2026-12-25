import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_LAYOUT } from '../lib/layout'
import type { EditableWidgetLayout } from '../lib/types'
import { GridEditor } from './GridEditor'

describe('GridEditor', () => {
  const getInitialLayout = (): EditableWidgetLayout[] =>
    DEFAULT_LAYOUT.map((w) => ({ ...w, visible: true }))

  it('renderiza todos los widgets por su título', () => {
    render(
      <GridEditor
        layout={getInitialLayout()}
        onMove={vi.fn()}
        onToggle={vi.fn()}
        onDone={vi.fn()}
      />,
    )

    expect(screen.getByText('Zoun')).toBeInTheDocument()
    expect(screen.getByText('Now Playing')).toBeInTheDocument()
    expect(screen.getByText('Chat')).toBeInTheDocument()
    expect(screen.getByText('Audio')).toBeInTheDocument()
  })

  it('header no tiene botones de edición de posición ni visibilidad', () => {
    render(
      <GridEditor
        layout={getInitialLayout()}
        onMove={vi.fn()}
        onToggle={vi.fn()}
        onDone={vi.fn()}
      />,
    )

    expect(screen.queryByRole('button', { name: /subir zoun/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /bajar zoun/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ocultar zoun/i })).not.toBeInTheDocument()
  })

  it('el primer widget editable tiene el botón ▲ deshabilitado', () => {
    render(
      <GridEditor
        layout={getInitialLayout()}
        onMove={vi.fn()}
        onToggle={vi.fn()}
        onDone={vi.fn()}
      />,
    )

    const upButton = screen.getByRole('button', { name: /subir now playing/i })
    expect(upButton).toBeDisabled()
  })

  it('el último widget editable tiene el botón ▼ deshabilitado', () => {
    render(
      <GridEditor
        layout={getInitialLayout()}
        onMove={vi.fn()}
        onToggle={vi.fn()}
        onDone={vi.fn()}
      />,
    )

    const downButton = screen.getByRole('button', { name: /bajar audio/i })
    expect(downButton).toBeDisabled()
  })

  it('llama a onMove al hacer clic en ▲ o ▼', async () => {
    const user = userEvent.setup()
    const onMove = vi.fn()

    render(
      <GridEditor
        layout={getInitialLayout()}
        onMove={onMove}
        onToggle={vi.fn()}
        onDone={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: /subir audio/i }))
    expect(onMove).toHaveBeenCalledWith('audio', 'up')

    await user.click(screen.getByRole('button', { name: /bajar chat/i }))
    expect(onMove).toHaveBeenCalledWith('discord', 'down')
  })

  it('llama a onToggle al alternar visibilidad', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()

    render(
      <GridEditor
        layout={getInitialLayout()}
        onMove={vi.fn()}
        onToggle={onToggle}
        onDone={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: /ocultar chat/i }))
    expect(onToggle).toHaveBeenCalledWith('discord')
  })

  it('deshabilita el botón de ocultar si solo queda un widget visible', () => {
    const layout = getInitialLayout().map((w) =>
      w.id === 'header' || w.id === 'audio' ? w : { ...w, visible: false },
    )

    render(
      <GridEditor
        layout={layout}
        onMove={vi.fn()}
        onToggle={vi.fn()}
        onDone={vi.fn()}
      />,
    )

    const toggleAudio = screen.getByRole('button', { name: /ocultar audio/i })
    expect(toggleAudio).toBeDisabled()
  })

  it('llama a onDone al pulsar el botón Listo', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()

    render(
      <GridEditor
        layout={getInitialLayout()}
        onMove={vi.fn()}
        onToggle={vi.fn()}
        onDone={onDone}
      />,
    )

    await user.click(screen.getByRole('button', { name: /finalizar edición/i }))
    expect(onDone).toHaveBeenCalledOnce()
  })
})
