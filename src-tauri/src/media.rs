use std::sync::{mpsc, Mutex, OnceLock};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession,
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionMediaProperties,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::DataReader;

use crate::audio::get_audio_sessions;

const MAX_THUMBNAIL_BYTES: u64 = 2 * 1024 * 1024;

type ThumbnailCacheEntry = Option<(String, Option<String>)>;

static THUMBNAIL_CACHE: OnceLock<Mutex<ThumbnailCacheEntry>> = OnceLock::new();
static MEDIA_SOURCE_CONFIG: OnceLock<Mutex<MediaSourceConfig>> = OnceLock::new();

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MediaSourceConfig {
    /// "auto" | "selected" | "priority"
    pub mode: String,
    pub selected_app_id: Option<String>,
    pub priority_list: Vec<String>,
}

impl Default for MediaSourceConfig {
    fn default() -> Self {
        Self {
            mode: "auto".to_string(),
            selected_app_id: None,
            priority_list: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MediaSessionInfoDto {
    pub key: String,
    pub app_id: String,
    pub label: String,
    pub is_playing: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TrackDto {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub progress: f64,
    pub duration: f64,
    pub is_playing: bool,
    pub source_app_id: Option<String>,
    pub thumbnail: Option<String>,
}

fn detect_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 8 && bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some("image/png");
    }
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some("image/jpeg");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    if bytes.len() >= 6 && (&bytes[0..6] == b"GIF87a" || &bytes[0..6] == b"GIF89a") {
        return Some("image/gif");
    }
    None
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn read_thumbnail_data_url(
    props: &GlobalSystemMediaTransportControlsSessionMediaProperties,
) -> Option<String> {
    let thumb_ref = props.Thumbnail().ok()?;
    let stream = thumb_ref.OpenReadAsync().ok()?.join().ok()?;
    let size = stream.Size().ok()?;
    if size == 0 || size > MAX_THUMBNAIL_BYTES {
        return None;
    }

    let input = stream.GetInputStreamAt(0).ok()?;
    let reader = DataReader::CreateDataReader(&input).ok()?;
    let loaded = reader.LoadAsync(size as u32).ok()?.join().ok()? as usize;
    if loaded == 0 {
        return None;
    }

    let mut bytes = vec![0u8; loaded];
    reader.ReadBytes(&mut bytes).ok()?;

    let mime = detect_image_mime(&bytes).map(str::to_string).or_else(|| {
        let content_type = stream.ContentType().ok()?.to_string();
        if content_type.starts_with("image/") {
            Some(content_type)
        } else {
            None
        }
    })?;

    Some(format!("data:{mime};base64,{}", encode_base64(&bytes)))
}

fn get_cached_thumbnail(
    key: &str,
    props: &GlobalSystemMediaTransportControlsSessionMediaProperties,
) -> Option<String> {
    let cache = THUMBNAIL_CACHE.get_or_init(|| Mutex::new(None));
    if let Ok(guard) = cache.lock() {
        if let Some((cached_key, cached_value)) = guard.as_ref() {
            if cached_key == key {
                return cached_value.clone();
            }
        }
    }

    let fresh = read_thumbnail_data_url(props);
    if let Ok(mut guard) = cache.lock() {
        *guard = Some((key.to_string(), fresh.clone()));
    }
    fresh
}

pub fn canonicalize_media_app(raw_app_id: &str) -> (String, String) {
    let trimmed = raw_app_id.trim();
    let lower = trimmed.to_lowercase();

    if lower.is_empty() {
        return ("unknown".to_string(), "Desconocido".to_string());
    }

    let is_hex_16 = trimmed.len() == 16 && trimmed.chars().all(|c| c.is_ascii_hexdigit());
    if is_hex_16 || lower.contains("firefox") {
        return ("firefox".to_string(), "Firefox".to_string());
    }
    if lower.contains("spotify") {
        return ("spotify".to_string(), "Spotify".to_string());
    }
    if lower.contains("msedge") || lower == "edge" || lower.contains("microsoftedge") {
        return ("edge".to_string(), "Edge".to_string());
    }
    if lower.contains("brave") {
        return ("brave".to_string(), "Brave".to_string());
    }
    if lower.contains("opera") {
        return ("opera".to_string(), "Opera".to_string());
    }
    if lower.contains("vivaldi") {
        return ("vivaldi".to_string(), "Vivaldi".to_string());
    }
    if lower.contains("chrome") {
        return ("chrome".to_string(), "Chrome".to_string());
    }
    if lower.contains("vlc") {
        return ("vlc".to_string(), "VLC".to_string());
    }
    if lower.contains("applemusic") || lower.contains("apple.music") || lower == "apple-music" {
        return ("apple-music".to_string(), "Apple Music".to_string());
    }
    if lower.contains("tidal") {
        return ("tidal".to_string(), "TIDAL".to_string());
    }
    if lower.contains("youtube") || lower.contains("ytmdesktop") {
        return ("youtube-music".to_string(), "YouTube Music".to_string());
    }
    if lower.contains("foobar") {
        return ("foobar2000".to_string(), "foobar2000".to_string());
    }
    if lower.contains("musicbee") {
        return ("musicbee".to_string(), "MusicBee".to_string());
    }
    if lower.contains("aimp") {
        return ("aimp".to_string(), "AIMP".to_string());
    }
    if lower.contains("discord") {
        return ("discord".to_string(), "Discord".to_string());
    }

    // Limpiar sufijos .exe o !App de AUMIDs UWP genéricos
    let without_bang = trimmed.split('!').next().unwrap_or(trimmed);
    let base = without_bang
        .rsplit(['\\', '/', '.'])
        .next()
        .unwrap_or(without_bang)
        .trim_end_matches(".exe")
        .trim_end_matches(".EXE")
        .trim();
    let clean = if base.is_empty() { trimmed } else { base };
    let key = clean.to_lowercase();
    let mut chars = clean.chars();
    let label = match chars.next() {
        Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
        None => clean.to_string(),
    };
    (key, label)
}

pub fn pick_session_index(
    sessions: &[(String, bool)],
    current_idx: Option<usize>,
    config: &MediaSourceConfig,
) -> Option<usize> {
    if sessions.is_empty() {
        return None;
    }

    let find_best_match = |target_key: &str| -> Option<usize> {
        let mut fallback: Option<usize> = None;
        for (idx, (key, is_playing)) in sessions.iter().enumerate() {
            if key == target_key {
                if *is_playing {
                    return Some(idx);
                }
                if fallback.is_none() {
                    fallback = Some(idx);
                }
            }
        }
        fallback
    };

    match config.mode.as_str() {
        "selected" => {
            let selected_raw = config.selected_app_id.as_deref()?.trim();
            if selected_raw.is_empty() {
                return current_idx.or(Some(0));
            }
            let (target_key, _) = canonicalize_media_app(selected_raw);
            find_best_match(&target_key)
        }
        "priority" => {
            for entry in &config.priority_list {
                let trimmed = entry.trim();
                if trimmed.is_empty() {
                    continue;
                }
                let (target_key, _) = canonicalize_media_app(trimmed);
                if let Some(idx) = find_best_match(&target_key) {
                    return Some(idx);
                }
            }
            current_idx
                .or_else(|| sessions.iter().position(|(_, playing)| *playing))
                .or(Some(0))
        }
        _ => current_idx
            .or_else(|| sessions.iter().position(|(_, playing)| *playing))
            .or(Some(0)),
    }
}

fn current_media_source_config() -> MediaSourceConfig {
    let lock = MEDIA_SOURCE_CONFIG.get_or_init(|| Mutex::new(MediaSourceConfig::default()));
    lock.lock()
        .map(|guard| guard.clone())
        .unwrap_or_default()
}

pub fn set_media_source_config(config: MediaSourceConfig) {
    let lock = MEDIA_SOURCE_CONFIG.get_or_init(|| Mutex::new(MediaSourceConfig::default()));
    if let Ok(mut guard) = lock.lock() {
        *guard = config;
    }
}

fn session_is_playing(session: &GlobalSystemMediaTransportControlsSession) -> bool {
    match session.GetPlaybackInfo() {
        Ok(info) => matches!(
            info.PlaybackStatus(),
            Ok(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
        ),
        Err(_) => false,
    }
}

fn get_current_session() -> Result<Option<GlobalSystemMediaTransportControlsSession>, String> {
    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .map_err(|e| format!("Error solicitando SessionManager: {e}"))?
        .join()
        .map_err(|e| format!("Error esperando SessionManager: {e}"))?;

    let config = current_media_source_config();
    if config.mode == "auto" {
        return match manager.GetCurrentSession() {
            Ok(session) => Ok(Some(session)),
            Err(_) => Ok(None),
        };
    }

    let current_app_id = manager
        .GetCurrentSession()
        .ok()
        .and_then(|s| s.SourceAppUserModelId().ok())
        .map(|s| s.to_string());

    let Ok(session_list) = manager.GetSessions() else {
        return match manager.GetCurrentSession() {
            Ok(session) if config.mode != "selected" => Ok(Some(session)),
            _ => Ok(None),
        };
    };

    let count = session_list.Size().unwrap_or(0);
    let mut sessions = Vec::with_capacity(count as usize);
    let mut keys_and_state = Vec::with_capacity(count as usize);
    let mut current_idx = None;

    for i in 0..count {
        if let Ok(s) = session_list.GetAt(i) {
            let raw_id = s
                .SourceAppUserModelId()
                .map(|id| id.to_string())
                .unwrap_or_default();
            if current_idx.is_none()
                && current_app_id
                    .as_deref()
                    .is_some_and(|cid| cid == raw_id)
            {
                current_idx = Some(sessions.len());
            }
            let (key, _) = canonicalize_media_app(&raw_id);
            let playing = session_is_playing(&s);
            keys_and_state.push((key, playing));
            sessions.push(s);
        }
    }

    let picked = pick_session_index(&keys_and_state, current_idx, &config);
    Ok(picked.and_then(|idx| sessions.into_iter().nth(idx)))
}

pub fn list_media_sessions() -> Result<Vec<MediaSessionInfoDto>, String> {
    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .map_err(|e| format!("Error solicitando SessionManager: {e}"))?
        .join()
        .map_err(|e| format!("Error esperando SessionManager: {e}"))?;

    let Ok(session_list) = manager.GetSessions() else {
        return Ok(Vec::new());
    };

    let count = session_list.Size().unwrap_or(0);
    let mut result: Vec<MediaSessionInfoDto> = Vec::new();
    for i in 0..count {
        if let Ok(s) = session_list.GetAt(i) {
            let raw_id = s
                .SourceAppUserModelId()
                .map(|id| id.to_string())
                .unwrap_or_default();
            if raw_id.trim().is_empty() {
                continue;
            }
            let (key, label) = canonicalize_media_app(&raw_id);
            let is_playing = session_is_playing(&s);
            if let Some(existing) = result.iter_mut().find(|item| item.key == key) {
                existing.is_playing = existing.is_playing || is_playing;
            } else {
                result.push(MediaSessionInfoDto {
                    key,
                    app_id: raw_id,
                    label,
                    is_playing,
                });
            }
        }
    }
    Ok(result)
}

pub fn get_current_media_track() -> Result<Option<TrackDto>, String> {
    let session = match get_current_session()? {
        Some(s) => s,
        None => return Ok(None),
    };

    let source_app_id = session.SourceAppUserModelId().map(|s| s.to_string()).ok();

    let props = session
        .TryGetMediaPropertiesAsync()
        .map_err(|e| format!("Error solicitando MediaProperties: {e}"))?
        .join()
        .map_err(|e| format!("Error esperando MediaProperties: {e}"))?;

    let title = props.Title().map(|s| s.to_string()).unwrap_or_default();
    let artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
    let album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();

    let is_playing = match session.GetPlaybackInfo() {
        Ok(info) => matches!(
            info.PlaybackStatus(),
            Ok(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
        ),
        Err(_) => false,
    };

    let (progress, duration) = match session.GetTimelineProperties() {
        Ok(timeline) => {
            // TimeSpan.Duration está expresado en unidades de 100 nanosegundos (10_000_000 por segundo)
            let mut pos_sec = timeline.Position().map(|t| t.Duration as f64 / 10_000_000.0).unwrap_or(0.0);
            let dur_sec = timeline.EndTime().map(|t| t.Duration as f64 / 10_000_000.0).unwrap_or(0.0);

            // Si está reproduciendo, sumar el tiempo transcurrido desde LastUpdatedTime
            if is_playing {
                if let Ok(last_updated) = timeline.LastUpdatedTime() {
                    if let Ok(duration_since_epoch) = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH) {
                        // Offset entre epoch 1601 (UniversalTime) y epoch 1970 (UNIX): 11644473600 segundos
                        let now_100ns = (duration_since_epoch.as_nanos() / 100) as i64 + 116_444_736_000_000_000i64;
                        let elapsed_100ns = now_100ns - last_updated.UniversalTime;
                        if elapsed_100ns > 0 {
                            let elapsed_sec = elapsed_100ns as f64 / 10_000_000.0;
                            pos_sec = (pos_sec + elapsed_sec).min(dur_sec);
                        }
                    }
                }
            }

            (pos_sec, dur_sec)
        }
        Err(_) => (0.0, 0.0),
    };

    if title.is_empty() && artist.is_empty() {
        return Ok(None);
    }

    let cache_key = format!("{title}\u{0}{artist}\u{0}{album}");
    let thumbnail = get_cached_thumbnail(&cache_key, &props);

    Ok(Some(TrackDto {
        title,
        artist,
        album,
        progress,
        duration,
        is_playing,
        source_app_id,
        thumbnail,
    }))
}

pub fn get_media_source_pid() -> Result<Option<u32>, String> {
    let session = match get_current_session()? {
        Some(s) => s,
        None => return Ok(None),
    };

    let app_id = match session.SourceAppUserModelId() {
        Ok(id) => id.to_string(),
        Err(_) => return Ok(None),
    };
    let app_id_lower = app_id.to_lowercase();

    let sessions = get_audio_sessions()?;
    if sessions.is_empty() {
        return Ok(None);
    }

    // 1. Coincidencia directa o por inclusión entre app_id y name del proceso
    for s in &sessions {
        if s.pid == 0 {
            continue;
        }
        let proc_base = s.name.to_lowercase().replace(".exe", "");
        if !proc_base.is_empty() && (app_id_lower.contains(&proc_base) || proc_base.contains(&app_id_lower)) {
            return Ok(Some(s.pid));
        }
    }

    // 2. Mapeos comunes conocidos por nombre de ejecutable
    let known_apps = [
        ("firefox", "firefox.exe"),
        ("spotify", "spotify.exe"),
        ("chrome", "chrome.exe"),
        ("edge", "msedge.exe"),
        ("brave", "brave.exe"),
        ("opera", "opera.exe"),
        ("vlc", "vlc.exe"),
        ("discord", "discord.exe"),
    ];
    for (keyword, exe) in known_apps {
        if app_id_lower.contains(keyword) {
            for s in &sessions {
                if s.name.to_lowercase() == exe {
                    return Ok(Some(s.pid));
                }
            }
        }
    }

    // 3. AUMIDs tipo hash de 16 caracteres hexadecimales (generados por Mozilla Firefox / derivativos)
    // Ejemplo real verificado: "308046B0AF4A39CB"
    let is_hex_16 = app_id.len() == 16 && app_id.chars().all(|c| c.is_ascii_hexdigit());
    if is_hex_16 {
        for s in &sessions {
            if s.name.to_lowercase().contains("firefox") {
                return Ok(Some(s.pid));
            }
        }
    }

    // 4. Si hay sesiones activas de reproductores / navegadores conocidos de medios
    let media_exes = [
        "firefox.exe",
        "spotify.exe",
        "chrome.exe",
        "msedge.exe",
        "brave.exe",
        "opera.exe",
        "vlc.exe",
        "foobar2000.exe",
        "aimp.exe",
        "musicbee.exe",
    ];
    let matching_media_sessions: Vec<_> = sessions
        .iter()
        .filter(|s| s.pid != 0 && media_exes.contains(&s.name.to_lowercase().as_str()))
        .collect();

    if matching_media_sessions.len() == 1 {
        return Ok(Some(matching_media_sessions[0].pid));
    }

    // 5. Fallback: si sólo hay una sesión no del sistema activa
    let non_system_sessions: Vec<_> = sessions.iter().filter(|s| s.pid != 0).collect();
    if non_system_sessions.len() == 1 {
        return Ok(Some(non_system_sessions[0].pid));
    }

    Ok(None)
}

pub fn media_toggle_play() -> Result<(), String> {
    let session = get_current_session()?
        .ok_or_else(|| "No hay ninguna sesión de medios activa".to_string())?;

    session
        .TryTogglePlayPauseAsync()
        .map_err(|e| format!("Error enviando Play/Pause: {e}"))?
        .join()
        .map_err(|e| format!("Error esperando respuesta Play/Pause: {e}"))?;

    Ok(())
}

pub fn media_next() -> Result<(), String> {
    let session = get_current_session()?
        .ok_or_else(|| "No hay ninguna sesión de medios activa".to_string())?;

    session
        .TrySkipNextAsync()
        .map_err(|e| format!("Error enviando Next: {e}"))?
        .join()
        .map_err(|e| format!("Error esperando respuesta Next: {e}"))?;

    Ok(())
}

pub fn media_previous() -> Result<(), String> {
    let session = get_current_session()?
        .ok_or_else(|| "No hay ninguna sesión de medios activa".to_string())?;

    session
        .TrySkipPreviousAsync()
        .map_err(|e| format!("Error enviando Previous: {e}"))?
        .join()
        .map_err(|e| format!("Error esperando respuesta Previous: {e}"))?;

    Ok(())
}

const MEDIA_CALL_TIMEOUT: Duration = Duration::from_millis(1200);

/// Ejecuta una operación WinRT/SMTC en un hilo MTA limpio (fuera del hilo STA
/// de la interfaz) con un timeout de seguridad para evitar deadlocks o bloqueos
/// si un navegador tarda en responder al stream de carátula.
async fn run_media_task<T, F>(f: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(move || {
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || {
            let _ = tx.send(f());
        });
        match rx.recv_timeout(MEDIA_CALL_TIMEOUT) {
            Ok(res) => res,
            Err(_) => Err("Tiempo de espera agotado consultando SMTC".to_string()),
        }
    })
    .await
    .map_err(|e| format!("Error ejecutando tarea de medios: {e}"))?
}

#[tauri::command]
pub async fn get_media_track_command() -> Result<Option<TrackDto>, String> {
    run_media_task(get_current_media_track).await
}

#[tauri::command]
pub async fn media_toggle_play_command() -> Result<(), String> {
    run_media_task(media_toggle_play).await
}

#[tauri::command]
pub async fn media_next_command() -> Result<(), String> {
    run_media_task(media_next).await
}

#[tauri::command]
pub async fn media_previous_command() -> Result<(), String> {
    run_media_task(media_previous).await
}

#[tauri::command]
pub async fn get_media_source_pid_command() -> Result<Option<u32>, String> {
    run_media_task(get_media_source_pid).await
}

#[tauri::command]
pub async fn list_media_sessions_command() -> Result<Vec<MediaSessionInfoDto>, String> {
    run_media_task(list_media_sessions).await
}

#[tauri::command]
pub fn set_media_source_config_command(
    mode: String,
    selected_app_id: Option<String>,
    priority_list: Vec<String>,
) -> Result<(), String> {
    let normalized_mode = match mode.as_str() {
        "selected" => "selected",
        "priority" => "priority",
        _ => "auto",
    }
    .to_string();
    set_media_source_config(MediaSourceConfig {
        mode: normalized_mode,
        selected_app_id: selected_app_id.filter(|s| !s.trim().is_empty()),
        priority_list: priority_list
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .take(10)
            .collect(),
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializa_track_dto_en_camel_case() {
        let track = TrackDto {
            title: "Song".into(),
            artist: "Artist".into(),
            album: "Album".into(),
            progress: 10.0,
            duration: 100.0,
            is_playing: true,
            source_app_id: Some("Mozilla.Firefox".into()),
            thumbnail: Some("data:image/png;base64,AA==".into()),
        };
        let json = serde_json::to_string(&track).unwrap();
        assert!(json.contains("\"isPlaying\":true"));
        assert!(json.contains("\"title\":\"Song\""));
        assert!(json.contains("\"sourceAppId\":\"Mozilla.Firefox\""));
        assert!(json.contains("\"thumbnail\":\"data:image/png;base64,AA==\""));
    }

    #[test]
    fn codifica_base64_correctamente() {
        assert_eq!(encode_base64(b""), "");
        assert_eq!(encode_base64(b"f"), "Zg==");
        assert_eq!(encode_base64(b"fo"), "Zm8=");
        assert_eq!(encode_base64(b"foo"), "Zm9v");
        assert_eq!(encode_base64(b"Zoun"), "Wm91bg==");
    }

    #[test]
    fn detecta_mime_de_imagenes_comunes() {
        assert_eq!(
            detect_image_mime(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0]),
            Some("image/png")
        );
        assert_eq!(detect_image_mime(&[0xFF, 0xD8, 0xFF, 0xE0]), Some("image/jpeg"));
        assert_eq!(detect_image_mime(b"RIFF1234WEBP"), Some("image/webp"));
        assert_eq!(detect_image_mime(b"GIF89a..."), Some("image/gif"));
        assert_eq!(detect_image_mime(b"not-an-image"), None);
    }

    #[test]
    fn detecta_aumid_hex_de_16_caracteres() {
        let aumid = "308046B0AF4A39CB";
        let is_hex_16 = aumid.len() == 16 && aumid.chars().all(|c| c.is_ascii_hexdigit());
        assert!(is_hex_16);

        let invalid = "Spotify.Music";
        let is_not = invalid.len() == 16 && invalid.chars().all(|c| c.is_ascii_hexdigit());
        assert!(!is_not);
    }

    #[test]
    fn normaliza_aumid_de_reproductores_comunes_y_firefox_hex() {
        assert_eq!(
            canonicalize_media_app("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"),
            ("spotify".to_string(), "Spotify".to_string())
        );
        assert_eq!(
            canonicalize_media_app("308046B0AF4A39CB"),
            ("firefox".to_string(), "Firefox".to_string())
        );
        assert_eq!(
            canonicalize_media_app("msedge.exe"),
            ("edge".to_string(), "Edge".to_string())
        );
    }

    #[test]
    fn selecciona_sesion_segun_modo_auto_selected_y_priority() {
        let sessions = vec![
            ("firefox".to_string(), true),
            ("spotify".to_string(), false),
            ("chrome".to_string(), false),
        ];

        // Auto: respeta current_idx del sistema
        let auto_cfg = MediaSourceConfig::default();
        assert_eq!(pick_session_index(&sessions, Some(0), &auto_cfg), Some(0));

        // Selected: solo devuelve Spotify si existe; si elige VLC (ausente), devuelve None
        let selected_spotify = MediaSourceConfig {
            mode: "selected".into(),
            selected_app_id: Some("spotify".into()),
            priority_list: vec![],
        };
        assert_eq!(
            pick_session_index(&sessions, Some(0), &selected_spotify),
            Some(1)
        );

        let selected_missing = MediaSourceConfig {
            mode: "selected".into(),
            selected_app_id: Some("vlc".into()),
            priority_list: vec![],
        };
        assert_eq!(
            pick_session_index(&sessions, Some(0), &selected_missing),
            None
        );

        // Priority: elige la primera de la lista que esté abierta (Spotify antes que Firefox)
        let priority_cfg = MediaSourceConfig {
            mode: "priority".into(),
            selected_app_id: None,
            priority_list: vec!["vlc".into(), "spotify".into(), "firefox".into()],
        };
        assert_eq!(
            pick_session_index(&sessions, Some(0), &priority_cfg),
            Some(1)
        );

        // Priority sin ninguna coincidencia: cae al detectable del sistema
        let priority_fallback = MediaSourceConfig {
            mode: "priority".into(),
            selected_app_id: None,
            priority_list: vec!["vlc".into()],
        };
        assert_eq!(
            pick_session_index(&sessions, Some(0), &priority_fallback),
            Some(0)
        );
    }
}
