import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SettingsPanel } from './SettingsPanel'

const baseProps = {
  settings: { version: 1 as const, theme: 'dark' as const },
  onChange: vi.fn(),
  onBack: vi.fn(),
}

describe('SettingsPanel - mando', () => {
  it('permite desactivar la vibración', async () => {
    const onGamepadSettingsChange = vi.fn()
    render(
      <SettingsPanel
        {...baseProps}
        gamepadSettings={{ holdMs: 1000, vibration: true }}
        onGamepadSettingsChange={onGamepadSettingsChange}
      />,
    )
    await userEvent.click(screen.getByRole('switch', { name: /vibración/i }))
    expect(onGamepadSettingsChange).toHaveBeenCalledWith({ holdMs: 1000, vibration: false })
  })

  it('muestra el estado del mando genérico o específico de PlayStation con etiquetas adaptadas', () => {
    const { rerender } = render(
      <SettingsPanel
        {...baseProps}
        gamepadStatus={{ connected: true, guideAvailable: true }}
      />,
    )
    expect(screen.getByText('Mando conectado')).toBeInTheDocument()

    rerender(
      <SettingsPanel
        {...baseProps}
        gamepadStatus={{
          connected: true,
          guideAvailable: true,
          deviceName: 'DualSense',
          family: 'playstation',
          backend: 'hid',
          rumbleSupported: false,
          connectedCount: 1,
        }}
      />,
    )
    expect(screen.getByText('DualSense · HID')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'L1 + R1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Touchpad' })).toBeInTheDocument()
    expect(screen.getByText(/Disponible en mandos XInput/i)).toBeInTheDocument()
  })

  it('permite elegir un preajuste de combinación o desactivar el disparador', async () => {
    const onGamepadSettingsChange = vi.fn()
    render(
      <SettingsPanel
        {...baseProps}
        gamepadSettings={{ holdMs: 1000, vibration: true, triggerButtons: ['Guide'] }}
        onGamepadSettingsChange={onGamepadSettingsChange}
        gamepadStatus={{
          connected: true,
          guideAvailable: true,
          deviceName: 'DualSense',
          family: 'playstation',
          backend: 'hid',
        }}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'L1 + R1' }))
    expect(onGamepadSettingsChange).toHaveBeenCalledWith({
      holdMs: 1000,
      vibration: true,
      triggerButtons: ['Lb', 'Rb'],
    })

    await userEvent.click(screen.getByRole('button', { name: 'Desactivar apertura con mando' }))
    expect(onGamepadSettingsChange).toHaveBeenCalledWith({
      holdMs: 1000,
      vibration: true,
      triggerButtons: [],
    })
  })

  it('entra y sale del modo grabación en vivo con Escape', async () => {
    const onSetGamepadCaptureMode = vi.fn()
    render(
      <SettingsPanel
        {...baseProps}
        gamepadSettings={{ holdMs: 0, vibration: true, triggerButtons: ['Guide'] }}
        onSetGamepadCaptureMode={onSetGamepadCaptureMode}
      />,
    )

    expect(screen.getByText('Instantáneo')).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: 'Grabar botón o combinación del mando' }),
    )
    expect(onSetGamepadCaptureMode).toHaveBeenCalledWith(true)
    expect(screen.getByText(/Pulsa en tu mando/i)).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onSetGamepadCaptureMode).toHaveBeenCalledWith(false)
  })

  it('avisa cuando no hay mando', () => {
    render(
      <SettingsPanel
        {...baseProps}
        gamepadStatus={{ connected: false, guideAvailable: true }}
      />,
    )
    expect(screen.getByText('Mando no conectado')).toBeInTheDocument()
  })
})
