import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useGamepadNavigation } from './useGamepadNavigation'

const listenMock = vi.hoisted(() => vi.fn())

vi.mock('../lib/tauri', () => ({ listenIfTauri: listenMock }))

describe('useGamepadNavigation', () => {
  afterEach(() => {
    listenMock.mockReset()
  })

  it('reenvía los eventos de Tauri como evento DOM', async () => {
    let emit: (payload: unknown) => void = () => undefined
    const unlisten = vi.fn()
    listenMock.mockImplementation((_event: string, handler: (p: unknown) => void) => {
      emit = handler
      return Promise.resolve(unlisten)
    })
    const received: unknown[] = []
    const onAction = (event: Event) => received.push((event as CustomEvent).detail)
    window.addEventListener('quickbar:gamepad', onAction)

    const { unmount } = renderHook(() => useGamepadNavigation(true))
    await Promise.resolve()
    emit('down')
    emit({ type: 'analog-x', value: 0.5 })
    expect(received).toEqual(['down', { type: 'analog-x', value: 0.5 }])
    expect(listenMock).toHaveBeenCalledWith('quickbar://gamepad', expect.any(Function))

    unmount()
    expect(unlisten).toHaveBeenCalled()
    window.removeEventListener('quickbar:gamepad', onAction)
  })

  it('no escucha cuando está desactivado', () => {
    renderHook(() => useGamepadNavigation(false))
    expect(listenMock).not.toHaveBeenCalled()
  })
})
