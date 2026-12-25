use std::collections::HashMap;
use std::ffi::c_void;
use std::mem::size_of;
use std::sync::{Mutex, OnceLock};

use serde::{Deserialize, Serialize};
use windows::core::{Interface, PCWSTR};
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::Graphics::Gdi::{
    DeleteObject, GetDC, GetDIBits, GetObjectW, ReleaseDC, BITMAP, BITMAPINFO, BITMAPINFOHEADER,
    BI_RGB, DIB_RGB_COLORS,
};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{
    eMultimedia, eRender, IAudioSessionControl, IAudioSessionControl2, IAudioSessionEnumerator,
    IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
    CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Shell::{
    ExtractIconExW, SHGetFileInfoW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON,
};
use windows::Win32::UI::WindowsAndMessaging::{DestroyIcon, GetIconInfo, HICON, ICONINFO};

static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AudioSessionDto {
    pub pid: u32,
    pub name: String,
    pub volume: f32,
    pub muted: bool,
    pub icon: Option<String>,
}

fn with_default_device<F, T>(f: F) -> Result<T, String>
where
    F: FnOnce(&IMMDevice) -> Result<T, String>,
{
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);

        let enumerator: IMMDeviceEnumerator = match CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) {
            Ok(en) => en,
            Err(e) => {
                CoUninitialize();
                return Err(format!("Error creando MMDeviceEnumerator: {e}"));
            }
        };

        let device = match enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) {
            Ok(d) => d,
            Err(e) => {
                CoUninitialize();
                return Err(format!("Error obteniendo default audio endpoint: {e}"));
            }
        };

        let result = f(&device);

        CoUninitialize();

        result
    }
}

fn with_endpoint_volume<F, T>(f: F) -> Result<T, String>
where
    F: FnOnce(&IAudioEndpointVolume) -> Result<T, String>,
{
    with_default_device(|device| unsafe {
        let endpoint_volume: IAudioEndpointVolume = device
            .Activate(CLSCTX_INPROC_SERVER, None)
            .map_err(|e| format!("Error activando IAudioEndpointVolume: {e}"))?;
        f(&endpoint_volume)
    })
}

fn with_session_manager<F, T>(f: F) -> Result<T, String>
where
    F: FnOnce(&IAudioSessionManager2) -> Result<T, String>,
{
    with_default_device(|device| unsafe {
        let session_manager: IAudioSessionManager2 = device
            .Activate(CLSCTX_INPROC_SERVER, None)
            .map_err(|e| format!("Error activando IAudioSessionManager2: {e}"))?;
        f(&session_manager)
    })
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

fn crc32(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &byte in data {
        crc ^= byte as u32;
        for _ in 0..8 {
            let mask = (crc & 1).wrapping_neg();
            crc = (crc >> 1) ^ (0xEDB8_8320 & mask);
        }
    }
    !crc
}

fn adler32(data: &[u8]) -> u32 {
    let mut a: u32 = 1;
    let mut b: u32 = 0;
    for &byte in data {
        a = (a + byte as u32) % 65521;
        b = (b + a) % 65521;
    }
    (b << 16) | a
}

fn push_png_chunk(out: &mut Vec<u8>, chunk_type: &[u8; 4], payload: &[u8]) {
    out.extend_from_slice(&(payload.len() as u32).to_be_bytes());
    let start = out.len();
    out.extend_from_slice(chunk_type);
    out.extend_from_slice(payload);
    let checksum = crc32(&out[start..]);
    out.extend_from_slice(&checksum.to_be_bytes());
}

fn encode_png_rgba(width: u32, height: u32, bgra_top_down: &[u8]) -> Vec<u8> {
    let row_bytes = (width as usize) * 4;
    let mut raw = Vec::with_capacity((row_bytes + 1) * (height as usize));
    for y in 0..(height as usize) {
        raw.push(0); // filtro PNG None
        let row = &bgra_top_down[y * row_bytes..(y + 1) * row_bytes];
        for px in row.chunks_exact(4) {
            raw.push(px[2]); // R
            raw.push(px[1]); // G
            raw.push(px[0]); // B
            raw.push(px[3]); // A
        }
    }

    // Stream zlib con bloques sin comprimir (stored blocks)
    let mut zlib = Vec::with_capacity(raw.len() + 32);
    zlib.push(0x78);
    zlib.push(0x01);
    let mut offset = 0;
    while offset < raw.len() {
        let remaining = raw.len() - offset;
        let block_len = remaining.min(65535);
        let is_final = if offset + block_len >= raw.len() { 1u8 } else { 0u8 };
        zlib.push(is_final);
        let len_u16 = block_len as u16;
        zlib.extend_from_slice(&len_u16.to_le_bytes());
        zlib.extend_from_slice(&(!len_u16).to_le_bytes());
        zlib.extend_from_slice(&raw[offset..offset + block_len]);
        offset += block_len;
    }
    zlib.extend_from_slice(&adler32(&raw).to_be_bytes());

    let mut png = Vec::with_capacity(zlib.len() + 64);
    png.extend_from_slice(&[137, 80, 78, 71, 13, 10, 26, 10]);

    let mut ihdr = [0u8; 13];
    ihdr[0..4].copy_from_slice(&width.to_be_bytes());
    ihdr[4..8].copy_from_slice(&height.to_be_bytes());
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    push_png_chunk(&mut png, b"IHDR", &ihdr);
    push_png_chunk(&mut png, b"IDAT", &zlib);
    push_png_chunk(&mut png, b"IEND", &[]);
    png
}

unsafe fn hicon_to_data_url(hicon: HICON) -> Option<String> {
    let mut icon_info = ICONINFO::default();
    if unsafe { GetIconInfo(hicon, &mut icon_info) }.is_err() {
        return None;
    }

    let hbm_color = icon_info.hbmColor;
    let hbm_mask = icon_info.hbmMask;

    let result = (|| {
        if hbm_color.is_invalid() {
            return None;
        }

        let mut bmp = BITMAP::default();
        let got = unsafe {
            GetObjectW(
                hbm_color.into(),
                size_of::<BITMAP>() as i32,
                Some(&mut bmp as *mut _ as *mut c_void),
            )
        };
        if got == 0 || bmp.bmWidth <= 0 || bmp.bmHeight <= 0 {
            return None;
        }

        let width = bmp.bmWidth as u32;
        let height = bmp.bmHeight as u32;
        if width > 256 || height > 256 {
            return None;
        }

        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width as i32,
                biHeight: -(height as i32), // top-down para PNG directo
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        let mut pixels = vec![0u8; (width * height * 4) as usize];
        let hdc = unsafe { GetDC(None) };
        if hdc.is_invalid() {
            return None;
        }

        let lines = unsafe {
            GetDIBits(
                hdc,
                hbm_color,
                0,
                height,
                Some(pixels.as_mut_ptr() as *mut c_void),
                &mut bmi,
                DIB_RGB_COLORS,
            )
        };

        // Si el icono no trae canal alfa (iconos antiguos), usar hbmMask para opacidad
        let has_alpha = pixels.chunks_exact(4).any(|px| px[3] != 0);
        if lines != 0 && !has_alpha && !hbm_mask.is_invalid() {
            let mut mask_pixels = vec![0u8; (width * height * 4) as usize];
            let mask_lines = unsafe {
                GetDIBits(
                    hdc,
                    hbm_mask,
                    0,
                    height,
                    Some(mask_pixels.as_mut_ptr() as *mut c_void),
                    &mut bmi,
                    DIB_RGB_COLORS,
                )
            };
            if mask_lines != 0 {
                for (px, m) in pixels.chunks_exact_mut(4).zip(mask_pixels.chunks_exact(4)) {
                    px[3] = if m[0] == 0 { 255 } else { 0 };
                }
            } else {
                for px in pixels.chunks_exact_mut(4) {
                    px[3] = 255;
                }
            }
        }

        unsafe { ReleaseDC(None, hdc) };

        if lines == 0 {
            return None;
        }

        let png_bytes = encode_png_rgba(width, height, &pixels);
        Some(format!("data:image/png;base64,{}", encode_base64(&png_bytes)))
    })();

    if !hbm_color.is_invalid() {
        let _ = unsafe { DeleteObject(hbm_color.into()) };
    }
    if !hbm_mask.is_invalid() {
        let _ = unsafe { DeleteObject(hbm_mask.into()) };
    }

    result
}

fn extract_icon_from_pe(path: &str, index: i32) -> Option<String> {
    let wide: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
    let mut large_icon = HICON::default();
    let count = unsafe {
        ExtractIconExW(PCWSTR(wide.as_ptr()), index, Some(&mut large_icon), None, 1)
    };
    if count > 0 && !large_icon.is_invalid() {
        let data = unsafe { hicon_to_data_url(large_icon) };
        let _ = unsafe { DestroyIcon(large_icon) };
        return data;
    }
    None
}

fn extract_icon_from_session_path(icon_path: &str) -> Option<String> {
    let trimmed = icon_path.trim().trim_start_matches('@').trim();
    if trimmed.is_empty() {
        return None;
    }

    // Formato "ruta\modulo.dll,-101" o "ruta\app.exe,0"
    if let Some((file_part, idx_part)) = trimmed.rsplit_once(',') {
        if let Ok(index) = idx_part.trim().parse::<i32>() {
            let clean_path = file_part.trim().trim_matches('"');
            if let Some(icon) = extract_icon_from_pe(clean_path, index) {
                return Some(icon);
            }
        }
    }

    let clean_path = trimmed.trim_matches('"');
    let lower = clean_path.to_lowercase();
    if lower.ends_with(".png") {
        if let Ok(bytes) = std::fs::read(clean_path) {
            if !bytes.is_empty() && bytes.len() <= 512 * 1024 {
                return Some(format!("data:image/png;base64,{}", encode_base64(&bytes)));
            }
        }
    }

    extract_icon_from_pe(clean_path, 0)
}

fn extract_icon_via_shell(full_path: &str) -> Option<String> {
    let wide: Vec<u16> = full_path.encode_utf16().chain(std::iter::once(0)).collect();
    let mut sfi = SHFILEINFOW::default();
    unsafe {
        let ok = SHGetFileInfoW(
            PCWSTR(wide.as_ptr()),
            windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES(0),
            Some(&mut sfi),
            size_of::<SHFILEINFOW>() as u32,
            SHGFI_ICON | SHGFI_LARGEICON,
        );
        if ok != 0 && !sfi.hIcon.is_invalid() {
            let data = hicon_to_data_url(sfi.hIcon);
            let _ = DestroyIcon(sfi.hIcon);
            data
        } else {
            None
        }
    }
}

fn get_cached_app_icon(exe_path: Option<&str>, session_icon_path: Option<&str>) -> Option<String> {
    let cache_key = exe_path
        .or(session_icon_path)
        .filter(|s| !s.is_empty())?;

    let cache = ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(guard) = cache.lock() {
        if let Some(entry) = guard.get(cache_key) {
            return entry.clone();
        }
    }

    let icon_data = exe_path
        .and_then(|p| extract_icon_from_pe(p, 0))
        .or_else(|| session_icon_path.and_then(extract_icon_from_session_path))
        .or_else(|| exe_path.and_then(extract_icon_via_shell));

    if let Ok(mut guard) = cache.lock() {
        guard.insert(cache_key.to_string(), icon_data.clone());
    }

    icon_data
}

pub fn get_process_name(pid: u32) -> String {
    get_process_info(pid).0
}

pub fn get_process_info(pid: u32) -> (String, Option<String>) {
    if pid == 0 {
        return ("System Sounds".to_string(), None);
    }
    unsafe {
        if let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut buffer = [0u16; 1024];
            let mut size = buffer.len() as u32;
            let result = QueryFullProcessImageNameW(
                handle,
                PROCESS_NAME_FORMAT(0),
                windows::core::PWSTR(buffer.as_mut_ptr()),
                &mut size,
            );
            let _ = CloseHandle(handle);

            if result.is_ok() && size > 0 {
                let full_path = String::from_utf16_lossy(&buffer[..size as usize]);
                let name = full_path
                    .rsplit('\\')
                    .next()
                    .unwrap_or(&full_path)
                    .to_string();
                return (name, Some(full_path));
            }
        }
    }
    (format!("Process ({pid})"), None)
}

pub fn get_audio_sessions() -> Result<Vec<AudioSessionDto>, String> {
    with_session_manager(|manager| unsafe {
        let enumerator: IAudioSessionEnumerator = manager
            .GetSessionEnumerator()
            .map_err(|e| format!("Error obteniendo IAudioSessionEnumerator: {e}"))?;

        let count = enumerator
            .GetCount()
            .map_err(|e| format!("Error obteniendo número de sesiones de audio: {e}"))?;

        let mut sessions = Vec::new();

        for i in 0..count {
            let control: IAudioSessionControl = match enumerator.GetSession(i) {
                Ok(c) => c,
                Err(_) => continue,
            };

            let (pid, name, exe_path) = if let Ok(control2) = control.cast::<IAudioSessionControl2>() {
                let pid = control2.GetProcessId().unwrap_or(0);
                let (name, exe_path) = get_process_info(pid);
                (pid, name, exe_path)
            } else {
                (0, "System Sounds".to_string(), None)
            };

            if let Ok(simple_vol) = control.cast::<ISimpleAudioVolume>() {
                let volume = simple_vol.GetMasterVolume().unwrap_or(1.0) * 100.0;
                let muted = simple_vol.GetMute().map(|m| m.as_bool()).unwrap_or(false);
                let session_icon_path = control.GetIconPath().ok().and_then(|pwstr| {
                    let s = pwstr.to_string().ok();
                    CoTaskMemFree(Some(pwstr.0 as *const c_void));
                    s.filter(|v| !v.trim().is_empty())
                });
                let icon = get_cached_app_icon(exe_path.as_deref(), session_icon_path.as_deref());

                sessions.push(AudioSessionDto {
                    pid,
                    name,
                    volume,
                    muted,
                    icon,
                });
            }
        }

        Ok(sessions)
    })
}

pub fn get_app_volume(pid: u32) -> Result<Option<f32>, String> {
    with_session_manager(|manager| unsafe {
        let enumerator: IAudioSessionEnumerator = manager
            .GetSessionEnumerator()
            .map_err(|e| format!("Error obteniendo IAudioSessionEnumerator: {e}"))?;

        let count = enumerator
            .GetCount()
            .map_err(|e| format!("Error obteniendo número de sesiones: {e}"))?;

        for i in 0..count {
            let control: IAudioSessionControl = match enumerator.GetSession(i) {
                Ok(c) => c,
                Err(_) => continue,
            };

            if let Ok(control2) = control.cast::<IAudioSessionControl2>() {
                if let Ok(session_pid) = control2.GetProcessId() {
                    if session_pid == pid {
                        if let Ok(simple_vol) = control.cast::<ISimpleAudioVolume>() {
                            let level = simple_vol
                                .GetMasterVolume()
                                .map_err(|e| format!("Error leyendo volumen de app: {e}"))?;
                            return Ok(Some(level * 100.0));
                        }
                    }
                }
            }
        }

        Ok(None)
    })
}

pub fn set_app_volume(pid: u32, volume: f32) -> Result<bool, String> {
    let scalar = volume.clamp(0.0, 100.0) / 100.0;
    let target_name = if pid != 0 {
        get_process_name(pid).to_lowercase()
    } else {
        String::new()
    };

    with_session_manager(|manager| unsafe {
        let enumerator: IAudioSessionEnumerator = manager
            .GetSessionEnumerator()
            .map_err(|e| format!("Error obteniendo IAudioSessionEnumerator: {e}"))?;

        let count = enumerator
            .GetCount()
            .map_err(|e| format!("Error obteniendo número de sesiones: {e}"))?;

        let mut found = false;
        let event_context = windows::core::GUID::zeroed();

        for i in 0..count {
            let control: IAudioSessionControl = match enumerator.GetSession(i) {
                Ok(c) => c,
                Err(_) => continue,
            };

            let matches = if let Ok(control2) = control.cast::<IAudioSessionControl2>() {
                if let Ok(session_pid) = control2.GetProcessId() {
                    if session_pid == pid {
                        true
                    } else if !target_name.is_empty() && !target_name.starts_with("process (") {
                        let name = get_process_name(session_pid).to_lowercase();
                        name == target_name
                    } else {
                        false
                    }
                } else {
                    false
                }
            } else {
                false
            };

            if matches {
                if let Ok(simple_vol) = control.cast::<ISimpleAudioVolume>() {
                    let _ = simple_vol.SetMasterVolume(scalar, &event_context);
                    found = true;
                }
            }
        }

        Ok(found)
    })
}

pub fn set_app_mute(pid: u32, muted: bool) -> Result<bool, String> {
    let target_name = if pid != 0 {
        get_process_name(pid).to_lowercase()
    } else {
        String::new()
    };

    with_session_manager(|manager| unsafe {
        let enumerator: IAudioSessionEnumerator = manager
            .GetSessionEnumerator()
            .map_err(|e| format!("Error obteniendo IAudioSessionEnumerator: {e}"))?;

        let count = enumerator
            .GetCount()
            .map_err(|e| format!("Error obteniendo número de sesiones: {e}"))?;

        let mut found = false;
        let event_context = windows::core::GUID::zeroed();

        for i in 0..count {
            let control: IAudioSessionControl = match enumerator.GetSession(i) {
                Ok(c) => c,
                Err(_) => continue,
            };

            let matches = if let Ok(control2) = control.cast::<IAudioSessionControl2>() {
                if let Ok(session_pid) = control2.GetProcessId() {
                    if session_pid == pid {
                        true
                    } else if !target_name.is_empty() && !target_name.starts_with("process (") {
                        let name = get_process_name(session_pid).to_lowercase();
                        name == target_name
                    } else {
                        false
                    }
                } else {
                    false
                }
            } else {
                false
            };

            if matches {
                if let Ok(simple_vol) = control.cast::<ISimpleAudioVolume>() {
                    let _ = simple_vol.SetMute(muted, &event_context);
                    found = true;
                }
            }
        }

        Ok(found)
    })
}

pub fn get_master_volume() -> Result<f32, String> {
    with_endpoint_volume(|endpoint| unsafe {
        let level = endpoint
            .GetMasterVolumeLevelScalar()
            .map_err(|e| format!("Error obteniendo volumen maestro: {e}"))?;
        Ok(level * 100.0)
    })
}

pub fn set_master_volume(volume: f32) -> Result<(), String> {
    let scalar = volume.clamp(0.0, 100.0) / 100.0;
    with_endpoint_volume(|endpoint| unsafe {
        endpoint
            .SetMasterVolumeLevelScalar(scalar, std::ptr::null())
            .map_err(|e| format!("Error asignando volumen maestro: {e}"))?;
        Ok(())
    })
}

pub fn get_master_mute() -> Result<bool, String> {
    with_endpoint_volume(|endpoint| unsafe {
        let muted = endpoint
            .GetMute()
            .map_err(|e| format!("Error obteniendo mute maestro: {e}"))?;
        Ok(muted.as_bool())
    })
}

pub fn set_master_mute(muted: bool) -> Result<(), String> {
    with_endpoint_volume(|endpoint| unsafe {
        endpoint
            .SetMute(muted, std::ptr::null())
            .map_err(|e| format!("Error asignando mute maestro: {e}"))?;
        Ok(())
    })
}

#[tauri::command]
pub fn get_master_volume_command() -> Result<f32, String> {
    get_master_volume()
}

#[tauri::command]
pub fn set_master_volume_command(volume: f32) -> Result<(), String> {
    set_master_volume(volume)
}

#[tauri::command]
pub fn get_master_mute_command() -> Result<bool, String> {
    get_master_mute()
}

#[tauri::command]
pub fn set_master_mute_command(muted: bool) -> Result<(), String> {
    set_master_mute(muted)
}

#[tauri::command]
pub fn get_audio_sessions_command() -> Result<Vec<AudioSessionDto>, String> {
    get_audio_sessions()
}

#[tauri::command]
pub fn get_app_volume_command(pid: u32) -> Result<Option<f32>, String> {
    get_app_volume(pid)
}

#[tauri::command]
pub fn set_app_volume_command(pid: u32, volume: f32) -> Result<bool, String> {
    set_app_volume(pid, volume)
}

#[tauri::command]
pub fn set_app_mute_command(pid: u32, muted: bool) -> Result<bool, String> {
    set_app_mute(pid, muted)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clamp_volumen_correcto() {
        assert_eq!(150.0f32.clamp(0.0, 100.0) / 100.0, 1.0);
        assert_eq!((-10.0f32).clamp(0.0, 100.0) / 100.0, 0.0);
        assert_eq!(50.0f32.clamp(0.0, 100.0) / 100.0, 0.5);
    }

    #[test]
    fn serializa_audio_session_dto_camel_case() {
        let session = AudioSessionDto {
            pid: 1234,
            name: "firefox.exe".into(),
            volume: 75.5,
            muted: false,
            icon: Some("data:image/bmp;base64,Qk0=".into()),
        };
        let json = serde_json::to_string(&session).unwrap();
        assert!(json.contains("\"pid\":1234"));
        assert!(json.contains("\"name\":\"firefox.exe\""));
        assert!(json.contains("\"volume\":75.5"));
        assert!(json.contains("\"muted\":false"));
        assert!(json.contains("\"icon\":\"data:image/bmp;base64,Qk0=\""));
    }

    #[test]
    fn codifica_png_rgba_valido() {
        let pixels = vec![255u8; 4 * 2 * 2]; // 2x2 BGRA
        let png = encode_png_rgba(2, 2, &pixels);
        assert_eq!(&png[0..8], &[137, 80, 78, 71, 13, 10, 26, 10]);
        assert_eq!(&png[12..16], b"IHDR");
        assert!(png.windows(4).any(|w| w == b"IDAT"));
        assert!(png.ends_with(&[0, 0, 0, 0, b'I', b'E', b'N', b'D', 0xAE, 0x42, 0x60, 0x82]));
    }

    #[test]
    fn extrae_icono_real_de_explorer_en_png() {
        let icon = extract_icon_from_pe(r"C:\Windows\explorer.exe", 0);
        assert!(
            icon.as_deref().is_some_and(|s| s.starts_with("data:image/png;base64,")),
            "Debería extraer el icono real de explorer.exe como PNG"
        );
    }
}
