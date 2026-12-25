import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SettingsPanel } from './SettingsPanel'

const baseProps = {
  settings: { version: 1 as const, theme: 'dark' as const },
  onChange: vi.fn(),
  onBack: vi.fn(),
}

describe('SettingsPanel - Discord', () => {
  it('permite guardar Client ID y Client Secret', async () => {
    const onSaveDiscordCredentials = vi.fn()
    render(
      <SettingsPanel
        {...baseProps}
        discordAuthInfo={{
          clientId: '',
          hasClientSecret: false,
          authorized: false,
          userName: null,
          status: 'unconfigured',
          lastError: null,
        }}
        onSaveDiscordCredentials={onSaveDiscordCredentials}
      />,
    )

    await userEvent.type(screen.getByLabelText('Client ID'), '123456789')
    await userEvent.type(screen.getByLabelText('Client Secret'), 'mi-secreto')
    await userEvent.click(screen.getByRole('button', { name: /guardar credenciales de discord/i }))

    expect(onSaveDiscordCredentials).toHaveBeenCalledWith('123456789', 'mi-secreto')
  })

  it('habilita Conectar con Discord cuando ya hay credenciales y dispara autorización', async () => {
    const onAuthorizeDiscord = vi.fn()
    render(
      <SettingsPanel
        {...baseProps}
        discordAuthInfo={{
          clientId: '123456789',
          hasClientSecret: true,
          authorized: false,
          userName: null,
          status: 'needs-auth',
          lastError: null,
        }}
        onAuthorizeDiscord={onAuthorizeDiscord}
      />,
    )

    expect(screen.getByText('Pendiente de autorizar')).toBeInTheDocument()
    const connectBtn = screen.getByRole('button', { name: /conectar con discord/i })
    expect(connectBtn).not.toBeDisabled()
    await userEvent.click(connectBtn)
    expect(onAuthorizeDiscord).toHaveBeenCalledTimes(1)
  })

  it('muestra el usuario conectado y permite desconectar', async () => {
    const onDisconnectDiscord = vi.fn()
    render(
      <SettingsPanel
        {...baseProps}
        discordAuthInfo={{
          clientId: '123456789',
          hasClientSecret: true,
          authorized: true,
          userName: 'Alex',
          status: 'no-channel',
          lastError: null,
        }}
        onDisconnectDiscord={onDisconnectDiscord}
      />,
    )

    expect(screen.getByText('Conectado (Alex)')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /desconectar discord/i }))
    expect(onDisconnectDiscord).toHaveBeenCalledTimes(1)
  })

  it('muestra el error devuelto por Discord si existe', () => {
    render(
      <SettingsPanel
        {...baseProps}
        discordAuthInfo={{
          clientId: '123456789',
          hasClientSecret: true,
          authorized: false,
          userName: null,
          status: 'needs-auth',
          lastError: 'Discord rechazó OAuth2 (invalid_client)',
        }}
      />,
    )

    expect(screen.getByText('Discord rechazó OAuth2 (invalid_client)')).toBeInTheDocument()
  })

  it('ofrece guía con enlace al portal, copia de localhost y valida Client ID numérico', async () => {
    const onOpenDiscordPortal = vi.fn()
    const onSaveDiscordCredentials = vi.fn()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    render(
      <SettingsPanel
        {...baseProps}
        discordAuthInfo={{
          clientId: '',
          hasClientSecret: false,
          authorized: false,
          userName: null,
          status: 'unconfigured',
          lastError: null,
        }}
        onOpenDiscordPortal={onOpenDiscordPortal}
        onSaveDiscordCredentials={onSaveDiscordCredentials}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: /abrir discord developer portal/i }))
    expect(onOpenDiscordPortal).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: /copiar http:\/\/localhost/i }))
    expect(writeText).toHaveBeenCalledWith('http://localhost')

    await userEvent.type(screen.getByLabelText('Client ID'), 'abc-no-valido')
    await userEvent.type(screen.getByLabelText('Client Secret'), 'sec')
    await userEvent.click(screen.getByRole('button', { name: /guardar credenciales de discord/i }))
    expect(onSaveDiscordCredentials).not.toHaveBeenCalled()
    expect(screen.getByText(/solo dígitos numéricos/i)).toBeInTheDocument()
  })

  it('permite seleccionar comunidades y fijar canales rápidos cuando está autorizado', async () => {
    const onChange = vi.fn()
    const onListDiscordGuilds = vi
      .fn()
      .mockResolvedValue([{ id: 'g1', name: 'Squad', iconUrl: null }])
    const onListDiscordGuildChannels = vi
      .fn()
      .mockResolvedValue([{ id: 'v1', name: 'General Voz', guildId: 'g1', guildName: 'Squad' }])

    render(
      <SettingsPanel
        settings={{ version: 1, theme: 'dark', discordWatchedGuildIds: [], discordPinnedChannelIds: [] }}
        onChange={onChange}
        onBack={vi.fn()}
        discordAuthInfo={{
          clientId: '123456789',
          hasClientSecret: true,
          authorized: true,
          userName: 'Alex',
          status: 'no-channel',
          lastError: null,
        }}
        onListDiscordGuilds={onListDiscordGuilds}
        onListDiscordGuildChannels={onListDiscordGuildChannels}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: /seleccionar comunidades/i }))
    expect(onListDiscordGuilds).toHaveBeenCalledTimes(1)

    const checkbox = await screen.findByRole('checkbox', { name: /vigilar comunidad squad/i })
    await userEvent.click(checkbox)
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ discordWatchedGuildIds: ['g1'] }),
    )

    await userEvent.click(screen.getByRole('button', { name: /ver canales de squad/i }))
    expect(onListDiscordGuildChannels).toHaveBeenCalledWith('g1', 'Squad')

    const pinBtn = await screen.findByRole('button', { name: /fijar canal general voz/i })
    await userEvent.click(pinBtn)
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ discordPinnedChannelIds: ['v1'] }),
    )
  })
})
