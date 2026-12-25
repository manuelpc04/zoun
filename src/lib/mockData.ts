import type { AudioApp, DiscordMember, Track } from './types'

export const mockTrack: Track = {
  title: 'Midnight City',
  artist: 'M83',
  album: "Hurry Up, We're Dreaming",
  progress: 81,
  duration: 244,
  isPlaying: true,
}

export const mockMembers: DiscordMember[] = [
  {
    id: 'lucia',
    name: 'Lucía',
    color: '#8b5cf6',
    speaking: true,
    muted: false,
    volume: 100,
  },
  {
    id: 'marcos',
    name: 'Marcos',
    color: '#22c55e',
    speaking: false,
    muted: false,
    volume: 85,
  },
  {
    id: 'nerea',
    name: 'Nerea',
    color: '#f59e0b',
    speaking: false,
    muted: true,
    volume: 60,
  },
  {
    id: 'ivan',
    name: 'Iván',
    color: '#38bdf8',
    speaking: false,
    muted: false,
    volume: 100,
  },
]

export const mockAudioApps: AudioApp[] = [
  { id: 'spotify', name: 'Spotify', volume: 72, muted: false },
  { id: 'chrome', name: 'Chrome', volume: 45, muted: false },
  { id: 'discord', name: 'Discord', volume: 80, muted: false },
  { id: 'elden-ring', name: 'Elden Ring', volume: 55, muted: false },
]
