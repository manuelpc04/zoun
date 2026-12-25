/// Cliente persistente de Discord Local RPC/IPC sobre Named Pipes de Windows.
///
/// Gestiona el handshake, el flujo OAuth2 local (`AUTHORIZE` -> intercambio de token
/// -> `AUTHENTICATE`), las suscripciones de voz en tiempo real, los controles de
/// llamada (mute, deafen, colgar, volumen/muteo por usuario) y la emisión de
/// eventos `quickbar://discord-state` al frontend.
use std::{
    collections::HashMap,
    fs::{File, OpenOptions},
    io::{Read, Write},
    sync::{
        Arc, LazyLock, Mutex,
        mpsc::{self, Sender},
    },
    thread,
    time::{Duration, Instant},
};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter};

#[cfg(target_os = "windows")]
use std::os::windows::io::AsRawHandle;
#[cfg(target_os = "windows")]
use windows::{
    Win32::{
        Foundation::{HANDLE, HWND},
        System::Pipes::PeekNamedPipe,
        UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL},
    },
    core::{PCWSTR, w},
};

use crate::discord_auth::{
    DiscordAuthInfoDto, DiscordCredentials, exchange_oauth_code, load_credentials,
    now_unix_secs, refresh_oauth_token, save_credentials,
};

pub const DISCORD_STATE_EVENT: &str = "quickbar://discord-state";
const RPC_SCOPES: &[&str] = &["rpc", "rpc.voice.read", "rpc.voice.write", "identify"];
const RPC_REQUEST_TIMEOUT: Duration = Duration::from_secs(4);
const DISCORD_DM_CHANNEL_TYPE: i64 = 1;
const DISCORD_VOICE_CHANNEL_TYPE: i64 = 2;
const DISCORD_GROUP_DM_CHANNEL_TYPE: i64 = 3;
const PRIVATE_CALL_FALLBACK_NAME: &str = "Llamada privada";
const MAX_CHANNEL_PREVIEWS: usize = 5;
const MAX_WATCHED_GUILDS: usize = 8;
const ACTIVE_CHANNELS_CACHE_SECS: u64 = 6;

const OPCODE_HANDSHAKE: u32 = 0;
const OPCODE_FRAME: u32 = 1;
const OPCODE_CLOSE: u32 = 2;
const OPCODE_PING: u32 = 3;
const OPCODE_PONG: u32 = 4;

const IDLE_POLL_MS: u64 = 25;
const RECONNECT_DELAY_SECS: u64 = 2;

const MEMBER_COLORS: &[&str] = &[
    "#6366f1", "#ec4899", "#14b8a6", "#f59e0b", "#8b5cf6", "#06b6d4", "#f43f5e", "#22c55e",
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiscordMemberDto {
    pub id: String,
    pub name: String,
    pub color: String,
    pub avatar_url: Option<String>,
    pub speaking: bool,
    pub muted: bool,
    pub deafened: bool,
    pub local_muted: bool,
    pub is_self: bool,
    pub volume: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiscordVoiceStateDto {
    /// "disconnected" | "unconfigured" | "needs-auth" | "authorizing" | "no-channel" | "connected"
    pub status: String,
    pub channel_id: Option<String>,
    pub channel_name: Option<String>,
    pub guild_name: Option<String>,
    #[serde(default)]
    pub is_private: bool,
    #[serde(default)]
    pub name_is_fallback: bool,
    pub members: Vec<DiscordMemberDto>,
    pub self_muted: bool,
    pub self_deafened: bool,
    pub connection_state: Option<String>,
    pub ping_ms: Option<u32>,
    pub user_name: Option<String>,
    pub last_error: Option<String>,
}

impl Default for DiscordVoiceStateDto {
    fn default() -> Self {
        Self {
            status: "disconnected".to_string(),
            channel_id: None,
            channel_name: None,
            guild_name: None,
            is_private: false,
            name_is_fallback: false,
            members: Vec::new(),
            self_muted: false,
            self_deafened: false,
            connection_state: None,
            ping_ms: None,
            user_name: None,
            last_error: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiscordGuildDto {
    pub id: String,
    pub name: String,
    pub icon_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiscordVoiceChannelSummaryDto {
    pub id: String,
    pub name: String,
    pub guild_id: String,
    pub guild_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiscordChannelPreviewMemberDto {
    pub id: String,
    pub name: String,
    pub color: String,
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiscordChannelPreviewDto {
    pub id: String,
    pub name: String,
    pub guild_id: Option<String>,
    pub guild_name: Option<String>,
    #[serde(default)]
    pub is_private: bool,
    #[serde(default)]
    pub name_is_fallback: bool,
    pub members: Vec<DiscordChannelPreviewMemberDto>,
}

#[derive(Debug)]
enum DiscordAction {
    SaveCredentials {
        client_id: String,
        client_secret: Option<String>,
    },
    StartAuthorize,
    Disconnect,
    SetMute(bool),
    SetDeafen(bool),
    LeaveVoice,
    JoinVoice(String),
    SetMemberVolume {
        user_id: String,
        volume: u32,
    },
    SetMemberMute {
        user_id: String,
        muted: bool,
    },
    RpcRequest {
        cmd: String,
        args: Value,
        reply: mpsc::Sender<Result<Value, String>>,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum PendingKind {
    Authorize,
    Authenticate { retried_refresh: bool },
    GetVoiceSettings,
    GetSelectedVoiceChannel,
    GetGuild,
    VoiceCommand,
}

struct SharedState {
    voice: DiscordVoiceStateDto,
    creds: DiscordCredentials,
    authorized: bool,
}

impl SharedState {
    fn new() -> Self {
        let creds = load_credentials();
        let user_name = creds.user_name.clone();
        Self {
            voice: DiscordVoiceStateDto {
                user_name,
                ..Default::default()
            },
            creds,
            authorized: false,
        }
    }

    fn auth_info(&self) -> DiscordAuthInfoDto {
        DiscordAuthInfoDto {
            client_id: self.creds.client_id.clone(),
            has_client_secret: !self.creds.client_secret.trim().is_empty(),
            authorized: self.authorized,
            user_name: self
                .voice
                .user_name
                .clone()
                .or_else(|| self.creds.user_name.clone()),
            status: self.voice.status.clone(),
            last_error: self.voice.last_error.clone(),
        }
    }
}

static SHARED: LazyLock<Arc<Mutex<SharedState>>> =
    LazyLock::new(|| Arc::new(Mutex::new(SharedState::new())));

static ACTION_TX: LazyLock<Mutex<Option<Sender<DiscordAction>>>> =
    LazyLock::new(|| Mutex::new(None));

struct ActiveChannelsCacheEntry {
    guild_ids: Vec<String>,
    fetched_at: Instant,
    channels: Vec<DiscordChannelPreviewDto>,
}

static ACTIVE_CHANNELS_CACHE: LazyLock<Mutex<Option<ActiveChannelsCacheEntry>>> =
    LazyLock::new(|| Mutex::new(None));

/// Codifica una trama binaria de Discord IPC:
/// [4 bytes: Opcode little-endian][4 bytes: Longitud little-endian][N bytes: JSON UTF-8]
pub fn encode_frame(opcode: u32, payload: &str) -> Vec<u8> {
    let payload_bytes = payload.as_bytes();
    let length = payload_bytes.len() as u32;

    let mut buf = Vec::with_capacity(8 + payload_bytes.len());
    buf.extend_from_slice(&opcode.to_le_bytes());
    buf.extend_from_slice(&length.to_le_bytes());
    buf.extend_from_slice(payload_bytes);
    buf
}

/// Decodifica una trama binaria de Discord IPC si hay suficientes bytes.
pub fn decode_frame(buf: &[u8]) -> Result<Option<(u32, String, usize)>, String> {
    if buf.len() < 8 {
        return Ok(None);
    }

    let opcode = u32::from_le_bytes([buf[0], buf[1], buf[2], buf[3]]);
    let length = u32::from_le_bytes([buf[4], buf[5], buf[6], buf[7]]) as usize;

    let total_len = 8 + length;
    if buf.len() < total_len {
        return Ok(None);
    }

    let payload_slice = &buf[8..total_len];
    let payload_str = std::str::from_utf8(payload_slice)
        .map_err(|e| format!("Error decodificando payload UTF-8: {e}"))?
        .to_string();

    Ok(Some((opcode, payload_str, total_len)))
}

/// Intenta abrir el primer pipe disponible de Discord (de 0 a 9).
#[cfg(target_os = "windows")]
pub fn open_discord_pipe() -> Option<File> {
    for i in 0..10 {
        let pipe_name = format!(r"\\.\pipe\discord-ipc-{i}");
        if let Ok(file) = OpenOptions::new().read(true).write(true).open(&pipe_name) {
            return Some(file);
        }
    }
    None
}

#[cfg(not(target_os = "windows"))]
pub fn open_discord_pipe() -> Option<File> {
    None
}

/// Consulta cuántos bytes hay disponibles sin bloquear el hilo.
/// Devuelve `Err(())` si el pipe se ha cerrado o roto.
#[cfg(target_os = "windows")]
fn peek_pipe_available(file: &File) -> Result<usize, ()> {
    let handle = HANDLE(file.as_raw_handle());
    let mut available: u32 = 0;
    let ok = unsafe { PeekNamedPipe(handle, None, 0, None, Some(&mut available), None) };
    if ok.is_ok() {
        Ok(available as usize)
    } else {
        Err(())
    }
}

#[cfg(not(target_os = "windows"))]
fn peek_pipe_available(_file: &File) -> Result<usize, ()> {
    Err(())
}

/// Arranca el hilo de fondo persistente para Discord IPC.
pub fn start_worker(app_handle: AppHandle) {
    let (tx, rx) = mpsc::channel::<DiscordAction>();
    if let Ok(mut guard) = ACTION_TX.lock() {
        *guard = Some(tx);
    }

    thread::spawn(move || {
        let mut worker = DiscordWorker::new(app_handle);
        worker.run(rx);
    });
}

fn send_action(action: DiscordAction) -> Result<(), String> {
    let guard = ACTION_TX
        .lock()
        .map_err(|_| "No se pudo acceder al controlador de Discord".to_string())?;
    let Some(tx) = guard.as_ref() else {
        return Err("El servicio de Discord no está iniciado".to_string());
    };
    tx.send(action)
        .map_err(|_| "El servicio de Discord se detuvo".to_string())
}

struct DiscordWorker {
    app: AppHandle,
    pipe: Option<File>,
    read_buf: Vec<u8>,
    ready_received: bool,
    authenticated: bool,
    subscribed_channel_id: Option<String>,
    current_channel_has_fixed_name: bool,
    nonce_counter: u64,
    pending: HashMap<String, PendingKind>,
    pending_replies: HashMap<String, mpsc::Sender<Result<Value, String>>>,
    last_connect_attempt: Option<Instant>,
    last_emitted: Option<DiscordVoiceStateDto>,
}

impl DiscordWorker {
    fn new(app: AppHandle) -> Self {
        Self {
            app,
            pipe: None,
            read_buf: Vec::with_capacity(4096),
            ready_received: false,
            authenticated: false,
            subscribed_channel_id: None,
            current_channel_has_fixed_name: false,
            nonce_counter: 0,
            pending: HashMap::new(),
            pending_replies: HashMap::new(),
            last_connect_attempt: None,
            last_emitted: None,
        }
    }

    fn next_nonce(&mut self) -> String {
        self.nonce_counter = self.nonce_counter.wrapping_add(1);
        format!("qb-{}", self.nonce_counter)
    }

    fn emit_if_changed(&mut self) {
        let current = match SHARED.lock() {
            Ok(guard) => guard.voice.clone(),
            Err(_) => return,
        };
        if self.last_emitted.as_ref() != Some(&current) {
            self.last_emitted = Some(current.clone());
            let _ = self.app.emit(DISCORD_STATE_EVENT, current);
        }
    }

    fn update_state<F>(&mut self, updater: F)
    where
        F: FnOnce(&mut SharedState),
    {
        if let Ok(mut guard) = SHARED.lock() {
            updater(&mut guard);
        }
        self.emit_if_changed();
    }

    fn current_user_id(&self) -> Option<String> {
        SHARED.lock().ok().and_then(|g| g.creds.user_id.clone())
    }

    fn fail_pending_replies(&mut self, message: &str) {
        for (_, tx) in self.pending_replies.drain() {
            let _ = tx.send(Err(message.to_string()));
        }
    }

    fn drop_connection(&mut self, status: &str, error: Option<String>) {
        self.pipe = None;
        self.read_buf.clear();
        self.ready_received = false;
        self.authenticated = false;
        self.subscribed_channel_id = None;
        self.current_channel_has_fixed_name = false;
        self.pending.clear();
        self.fail_pending_replies("Conexión con Discord cerrada.");
        self.update_state(|shared| {
            shared.authorized = false;
            shared.voice.status = status.to_string();
            shared.voice.channel_id = None;
            shared.voice.channel_name = None;
            shared.voice.guild_name = None;
            shared.voice.is_private = false;
            shared.voice.name_is_fallback = false;
            shared.voice.connection_state = None;
            shared.voice.ping_ms = None;
            shared.voice.members.clear();
            shared.voice.last_error = error;
        });
    }

    fn write_frame(&mut self, opcode: u32, payload: &str) -> bool {
        let Some(pipe) = self.pipe.as_mut() else {
            return false;
        };
        let encoded = encode_frame(opcode, payload);
        if pipe.write_all(&encoded).is_err() || pipe.flush().is_err() {
            self.drop_connection("disconnected", None);
            return false;
        }
        true
    }

    fn send_rpc_command(&mut self, cmd: &str, args: Value, evt: Option<&str>, kind: Option<PendingKind>) {
        let nonce = self.next_nonce();
        let mut obj = json!({
            "cmd": cmd,
            "args": args,
            "nonce": nonce,
        });
        if let Some(evt_name) = evt
            && let Some(map) = obj.as_object_mut()
        {
            map.insert("evt".to_string(), Value::String(evt_name.to_string()));
        }
        if let Some(pending_kind) = kind {
            self.pending.insert(nonce, pending_kind);
        }
        self.write_frame(OPCODE_FRAME, &obj.to_string());
    }

    fn try_connect(&mut self) {
        if let Some(last) = self.last_connect_attempt
            && last.elapsed() < Duration::from_secs(RECONNECT_DELAY_SECS)
        {
            return;
        }
        self.last_connect_attempt = Some(Instant::now());

        let creds = match SHARED.lock() {
            Ok(guard) => guard.creds.clone(),
            Err(_) => return,
        };

        let Some(mut pipe) = open_discord_pipe() else {
            self.update_state(|shared| {
                shared.authorized = false;
                shared.voice.status = "disconnected".to_string();
                shared.voice.channel_id = None;
                shared.voice.channel_name = None;
                shared.voice.guild_name = None;
                shared.voice.is_private = false;
                shared.voice.name_is_fallback = false;
                shared.voice.connection_state = None;
                shared.voice.ping_ms = None;
                shared.voice.members.clear();
            });
            return;
        };

        if !creds.is_configured() {
            drop(pipe);
            self.update_state(|shared| {
                shared.authorized = false;
                shared.voice.status = "unconfigured".to_string();
                shared.voice.last_error = None;
            });
            return;
        }

        let handshake = json!({
            "v": 1,
            "client_id": creds.client_id.trim(),
        })
        .to_string();

        let encoded = encode_frame(OPCODE_HANDSHAKE, &handshake);
        if pipe.write_all(&encoded).is_err() || pipe.flush().is_err() {
            self.update_state(|shared| {
                shared.authorized = false;
                shared.voice.status = "disconnected".to_string();
            });
            return;
        }

        self.pipe = Some(pipe);
        self.read_buf.clear();
        self.ready_received = false;
        self.authenticated = false;
        self.subscribed_channel_id = None;
        self.current_channel_has_fixed_name = false;
        self.pending.clear();
    }

    fn send_authenticate(&mut self, access_token: &str, retried_refresh: bool) {
        self.send_rpc_command(
            "AUTHENTICATE",
            json!({ "access_token": access_token }),
            None,
            Some(PendingKind::Authenticate { retried_refresh }),
        );
    }

    fn send_authorize(&mut self) {
        let creds = match SHARED.lock() {
            Ok(guard) => guard.creds.clone(),
            Err(_) => return,
        };

        if !creds.is_configured() {
            self.update_state(|shared| {
                shared.voice.status = "unconfigured".to_string();
                shared.voice.last_error = Some(
                    "Configura Client ID y Client Secret de tu aplicación de Discord.".to_string(),
                );
            });
            return;
        }

        if self.pipe.is_none() {
            self.last_connect_attempt = None;
            self.try_connect();
            if self.pipe.is_none() {
                self.update_state(|shared| {
                    shared.voice.last_error = Some(
                        "Abre Discord en tu escritorio antes de conectar.".to_string(),
                    );
                });
                return;
            }
        }

        self.update_state(|shared| {
            shared.voice.status = "authorizing".to_string();
            shared.voice.last_error = None;
        });

        self.send_rpc_command(
            "AUTHORIZE",
            json!({
                "client_id": creds.client_id.trim(),
                "scopes": RPC_SCOPES,
            }),
            None,
            Some(PendingKind::Authorize),
        );
    }

    fn authenticate_with_stored_token(&mut self) {
        let mut creds = match SHARED.lock() {
            Ok(guard) => guard.creds.clone(),
            Err(_) => return,
        };

        if !creds.has_access_token() {
            self.update_state(|shared| {
                shared.authorized = false;
                shared.voice.status = "needs-auth".to_string();
            });
            return;
        }

        let now = now_unix_secs();
        if creds.is_token_expired(now)
            && let Some(refresh_token) = creds.refresh_token.clone()
        {
            match refresh_oauth_token(&creds.client_id, &creds.client_secret, &refresh_token) {
                Ok(resp) => {
                    creds.access_token = Some(resp.access_token.clone());
                    if let Some(new_refresh) = resp.refresh_token {
                        creds.refresh_token = Some(new_refresh);
                    }
                    creds.expires_at = Some(now_unix_secs().saturating_add(resp.expires_in));
                    let _ = save_credentials(&creds);
                    let access = resp.access_token;
                    self.update_state(|shared| {
                        shared.creds = creds;
                        shared.voice.last_error = None;
                    });
                    self.send_authenticate(&access, true);
                    return;
                }
                Err(err) => {
                    creds.clear_tokens();
                    let _ = save_credentials(&creds);
                    self.update_state(|shared| {
                        shared.creds = creds;
                        shared.authorized = false;
                        shared.voice.status = "needs-auth".to_string();
                        shared.voice.last_error = Some(err);
                    });
                    return;
                }
            }
        }

        if let Some(token) = creds.access_token.clone() {
            self.send_authenticate(&token, false);
        }
    }

    fn subscribe_global_voice_events(&mut self) {
        self.send_rpc_command("SUBSCRIBE", json!({}), Some("VOICE_CHANNEL_SELECT"), None);
        self.send_rpc_command("SUBSCRIBE", json!({}), Some("VOICE_SETTINGS_UPDATE"), None);
        self.send_rpc_command(
            "SUBSCRIBE",
            json!({}),
            Some("VOICE_CONNECTION_STATUS"),
            None,
        );
        self.send_rpc_command(
            "GET_VOICE_SETTINGS",
            json!({}),
            None,
            Some(PendingKind::GetVoiceSettings),
        );
        self.send_rpc_command(
            "GET_SELECTED_VOICE_CHANNEL",
            json!({}),
            None,
            Some(PendingKind::GetSelectedVoiceChannel),
        );
    }

    fn update_channel_subscriptions(&mut self, next_channel_id: Option<&str>) {
        const CHANNEL_EVENTS: &[&str] = &[
            "VOICE_STATE_CREATE",
            "VOICE_STATE_UPDATE",
            "VOICE_STATE_DELETE",
            "SPEAKING_START",
            "SPEAKING_STOP",
        ];

        if self.subscribed_channel_id.as_deref() == next_channel_id {
            return;
        }

        if let Some(prev_id) = self.subscribed_channel_id.take() {
            for evt in CHANNEL_EVENTS {
                self.send_rpc_command(
                    "UNSUBSCRIBE",
                    json!({ "channel_id": prev_id }),
                    Some(evt),
                    None,
                );
            }
        }

        if let Some(new_id) = next_channel_id {
            for evt in CHANNEL_EVENTS {
                self.send_rpc_command(
                    "SUBSCRIBE",
                    json!({ "channel_id": new_id }),
                    Some(evt),
                    None,
                );
            }
            self.subscribed_channel_id = Some(new_id.to_string());
        }
    }

    fn apply_selected_voice_channel(&mut self, data: &Value) {
        if data.is_null() {
            self.update_channel_subscriptions(None);
            self.current_channel_has_fixed_name = false;
            self.update_state(|shared| {
                shared.voice.status = "no-channel".to_string();
                shared.voice.channel_id = None;
                shared.voice.channel_name = None;
                shared.voice.guild_name = None;
                shared.voice.is_private = false;
                shared.voice.name_is_fallback = false;
                shared.voice.connection_state = None;
                shared.voice.ping_ms = None;
                shared.voice.members.clear();
            });
            return;
        }

        let channel_id = data.get("id").and_then(Value::as_str).map(String::from);
        let explicit_name = data
            .get("name")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty());
        let guild_id = data
            .get("guild_id")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from);
        let is_private = is_private_channel_payload(data, guild_id.as_deref());
        let self_id = self.current_user_id();

        let members = data
            .get("voice_states")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|vs| parse_voice_state_member(vs, self_id.as_deref()))
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();

        let (channel_name, name_is_fallback) = if is_private {
            let recipient_names = extract_recipient_names(data, self_id.as_deref());
            let other_member_names: Vec<String> = members
                .iter()
                .filter(|m| !m.is_self)
                .map(|m| m.name.clone())
                .collect();
            self.current_channel_has_fixed_name =
                explicit_name.is_some() || !recipient_names.is_empty();
            resolve_private_channel_title(explicit_name, &recipient_names, &other_member_names)
        } else {
            self.current_channel_has_fixed_name = true;
            (
                explicit_name
                    .map(String::from)
                    .unwrap_or_else(|| "Canal de voz".to_string()),
                false,
            )
        };

        self.update_channel_subscriptions(channel_id.as_deref());

        self.update_state(|shared| {
            shared.voice.status = "connected".to_string();
            shared.voice.channel_id = channel_id;
            shared.voice.channel_name = Some(channel_name);
            shared.voice.is_private = is_private;
            shared.voice.name_is_fallback = name_is_fallback;
            if is_private || guild_id.is_none() {
                shared.voice.guild_name = None;
            }
            shared.voice.members = members;
        });

        if !is_private && let Some(gid) = guild_id {
            self.send_rpc_command(
                "GET_GUILD",
                json!({ "guild_id": gid }),
                None,
                Some(PendingKind::GetGuild),
            );
        }
    }

    fn apply_voice_settings(&mut self, data: &Value) {
        let mute = data.get("mute").and_then(Value::as_bool);
        let deaf = data.get("deaf").and_then(Value::as_bool);
        self.update_state(|shared| {
            if let Some(m) = mute {
                shared.voice.self_muted = m;
            }
            if let Some(d) = deaf {
                shared.voice.self_deafened = d;
            }
        });
    }

    fn handle_dispatch(&mut self, evt: &str, data: &Value) {
        match evt {
            "READY" => {
                self.ready_received = true;
                if let Some(user_name) = extract_display_name(data.get("user")) {
                    self.update_state(|shared| {
                        shared.voice.user_name = Some(user_name);
                    });
                }
                self.authenticate_with_stored_token();
            }
            "VOICE_CHANNEL_SELECT" => {
                let channel_id = data.get("channel_id").and_then(Value::as_str);
                if channel_id.is_none() {
                    self.apply_selected_voice_channel(&Value::Null);
                } else {
                    self.send_rpc_command(
                        "GET_SELECTED_VOICE_CHANNEL",
                        json!({}),
                        None,
                        Some(PendingKind::GetSelectedVoiceChannel),
                    );
                }
            }
            "VOICE_SETTINGS_UPDATE" => {
                self.apply_voice_settings(data);
            }
            "VOICE_CONNECTION_STATUS" => {
                let (connection_state, ping_ms) = parse_voice_connection_status(data);
                self.update_state(|shared| {
                    if connection_state.as_deref() == Some("DISCONNECTED") {
                        shared.voice.connection_state = None;
                        shared.voice.ping_ms = None;
                    } else if shared.voice.status == "connected" {
                        shared.voice.connection_state = connection_state;
                        shared.voice.ping_ms = ping_ms;
                    }
                });
            }
            "VOICE_STATE_CREATE" | "VOICE_STATE_UPDATE" => {
                let self_id = self.current_user_id();
                let dynamic_private_name = !self.current_channel_has_fixed_name;
                if let Some(member) = parse_voice_state_member(data, self_id.as_deref()) {
                    self.update_state(|shared| {
                        if let Some(existing) =
                            shared.voice.members.iter_mut().find(|m| m.id == member.id)
                        {
                            let was_speaking = existing.speaking;
                            *existing = DiscordMemberDto {
                                speaking: was_speaking,
                                ..member
                            };
                        } else {
                            shared.voice.members.push(member);
                        }
                        if shared.voice.is_private && dynamic_private_name {
                            let other_names: Vec<String> = shared
                                .voice
                                .members
                                .iter()
                                .filter(|m| !m.is_self)
                                .map(|m| m.name.clone())
                                .collect();
                            if let Some(title) = format_private_call_title(&other_names) {
                                shared.voice.channel_name = Some(title);
                                shared.voice.name_is_fallback = false;
                            }
                        }
                    });
                }
            }
            "VOICE_STATE_DELETE" => {
                let dynamic_private_name = !self.current_channel_has_fixed_name;
                if let Some(user_id) = data.pointer("/user/id").and_then(Value::as_str) {
                    self.update_state(|shared| {
                        shared.voice.members.retain(|m| m.id != user_id);
                        if shared.voice.is_private && dynamic_private_name {
                            let other_names: Vec<String> = shared
                                .voice
                                .members
                                .iter()
                                .filter(|m| !m.is_self)
                                .map(|m| m.name.clone())
                                .collect();
                            if let Some(title) = format_private_call_title(&other_names) {
                                shared.voice.channel_name = Some(title);
                                shared.voice.name_is_fallback = false;
                            }
                        }
                    });
                }
            }
            "SPEAKING_START" => {
                if let Some(user_id) = data.get("user_id").and_then(Value::as_str) {
                    self.update_state(|shared| {
                        if let Some(member) =
                            shared.voice.members.iter_mut().find(|m| m.id == user_id)
                        {
                            member.speaking = true;
                        }
                    });
                }
            }
            "SPEAKING_STOP" => {
                if let Some(user_id) = data.get("user_id").and_then(Value::as_str) {
                    self.update_state(|shared| {
                        if let Some(member) =
                            shared.voice.members.iter_mut().find(|m| m.id == user_id)
                        {
                            member.speaking = false;
                        }
                    });
                }
            }
            _ => {}
        }
    }

    fn handle_frame(&mut self, opcode: u32, payload: &str) {
        match opcode {
            OPCODE_PING => {
                self.write_frame(OPCODE_PONG, payload);
                return;
            }
            OPCODE_CLOSE => {
                self.drop_connection("disconnected", None);
                return;
            }
            OPCODE_PONG => return,
            OPCODE_FRAME => {}
            _ => return,
        }

        let Ok(msg) = serde_json::from_str::<Value>(payload) else {
            return;
        };

        let cmd = msg.get("cmd").and_then(Value::as_str).unwrap_or("");
        let evt = msg.get("evt").and_then(Value::as_str).unwrap_or("");
        let nonce = msg.get("nonce").and_then(Value::as_str);
        let data = msg.get("data").unwrap_or(&Value::Null);

        if cmd == "DISPATCH" {
            self.handle_dispatch(evt, data);
            return;
        }

        let pending_reply = nonce.and_then(|n| self.pending_replies.remove(n));
        if let Some(reply_tx) = pending_reply {
            if evt == "ERROR" {
                let error_msg = data
                    .get("message")
                    .and_then(Value::as_str)
                    .unwrap_or("Error en la respuesta de Discord IPC")
                    .to_string();
                let _ = reply_tx.send(Err(error_msg));
            } else {
                let _ = reply_tx.send(Ok(data.clone()));
            }
            return;
        }

        let pending = nonce.and_then(|n| self.pending.remove(n));
        if evt == "ERROR" {
            let error_msg = data
                .get("message")
                .and_then(Value::as_str)
                .unwrap_or("Error en la respuesta de Discord IPC")
                .to_string();
            self.handle_pending_error(pending, error_msg);
            return;
        }

        match pending {
            Some(PendingKind::Authorize) => {
                let code = data.get("code").and_then(Value::as_str).map(String::from);
                if let Some(code) = code {
                    self.finish_authorize_code(&code);
                } else {
                    self.update_state(|shared| {
                        shared.authorized = false;
                        shared.voice.status = "needs-auth".to_string();
                        shared.voice.last_error =
                            Some("Discord no devolvió código de autorización.".to_string());
                    });
                }
            }
            Some(PendingKind::Authenticate { .. }) => {
                self.authenticated = true;
                let display_name = extract_display_name(data.get("user"));
                let user_id = data
                    .pointer("/user/id")
                    .and_then(Value::as_str)
                    .map(String::from);

                self.update_state(|shared| {
                    shared.authorized = true;
                    shared.voice.status = "no-channel".to_string();
                    shared.voice.last_error = None;
                    if let Some(name) = display_name {
                        shared.voice.user_name = Some(name.clone());
                        shared.creds.user_name = Some(name);
                    }
                    if let Some(id) = user_id {
                        shared.creds.user_id = Some(id);
                    }
                    let _ = save_credentials(&shared.creds);
                });

                self.subscribe_global_voice_events();
            }
            Some(PendingKind::GetVoiceSettings) => {
                self.apply_voice_settings(data);
            }
            Some(PendingKind::GetSelectedVoiceChannel) => {
                self.apply_selected_voice_channel(data);
            }
            Some(PendingKind::GetGuild) => {
                let guild_name = data.get("name").and_then(Value::as_str).map(String::from);
                if guild_name.is_some() {
                    self.update_state(|shared| {
                        shared.voice.guild_name = guild_name;
                    });
                }
            }
            Some(PendingKind::VoiceCommand) | None => {}
        }
    }

    fn finish_authorize_code(&mut self, code: &str) {
        let mut creds = match SHARED.lock() {
            Ok(guard) => guard.creds.clone(),
            Err(_) => return,
        };

        match exchange_oauth_code(&creds.client_id, &creds.client_secret, code) {
            Ok(resp) => {
                creds.access_token = Some(resp.access_token.clone());
                creds.refresh_token = resp.refresh_token;
                creds.expires_at = Some(now_unix_secs().saturating_add(resp.expires_in));
                if let Err(err) = save_credentials(&creds) {
                    self.update_state(|shared| {
                        shared.voice.last_error = Some(err);
                    });
                } else {
                    self.update_state(|shared| {
                        shared.creds = creds;
                        shared.voice.last_error = None;
                    });
                }
                self.send_authenticate(&resp.access_token, true);
            }
            Err(err) => {
                self.update_state(|shared| {
                    shared.authorized = false;
                    shared.voice.status = "needs-auth".to_string();
                    shared.voice.last_error = Some(err);
                });
            }
        }
    }

    fn handle_pending_error(&mut self, pending: Option<PendingKind>, error_msg: String) {
        match pending {
            Some(PendingKind::Authenticate {
                retried_refresh: false,
            }) => {
                let mut creds = match SHARED.lock() {
                    Ok(guard) => guard.creds.clone(),
                    Err(_) => return,
                };
                if let Some(refresh_token) = creds.refresh_token.clone()
                    && let Ok(resp) =
                        refresh_oauth_token(&creds.client_id, &creds.client_secret, &refresh_token)
                {
                    creds.access_token = Some(resp.access_token.clone());
                    if let Some(new_refresh) = resp.refresh_token {
                        creds.refresh_token = Some(new_refresh);
                    }
                    creds.expires_at = Some(now_unix_secs().saturating_add(resp.expires_in));
                    let _ = save_credentials(&creds);
                    let access = resp.access_token;
                    self.update_state(|shared| {
                        shared.creds = creds;
                    });
                    self.send_authenticate(&access, true);
                    return;
                }
                creds.clear_tokens();
                let _ = save_credentials(&creds);
                self.update_state(|shared| {
                    shared.creds = creds;
                    shared.authorized = false;
                    shared.voice.status = "needs-auth".to_string();
                    shared.voice.last_error = Some(error_msg);
                });
            }
            Some(PendingKind::Authenticate {
                retried_refresh: true,
            }) => {
                let mut creds = match SHARED.lock() {
                    Ok(guard) => guard.creds.clone(),
                    Err(_) => return,
                };
                creds.clear_tokens();
                let _ = save_credentials(&creds);
                self.update_state(|shared| {
                    shared.creds = creds;
                    shared.authorized = false;
                    shared.voice.status = "needs-auth".to_string();
                    shared.voice.last_error = Some(error_msg);
                });
            }
            Some(PendingKind::Authorize) => {
                self.update_state(|shared| {
                    shared.authorized = false;
                    shared.voice.status = "needs-auth".to_string();
                    shared.voice.last_error = Some(error_msg);
                });
            }
            Some(PendingKind::GetGuild) => {
                // Ignorar si no hay permiso o es llamada privada sin servidor.
            }
            Some(
                PendingKind::GetVoiceSettings
                | PendingKind::GetSelectedVoiceChannel
                | PendingKind::VoiceCommand,
            )
            | None => {
                self.update_state(|shared| {
                    shared.voice.last_error = Some(error_msg);
                });
            }
        }
    }

    fn poll_pipe(&mut self) {
        let available = {
            let Some(pipe) = self.pipe.as_ref() else {
                return;
            };
            match peek_pipe_available(pipe) {
                Ok(n) => n,
                Err(()) => {
                    self.drop_connection("disconnected", None);
                    return;
                }
            }
        };

        if available == 0 {
            return;
        }

        let mut chunk = vec![0u8; available];
        let read_result = self
            .pipe
            .as_mut()
            .map(|pipe| pipe.read(&mut chunk))
            .unwrap_or(Ok(0));

        match read_result {
            Ok(0) => {
                self.drop_connection("disconnected", None);
                return;
            }
            Ok(n) => {
                self.read_buf.extend_from_slice(&chunk[..n]);
            }
            Err(_) => {
                self.drop_connection("disconnected", None);
                return;
            }
        }

        loop {
            match decode_frame(&self.read_buf) {
                Ok(Some((opcode, payload, consumed))) => {
                    self.read_buf.drain(..consumed);
                    self.handle_frame(opcode, &payload);
                    if self.pipe.is_none() {
                        break;
                    }
                }
                Ok(None) => break,
                Err(_) => {
                    self.drop_connection("disconnected", None);
                    break;
                }
            }
        }
    }

    fn handle_action(&mut self, action: DiscordAction) {
        match action {
            DiscordAction::SaveCredentials {
                client_id,
                client_secret,
            } => {
                let mut creds = match SHARED.lock() {
                    Ok(guard) => guard.creds.clone(),
                    Err(_) => return,
                };
                let trimmed_id = client_id.trim().to_string();
                let id_changed = creds.client_id != trimmed_id;
                creds.client_id = trimmed_id;

                if let Some(secret) = client_secret {
                    let trimmed_secret = secret.trim();
                    if !trimmed_secret.is_empty() {
                        creds.client_secret = trimmed_secret.to_string();
                    }
                }

                if id_changed {
                    creds.clear_tokens();
                }

                let save_result = save_credentials(&creds);
                let configured = creds.is_configured();
                self.update_state(|shared| {
                    shared.creds = creds;
                    shared.voice.last_error = save_result.err();
                    if !configured {
                        shared.authorized = false;
                        shared.voice.status = "unconfigured".to_string();
                    }
                });

                if id_changed || self.pipe.is_none() {
                    self.pipe = None;
                    self.ready_received = false;
                    self.authenticated = false;
                    self.subscribed_channel_id = None;
                    self.current_channel_has_fixed_name = false;
                    self.pending.clear();
                    self.last_connect_attempt = None;
                    self.try_connect();
                }
            }
            DiscordAction::StartAuthorize => {
                self.send_authorize();
            }
            DiscordAction::Disconnect => {
                let mut creds = match SHARED.lock() {
                    Ok(guard) => guard.creds.clone(),
                    Err(_) => return,
                };
                creds.clear_tokens();
                let _ = save_credentials(&creds);
                let next_status = if creds.is_configured() {
                    "needs-auth"
                } else {
                    "unconfigured"
                };
                self.update_state(|shared| {
                    shared.creds = creds;
                });
                self.drop_connection(next_status, None);
                self.last_connect_attempt = None;
            }
            DiscordAction::SetMute(muted) => {
                self.update_state(|shared| {
                    shared.voice.self_muted = muted;
                });
                if self.authenticated {
                    self.send_rpc_command(
                        "SET_VOICE_SETTINGS",
                        json!({ "mute": muted }),
                        None,
                        Some(PendingKind::VoiceCommand),
                    );
                }
            }
            DiscordAction::SetDeafen(deafened) => {
                self.update_state(|shared| {
                    shared.voice.self_deafened = deafened;
                    if deafened {
                        shared.voice.self_muted = true;
                    }
                });
                if self.authenticated {
                    self.send_rpc_command(
                        "SET_VOICE_SETTINGS",
                        json!({ "deaf": deafened }),
                        None,
                        Some(PendingKind::VoiceCommand),
                    );
                }
            }
            DiscordAction::LeaveVoice => {
                if self.authenticated {
                    self.send_rpc_command(
                        "SELECT_VOICE_CHANNEL",
                        json!({ "channel_id": Value::Null }),
                        None,
                        Some(PendingKind::VoiceCommand),
                    );
                }
            }
            DiscordAction::JoinVoice(channel_id) => {
                if self.authenticated {
                    self.send_rpc_command(
                        "SELECT_VOICE_CHANNEL",
                        build_join_voice_payload(&channel_id),
                        None,
                        Some(PendingKind::VoiceCommand),
                    );
                }
            }
            DiscordAction::SetMemberVolume { user_id, volume } => {
                let clamped = volume.min(200);
                self.update_state(|shared| {
                    if let Some(member) =
                        shared.voice.members.iter_mut().find(|m| m.id == user_id)
                    {
                        member.volume = clamped;
                    }
                });
                if self.authenticated {
                    self.send_rpc_command(
                        "SET_USER_VOICE_SETTINGS",
                        json!({ "user_id": user_id, "volume": clamped }),
                        None,
                        Some(PendingKind::VoiceCommand),
                    );
                }
            }
            DiscordAction::SetMemberMute { user_id, muted } => {
                self.update_state(|shared| {
                    if let Some(member) =
                        shared.voice.members.iter_mut().find(|m| m.id == user_id)
                    {
                        member.local_muted = muted;
                    }
                });
                if self.authenticated {
                    self.send_rpc_command(
                        "SET_USER_VOICE_SETTINGS",
                        json!({ "user_id": user_id, "mute": muted }),
                        None,
                        Some(PendingKind::VoiceCommand),
                    );
                }
            }
            DiscordAction::RpcRequest { cmd, args, reply } => {
                if !self.authenticated || self.pipe.is_none() {
                    let _ = reply.send(Err("Discord no está conectado ni autorizado.".to_string()));
                    return;
                }
                let nonce = self.next_nonce();
                let payload = json!({
                    "cmd": cmd,
                    "args": args,
                    "nonce": nonce,
                });
                self.pending_replies.insert(nonce.clone(), reply);
                if !self.write_frame(OPCODE_FRAME, &payload.to_string()) {
                    if let Some(tx) = self.pending_replies.remove(&nonce) {
                        let _ = tx.send(Err("No se pudo enviar la petición a Discord.".to_string()));
                    }
                }
            }
        }
    }

    fn run(&mut self, rx: mpsc::Receiver<DiscordAction>) {
        loop {
            while let Ok(action) = rx.try_recv() {
                self.handle_action(action);
            }

            if self.pipe.is_none() {
                self.try_connect();
            } else {
                self.poll_pipe();
            }

            thread::sleep(Duration::from_millis(IDLE_POLL_MS));
        }
    }
}

fn color_for_user_id(id: &str) -> String {
    let hash = id
        .bytes()
        .fold(0usize, |acc, b| acc.wrapping_mul(31).wrapping_add(b as usize));
    MEMBER_COLORS[hash % MEMBER_COLORS.len()].to_string()
}

fn build_avatar_url(user_id: &str, avatar_hash: Option<&str>) -> Option<String> {
    let hash = avatar_hash.filter(|h| !h.is_empty())?;
    let ext = if hash.starts_with("a_") { "gif" } else { "png" };
    Some(format!(
        "https://cdn.discordapp.com/avatars/{user_id}/{hash}.{ext}?size=64"
    ))
}

fn build_guild_icon_url(guild_id: &str, raw_icon: Option<&str>) -> Option<String> {
    let icon = raw_icon.filter(|s| !s.is_empty())?;
    if icon.starts_with("https://") || icon.starts_with("http://") {
        return Some(icon.to_string());
    }
    let ext = if icon.starts_with("a_") { "gif" } else { "png" };
    Some(format!(
        "https://cdn.discordapp.com/icons/{guild_id}/{icon}.{ext}?size=64"
    ))
}

pub fn parse_guilds_response(data: &Value) -> Vec<DiscordGuildDto> {
    let Some(list) = data.get("guilds").and_then(Value::as_array) else {
        return Vec::new();
    };
    list.iter()
        .filter_map(|item| {
            let id = item.get("id").and_then(Value::as_str)?.trim();
            let name = item.get("name").and_then(Value::as_str)?.trim();
            if id.is_empty() || name.is_empty() {
                return None;
            }
            let icon_raw = item
                .get("icon_url")
                .or_else(|| item.get("icon"))
                .and_then(Value::as_str);
            Some(DiscordGuildDto {
                id: id.to_string(),
                name: name.to_string(),
                icon_url: build_guild_icon_url(id, icon_raw),
            })
        })
        .collect()
}

pub fn parse_guild_voice_channels(
    data: &Value,
    guild_id: &str,
    guild_name: &str,
) -> Vec<DiscordVoiceChannelSummaryDto> {
    let Some(list) = data
        .get("channels")
        .and_then(Value::as_array)
        .or_else(|| data.as_array())
    else {
        return Vec::new();
    };

    let mut entries: Vec<(i64, DiscordVoiceChannelSummaryDto)> = list
        .iter()
        .filter_map(|item| {
            let channel_type = item.get("type").and_then(Value::as_i64)?;
            if channel_type != DISCORD_VOICE_CHANNEL_TYPE {
                return None;
            }
            let id = item.get("id").and_then(Value::as_str)?.trim();
            let name = item.get("name").and_then(Value::as_str)?.trim();
            if id.is_empty() || name.is_empty() {
                return None;
            }
            let position = item
                .get("position")
                .and_then(Value::as_i64)
                .unwrap_or(i64::MAX);
            Some((
                position,
                DiscordVoiceChannelSummaryDto {
                    id: id.to_string(),
                    name: name.to_string(),
                    guild_id: guild_id.to_string(),
                    guild_name: guild_name.to_string(),
                },
            ))
        })
        .collect();

    entries.sort_by_key(|(pos, _)| *pos);
    entries.into_iter().map(|(_, dto)| dto).collect()
}

pub fn build_join_voice_payload(channel_id: &str) -> Value {
    json!({
        "channel_id": channel_id,
        "force": true,
    })
}

pub fn format_private_call_title(names: &[String]) -> Option<String> {
    let mut unique: Vec<String> = Vec::new();
    for raw in names {
        let trimmed = raw.trim();
        if trimmed.is_empty() || unique.iter().any(|existing| existing == trimmed) {
            continue;
        }
        unique.push(trimmed.to_string());
    }

    match unique.len() {
        0 => None,
        1 => Some(unique.remove(0)),
        2 => Some(format!("{}, {}", unique[0], unique[1])),
        total => Some(format!("{}, {} +{}", unique[0], unique[1], total - 2)),
    }
}

fn is_private_channel_payload(data: &Value, guild_id: Option<&str>) -> bool {
    if guild_id.is_none() {
        return true;
    }
    matches!(
        data.get("type").and_then(Value::as_i64),
        Some(DISCORD_DM_CHANNEL_TYPE | DISCORD_GROUP_DM_CHANNEL_TYPE)
    )
}

fn extract_recipient_names(data: &Value, self_user_id: Option<&str>) -> Vec<String> {
    let Some(list) = data.get("recipients").and_then(Value::as_array) else {
        return Vec::new();
    };
    list.iter()
        .filter_map(|user| {
            let uid = user.get("id").and_then(Value::as_str);
            if let (Some(sid), Some(id)) = (self_user_id, uid)
                && sid == id
            {
                return None;
            }
            extract_display_name(Some(user))
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
        })
        .collect()
}

fn resolve_private_channel_title(
    explicit_name: Option<&str>,
    recipient_names: &[String],
    other_member_names: &[String],
) -> (String, bool) {
    if let Some(name) = explicit_name.map(str::trim).filter(|s| !s.is_empty()) {
        return (name.to_string(), false);
    }
    if let Some(title) = format_private_call_title(recipient_names) {
        return (title, false);
    }
    if let Some(title) = format_private_call_title(other_member_names) {
        return (title, false);
    }
    (PRIVATE_CALL_FALLBACK_NAME.to_string(), true)
}

fn current_user_id_from_shared() -> Option<String> {
    SHARED.lock().ok().and_then(|g| g.creds.user_id.clone())
}

pub fn parse_channel_preview(
    data: &Value,
    guild_names: &HashMap<String, String>,
    self_user_id: Option<&str>,
) -> Option<DiscordChannelPreviewDto> {
    let id = data.get("id").and_then(Value::as_str)?.trim();
    if id.is_empty() {
        return None;
    }
    let explicit_name = data
        .get("name")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let guild_id = data
        .get("guild_id")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);
    let is_private = is_private_channel_payload(data, guild_id.as_deref());
    let guild_name = if is_private {
        None
    } else {
        guild_id
            .as_ref()
            .and_then(|gid| guild_names.get(gid).cloned())
    };

    let members = data
        .get("voice_states")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|vs| {
                    let user = vs.get("user")?;
                    let uid = user.get("id").and_then(Value::as_str)?.to_string();
                    let display = vs
                        .get("nick")
                        .and_then(Value::as_str)
                        .filter(|s| !s.is_empty())
                        .map(String::from)
                        .or_else(|| extract_display_name(Some(user)))
                        .unwrap_or_else(|| "Usuario".to_string());
                    let avatar_url =
                        build_avatar_url(&uid, user.get("avatar").and_then(Value::as_str));
                    Some(DiscordChannelPreviewMemberDto {
                        color: color_for_user_id(&uid),
                        id: uid,
                        name: display,
                        avatar_url,
                    })
                })
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    let (name, name_is_fallback) = if is_private {
        let recipient_names = extract_recipient_names(data, self_user_id);
        let other_member_names: Vec<String> = members
            .iter()
            .filter(|m| self_user_id != Some(m.id.as_str()))
            .map(|m| m.name.clone())
            .collect();
        resolve_private_channel_title(explicit_name, &recipient_names, &other_member_names)
    } else {
        (explicit_name.unwrap_or("Canal de voz").to_string(), false)
    };

    Some(DiscordChannelPreviewDto {
        id: id.to_string(),
        name,
        guild_id: if is_private { None } else { guild_id },
        guild_name,
        is_private,
        name_is_fallback,
        members,
    })
}

fn fetch_guild_name_map() -> HashMap<String, String> {
    match rpc_request_sync("GET_GUILDS", json!({}), RPC_REQUEST_TIMEOUT) {
        Ok(data) => parse_guilds_response(&data)
            .into_iter()
            .map(|g| (g.id, g.name))
            .collect(),
        Err(_) => HashMap::new(),
    }
}

pub fn parse_voice_connection_status(data: &Value) -> (Option<String>, Option<u32>) {
    let state = data
        .get("state")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    if state.as_deref() == Some("DISCONNECTED") {
        return (state, None);
    }

    let last_ping = data
        .get("pings")
        .and_then(Value::as_array)
        .and_then(|arr| arr.last())
        .and_then(|entry| {
            entry
                .get("value")
                .and_then(Value::as_f64)
                .or_else(|| entry.as_f64())
        })
        .filter(|v| v.is_finite() && *v >= 0.0)
        .map(|v| v.round() as u32);

    let avg_ping = data
        .get("average_ping")
        .and_then(Value::as_f64)
        .filter(|v| v.is_finite() && *v >= 0.0)
        .map(|v| v.round() as u32);

    let ping_ms = match (avg_ping, last_ping) {
        (Some(avg), Some(last)) if avg == 0 && last > 0 => Some(last),
        (Some(avg), _) => Some(avg),
        (None, last) => last,
    };

    (state, ping_ms)
}

fn rpc_request_sync(cmd: &str, args: Value, timeout: Duration) -> Result<Value, String> {
    let (tx, rx) = mpsc::channel();
    send_action(DiscordAction::RpcRequest {
        cmd: cmd.to_string(),
        args,
        reply: tx,
    })?;
    rx.recv_timeout(timeout)
        .map_err(|_| format!("Discord no respondió a tiempo ({cmd})."))?
}

fn extract_display_name(user: Option<&Value>) -> Option<String> {
    let user = user?;
    user.get("global_name")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .or_else(|| user.get("username").and_then(Value::as_str))
        .map(String::from)
}

pub fn parse_voice_state_member(vs: &Value, self_user_id: Option<&str>) -> Option<DiscordMemberDto> {
    let user = vs.get("user")?;
    let id = user.get("id").and_then(Value::as_str)?.to_string();

    let name = vs
        .get("nick")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .map(String::from)
        .or_else(|| extract_display_name(Some(user)))
        .unwrap_or_else(|| "Usuario".to_string());

    let avatar_url = build_avatar_url(&id, user.get("avatar").and_then(Value::as_str));
    let local_muted = vs.get("mute").and_then(Value::as_bool).unwrap_or(false);

    let voice_state = vs.get("voice_state");
    let self_mute = voice_state
        .and_then(|s| s.get("self_mute"))
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let server_mute = voice_state
        .and_then(|s| s.get("mute"))
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let suppress = voice_state
        .and_then(|s| s.get("suppress"))
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let self_deaf = voice_state
        .and_then(|s| s.get("self_deaf"))
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let server_deaf = voice_state
        .and_then(|s| s.get("deaf"))
        .and_then(Value::as_bool)
        .unwrap_or(false);

    let volume = vs
        .get("volume")
        .and_then(Value::as_f64)
        .map(|v| v.round().clamp(0.0, 200.0) as u32)
        .unwrap_or(100);

    let is_self = self_user_id.is_some_and(|sid| sid == id);

    Some(DiscordMemberDto {
        color: color_for_user_id(&id),
        id,
        name,
        avatar_url,
        speaking: false,
        muted: self_mute || server_mute || suppress,
        deafened: self_deaf || server_deaf,
        local_muted,
        is_self,
        volume,
    })
}

pub fn get_cached_discord_state() -> DiscordVoiceStateDto {
    SHARED
        .lock()
        .map(|guard| guard.voice.clone())
        .unwrap_or_default()
}

pub fn get_discord_auth_info() -> DiscordAuthInfoDto {
    SHARED
        .lock()
        .map(|guard| guard.auth_info())
        .unwrap_or_else(|_| DiscordAuthInfoDto {
            client_id: String::new(),
            has_client_secret: false,
            authorized: false,
            user_name: None,
            status: "disconnected".to_string(),
            last_error: None,
        })
}

#[tauri::command]
pub fn get_discord_state_command() -> Result<DiscordVoiceStateDto, String> {
    Ok(get_cached_discord_state())
}

#[tauri::command]
pub fn get_discord_auth_info_command() -> Result<DiscordAuthInfoDto, String> {
    Ok(get_discord_auth_info())
}

#[tauri::command]
pub fn save_discord_credentials_command(
    client_id: String,
    client_secret: Option<String>,
) -> Result<DiscordAuthInfoDto, String> {
    let trimmed_id = client_id.trim();
    if trimmed_id.is_empty() {
        return Err("El Client ID no puede estar vacío.".to_string());
    }
    send_action(DiscordAction::SaveCredentials {
        client_id: trimmed_id.to_string(),
        client_secret,
    })?;
    Ok(get_discord_auth_info())
}

#[tauri::command]
pub fn authorize_discord_command() -> Result<(), String> {
    send_action(DiscordAction::StartAuthorize)
}

#[tauri::command]
pub fn disconnect_discord_command() -> Result<(), String> {
    send_action(DiscordAction::Disconnect)
}

#[tauri::command]
pub fn set_discord_mute_command(muted: bool) -> Result<(), String> {
    send_action(DiscordAction::SetMute(muted))
}

#[tauri::command]
pub fn set_discord_deafen_command(deafened: bool) -> Result<(), String> {
    send_action(DiscordAction::SetDeafen(deafened))
}

#[tauri::command]
pub fn leave_discord_voice_command() -> Result<(), String> {
    send_action(DiscordAction::LeaveVoice)
}

#[tauri::command]
pub fn join_discord_voice_command(channel_id: String) -> Result<(), String> {
    let trimmed = channel_id.trim();
    if trimmed.is_empty() {
        return Err("El ID de canal de voz no puede estar vacío.".to_string());
    }
    send_action(DiscordAction::JoinVoice(trimmed.to_string()))
}

#[tauri::command]
pub async fn get_discord_channel_previews_command(
    channel_ids: Vec<String>,
) -> Result<Vec<DiscordChannelPreviewDto>, String> {
    let mut unique_ids = Vec::new();
    for raw in channel_ids {
        let trimmed = raw.trim();
        if trimmed.is_empty() || unique_ids.iter().any(|existing: &String| existing == trimmed) {
            continue;
        }
        unique_ids.push(trimmed.to_string());
        if unique_ids.len() >= MAX_CHANNEL_PREVIEWS {
            break;
        }
    }
    if unique_ids.is_empty() {
        return Ok(Vec::new());
    }

    tauri::async_runtime::spawn_blocking(move || {
        let guild_names = fetch_guild_name_map();
        let self_user_id = current_user_id_from_shared();
        let mut previews = Vec::with_capacity(unique_ids.len());
        for cid in unique_ids {
            if let Ok(data) = rpc_request_sync(
                "GET_CHANNEL",
                json!({ "channel_id": cid }),
                RPC_REQUEST_TIMEOUT,
            ) && let Some(preview) =
                parse_channel_preview(&data, &guild_names, self_user_id.as_deref())
            {
                previews.push(preview);
            }
        }
        Ok(previews)
    })
    .await
    .map_err(|e| format!("Error consultando vistas previas de canales: {e}"))?
}

#[tauri::command]
pub fn set_discord_member_volume_command(user_id: String, volume: u32) -> Result<(), String> {
    send_action(DiscordAction::SetMemberVolume { user_id, volume })
}

#[tauri::command]
pub fn set_discord_member_mute_command(user_id: String, muted: bool) -> Result<(), String> {
    send_action(DiscordAction::SetMemberMute { user_id, muted })
}

#[tauri::command]
pub async fn list_discord_guilds_command() -> Result<Vec<DiscordGuildDto>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let data = rpc_request_sync("GET_GUILDS", json!({}), RPC_REQUEST_TIMEOUT)?;
        Ok(parse_guilds_response(&data))
    })
    .await
    .map_err(|e| format!("Error consultando comunidades de Discord: {e}"))?
}

#[tauri::command]
pub async fn list_discord_guild_voice_channels_command(
    guild_id: String,
    guild_name: Option<String>,
) -> Result<Vec<DiscordVoiceChannelSummaryDto>, String> {
    let trimmed_id = guild_id.trim().to_string();
    if trimmed_id.is_empty() {
        return Ok(Vec::new());
    }
    let resolved_name = guild_name.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || {
        let data = rpc_request_sync(
            "GET_CHANNELS",
            json!({ "guild_id": trimmed_id }),
            RPC_REQUEST_TIMEOUT,
        )?;
        Ok(parse_guild_voice_channels(&data, &trimmed_id, &resolved_name))
    })
    .await
    .map_err(|e| format!("Error consultando canales de voz: {e}"))?
}

pub fn normalize_watched_guild_ids(guild_ids: Vec<String>) -> Vec<String> {
    let mut unique = Vec::new();
    for raw in guild_ids {
        let trimmed = raw.trim();
        if trimmed.is_empty() || unique.iter().any(|existing: &String| existing == trimmed) {
            continue;
        }
        unique.push(trimmed.to_string());
        if unique.len() >= MAX_WATCHED_GUILDS {
            break;
        }
    }
    unique
}

pub fn filter_active_channels(
    channels: Vec<DiscordChannelPreviewDto>,
) -> Vec<DiscordChannelPreviewDto> {
    channels
        .into_iter()
        .filter(|ch| !ch.members.is_empty())
        .collect()
}

#[tauri::command]
pub async fn get_discord_active_channels_command(
    guild_ids: Vec<String>,
    force_refresh: Option<bool>,
) -> Result<Vec<DiscordChannelPreviewDto>, String> {
    let normalized = normalize_watched_guild_ids(guild_ids);
    if normalized.is_empty() {
        return Ok(Vec::new());
    }

    let force = force_refresh.unwrap_or(false);
    if !force
        && let Ok(guard) = ACTIVE_CHANNELS_CACHE.lock()
        && let Some(entry) = guard.as_ref()
        && entry.guild_ids == normalized
        && entry.fetched_at.elapsed() < Duration::from_secs(ACTIVE_CHANNELS_CACHE_SECS)
    {
        return Ok(entry.channels.clone());
    }

    let query_ids = normalized.clone();
    let channels = tauri::async_runtime::spawn_blocking(move || {
        let guild_names = fetch_guild_name_map();
        let self_user_id = current_user_id_from_shared();
        let mut collected = Vec::new();

        for gid in query_ids {
            let gname = guild_names.get(&gid).cloned().unwrap_or_default();
            let Ok(channels_data) = rpc_request_sync(
                "GET_CHANNELS",
                json!({ "guild_id": gid }),
                RPC_REQUEST_TIMEOUT,
            ) else {
                continue;
            };
            let voice_channels = parse_guild_voice_channels(&channels_data, &gid, &gname);
            for vc in voice_channels {
                if let Ok(ch_data) = rpc_request_sync(
                    "GET_CHANNEL",
                    json!({ "channel_id": vc.id }),
                    RPC_REQUEST_TIMEOUT,
                ) && let Some(preview) =
                    parse_channel_preview(&ch_data, &guild_names, self_user_id.as_deref())
                {
                    collected.push(preview);
                }
            }
        }

        Ok::<Vec<DiscordChannelPreviewDto>, String>(filter_active_channels(collected))
    })
    .await
    .map_err(|e| format!("Error escaneando salas activas de Discord: {e}"))??;

    if let Ok(mut guard) = ACTIVE_CHANNELS_CACHE.lock() {
        *guard = Some(ActiveChannelsCacheEntry {
            guild_ids: normalized,
            fetched_at: Instant::now(),
            channels: channels.clone(),
        });
    }

    Ok(channels)
}

#[tauri::command]
pub fn open_discord_developer_portal_command() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        unsafe {
            let result = ShellExecuteW(
                Some(HWND::default()),
                w!("open"),
                w!("https://discord.com/developers/applications"),
                PCWSTR::null(),
                PCWSTR::null(),
                SW_SHOWNORMAL,
            );
            if (result.0 as isize) <= 32 {
                return Err("No se pudo abrir el navegador con Discord Developer Portal.".to_string());
            }
        }
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        Err("Apertura del portal solo soportada en Windows.".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codifica_trama_binaria_correctamente() {
        let payload = r#"{"test":"ok"}"#;
        let frame = encode_frame(1, payload);

        assert_eq!(&frame[0..4], &[1, 0, 0, 0]);
        let len = payload.len() as u32;
        assert_eq!(&frame[4..8], &len.to_le_bytes());
        assert_eq!(&frame[8..], payload.as_bytes());
    }

    #[test]
    fn decodifica_trama_completa() {
        let payload = r#"{"cmd":"DISPATCH"}"#;
        let frame = encode_frame(1, payload);

        let decoded = decode_frame(&frame).unwrap();
        assert!(decoded.is_some());

        let (opcode, json_str, bytes_consumed) = decoded.unwrap();
        assert_eq!(opcode, 1);
        assert_eq!(json_str, payload);
        assert_eq!(bytes_consumed, frame.len());
    }

    #[test]
    fn decodifica_trama_incompleta_devuelve_none() {
        let payload = r#"{"test":"incompleto"}"#;
        let frame = encode_frame(1, payload);

        let partial = &frame[..frame.len() - 3];
        assert!(decode_frame(partial).unwrap().is_none());

        let header_partial = &frame[..5];
        assert!(decode_frame(header_partial).unwrap().is_none());
    }

    #[test]
    fn decodifica_trama_con_bytes_sobrantes() {
        let payload = r#"{"cmd":"READY"}"#;
        let mut frame = encode_frame(1, payload);
        let original_len = frame.len();
        frame.extend_from_slice(&[99, 98, 97]);

        let (opcode, json_str, bytes_consumed) = decode_frame(&frame).unwrap().unwrap();
        assert_eq!(opcode, 1);
        assert_eq!(json_str, payload);
        assert_eq!(bytes_consumed, original_len);
    }

    #[test]
    fn serializa_discord_voice_state_dto_en_camel_case() {
        let member = DiscordMemberDto {
            id: "123".into(),
            name: "Alex".into(),
            color: "#6366f1".into(),
            avatar_url: Some("https://cdn.discordapp.com/avatars/123/abc.png?size=64".into()),
            speaking: true,
            muted: false,
            deafened: false,
            local_muted: false,
            is_self: false,
            volume: 85,
        };

        let state = DiscordVoiceStateDto {
            status: "connected".into(),
            channel_id: Some("999".into()),
            channel_name: Some("General".into()),
            guild_name: Some("Mi Servidor".into()),
            is_private: false,
            name_is_fallback: false,
            members: vec![member],
            self_muted: false,
            self_deafened: true,
            connection_state: Some("RTC_CONNECTED".into()),
            ping_ms: Some(28),
            user_name: Some("Alex".into()),
            last_error: None,
        };

        let json = serde_json::to_string(&state).unwrap();
        assert!(json.contains("\"status\":\"connected\""));
        assert!(json.contains("\"channelName\":\"General\""));
        assert!(json.contains("\"guildName\":\"Mi Servidor\""));
        assert!(json.contains("\"isPrivate\":false"));
        assert!(json.contains("\"nameIsFallback\":false"));
        assert!(json.contains("\"connectionState\":\"RTC_CONNECTED\""));
        assert!(json.contains("\"pingMs\":28"));
        assert!(json.contains("\"localMuted\":false"));
        assert!(json.contains("\"isSelf\":false"));
        assert!(json.contains("\"volume\":85"));
    }

    #[test]
    fn extrae_display_name_priorizando_global_name() {
        let user_with_global = json!({ "username": "alex99", "global_name": "Alex" });
        assert_eq!(
            extract_display_name(Some(&user_with_global)),
            Some("Alex".to_string())
        );

        let user_without_global = json!({ "username": "alex99", "global_name": null });
        assert_eq!(
            extract_display_name(Some(&user_without_global)),
            Some("alex99".to_string())
        );
    }

    #[test]
    fn parsea_miembro_de_voice_state_con_volumen_y_estados() {
        let payload = json!({
            "nick": "Rafa",
            "mute": true,
            "volume": 145.6,
            "voice_state": {
                "self_mute": false,
                "mute": false,
                "self_deaf": true,
                "deaf": false,
                "suppress": false
            },
            "user": {
                "id": "42",
                "username": "rafax",
                "global_name": "Rafax",
                "avatar": "abc123"
            }
        });

        let member = parse_voice_state_member(&payload, Some("99")).unwrap();
        assert_eq!(member.id, "42");
        assert_eq!(member.name, "Rafa");
        assert_eq!(member.volume, 146);
        assert!(member.local_muted);
        assert!(member.deafened);
        assert!(!member.muted);
        assert!(!member.is_self);
        assert_eq!(
            member.avatar_url.as_deref(),
            Some("https://cdn.discordapp.com/avatars/42/abc123.png?size=64")
        );
    }

    #[test]
    fn identifica_al_propio_usuario_en_voice_state() {
        let payload = json!({
            "volume": 100.0,
            "user": {
                "id": "99",
                "username": "yo"
            }
        });
        let member = parse_voice_state_member(&payload, Some("99")).unwrap();
        assert!(member.is_self);
        assert_eq!(member.avatar_url, None);
    }

    #[test]
    fn parsea_comunidades_de_get_guilds_con_iconos() {
        let payload = json!({
            "guilds": [
                { "id": "g1", "name": "Squad", "icon_url": "https://cdn.discordapp.com/icons/g1/abc.png" },
                { "id": "g2", "name": "Dev", "icon": "a_ff00" },
                { "id": "", "name": "Invalido" }
            ]
        });
        let guilds = parse_guilds_response(&payload);
        assert_eq!(guilds.len(), 2);
        assert_eq!(guilds[0].id, "g1");
        assert_eq!(guilds[0].name, "Squad");
        assert_eq!(
            guilds[0].icon_url.as_deref(),
            Some("https://cdn.discordapp.com/icons/g1/abc.png")
        );
        assert_eq!(
            guilds[1].icon_url.as_deref(),
            Some("https://cdn.discordapp.com/icons/g2/a_ff00.gif?size=64")
        );
    }

    #[test]
    fn filtra_y_ordena_solo_canales_de_voz_en_get_channels() {
        let payload = json!({
            "channels": [
                { "id": "t1", "name": "general", "type": 0, "position": 0 },
                { "id": "v2", "name": "Sala 2", "type": 2, "position": 5 },
                { "id": "c1", "name": "Categoría", "type": 4, "position": 1 },
                { "id": "v1", "name": "Sala 1", "type": 2, "position": 2 }
            ]
        });
        let channels = parse_guild_voice_channels(&payload, "g1", "Squad");
        assert_eq!(channels.len(), 2);
        assert_eq!(channels[0].id, "v1");
        assert_eq!(channels[0].name, "Sala 1");
        assert_eq!(channels[0].guild_name, "Squad");
        assert_eq!(channels[1].id, "v2");
    }

    #[test]
    fn parsea_voice_connection_status_con_average_ping_y_pings() {
        let with_avg = json!({
            "state": "RTC_CONNECTED",
            "average_ping": 26.4,
            "pings": [{ "time": 1000, "value": 31 }]
        });
        assert_eq!(
            parse_voice_connection_status(&with_avg),
            (Some("RTC_CONNECTED".to_string()), Some(26))
        );

        let with_pings_only = json!({
            "state": "CONNECTED",
            "pings": [{ "time": 1000, "value": 42 }, { "time": 2000, "value": 95.6 }]
        });
        assert_eq!(
            parse_voice_connection_status(&with_pings_only),
            (Some("CONNECTED".to_string()), Some(96))
        );

        let disconnected = json!({
            "state": "DISCONNECTED",
            "average_ping": 30.0
        });
        assert_eq!(
            parse_voice_connection_status(&disconnected),
            (Some("DISCONNECTED".to_string()), None)
        );
    }

    #[test]
    fn parsea_vista_previa_de_canal_con_miembros_y_servidor() {
        let mut guilds = HashMap::new();
        guilds.insert("g1".to_string(), "Squad".to_string());

        let payload = json!({
            "id": "c1",
            "name": "Gaming",
            "guild_id": "g1",
            "voice_states": [
                {
                    "nick": "Ana",
                    "user": { "id": "10", "username": "ana99", "avatar": "av1" }
                },
                {
                    "user": { "id": "11", "username": "luis", "global_name": "Luis" }
                }
            ]
        });

        let preview = parse_channel_preview(&payload, &guilds, Some("99")).unwrap();
        assert_eq!(preview.id, "c1");
        assert_eq!(preview.name, "Gaming");
        assert_eq!(preview.guild_id.as_deref(), Some("g1"));
        assert_eq!(preview.guild_name.as_deref(), Some("Squad"));
        assert!(!preview.is_private);
        assert!(!preview.name_is_fallback);
        assert_eq!(preview.members.len(), 2);
        assert_eq!(preview.members[0].name, "Ana");
        assert_eq!(preview.members[1].name, "Luis");
    }

    #[test]
    fn formatea_titulo_de_llamada_privada_segun_numero_de_participantes() {
        assert_eq!(format_private_call_title(&[]), None);
        assert_eq!(
            format_private_call_title(&["  ".into(), "".into()]),
            None
        );
        assert_eq!(
            format_private_call_title(&["Fer".into()]),
            Some("Fer".to_string())
        );
        assert_eq!(
            format_private_call_title(&["Fer".into(), "Ana".into(), "Fer".into()]),
            Some("Fer, Ana".to_string())
        );
        assert_eq!(
            format_private_call_title(&[
                "Fer".into(),
                "Ana".into(),
                "Luis".into(),
                "Marta".into()
            ]),
            Some("Fer, Ana +2".to_string())
        );
    }

    #[test]
    fn parsea_vista_previa_de_llamadas_privadas_con_miembros_recipients_y_vacia() {
        let guilds = HashMap::new();

        // 1. DM con otro miembro conectado en voice_states (sin nombre explícito)
        let dm_with_member = json!({
            "id": "dm1",
            "type": 1,
            "name": "",
            "voice_states": [
                { "user": { "id": "me", "username": "yo" } },
                { "user": { "id": "u2", "username": "fer99", "global_name": "Fer" } }
            ]
        });
        let p1 = parse_channel_preview(&dm_with_member, &guilds, Some("me")).unwrap();
        assert!(p1.is_private);
        assert!(!p1.name_is_fallback);
        assert_eq!(p1.name, "Fer");
        assert_eq!(p1.guild_name, None);

        // 2. Grupo privado sin nombre pero con recipients
        let group_with_recipients = json!({
            "id": "gdm1",
            "type": 3,
            "name": "",
            "recipients": [
                { "id": "me", "username": "yo" },
                { "id": "u2", "global_name": "Fer" },
                { "id": "u3", "username": "ana" },
                { "id": "u4", "global_name": "Luis" }
            ],
            "voice_states": []
        });
        let p2 = parse_channel_preview(&group_with_recipients, &guilds, Some("me")).unwrap();
        assert!(p2.is_private);
        assert!(!p2.name_is_fallback);
        assert_eq!(p2.name, "Fer, ana +1");

        // 3. Grupo privado con nombre explícito de Discord
        let named_group = json!({
            "id": "gdm2",
            "type": 3,
            "name": "Cena del viernes",
            "voice_states": []
        });
        let p3 = parse_channel_preview(&named_group, &guilds, Some("me")).unwrap();
        assert!(p3.is_private);
        assert!(!p3.name_is_fallback);
        assert_eq!(p3.name, "Cena del viernes");

        // 4. DM vacío sin nombre ni recipients -> fallback "Llamada privada" (nunca "Canal de voz")
        let empty_dm = json!({
            "id": "dm2",
            "type": 1,
            "name": "",
            "voice_states": []
        });
        let p4 = parse_channel_preview(&empty_dm, &guilds, Some("me")).unwrap();
        assert!(p4.is_private);
        assert!(p4.name_is_fallback);
        assert_eq!(p4.name, "Llamada privada");
    }

    #[test]
    fn construye_payload_select_voice_channel_con_force_true() {
        let payload = build_join_voice_payload("987654321");
        assert_eq!(payload["channel_id"], "987654321");
        assert_eq!(payload["force"], true);
    }

    #[test]
    fn limita_comunidades_vigiladas_y_filtra_solo_canales_con_gente() {
        let raw_ids: Vec<String> = (1..=12).map(|n| format!("g{n}")).collect();
        let normalized = normalize_watched_guild_ids(raw_ids);
        assert_eq!(normalized.len(), MAX_WATCHED_GUILDS);
        assert_eq!(normalized[0], "g1");
        assert_eq!(normalized[7], "g8");

        let channels = vec![
            DiscordChannelPreviewDto {
                id: "empty".into(),
                name: "Vacío".into(),
                guild_id: Some("g1".into()),
                guild_name: Some("Squad".into()),
                is_private: false,
                name_is_fallback: false,
                members: vec![],
            },
            DiscordChannelPreviewDto {
                id: "busy".into(),
                name: "Partida".into(),
                guild_id: Some("g1".into()),
                guild_name: Some("Squad".into()),
                is_private: false,
                name_is_fallback: false,
                members: vec![DiscordChannelPreviewMemberDto {
                    id: "u1".into(),
                    name: "Ana".into(),
                    color: "#6366f1".into(),
                    avatar_url: None,
                }],
            },
        ];
        let active = filter_active_channels(channels);
        assert_eq!(active.len(), 1);
        assert_eq!(active[0].id, "busy");
    }
}
