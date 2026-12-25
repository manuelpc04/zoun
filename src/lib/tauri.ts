import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import type {
  AudioSessionInfo,
  DiscordAuthInfo,
  DiscordChannelPreview,
  DiscordGuild,
  DiscordState,
  DiscordVoiceChannelSummary,
  Language,
  MediaSessionInfo,
  MediaSourceMode,
  Track,
} from './types'
import type { GamepadStatus, GamepadTriggerButton } from './gamepad'

export function isTauri(): boolean {
  return '__TAURI_INTERNALS__' in window
}

export async function listenIfTauri<T>(
  event: string,
  handler: (payload: T) => void,
): Promise<UnlistenFn | undefined> {
  if (!isTauri()) return undefined
  return listen<T>(event, (event) => handler(event.payload))
}

export async function invokeIfTauri<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T | undefined> {
  if (!isTauri()) return undefined
  return invoke<T>(command, args)
}

export async function getMediaTrack(): Promise<Track | null> {
  const result = await invokeIfTauri<Track | null>('get_media_track_command')
  return result ?? null
}

export async function getMediaSourcePid(): Promise<number | null> {
  const result = await invokeIfTauri<number | null>('get_media_source_pid_command')
  return result ?? null
}

export async function toggleMediaPlay(): Promise<void> {
  await invokeIfTauri('media_toggle_play_command')
}

export async function nextMediaTrack(): Promise<void> {
  await invokeIfTauri('media_next_command')
}

export async function previousMediaTrack(): Promise<void> {
  await invokeIfTauri('media_previous_command')
}

export async function listMediaSessions(): Promise<MediaSessionInfo[]> {
  const result = await invokeIfTauri<MediaSessionInfo[]>('list_media_sessions_command')
  return result ?? []
}

export async function setMediaSourceConfig(
  mode: MediaSourceMode,
  selectedAppId: string | null,
  priorityList: string[],
): Promise<void> {
  await invokeIfTauri('set_media_source_config_command', {
    mode,
    selectedAppId,
    priorityList,
  })
}

export async function getMasterVolume(): Promise<number | null> {
  const result = await invokeIfTauri<number>('get_master_volume_command')
  return result ?? null
}

export async function setMasterVolume(volume: number): Promise<void> {
  await invokeIfTauri('set_master_volume_command', { volume })
}

export async function getMasterMute(): Promise<boolean | null> {
  const result = await invokeIfTauri<boolean>('get_master_mute_command')
  return result ?? null
}

export async function setMasterMute(muted: boolean): Promise<void> {
  await invokeIfTauri('set_master_mute_command', { muted })
}

export async function getAudioSessions(): Promise<AudioSessionInfo[]> {
  const result = await invokeIfTauri<AudioSessionInfo[]>('get_audio_sessions_command')
  return result ?? []
}

export async function getAppVolume(pid: number): Promise<number | null> {
  const result = await invokeIfTauri<number | null>('get_app_volume_command', { pid })
  return result ?? null
}

export async function setAppVolume(pid: number, volume: number): Promise<boolean> {
  const result = await invokeIfTauri<boolean>('set_app_volume_command', { pid, volume })
  return result ?? false
}

export async function setAppMute(pid: number, muted: boolean): Promise<boolean> {
  const result = await invokeIfTauri<boolean>('set_app_mute_command', { pid, muted })
  return result ?? false
}

export async function setGamepadConfig(
  holdMs: number,
  vibration: boolean,
  triggerButtons?: GamepadTriggerButton[],
): Promise<void> {
  await invokeIfTauri('set_gamepad_config_command', {
    holdMs,
    vibration,
    triggerButtons: triggerButtons ?? null,
  })
}

export async function getGamepadStatus(): Promise<GamepadStatus | null> {
  const result = await invokeIfTauri<GamepadStatus>('get_gamepad_status_command')
  return result ?? null
}

export async function setGamepadCaptureMode(enabled: boolean): Promise<void> {
  await invokeIfTauri('set_gamepad_capture_mode_command', { enabled })
}

export const DISCORD_STATE_EVENT = 'quickbar://discord-state'

export async function getDiscordState(): Promise<DiscordState | null> {
  const result = await invokeIfTauri<DiscordState>('get_discord_state_command')
  return result ?? null
}

export async function getDiscordAuthInfo(): Promise<DiscordAuthInfo | null> {
  const result = await invokeIfTauri<DiscordAuthInfo>('get_discord_auth_info_command')
  return result ?? null
}

export async function saveDiscordCredentials(
  clientId: string,
  clientSecret?: string,
): Promise<DiscordAuthInfo | null> {
  const result = await invokeIfTauri<DiscordAuthInfo>('save_discord_credentials_command', {
    clientId,
    clientSecret: clientSecret && clientSecret.trim().length > 0 ? clientSecret : null,
  })
  return result ?? null
}

export async function authorizeDiscord(): Promise<void> {
  await invokeIfTauri('authorize_discord_command')
}

export async function disconnectDiscord(): Promise<void> {
  await invokeIfTauri('disconnect_discord_command')
}

export async function setDiscordMute(muted: boolean): Promise<void> {
  await invokeIfTauri('set_discord_mute_command', { muted })
}

export async function setDiscordDeafen(deafened: boolean): Promise<void> {
  await invokeIfTauri('set_discord_deafen_command', { deafened })
}

export async function leaveDiscordVoice(): Promise<void> {
  await invokeIfTauri('leave_discord_voice_command')
}

export async function joinDiscordVoice(channelId: string): Promise<void> {
  await invokeIfTauri('join_discord_voice_command', { channelId })
}

export async function getDiscordChannelPreviews(
  channelIds: string[],
): Promise<DiscordChannelPreview[]> {
  if (channelIds.length === 0) return []
  const result = await invokeIfTauri<DiscordChannelPreview[]>(
    'get_discord_channel_previews_command',
    { channelIds },
  )
  return result ?? []
}

export async function getDiscordActiveChannels(
  guildIds: string[],
  forceRefresh = false,
): Promise<DiscordChannelPreview[]> {
  if (guildIds.length === 0) return []
  const result = await invokeIfTauri<DiscordChannelPreview[]>(
    'get_discord_active_channels_command',
    { guildIds, forceRefresh },
  )
  return result ?? []
}

export async function setDiscordMemberVolume(userId: string, volume: number): Promise<void> {
  await invokeIfTauri('set_discord_member_volume_command', { userId, volume })
}

export async function setDiscordMemberMute(userId: string, muted: boolean): Promise<void> {
  await invokeIfTauri('set_discord_member_mute_command', { userId, muted })
}

export async function listDiscordGuilds(): Promise<DiscordGuild[]> {
  const result = await invokeIfTauri<DiscordGuild[]>('list_discord_guilds_command')
  return result ?? []
}

export async function listDiscordGuildVoiceChannels(
  guildId: string,
  guildName?: string,
): Promise<DiscordVoiceChannelSummary[]> {
  const result = await invokeIfTauri<DiscordVoiceChannelSummary[]>(
    'list_discord_guild_voice_channels_command',
    { guildId, guildName: guildName ?? null },
  )
  return result ?? []
}

export async function openDiscordDeveloperPortal(): Promise<void> {
  if (isTauri()) {
    await invokeIfTauri('open_discord_developer_portal_command')
    return
  }
  window.open('https://discord.com/developers/applications', '_blank', 'noopener,noreferrer')
}

export async function getAutostartEnabled(): Promise<boolean> {
  const result = await invokeIfTauri<boolean>('get_autostart_command')
  return result ?? false
}

export async function setAutostartEnabled(enabled: boolean): Promise<boolean> {
  const result = await invokeIfTauri<boolean>('set_autostart_command', { enabled })
  return result ?? enabled
}

export async function setGlobalShortcuts(primary: string, secondary: string): Promise<string[]> {
  const result = await invokeIfTauri<string[]>('set_global_shortcuts_command', {
    primary,
    secondary,
  })
  return result ?? []
}

export async function setTrayLanguage(language: Language): Promise<void> {
  await invokeIfTauri('set_tray_language_command', { language })
}
