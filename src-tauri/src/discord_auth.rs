/// Almacenamiento cifrado de credenciales de Discord (Windows DPAPI) e intercambio
/// de tokens OAuth2 sobre HTTPS nativo de Windows (WinHTTP).
use std::{
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};

#[cfg(target_os = "windows")]
use windows::{
    Win32::{
        Foundation::{HLOCAL, LocalFree},
        Networking::WinHttp::{
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER,
            WINHTTP_QUERY_STATUS_CODE, WinHttpCloseHandle, WinHttpConnect, WinHttpOpen,
            WinHttpOpenRequest, WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData,
            WinHttpReceiveResponse, WinHttpSendRequest,
        },
        Security::Cryptography::{
            CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
        },
    },
    core::{PCWSTR, w},
};

const DISCORD_API_HOST: &str = "discord.com";
const DISCORD_TOKEN_PATH: &str = "/api/oauth2/token";
const REDIRECT_URI: &str = "http://localhost";
const TOKEN_REFRESH_MARGIN_SECS: u64 = 120;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiscordCredentials {
    pub client_id: String,
    pub client_secret: String,
    pub access_token: Option<String>,
    pub refresh_token: Option<String>,
    pub expires_at: Option<u64>,
    pub user_name: Option<String>,
    pub user_id: Option<String>,
}

impl DiscordCredentials {
    pub fn is_configured(&self) -> bool {
        !self.client_id.trim().is_empty() && !self.client_secret.trim().is_empty()
    }

    pub fn has_access_token(&self) -> bool {
        self.access_token
            .as_deref()
            .is_some_and(|token| !token.is_empty())
    }

    pub fn is_token_expired(&self, now_secs: u64) -> bool {
        match self.expires_at {
            Some(expires_at) => now_secs.saturating_add(TOKEN_REFRESH_MARGIN_SECS) >= expires_at,
            None => false,
        }
    }

    pub fn clear_tokens(&mut self) {
        self.access_token = None;
        self.refresh_token = None;
        self.expires_at = None;
        self.user_name = None;
        self.user_id = None;
    }
}

/// Resumen seguro de la configuración/autenticación de Discord para el frontend.
/// Nunca expone `client_secret`, `access_token` ni `refresh_token`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiscordAuthInfoDto {
    pub client_id: String,
    pub has_client_secret: bool,
    pub authorized: bool,
    pub user_name: Option<String>,
    pub status: String,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct OAuthTokenResponse {
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub expires_in: u64,
}

pub fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn credentials_path() -> Result<PathBuf, String> {
    let base = std::env::var("LOCALAPPDATA")
        .map(PathBuf::from)
        .map_err(|_| "No se pudo resolver LOCALAPPDATA".to_string())?;
    Ok(base.join("Zoun").join("discord.dat"))
}

fn legacy_credentials_path() -> Option<PathBuf> {
    std::env::var("LOCALAPPDATA")
        .ok()
        .map(PathBuf::from)
        .map(|base| base.join("QuickBar").join("discord.dat"))
}

/// Cifra bytes arbitrarios vinculados al usuario actual de Windows (DPAPI).
#[cfg(target_os = "windows")]
pub fn dpapi_encrypt(plaintext: &[u8]) -> Result<Vec<u8>, String> {
    if plaintext.is_empty() {
        return Ok(Vec::new());
    }

    let input = CRYPT_INTEGER_BLOB {
        cbData: plaintext.len() as u32,
        pbData: plaintext.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB::default();

    unsafe {
        CryptProtectData(
            &input,
            PCWSTR::null(),
            None,
            None,
            None,
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut output,
        )
        .map_err(|e| format!("Error al cifrar credenciales con DPAPI: {e}"))?;

        let slice = std::slice::from_raw_parts(output.pbData, output.cbData as usize);
        let result = slice.to_vec();
        let _ = LocalFree(Some(HLOCAL(output.pbData as _)));
        Ok(result)
    }
}

#[cfg(not(target_os = "windows"))]
pub fn dpapi_encrypt(plaintext: &[u8]) -> Result<Vec<u8>, String> {
    Ok(plaintext.to_vec())
}

/// Descifra bytes cifrados previamente con `dpapi_encrypt`.
#[cfg(target_os = "windows")]
pub fn dpapi_decrypt(ciphertext: &[u8]) -> Result<Vec<u8>, String> {
    if ciphertext.is_empty() {
        return Ok(Vec::new());
    }

    let input = CRYPT_INTEGER_BLOB {
        cbData: ciphertext.len() as u32,
        pbData: ciphertext.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB::default();

    unsafe {
        CryptUnprotectData(
            &input,
            None,
            None,
            None,
            None,
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut output,
        )
        .map_err(|e| format!("Error al descifrar credenciales con DPAPI: {e}"))?;

        let slice = std::slice::from_raw_parts(output.pbData, output.cbData as usize);
        let result = slice.to_vec();
        let _ = LocalFree(Some(HLOCAL(output.pbData as _)));
        Ok(result)
    }
}

#[cfg(not(target_os = "windows"))]
pub fn dpapi_decrypt(ciphertext: &[u8]) -> Result<Vec<u8>, String> {
    Ok(ciphertext.to_vec())
}

fn read_credentials_file(path: &Path) -> Option<DiscordCredentials> {
    let encrypted = fs::read(path).ok()?;
    let decrypted = dpapi_decrypt(&encrypted).ok()?;
    serde_json::from_slice(&decrypted).ok()
}

fn save_credentials_to_path(path: &Path, creds: &DiscordCredentials) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("No se pudo crear el directorio de credenciales: {e}"))?;
    }
    let json = serde_json::to_vec(creds)
        .map_err(|e| format!("Error al serializar credenciales: {e}"))?;
    let encrypted = dpapi_encrypt(&json)?;
    fs::write(path, encrypted).map_err(|e| format!("Error al guardar credenciales: {e}"))
}

fn load_credentials_from_paths(primary: &Path, legacy: Option<&Path>) -> DiscordCredentials {
    if let Some(creds) = read_credentials_file(primary) {
        return creds;
    }
    if let Some(legacy_path) = legacy {
        if let Some(creds) = read_credentials_file(legacy_path) {
            // Migración transparente desde QuickBar -> Zoun.
            let _ = save_credentials_to_path(primary, &creds);
            return creds;
        }
    }
    DiscordCredentials::default()
}

pub fn load_credentials() -> DiscordCredentials {
    let Ok(primary) = credentials_path() else {
        return DiscordCredentials::default();
    };
    let legacy = legacy_credentials_path();
    load_credentials_from_paths(&primary, legacy.as_deref())
}

pub fn save_credentials(creds: &DiscordCredentials) -> Result<(), String> {
    let path = credentials_path()?;
    save_credentials_to_path(&path, creds)
}

pub fn url_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            _ => {
                out.push_str(&format!("%{byte:02X}"));
            }
        }
    }
    out
}

pub fn build_code_exchange_body(client_id: &str, client_secret: &str, code: &str) -> String {
    format!(
        "client_id={}&client_secret={}&grant_type=authorization_code&code={}&redirect_uri={}",
        url_encode(client_id),
        url_encode(client_secret),
        url_encode(code),
        url_encode(REDIRECT_URI),
    )
}

pub fn build_refresh_body(client_id: &str, client_secret: &str, refresh_token: &str) -> String {
    format!(
        "client_id={}&client_secret={}&grant_type=refresh_token&refresh_token={}",
        url_encode(client_id),
        url_encode(client_secret),
        url_encode(refresh_token),
    )
}

pub fn exchange_oauth_code(
    client_id: &str,
    client_secret: &str,
    code: &str,
) -> Result<OAuthTokenResponse, String> {
    let body = build_code_exchange_body(client_id, client_secret, code);
    post_discord_token_form(&body)
}

pub fn refresh_oauth_token(
    client_id: &str,
    client_secret: &str,
    refresh_token: &str,
) -> Result<OAuthTokenResponse, String> {
    let body = build_refresh_body(client_id, client_secret, refresh_token);
    post_discord_token_form(&body)
}

#[cfg(target_os = "windows")]
fn to_wide_null(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(target_os = "windows")]
struct WinHttpHandle(*mut std::ffi::c_void);

#[cfg(target_os = "windows")]
impl Drop for WinHttpHandle {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe {
                let _ = WinHttpCloseHandle(self.0);
            }
        }
    }
}

#[cfg(target_os = "windows")]
fn post_discord_token_form(form_body: &str) -> Result<OAuthTokenResponse, String> {
    let host_w = to_wide_null(DISCORD_API_HOST);
    let path_w = to_wide_null(DISCORD_TOKEN_PATH);
    let headers_w = to_wide_null("Content-Type: application/x-www-form-urlencoded\r\n");

    let session = unsafe {
        WinHttpOpen(
            w!("Zoun/0.1"),
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        )
    };
    if session.is_null() {
        return Err("No se pudo iniciar la sesión WinHTTP".to_string());
    }
    let _session_guard = WinHttpHandle(session);

    let connection = unsafe { WinHttpConnect(session, PCWSTR(host_w.as_ptr()), 443, 0) };
    if connection.is_null() {
        return Err("No se pudo conectar con discord.com".to_string());
    }
    let _conn_guard = WinHttpHandle(connection);

    let request = unsafe {
        WinHttpOpenRequest(
            connection,
            w!("POST"),
            PCWSTR(path_w.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            std::ptr::null(),
            WINHTTP_FLAG_SECURE,
        )
    };
    if request.is_null() {
        return Err("No se pudo abrir la petición OAuth2".to_string());
    }
    let _req_guard = WinHttpHandle(request);

    let body_bytes = form_body.as_bytes();
    unsafe {
        WinHttpSendRequest(
            request,
            Some(&headers_w[..headers_w.len() - 1]),
            Some(body_bytes.as_ptr() as *const _),
            body_bytes.len() as u32,
            body_bytes.len() as u32,
            0,
        )
        .map_err(|e| format!("Error al enviar petición OAuth2: {e}"))?;

        WinHttpReceiveResponse(request, std::ptr::null_mut())
            .map_err(|e| format!("Error al recibir respuesta OAuth2: {e}"))?;
    }

    let mut status_code: u32 = 0;
    let mut status_size: u32 = std::mem::size_of::<u32>() as u32;
    unsafe {
        let _ = WinHttpQueryHeaders(
            request,
            WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
            PCWSTR::null(),
            Some((&mut status_code as *mut u32).cast()),
            &mut status_size,
            std::ptr::null_mut(),
        );
    }

    let mut response_bytes = Vec::new();
    loop {
        let mut available: u32 = 0;
        unsafe {
            WinHttpQueryDataAvailable(request, &mut available)
                .map_err(|e| format!("Error consultando respuesta OAuth2: {e}"))?;
        }
        if available == 0 {
            break;
        }
        let mut chunk = vec![0u8; available as usize];
        let mut read: u32 = 0;
        unsafe {
            WinHttpReadData(request, chunk.as_mut_ptr().cast(), available, &mut read)
                .map_err(|e| format!("Error leyendo respuesta OAuth2: {e}"))?;
        }
        if read == 0 {
            break;
        }
        response_bytes.extend_from_slice(&chunk[..read as usize]);
    }

    let response_text = String::from_utf8_lossy(&response_bytes);
    if !(200..300).contains(&status_code) {
        let detail = serde_json::from_str::<serde_json::Value>(&response_text)
            .ok()
            .and_then(|v| {
                v.get("error_description")
                    .or_else(|| v.get("error"))
                    .and_then(|s| s.as_str())
                    .map(String::from)
            })
            .unwrap_or_else(|| format!("HTTP {status_code}"));
        return Err(format!("Discord rechazó OAuth2 ({detail})"));
    }

    serde_json::from_slice::<OAuthTokenResponse>(&response_bytes)
        .map_err(|e| format!("Respuesta OAuth2 inválida: {e}"))
}

#[cfg(not(target_os = "windows"))]
fn post_discord_token_form(_form_body: &str) -> Result<OAuthTokenResponse, String> {
    Err("OAuth2 de Discord solo está soportado en Windows".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dpapi_cifra_y_descifra_roundtrip() {
        let secret = b"{\"clientId\":\"12345\",\"clientSecret\":\"super-secreto\"}";
        let encrypted = dpapi_encrypt(secret).unwrap();
        assert_ne!(encrypted.as_slice(), secret);

        let decrypted = dpapi_decrypt(&encrypted).unwrap();
        assert_eq!(decrypted.as_slice(), secret);
    }

    #[test]
    fn url_encode_escapa_caracteres_especiales() {
        assert_eq!(url_encode("http://localhost"), "http%3A%2F%2Flocalhost");
        assert_eq!(url_encode("abc_123-XYZ.~"), "abc_123-XYZ.~");
        assert_eq!(url_encode("a+b=c&d"), "a%2Bb%3Dc%26d");
    }

    #[test]
    fn detecta_expiracion_de_token_con_margen() {
        let creds = DiscordCredentials {
            expires_at: Some(1000),
            ..Default::default()
        };
        assert!(!creds.is_token_expired(800));
        assert!(creds.is_token_expired(900));
        assert!(creds.is_token_expired(1000));
    }

    #[test]
    fn build_code_exchange_body_incluye_redirect_localhost() {
        let body = build_code_exchange_body("111", "sec+ret", "cod3");
        assert!(body.contains("client_id=111"));
        assert!(body.contains("client_secret=sec%2Bret"));
        assert!(body.contains("grant_type=authorization_code"));
        assert!(body.contains("code=cod3"));
        assert!(body.contains("redirect_uri=http%3A%2F%2Flocalhost"));
    }

    #[test]
    fn auth_info_dto_no_contiene_secretos() {
        let dto = DiscordAuthInfoDto {
            client_id: "123456".into(),
            has_client_secret: true,
            authorized: true,
            user_name: Some("Alex".into()),
            status: "no-channel".into(),
            last_error: None,
        };
        let json = serde_json::to_string(&dto).unwrap();
        assert!(json.contains("\"hasClientSecret\":true"));
        assert!(!json.contains("clientSecret"));
        assert!(!json.contains("accessToken"));
    }

    #[test]
    fn migra_credenciales_desde_ruta_legacy_quickbar_a_zoun() {
        let unique = format!(
            "zoun-migration-test-{}-{}",
            std::process::id(),
            now_unix_secs()
        );
        let root = std::env::temp_dir().join(unique);
        let legacy_path = root.join("QuickBar").join("discord.dat");
        let primary_path = root.join("Zoun").join("discord.dat");

        let expected = DiscordCredentials {
            client_id: "999888777".into(),
            client_secret: "secret-test".into(),
            user_name: Some("Tester".into()),
            ..Default::default()
        };

        save_credentials_to_path(&legacy_path, &expected).unwrap();
        assert!(!primary_path.exists());

        let loaded = load_credentials_from_paths(&primary_path, Some(&legacy_path));
        assert_eq!(loaded, expected);
        assert!(primary_path.exists());

        let reloaded_primary = load_credentials_from_paths(&primary_path, None);
        assert_eq!(reloaded_primary, expected);

        let _ = fs::remove_dir_all(&root);
    }
}
