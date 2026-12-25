import { fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useFocusNavigation } from './useFocusNavigation'

function Harness({ enabled = true, onEscape = vi.fn() }: { enabled?: boolean; onEscape?: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusNavigation(ref, { enabled, onEscape })
  return (
    <div ref={ref} data-testid="root">
      <button type="button" data-focusable="true">
        Uno
      </button>
      <button type="button" data-focusable="true" disabled>
        Deshabilitado
      </button>
      <button type="button" data-focusable="true">
        Dos
      </button>
    </div>
  )
}

describe('useFocusNavigation', () => {
  it('recupera el foco y activa data-gamepad-nav cuando llega un evento del mando sin foco previo', () => {
    render(<Harness />)
    const root = screen.getByTestId('root')
    const uno = screen.getByRole('button', { name: 'Uno' })
    const dos = screen.getByRole('button', { name: 'Dos' })

    // Simula pérdida de foco (p. ej. al reabrir la ventana antes de set_focus)
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(root.contains(document.activeElement)).toBe(false)

    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'down' }))
    expect(document.activeElement).toBe(uno)
    expect(root.dataset.gamepadNav).toBe('true')

    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'down' }))
    expect(document.activeElement).toBe(dos)
  })

  it('oculta data-gamepad-nav al hacer clic con ratón y lo reactiva con mando', () => {
    render(<Harness />)
    const root = screen.getByTestId('root')

    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'down' }))
    expect(root.dataset.gamepadNav).toBe('true')

    fireEvent.pointerDown(root)
    expect(root.dataset.gamepadNav).toBeUndefined()

    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'up' }))
    expect(root.dataset.gamepadNav).toBe('true')
  })

  it('salta elementos deshabilitados y recupera el foco con teclado si se perdió', () => {
    render(<Harness />)
    const root = screen.getByTestId('root')
    const uno = screen.getByRole('button', { name: 'Uno' })
    const dos = screen.getByRole('button', { name: 'Dos' })

    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.keyDown(root, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(uno)

    fireEvent.keyDown(root, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(dos)
  })

  it('preselecciona data-default-focus al abrir por primera vez y recuerda el foco al ocultar y reabrir', () => {
    function DefaultFocusHarness({ enabled }: { enabled: boolean }) {
      const ref = useRef<HTMLDivElement>(null)
      useFocusNavigation(ref, { enabled, onEscape: vi.fn() })
      return (
        <div ref={ref}>
          <button type="button" data-focusable="true" aria-label="Ajustes">
            Ajustes
          </button>
          <button
            type="button"
            data-focusable="true"
            data-default-focus="true"
            data-focus-key="now-playing-toggle"
            aria-label="Pausar"
          >
            Pausar
          </button>
          <button type="button" data-focusable="true" aria-label="Siguiente">
            Siguiente
          </button>
        </div>
      )
    }

    const { rerender } = render(<DefaultFocusHarness enabled={true} />)
    const pausar = screen.getByRole('button', { name: 'Pausar' })
    const siguiente = screen.getByRole('button', { name: 'Siguiente' })

    // Primera apertura: foco en el botón por defecto (Pausar), no en Ajustes
    expect(document.activeElement).toBe(pausar)

    // Navegamos hacia abajo a Siguiente
    window.dispatchEvent(new CustomEvent('quickbar:gamepad', { detail: 'down' }))
    expect(document.activeElement).toBe(siguiente)

    // Ocultamos el panel y perdemos foco
    rerender(<DefaultFocusHarness enabled={false} />)
    ;(document.activeElement as HTMLElement | null)?.blur()

    // Al reabrir, restaura el foco donde el usuario lo dejó (Siguiente)
    rerender(<DefaultFocusHarness enabled={true} />)
    expect(document.activeElement).toBe(siguiente)
  })
})
