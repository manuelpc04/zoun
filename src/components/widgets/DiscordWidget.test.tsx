import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DiscordMember } from '../../lib/types'
import { DiscordWidget } from './DiscordWidget'

const sampleMembers: DiscordMember[] = [
  {
    id: '1',
    name: 'Alex',
    color: '#6366f1',
    speaking: true,
    muted: false,
    deafened: false,
    localMuted: false,
    isSelf: false,
    volume: 100,
  },
  {
    id: '2',
    name: 'Yo',
    color: '#22c55e',
    speaking: false,
    muted: true,
    deafened: false,
    localMuted: false,
    isSelf: true,
    volume: 100,
  },
]

describe('DiscordWidget', () => {
  it('muestra aviso cuando Discord está cerrado', () => {
    render(
      <DiscordWidget
        status="disconnected"
        channelName={null}
        members={[]}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onMemberVolumeChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Chat' })).toBeInTheDocument()
    expect(screen.getByText('Discord no está abierto')).toBeInTheDocument()
  })

  it('ofrece abrir Ajustes cuando falta configurar o autorizar', async () => {
    const onOpenSettings = vi.fn()
    render(
      <DiscordWidget
        status="unconfigured"
        channelName={null}
        members={[]}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onMemberVolumeChange={vi.fn()}
        onOpenSettings={onOpenSettings}
      />,
    )

    expect(screen.getByText('Configura Discord')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /abrir ajustes de discord/i }))
    expect(onOpenSettings).toHaveBeenCalledTimes(1)
  })

  it('muestra estado sin llamada activa con controles de mute y ensordecer', async () => {
    const onToggleMute = vi.fn()
    const onToggleDeafen = vi.fn()
    render(
      <DiscordWidget
        status="no-channel"
        channelName={null}
        members={[]}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={onToggleMute}
        onToggleDeafen={onToggleDeafen}
        onMemberVolumeChange={vi.fn()}
      />,
    )

    expect(screen.getByText('Sin llamada activa')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /silenciar micrófono/i }))
    await userEvent.click(screen.getByRole('button', { name: /ensordecer/i }))
    expect(onToggleMute).toHaveBeenCalledTimes(1)
    expect(onToggleDeafen).toHaveBeenCalledTimes(1)
  })

  it('renderiza la llamada activa, miembros y controles completos', async () => {
    const onToggleMute = vi.fn()
    const onToggleDeafen = vi.fn()
    const onLeaveVoice = vi.fn()
    const onMemberVolumeChange = vi.fn()
    const onMemberMuteToggle = vi.fn()

    render(
      <DiscordWidget
        status="connected"
        channelName="Canal 1"
        guildName="Mi Servidor"
        members={sampleMembers}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={onToggleMute}
        onToggleDeafen={onToggleDeafen}
        onLeaveVoice={onLeaveVoice}
        onMemberVolumeChange={onMemberVolumeChange}
        onMemberMuteToggle={onMemberMuteToggle}
      />,
    )

    expect(screen.getByText('Canal 1')).toBeInTheDocument()
    expect(screen.getByText('Mi Servidor')).toBeInTheDocument()
    expect(screen.getByText('(2)')).toBeInTheDocument()
    expect(screen.getByText('Alex')).toBeInTheDocument()
    expect(screen.getByText('Yo')).toBeInTheDocument()
    expect(screen.getByText('Tú')).toBeInTheDocument()

    // No muestra slider ni mute local para el propio usuario
    expect(screen.queryByRole('slider', { name: 'Volumen de Yo' })).not.toBeInTheDocument()

    // Controles de llamada
    await userEvent.click(screen.getByRole('button', { name: /salir de la llamada/i }))
    expect(onLeaveVoice).toHaveBeenCalledTimes(1)

    // Muteo local y volumen de otro participante
    await userEvent.click(screen.getByRole('button', { name: 'Silenciar a Alex' }))
    expect(onMemberMuteToggle).toHaveBeenCalledWith('1')

    const slider = screen.getByRole('slider', { name: 'Volumen de Alex' })
    fireEvent.change(slider, { target: { value: '140' } })
    expect(onMemberVolumeChange).toHaveBeenCalledWith('1', 140)
  })

  it('muestra el badge de ping con colores por umbral y estado reconectando', () => {
    const { rerender } = render(
      <DiscordWidget
        status="connected"
        channelName="Canal 1"
        connectionState="RTC_CONNECTED"
        pingMs={26}
        members={sampleMembers}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onMemberVolumeChange={vi.fn()}
      />,
    )

    const greenBadge = screen.getByText('26 ms')
    expect(greenBadge).toHaveClass('zoun-discord-ping-good')

    rerender(
      <DiscordWidget
        status="connected"
        channelName="Canal 1"
        connectionState="RTC_CONNECTED"
        pingMs={115}
        members={sampleMembers}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onMemberVolumeChange={vi.fn()}
      />,
    )
    expect(screen.getByText('115 ms')).toHaveClass('zoun-discord-ping-warn')

    rerender(
      <DiscordWidget
        status="connected"
        channelName="Canal 1"
        connectionState="RTC_CONNECTED"
        pingMs={210}
        members={sampleMembers}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onMemberVolumeChange={vi.fn()}
      />,
    )
    expect(screen.getByText('210 ms')).toHaveClass('zoun-discord-ping-bad')

    rerender(
      <DiscordWidget
        status="connected"
        channelName="Canal 1"
        connectionState="AWAITING_ENDPOINT"
        pingMs={40}
        members={sampleMembers}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onMemberVolumeChange={vi.fn()}
      />,
    )
    expect(screen.getByText('Reconectando')).toHaveClass('zoun-discord-ping-bad')
  })

  it('muestra canales rápidos con vista previa en no-channel y permite entrar en 1 clic', async () => {
    const onJoinChannel = vi.fn()
    render(
      <DiscordWidget
        status="no-channel"
        channelName={null}
        members={[]}
        quickChannels={[
          {
            id: 'c1',
            name: 'Gaming',
            guildId: 'g1',
            guildName: 'Squad',
            members: [{ id: 'u1', name: 'Ana', color: '#6366f1', avatarUrl: null }],
          },
          {
            id: 'c2',
            name: 'Chill',
            guildId: 'g1',
            guildName: 'Squad',
            members: [],
          },
        ]}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onJoinChannel={onJoinChannel}
        onMemberVolumeChange={vi.fn()}
      />,
    )

    expect(screen.getByText('Canales rápidos')).toBeInTheDocument()
    expect(screen.getByText('Ana')).toBeInTheDocument()
    expect(screen.getByText('Vacío')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Entrar en Gaming' }))
    expect(onJoinChannel).toHaveBeenCalledWith('c1')
  })

  it('permite desplegar Cambiar estando en llamada para saltar a otra sala rápida', async () => {
    const onJoinChannel = vi.fn()
    render(
      <DiscordWidget
        status="connected"
        channelId="c1"
        channelName="Gaming"
        guildName="Squad"
        members={sampleMembers}
        quickChannels={[
          { id: 'c1', name: 'Gaming', guildId: 'g1', guildName: 'Squad', members: [] },
          { id: 'c2', name: 'Chill', guildId: 'g1', guildName: 'Squad', members: [] },
        ]}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onJoinChannel={onJoinChannel}
        onMemberVolumeChange={vi.fn()}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: /cambiar canal de voz/i }))
    expect(screen.queryByRole('button', { name: 'Entrar en Gaming' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar en Chill' }))
    expect(onJoinChannel).toHaveBeenCalledWith('c2')
  })

  it('muestra llamadas privadas con título de participantes y etiqueta sin duplicar en Canales rápidos y llamada activa', () => {
    const { rerender } = render(
      <DiscordWidget
        status="no-channel"
        channelName={null}
        members={[]}
        quickChannels={[
          {
            id: 'dm1',
            name: 'Fer',
            isPrivate: true,
            nameIsFallback: false,
            members: [{ id: 'u2', name: 'Fer', color: '#6366f1', avatarUrl: null }],
          },
          {
            id: 'dm2',
            name: 'Llamada privada',
            isPrivate: true,
            nameIsFallback: true,
            members: [],
          },
        ]}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onJoinChannel={vi.fn()}
        onMemberVolumeChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: 'Entrar en Fer' })).toBeInTheDocument()
    expect(screen.getByText('· Llamada privada')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar en Llamada privada' })).toBeInTheDocument()
    // Solo aparece una vez el sufijo "· Llamada privada" (en Fer, no duplicado en dm2)
    expect(screen.getAllByText('· Llamada privada')).toHaveLength(1)

    rerender(
      <DiscordWidget
        status="connected"
        channelId="dm1"
        channelName="Fer"
        isPrivate
        members={sampleMembers}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onMemberVolumeChange={vi.fn()}
      />,
    )

    expect(screen.getByText('Fer')).toBeInTheDocument()
    expect(screen.getByText('Llamada privada')).toBeInTheDocument()

    // Si está en fallback no duplica "Llamada privada" como subtítulo
    rerender(
      <DiscordWidget
        status="connected"
        channelId="dm2"
        channelName="Llamada privada"
        isPrivate
        members={sampleMembers}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onMemberVolumeChange={vi.fn()}
      />,
    )
    expect(screen.getAllByText('Llamada privada')).toHaveLength(1)
  })

  it('transforma la tarjeta en vista «Todos» con botón Atrás, fijar, entrar y acceso a Ajustes', async () => {
    const onJoinChannel = vi.fn()
    const onTogglePinChannel = vi.fn()
    const onRefreshActiveChannels = vi.fn()
    const onCloseAllRooms = vi.fn()
    const onOpenSettings = vi.fn()

    const { rerender } = render(
      <DiscordWidget
        status="no-channel"
        channelName={null}
        members={[]}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onMemberVolumeChange={vi.fn()}
        allRoomsOpen
        watchedGuildCount={0}
        activeChannels={[]}
        pinnedChannelIds={[]}
        onToggleAllRooms={vi.fn()}
        onCloseAllRooms={onCloseAllRooms}
        onOpenSettings={onOpenSettings}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Salas activas' })).toBeInTheDocument()
    expect(screen.getByText('Sin comunidades seleccionadas')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /seleccionar comunidades en ajustes/i }))
    expect(onCloseAllRooms).toHaveBeenCalledTimes(1)
    expect(onOpenSettings).toHaveBeenCalledTimes(1)

    rerender(
      <DiscordWidget
        status="connected"
        channelId="c2"
        channelName="Chill"
        members={sampleMembers}
        selfMuted={false}
        selfDeafened={false}
        onToggleMute={vi.fn()}
        onToggleDeafen={vi.fn()}
        onJoinChannel={onJoinChannel}
        onMemberVolumeChange={vi.fn()}
        allRoomsOpen
        watchedGuildCount={2}
        activeChannels={[
          {
            id: 'c1',
            name: 'Ranked',
            guildId: 'g1',
            guildName: 'Squad',
            members: [
              { id: 'u1', name: 'Ana', color: '#6366f1', avatarUrl: null },
              { id: 'u2', name: 'Luis', color: '#22c55e', avatarUrl: null },
            ],
          },
          {
            id: 'c2',
            name: 'Chill',
            guildId: 'g2',
            guildName: 'Amigos',
            members: [{ id: 'u3', name: 'Eva', color: '#f59e0b', avatarUrl: null }],
          },
        ]}
        pinnedChannelIds={['c2']}
        onToggleAllRooms={vi.fn()}
        onCloseAllRooms={onCloseAllRooms}
        onRefreshActiveChannels={onRefreshActiveChannels}
        onTogglePinChannel={onTogglePinChannel}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Salas activas (2)' })).toBeInTheDocument()
    expect(screen.getByText('Squad')).toBeInTheDocument()
    expect(screen.getByText('Amigos')).toBeInTheDocument()
    expect(screen.getByText('Ana, Luis')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Fijar canal Ranked' }))
    expect(onTogglePinChannel).toHaveBeenCalledWith('c1')

    expect(screen.getByRole('button', { name: 'Entrar en Chill' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Entrar en Ranked' }))
    expect(onJoinChannel).toHaveBeenCalledWith('c1')

    await userEvent.click(screen.getByRole('button', { name: 'Actualizar salas activas' }))
    expect(onRefreshActiveChannels).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Volver a Chat' }))
    expect(onCloseAllRooms).toHaveBeenCalled()
  })
})
