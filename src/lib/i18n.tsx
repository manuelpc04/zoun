import { createContext, useContext, type ReactNode } from 'react'
import type { GamepadBindAction } from './gamepadSettings'
import type { AccentColor, FontFamily, IconStyle, Language, MediaSourceMode } from './types'

export interface Translations {
  quickBar: {
    settings: string
    editGrid: string
    closeMenu: string
    currentTime: string
  }
  nowPlaying: {
    title: string
    nothingPlaying: string
    noActivePlayer: string
    coverArtAlt: (title: string) => string
    trackProgress: string
    previousTrack: string
    pause: string
    play: string
    nextTrack: string
    volume: string
  }
  audio: {
    title: string
    master: string
    masterVolume: string
    unmuteMaster: string
    muteMaster: string
    appVolume: (name: string) => string
    unmuteApp: (name: string) => string
    muteApp: (name: string) => string
  }
  discord: {
    title: string
    disconnectedTitle: string
    disconnectedHint: string
    unconfiguredTitle: string
    needsAuthTitle: string
    unconfiguredHint: string
    needsAuthHint: string
    openSettingsAria: string
    settingsBtn: string
    authorizingTitle: string
    authorizingHint: string
    noChannelTitle: string
    noChannelPickHint: string
    noChannelJoinHint: string
    quickChannels: string
    refreshQuickChannels: string
    empty: string
    joinChannelAria: (name: string) => string
    privateCall: string
    voiceChannelFallback: string
    allBtn: string
    openAllPanel: string
    unmuteMic: string
    muteMic: string
    undeafen: string
    deafen: string
    leaveCall: string
    reconnecting: string
    reconnectingAria: string
    pingAria: (ms: number | null | undefined) => string
    switchChannelAria: string
    switchBtn: string
    you: string
    memberMuted: (name: string) => string
    memberDeafened: (name: string) => string
    unmuteMember: (name: string) => string
    muteMember: (name: string) => string
    memberVolume: (name: string) => string
  }
  activeDrawer: {
    title: string
    refreshAria: string
    backBtn: string
    backToChatAria: string
    noGuildsTitle: string
    noGuildsHint: string
    selectGuildsAria: string
    openSettingsBtn: string
    loading: string
    emptyTitle: string
    emptyHint: string
    serverFallback: string
    pinChannelAria: (name: string) => string
    unpinChannelAria: (name: string) => string
    joinChannelAria: (name: string) => string
    here: string
    join: string
  }
  gridEditor: {
    title: string
    subtitle: string
    doneAria: string
    done: string
    pinnedHeader: string
    moveUp: (title: string) => string
    moveDown: (title: string) => string
    hide: (title: string) => string
    show: (title: string) => string
  }
  settings: {
    title: string
    back: string
    appearance: string
    resetAppearanceAria: string
    reset: string
    language: string
    spanish: string
    english: string
    theme: string
    themes: Record<'system' | 'light' | 'dark', string>
    accentColor: string
    accentAria: (label: string) => string
    accents: Record<AccentColor, string>
    iconStyle: string
    iconStyles: Record<IconStyle, string>
    typography: string
    typographyAria: (label: string) => string
    fontSubtitles: Record<FontFamily, string>
    nowPlaying: string
    detectPlayersAria: string
    detect: string
    mediaSourceModeAria: string
    mediaModes: Record<MediaSourceMode, { label: string; hint: string }>
    mediaPlayingTag: string
    mediaDetectedTag: string
    fixedApp: string
    fixedAppAria: string
    priorityEmptyHint: string
    movePriorityUp: (label: string) => string
    movePriorityDown: (label: string) => string
    removePriority: (label: string) => string
    addPriorityAria: string
    addPriorityPlaceholder: string
    profiles: string
    profilesSaved: (count: number) => string
    activeProfile: string
    selectActiveProfileAria: string
    newNamePlaceholder: string
    profileNamePlaceholder: string
    save: string
    cancel: string
    create: string
    newProfileAria: string
    newProfileBtn: string
    duplicateProfileAria: string
    duplicate: string
    renameProfileAria: string
    rename: string
    deleteProfileAria: string
    delete: string
    globalShortcuts: string
    resetShortcutsAria: string
    openMenu: string
    alternative: string
    changeShortcutAria: (label: string) => string
    disableShortcutAria: (label: string) => string
    pressKeys: string
    disabled: string
    clear: string
    gamepad: string
    gamepadTriggerSummary: (combo: string, holdLabel: string) => string
    captureShortcutHint: string
    gamepadNoData: string
    gamepadDisconnected: string
    gamepadConnected: string
    gamepadGuideUnavailable: string
    gamepadTriggerLabel: string
    gamepadChangeTriggerAria: string
    gamepadRecordBtn: string
    gamepadRecording: string
    gamepadRecordHint: string
    gamepadRecordTimedOut: string
    gamepadCancelRecordAria: string
    gamepadResetTriggerAria: string
    gamepadDisableTrigger: string
    gamepadDisableTriggerAria: string
    gamepadPresetsLabel: string
    holdTriggerLabel: string
    holdInstant: string
    holdInstantHint: string
    vibrationLabel: string
    vibrationUnsupportedHint: string
    gamepadBindsTitle: string
    resetGamepadBindsAria: string
    unassigned: string
    gamepadGroups: Record<'Now Playing' | 'Discord' | 'Audio maestro', string>
    gamepadActions: Record<GamepadBindAction, string>
    gamepadOverlapHint: string
    discordNoData: string
    discordConnectedUser: (user: string) => string
    discordConnected: string
    discordAuthorizing: string
    discordNeedsAuth: string
    discordUnconfigured: string
    discordClosed: string
    discordGuideToggle: string
    discordGuideStep1: string
    openPortalAria: string
    openPortal: string
    discordGuideStep2Prefix: string
    discordGuideStep2Middle: string
    copyLocalhostAria: string
    copied: string
    copyUrl: string
    discordGuideStep3Prefix: string
    discordGuideStep3And: string
    discordGuideStep3Suffix: string
    clientIdPlaceholder: string
    clientSecretSavedPlaceholder: string
    clientSecretPlaceholder: string
    saveDiscordAria: string
    connectDiscordAria: string
    authorizingShort: string
    reauthorize: string
    connectDiscord: string
    disconnectDiscordAria: string
    disconnect: string
    feedbackMissingClientId: string
    feedbackNumericClientId: string
    feedbackMissingSecret: string
    feedbackSavedEncrypted: string
    feedbackCopyManually: string
    guildsLoadError: string
    selectCommunities: string
    reloadCommunitiesAria: string
    pinnedQuickChannels: string
    loadingCommunities: string
    noCommunitiesFound: string
    watchCommunityAria: (name: string) => string
    viewChannelsAria: (name: string) => string
    channels: string
    loadingVoiceChannels: string
    noVoiceChannels: string
    pinChannelAria: (name: string) => string
    unpinChannelAria: (name: string) => string
    pinned: string
    pin: string
    dpapiHint: string
    autostartTitle: string
    autostartHint: string
    autostartFallbackError: string
  }
}

export const TRANSLATIONS: Record<Language, Translations> = {
  es: {
    quickBar: {
      settings: 'Ajustes',
      editGrid: 'Editar cuadrícula',
      closeMenu: 'Cerrar menú',
      currentTime: 'Hora actual',
    },
    nowPlaying: {
      title: 'Now Playing',
      nothingPlaying: 'Sin reproducción',
      noActivePlayer: 'Ningún reproductor activo',
      coverArtAlt: (title) => `Carátula de ${title || 'reproducción actual'}`,
      trackProgress: 'Progreso de la pista',
      previousTrack: 'Pista anterior',
      pause: 'Pausar',
      play: 'Reproducir',
      nextTrack: 'Pista siguiente',
      volume: 'Volumen',
    },
    audio: {
      title: 'Audio',
      master: 'Maestro',
      masterVolume: 'Volumen maestro',
      unmuteMaster: 'Activar audio maestro',
      muteMaster: 'Silenciar audio maestro',
      appVolume: (name) => `Volumen de ${name}`,
      unmuteApp: (name) => `Activar ${name}`,
      muteApp: (name) => `Silenciar ${name}`,
    },
    discord: {
      title: 'Chat',
      disconnectedTitle: 'Discord no está abierto',
      disconnectedHint: 'Abre Discord en tu escritorio para controlar tus llamadas desde aquí.',
      unconfiguredTitle: 'Configura Discord',
      needsAuthTitle: 'Autoriza Discord',
      unconfiguredHint: 'Añade tu Client ID y Secret en Ajustes.',
      needsAuthHint: 'Conecta tu cuenta desde Ajustes para activar el control de voz.',
      openSettingsAria: 'Abrir ajustes de Discord',
      settingsBtn: 'Ajustes',
      authorizingTitle: 'Autorizando en Discord…',
      authorizingHint: 'Acepta la solicitud en la ventana de Discord.',
      noChannelTitle: 'Sin llamada activa',
      noChannelPickHint: 'Elige una sala rápida para entrar.',
      noChannelJoinHint: 'Únete a un canal de voz en Discord.',
      quickChannels: 'Canales rápidos',
      refreshQuickChannels: 'Actualizar canales rápidos',
      empty: 'Vacío',
      joinChannelAria: (name) => `Entrar en ${name}`,
      privateCall: 'Llamada privada',
      voiceChannelFallback: 'Canal de voz',
      allBtn: 'Todos',
      openAllPanel: 'Ver todas las salas activas',
      unmuteMic: 'Activar micrófono',
      muteMic: 'Silenciar micrófono',
      undeafen: 'Desensordecer',
      deafen: 'Ensordecer',
      leaveCall: 'Salir de la llamada',
      reconnecting: 'Reconectando',
      reconnectingAria: 'Reconectando voz',
      pingAria: (ms) => `Latencia de voz ${ms} ms`,
      switchChannelAria: 'Cambiar canal de voz',
      switchBtn: 'Cambiar',
      you: 'Tú',
      memberMuted: (name) => `${name} silenciado`,
      memberDeafened: (name) => `${name} ensordecido`,
      unmuteMember: (name) => `Activar sonido de ${name}`,
      muteMember: (name) => `Silenciar a ${name}`,
      memberVolume: (name) => `Volumen de ${name}`,
    },
    activeDrawer: {
      title: 'Salas activas',
      refreshAria: 'Actualizar salas activas',
      backBtn: 'Atrás',
      backToChatAria: 'Volver a Chat',
      noGuildsTitle: 'Sin comunidades seleccionadas',
      noGuildsHint:
        'Elige hasta 8 servidores en Ajustes → Discord para ver aquí solo las salas con gente conectada.',
      selectGuildsAria: 'Seleccionar comunidades en Ajustes',
      openSettingsBtn: 'Abrir Ajustes',
      loading: 'Buscando salas con gente…',
      emptyTitle: 'Ninguna sala activa ahora',
      emptyHint: 'Solo aparecen los canales de voz con al menos una persona conectada.',
      serverFallback: 'Servidor',
      pinChannelAria: (name) => `Fijar canal ${name}`,
      unpinChannelAria: (name) => `Desfijar canal ${name}`,
      joinChannelAria: (name) => `Entrar en ${name}`,
      here: 'Aquí',
      join: 'Entrar',
    },
    gridEditor: {
      title: 'Editar cuadrícula',
      subtitle: 'Reordena, muestra u oculta widgets',
      doneAria: 'Finalizar edición',
      done: 'Listo',
      pinnedHeader: 'Fijo (cabecera)',
      moveUp: (title) => `Subir ${title}`,
      moveDown: (title) => `Bajar ${title}`,
      hide: (title) => `Ocultar ${title}`,
      show: (title) => `Mostrar ${title}`,
    },
    settings: {
      title: 'Ajustes',
      back: 'Volver',
      appearance: 'Apariencia',
      resetAppearanceAria: 'Restablecer apariencia',
      reset: 'Restablecer',
      language: 'Idioma',
      spanish: 'Español',
      english: 'English',
      theme: 'Tema',
      themes: {
        system: 'Sistema',
        light: 'Claro',
        dark: 'Oscuro',
      },
      accentColor: 'Color de acento',
      accentAria: (label) => `Acento ${label}`,
      accents: {
        dynamic: 'Dinámico',
        violet: 'Violeta',
        cyan: 'Cian',
        emerald: 'Esmeralda',
        amber: 'Ámbar',
        rose: 'Coral',
      },
      iconStyle: 'Estilo de iconos',
      iconStyles: {
        tactile: 'Táctil',
        console: 'Consola',
        thin: 'Fino',
      },
      typography: 'Tipografía',
      typographyAria: (label) => `Tipografía ${label}`,
      fontSubtitles: {
        sora: 'Consola',
        exo2: 'Futurista',
        michroma: 'Hi-Fi',
        geist: 'Minimal',
      },
      nowPlaying: 'Now Playing',
      detectPlayersAria: 'Detectar reproductores activos',
      detect: 'Detectar',
      mediaSourceModeAria: 'Modo de fuente de Now Playing',
      mediaModes: {
        auto: {
          label: 'Detectable',
          hint: 'Muestra el reproductor que decida Windows.',
        },
        selected: {
          label: 'Seleccionable',
          hint: 'Muestra únicamente la app elegida.',
        },
        priority: {
          label: 'Prioridad',
          hint: 'Elige la primera app abierta según tu orden (con respaldo automático).',
        },
      },
      mediaPlayingTag: 'reproduciendo',
      mediaDetectedTag: 'detectada',
      fixedApp: 'Aplicación fija',
      fixedAppAria: 'Aplicación fija de Now Playing',
      priorityEmptyHint: 'Añade aplicaciones abajo para definir tu orden de preferencia.',
      movePriorityUp: (label) => `Subir prioridad de ${label}`,
      movePriorityDown: (label) => `Bajar prioridad de ${label}`,
      removePriority: (label) => `Quitar ${label} de prioridad`,
      addPriorityAria: 'Añadir aplicación a la lista de prioridad',
      addPriorityPlaceholder: '+ Añadir aplicación a la lista…',
      profiles: 'Perfiles',
      profilesSaved: (count) => `${count} guardado${count > 1 ? 's' : ''}`,
      activeProfile: 'Perfil activo',
      selectActiveProfileAria: 'Seleccionar perfil activo',
      newNamePlaceholder: 'Nuevo nombre',
      profileNamePlaceholder: 'Nombre del perfil',
      save: 'Guardar',
      cancel: 'Cancelar',
      create: 'Crear',
      newProfileAria: 'Nuevo perfil',
      newProfileBtn: '+ Nuevo',
      duplicateProfileAria: 'Duplicar perfil',
      duplicate: 'Duplicar',
      renameProfileAria: 'Renombrar perfil',
      rename: 'Renombrar',
      deleteProfileAria: 'Eliminar perfil',
      delete: 'Eliminar',
      globalShortcuts: 'Atajos globales',
      resetShortcutsAria: 'Restablecer atajos globales',
      openMenu: 'Abrir menú',
      alternative: 'Alternativo',
      changeShortcutAria: (label) => `Cambiar atajo ${label}`,
      disableShortcutAria: (label) => `Desactivar atajo ${label}`,
      pressKeys: 'Pulsa teclas…',
      disabled: 'Desactivado',
      clear: 'Quitar',
      gamepad: 'Mando',
      gamepadTriggerSummary: (combo, holdLabel) => `${combo} (${holdLabel})`,
      captureShortcutHint:
        'Pulsa una tecla F1–F12 o combinación con Ctrl/Alt/Shift (Esc cancela).',
      gamepadNoData: 'Sin datos',
      gamepadDisconnected: 'Mando no conectado',
      gamepadConnected: 'Mando conectado',
      gamepadGuideUnavailable: 'Conectado (usa Start, botón guía no disponible)',
      gamepadTriggerLabel: 'Botón o combinación para abrir',
      gamepadChangeTriggerAria: 'Grabar botón o combinación del mando',
      gamepadRecordBtn: 'Grabar',
      gamepadRecording: 'Pulsa en tu mando…',
      gamepadRecordHint:
        'Pulsa de 1 a 3 botones simultáneos en tu mando y suéltalos (Esc cancela).',
      gamepadRecordTimedOut: 'Tiempo agotado sin pulsar ningún botón en el mando.',
      gamepadCancelRecordAria: 'Cancelar grabación de mando',
      gamepadResetTriggerAria: 'Restablecer botón de apertura del mando',
      gamepadDisableTrigger: 'Desactivar',
      gamepadDisableTriggerAria: 'Desactivar apertura con mando',
      gamepadPresetsLabel: 'Preajustes',
      holdTriggerLabel: 'Tiempo de pulsación',
      holdInstant: 'Instantáneo',
      holdInstantHint: 'A 0 s el menú se abre al toque (recomendado en combinaciones).',
      vibrationLabel: 'Vibración al abrir y cerrar',
      vibrationUnsupportedHint: 'Disponible en mandos XInput (Xbox o emulados).',
      gamepadBindsTitle: 'Atajos de mando (menú abierto)',
      resetGamepadBindsAria: 'Restablecer botones de mando',
      unassigned: 'Sin asignar',
      gamepadGroups: {
        'Now Playing': 'Now Playing',
        Discord: 'Discord',
        'Audio maestro': 'Audio maestro',
      },
      gamepadActions: {
        mediaToggle: 'Pausar / continuar',
        mediaPrevious: 'Pista anterior',
        mediaNext: 'Pista siguiente',
        discordMute: 'Mutear micrófono',
        discordDeafen: 'Ensordecer',
        discordLeave: 'Colgar llamada',
        masterMute: 'Silenciar / activar audio',
      },
      gamepadOverlapHint:
        'Compatible con Xbox, PlayStation (DualShock 4 / DualSense), Nintendo Switch Pro y mandos HID genéricos. Para evitar solapamientos con el botón PS/Xbox/Home, desactiva el botón guía en Xbox Game Bar y en Steam.',
      discordNoData: 'Sin datos',
      discordConnectedUser: (user) => `Conectado (${user})`,
      discordConnected: 'Conectado',
      discordAuthorizing: 'Autorizando en Discord…',
      discordNeedsAuth: 'Pendiente de autorizar',
      discordUnconfigured: 'Sin configurar',
      discordClosed: 'Discord cerrado',
      discordGuideToggle: 'Guía rápida de vinculación (Local RPC)',
      discordGuideStep1: '1. Crea una app en Discord Developer Portal.',
      openPortalAria: 'Abrir Discord Developer Portal',
      openPortal: 'Abrir portal',
      discordGuideStep2Prefix: '2. En ',
      discordGuideStep2Middle: ' añade ',
      copyLocalhostAria: 'Copiar http://localhost',
      copied: 'Copiado',
      copyUrl: 'Copiar URL',
      discordGuideStep3Prefix: '3. Pega tu ',
      discordGuideStep3And: ' y ',
      discordGuideStep3Suffix: ' abajo, pulsa Guardar y luego Conectar.',
      clientIdPlaceholder: 'Ej. 123456789012345678',
      clientSecretSavedPlaceholder: 'Guardado cifrado (déjalo vacío para mantenerlo)',
      clientSecretPlaceholder: 'Pega tu Client Secret',
      saveDiscordAria: 'Guardar credenciales de Discord',
      connectDiscordAria: 'Conectar con Discord',
      authorizingShort: 'Autorizando…',
      reauthorize: 'Reautorizar',
      connectDiscord: 'Conectar con Discord',
      disconnectDiscordAria: 'Desconectar Discord',
      disconnect: 'Desconectar',
      feedbackMissingClientId: 'Introduce el Client ID de tu app de Discord.',
      feedbackNumericClientId: 'El Client ID debe contener solo dígitos numéricos.',
      feedbackMissingSecret: 'Introduce el Client Secret la primera vez.',
      feedbackSavedEncrypted: 'Credenciales guardadas de forma cifrada.',
      feedbackCopyManually: 'Copia manualmente: http://localhost',
      guildsLoadError: 'No se pudieron cargar las comunidades.',
      selectCommunities: 'Seleccionar comunidades',
      reloadCommunitiesAria: 'Recargar comunidades de Discord',
      pinnedQuickChannels: 'Canales rápidos fijados:',
      loadingCommunities: 'Cargando comunidades…',
      noCommunitiesFound: 'No se encontraron comunidades en Discord.',
      watchCommunityAria: (name) => `Vigilar comunidad ${name}`,
      viewChannelsAria: (name) => `Ver canales de ${name}`,
      channels: 'Canales',
      loadingVoiceChannels: 'Cargando canales de voz…',
      noVoiceChannels: 'Sin canales de voz accesibles.',
      pinChannelAria: (name) => `Fijar canal ${name}`,
      unpinChannelAria: (name) => `Desfijar canal ${name}`,
      pinned: 'Fijado',
      pin: 'Fijar',
      dpapiHint: 'Las credenciales se guardan cifradas localmente con Windows DPAPI.',
      autostartTitle: 'Inicio con Windows',
      autostartHint: 'Arranca Zoun oculto en la bandeja al iniciar sesión.',
      autostartFallbackError: 'No se pudo actualizar el inicio con Windows.',
    },
  },
  en: {
    quickBar: {
      settings: 'Settings',
      editGrid: 'Edit grid',
      closeMenu: 'Close menu',
      currentTime: 'Current time',
    },
    nowPlaying: {
      title: 'Now Playing',
      nothingPlaying: 'Nothing playing',
      noActivePlayer: 'No active player',
      coverArtAlt: (title) => `Cover art for ${title || 'current playback'}`,
      trackProgress: 'Track progress',
      previousTrack: 'Previous track',
      pause: 'Pause',
      play: 'Play',
      nextTrack: 'Next track',
      volume: 'Volume',
    },
    audio: {
      title: 'Audio',
      master: 'Master',
      masterVolume: 'Master volume',
      unmuteMaster: 'Unmute master audio',
      muteMaster: 'Mute master audio',
      appVolume: (name) => `${name} volume`,
      unmuteApp: (name) => `Unmute ${name}`,
      muteApp: (name) => `Mute ${name}`,
    },
    discord: {
      title: 'Chat',
      disconnectedTitle: "Discord isn't open",
      disconnectedHint: 'Open Discord on your desktop to control your calls from here.',
      unconfiguredTitle: 'Set up Discord',
      needsAuthTitle: 'Authorize Discord',
      unconfiguredHint: 'Add your Client ID and Secret in Settings.',
      needsAuthHint: 'Connect your account from Settings to enable voice controls.',
      openSettingsAria: 'Open Discord settings',
      settingsBtn: 'Settings',
      authorizingTitle: 'Authorizing in Discord…',
      authorizingHint: 'Accept the request in the Discord window.',
      noChannelTitle: 'No active call',
      noChannelPickHint: 'Pick a quick channel to join.',
      noChannelJoinHint: 'Join a voice channel in Discord.',
      quickChannels: 'Quick channels',
      refreshQuickChannels: 'Refresh quick channels',
      empty: 'Empty',
      joinChannelAria: (name) => `Join ${name}`,
      privateCall: 'Private call',
      voiceChannelFallback: 'Voice channel',
      allBtn: 'All',
      openAllPanel: 'View all active rooms',
      unmuteMic: 'Unmute microphone',
      muteMic: 'Mute microphone',
      undeafen: 'Undeafen',
      deafen: 'Deafen',
      leaveCall: 'Leave call',
      reconnecting: 'Reconnecting',
      reconnectingAria: 'Reconnecting voice',
      pingAria: (ms) => `Voice latency ${ms} ms`,
      switchChannelAria: 'Switch voice channel',
      switchBtn: 'Switch',
      you: 'You',
      memberMuted: (name) => `${name} muted`,
      memberDeafened: (name) => `${name} deafened`,
      unmuteMember: (name) => `Unmute ${name}`,
      muteMember: (name) => `Mute ${name}`,
      memberVolume: (name) => `${name} volume`,
    },
    activeDrawer: {
      title: 'Active rooms',
      refreshAria: 'Refresh active rooms',
      backBtn: 'Back',
      backToChatAria: 'Back to Chat',
      noGuildsTitle: 'No servers selected',
      noGuildsHint:
        'Choose up to 8 servers in Settings → Discord to see only voice rooms with people in them.',
      selectGuildsAria: 'Select servers in Settings',
      openSettingsBtn: 'Open Settings',
      loading: 'Looking for active rooms…',
      emptyTitle: 'No active rooms right now',
      emptyHint: 'Only voice channels with at least one person connected are shown.',
      serverFallback: 'Server',
      pinChannelAria: (name) => `Pin channel ${name}`,
      unpinChannelAria: (name) => `Unpin channel ${name}`,
      joinChannelAria: (name) => `Join ${name}`,
      here: 'Here',
      join: 'Join',
    },
    gridEditor: {
      title: 'Edit grid',
      subtitle: 'Reorder, show, or hide widgets',
      doneAria: 'Finish editing',
      done: 'Done',
      pinnedHeader: 'Pinned (header)',
      moveUp: (title) => `Move ${title} up`,
      moveDown: (title) => `Move ${title} down`,
      hide: (title) => `Hide ${title}`,
      show: (title) => `Show ${title}`,
    },
    settings: {
      title: 'Settings',
      back: 'Back',
      appearance: 'Appearance',
      resetAppearanceAria: 'Reset appearance',
      reset: 'Reset',
      language: 'Language',
      spanish: 'Español',
      english: 'English',
      theme: 'Theme',
      themes: {
        system: 'System',
        light: 'Light',
        dark: 'Dark',
      },
      accentColor: 'Accent color',
      accentAria: (label) => `Accent ${label}`,
      accents: {
        dynamic: 'Dynamic',
        violet: 'Violet',
        cyan: 'Cyan',
        emerald: 'Emerald',
        amber: 'Amber',
        rose: 'Rose',
      },
      iconStyle: 'Icon style',
      iconStyles: {
        tactile: 'Tactile',
        console: 'Console',
        thin: 'Thin',
      },
      typography: 'Typography',
      typographyAria: (label) => `Font ${label}`,
      fontSubtitles: {
        sora: 'Console',
        exo2: 'Futuristic',
        michroma: 'Hi-Fi',
        geist: 'Minimal',
      },
      nowPlaying: 'Now Playing',
      detectPlayersAria: 'Detect active players',
      detect: 'Detect',
      mediaSourceModeAria: 'Now Playing source mode',
      mediaModes: {
        auto: {
          label: 'Auto',
          hint: 'Shows the player chosen by Windows.',
        },
        selected: {
          label: 'Selected',
          hint: 'Shows only the selected app.',
        },
        priority: {
          label: 'Priority',
          hint: 'Picks the first open app in your order (with automatic fallback).',
        },
      },
      mediaPlayingTag: 'playing',
      mediaDetectedTag: 'detected',
      fixedApp: 'Fixed app',
      fixedAppAria: 'Now Playing fixed app',
      priorityEmptyHint: 'Add apps below to define your priority order.',
      movePriorityUp: (label) => `Move ${label} up in priority`,
      movePriorityDown: (label) => `Move ${label} down in priority`,
      removePriority: (label) => `Remove ${label} from priority`,
      addPriorityAria: 'Add app to priority list',
      addPriorityPlaceholder: '+ Add app to list…',
      profiles: 'Profiles',
      profilesSaved: (count) => `${count} saved`,
      activeProfile: 'Active profile',
      selectActiveProfileAria: 'Select active profile',
      newNamePlaceholder: 'New name',
      profileNamePlaceholder: 'Profile name',
      save: 'Save',
      cancel: 'Cancel',
      create: 'Create',
      newProfileAria: 'New profile',
      newProfileBtn: '+ New',
      duplicateProfileAria: 'Duplicate profile',
      duplicate: 'Duplicate',
      renameProfileAria: 'Rename profile',
      rename: 'Rename',
      deleteProfileAria: 'Delete profile',
      delete: 'Delete',
      globalShortcuts: 'Global shortcuts',
      resetShortcutsAria: 'Reset global shortcuts',
      openMenu: 'Open menu',
      alternative: 'Alternative',
      changeShortcutAria: (label) => `Change shortcut ${label}`,
      disableShortcutAria: (label) => `Disable shortcut ${label}`,
      pressKeys: 'Press keys…',
      disabled: 'Disabled',
      clear: 'Clear',
      gamepad: 'Gamepad',
      gamepadTriggerSummary: (combo, holdLabel) => `${combo} (${holdLabel})`,
      captureShortcutHint: 'Press F1–F12 or a Ctrl/Alt/Shift combo (Esc cancels).',
      gamepadNoData: 'No data',
      gamepadDisconnected: 'Controller disconnected',
      gamepadConnected: 'Controller connected',
      gamepadGuideUnavailable: 'Connected (use Start, guide button unavailable)',
      gamepadTriggerLabel: 'Button or combo to open',
      gamepadChangeTriggerAria: 'Record controller button or combo',
      gamepadRecordBtn: 'Record',
      gamepadRecording: 'Press on controller…',
      gamepadRecordHint:
        'Press 1 to 3 buttons simultaneously on your controller and release (Esc cancels).',
      gamepadRecordTimedOut: 'Timed out waiting for controller input.',
      gamepadCancelRecordAria: 'Cancel controller recording',
      gamepadResetTriggerAria: 'Reset controller open trigger',
      gamepadDisableTrigger: 'Disable',
      gamepadDisableTriggerAria: 'Disable opening with controller',
      gamepadPresetsLabel: 'Presets',
      holdTriggerLabel: 'Hold duration',
      holdInstant: 'Instant',
      holdInstantHint: 'At 0 s the menu opens on tap (recommended for button combos).',
      vibrationLabel: 'Vibration on open and close',
      vibrationUnsupportedHint: 'Available on XInput controllers (Xbox or emulated).',
      gamepadBindsTitle: 'Gamepad shortcuts (menu open)',
      resetGamepadBindsAria: 'Reset gamepad buttons',
      unassigned: 'Unassigned',
      gamepadGroups: {
        'Now Playing': 'Now Playing',
        Discord: 'Discord',
        'Audio maestro': 'Master audio',
      },
      gamepadActions: {
        mediaToggle: 'Play / pause',
        mediaPrevious: 'Previous track',
        mediaNext: 'Next track',
        discordMute: 'Mute microphone',
        discordDeafen: 'Deafen',
        discordLeave: 'Leave call',
        masterMute: 'Mute / unmute audio',
      },
      gamepadOverlapHint:
        'Works with Xbox, PlayStation (DualShock 4 / DualSense), Nintendo Switch Pro, and generic HID controllers. To avoid overlaps with the PS/Xbox/Home button, disable the guide button in Xbox Game Bar and Steam.',
      discordNoData: 'No data',
      discordConnectedUser: (user) => `Connected (${user})`,
      discordConnected: 'Connected',
      discordAuthorizing: 'Authorizing in Discord…',
      discordNeedsAuth: 'Authorization required',
      discordUnconfigured: 'Not configured',
      discordClosed: 'Discord closed',
      discordGuideToggle: 'Quick setup guide (Local RPC)',
      discordGuideStep1: '1. Create an app in Discord Developer Portal.',
      openPortalAria: 'Open Discord Developer Portal',
      openPortal: 'Open portal',
      discordGuideStep2Prefix: '2. Under ',
      discordGuideStep2Middle: ' add ',
      copyLocalhostAria: 'Copy http://localhost',
      copied: 'Copied',
      copyUrl: 'Copy URL',
      discordGuideStep3Prefix: '3. Paste your ',
      discordGuideStep3And: ' and ',
      discordGuideStep3Suffix: ' below, click Save, then Connect.',
      clientIdPlaceholder: 'e.g. 123456789012345678',
      clientSecretSavedPlaceholder: 'Saved encrypted (leave blank to keep)',
      clientSecretPlaceholder: 'Paste your Client Secret',
      saveDiscordAria: 'Save Discord credentials',
      connectDiscordAria: 'Connect to Discord',
      authorizingShort: 'Authorizing…',
      reauthorize: 'Reauthorize',
      connectDiscord: 'Connect to Discord',
      disconnectDiscordAria: 'Disconnect Discord',
      disconnect: 'Disconnect',
      feedbackMissingClientId: 'Enter your Discord app Client ID.',
      feedbackNumericClientId: 'Client ID must contain digits only.',
      feedbackMissingSecret: 'Enter the Client Secret the first time.',
      feedbackSavedEncrypted: 'Credentials saved encrypted.',
      feedbackCopyManually: 'Copy manually: http://localhost',
      guildsLoadError: 'Could not load servers.',
      selectCommunities: 'Select servers',
      reloadCommunitiesAria: 'Reload Discord servers',
      pinnedQuickChannels: 'Pinned quick channels:',
      loadingCommunities: 'Loading servers…',
      noCommunitiesFound: 'No Discord servers found.',
      watchCommunityAria: (name) => `Watch server ${name}`,
      viewChannelsAria: (name) => `View channels in ${name}`,
      channels: 'Channels',
      loadingVoiceChannels: 'Loading voice channels…',
      noVoiceChannels: 'No accessible voice channels.',
      pinChannelAria: (name) => `Pin channel ${name}`,
      unpinChannelAria: (name) => `Unpin channel ${name}`,
      pinned: 'Pinned',
      pin: 'Pin',
      dpapiHint: 'Credentials are stored locally encrypted with Windows DPAPI.',
      autostartTitle: 'Launch at startup',
      autostartHint: 'Start Zoun hidden in the system tray at sign-in.',
      autostartFallbackError: 'Could not update Windows startup setting.',
    },
  },
}

interface I18nContextValue {
  language: Language
  t: Translations
}

const I18nContext = createContext<I18nContextValue>({
  language: 'es',
  t: TRANSLATIONS.es,
})

export function LanguageProvider({
  language,
  children,
}: {
  language: Language
  children: ReactNode
}) {
  return (
    <I18nContext.Provider value={{ language, t: TRANSLATIONS[language] }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext)
}
