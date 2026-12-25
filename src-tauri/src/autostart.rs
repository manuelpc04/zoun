/// Gestión del arranque automático con Windows mediante el registro de usuario
/// (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run\Zoun`), sin permisos de administrador.
use std::path::{Component, Path, PathBuf};

#[cfg(target_os = "windows")]
use windows::{
    Win32::{
        Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS},
        System::Registry::{
            HKEY, HKEY_CURRENT_USER, KEY_QUERY_VALUE, KEY_SET_VALUE, REG_EXPAND_SZ,
            REG_OPTION_NON_VOLATILE, REG_SZ, REG_VALUE_TYPE, RegCloseKey, RegCreateKeyExW,
            RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW,
        },
    },
    core::{PCWSTR, w},
};

#[cfg(target_os = "windows")]
const RUN_SUBKEY: PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
#[cfg(target_os = "windows")]
const VALUE_NAME: PCWSTR = w!("Zoun");

pub const DEV_AUTOSTART_ERROR: &str = "El inicio con Windows solo puede activarse desde el ejecutable compilado (release), no en modo desarrollo.";

pub fn format_run_command(exe_path: &Path) -> String {
    format!("\"{}\"", exe_path.display())
}

/// Detecta si una ruta corresponde a un binario de compilación `target/debug` de Cargo.
pub fn is_dev_executable_path(exe_path: &Path) -> bool {
    let components: Vec<String> = exe_path
        .components()
        .filter_map(|c| match c {
            Component::Normal(part) => Some(part.to_string_lossy().to_ascii_lowercase()),
            _ => None,
        })
        .collect();

    components
        .windows(2)
        .any(|pair| pair[0] == "target" && pair[1] == "debug")
}

/// Valida que el ejecutable actual sea apto para registrarse en el inicio de Windows.
/// Evita registrar builds de desarrollo (`cfg(dev)` / `target/debug`) que apuntan a `localhost:1420`.
pub fn validate_autostart_exe(exe_path: &Path, is_dev_build: bool) -> Result<(), String> {
    if is_dev_build || is_dev_executable_path(exe_path) {
        return Err(DEV_AUTOSTART_ERROR.to_string());
    }
    if exe_path.as_os_str().is_empty() {
        return Err("No se pudo determinar una ruta válida para el ejecutable.".to_string());
    }
    Ok(())
}

/// Extrae la ruta del ejecutable almacenada en un valor `REG_SZ` de la clave `Run`.
pub fn extract_exe_path_from_run_value(raw: &str) -> Option<PathBuf> {
    let trimmed = raw.trim_matches('\0').trim();
    if trimmed.is_empty() {
        return None;
    }

    if let Some(rest) = trimmed.strip_prefix('"') {
        let end = rest.find('"')?;
        let inner = rest[..end].trim();
        return if inner.is_empty() {
            None
        } else {
            Some(PathBuf::from(inner))
        };
    }

    let lower = trimmed.to_ascii_lowercase();
    if let Some(idx) = lower.find(".exe") {
        let end = idx + 4;
        let next_is_boundary = trimmed.as_bytes().get(end).is_none_or(|b| b.is_ascii_whitespace());
        if next_is_boundary {
            let candidate = trimmed[..end].trim();
            if !candidate.is_empty() {
                return Some(PathBuf::from(candidate));
            }
        }
    }

    Some(PathBuf::from(trimmed))
}

fn is_valid_registered_autostart_command<F>(raw: &str, file_exists: F) -> bool
where
    F: Fn(&Path) -> bool,
{
    let Some(path) = extract_exe_path_from_run_value(raw) else {
        return false;
    };
    !is_dev_executable_path(&path) && file_exists(&path)
}

#[cfg(target_os = "windows")]
fn to_wide_null(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(target_os = "windows")]
struct RegKeyGuard(HKEY);

#[cfg(target_os = "windows")]
impl Drop for RegKeyGuard {
    fn drop(&mut self) {
        if !self.0.is_invalid() {
            unsafe {
                let _ = RegCloseKey(self.0);
            }
        }
    }
}

#[cfg(target_os = "windows")]
pub fn is_autostart_enabled() -> Result<bool, String> {
    let mut key = HKEY::default();
    let open_err = unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            RUN_SUBKEY,
            Some(0),
            KEY_QUERY_VALUE,
            &mut key,
        )
    };
    if open_err == ERROR_FILE_NOT_FOUND {
        return Ok(false);
    }
    if open_err != ERROR_SUCCESS {
        return Err(format!("No se pudo abrir la clave Run: {open_err:?}"));
    }
    let _guard = RegKeyGuard(key);

    let mut value_type = REG_VALUE_TYPE::default();
    let mut data_len: u32 = 0;
    let query_err = unsafe {
        RegQueryValueExW(
            key,
            VALUE_NAME,
            None,
            Some(&mut value_type),
            None,
            Some(&mut data_len),
        )
    };
    if query_err == ERROR_FILE_NOT_FOUND {
        return Ok(false);
    }
    if query_err != ERROR_SUCCESS {
        return Err(format!("No se pudo consultar el valor Zoun: {query_err:?}"));
    }
    if (value_type != REG_SZ && value_type != REG_EXPAND_SZ) || data_len <= 2 {
        return Ok(false);
    }

    let mut buffer = vec![0u16; (data_len as usize).div_ceil(2)];
    let mut read_len = data_len;
    let read_err = unsafe {
        RegQueryValueExW(
            key,
            VALUE_NAME,
            None,
            Some(&mut value_type),
            Some(buffer.as_mut_ptr() as *mut u8),
            Some(&mut read_len),
        )
    };
    if read_err != ERROR_SUCCESS {
        return Err(format!("No se pudo leer el valor Zoun: {read_err:?}"));
    }

    let u16_len = (read_len as usize / 2).min(buffer.len());
    let raw_value = String::from_utf16_lossy(&buffer[..u16_len]);
    Ok(is_valid_registered_autostart_command(&raw_value, |p| {
        p.is_file()
    }))
}

#[cfg(not(target_os = "windows"))]
pub fn is_autostart_enabled() -> Result<bool, String> {
    Ok(false)
}

#[cfg(target_os = "windows")]
pub fn set_autostart_enabled(enabled: bool) -> Result<bool, String> {
    if enabled {
        let exe_path = std::env::current_exe()
            .map_err(|e| format!("No se pudo obtener la ruta del ejecutable: {e}"))?;
        let is_dev_build = cfg!(dev) || cfg!(debug_assertions);
        validate_autostart_exe(&exe_path, is_dev_build)?;

        let mut key = HKEY::default();
        let create_err = unsafe {
            RegCreateKeyExW(
                HKEY_CURRENT_USER,
                RUN_SUBKEY,
                Some(0),
                PCWSTR::null(),
                REG_OPTION_NON_VOLATILE,
                KEY_SET_VALUE,
                None,
                &mut key,
                None,
            )
        };
        if create_err != ERROR_SUCCESS {
            return Err(format!("No se pudo abrir/crear la clave Run: {create_err:?}"));
        }
        let _guard = RegKeyGuard(key);

        let command = format_run_command(&exe_path);
        let wide = to_wide_null(&command);
        let bytes = unsafe {
            std::slice::from_raw_parts(wide.as_ptr() as *const u8, wide.len() * 2)
        };
        let set_err = unsafe { RegSetValueExW(key, VALUE_NAME, Some(0), REG_SZ, Some(bytes)) };
        if set_err != ERROR_SUCCESS {
            return Err(format!("No se pudo activar el inicio con Windows: {set_err:?}"));
        }
        Ok(true)
    } else {
        let mut key = HKEY::default();
        let create_err = unsafe {
            RegCreateKeyExW(
                HKEY_CURRENT_USER,
                RUN_SUBKEY,
                Some(0),
                PCWSTR::null(),
                REG_OPTION_NON_VOLATILE,
                KEY_SET_VALUE,
                None,
                &mut key,
                None,
            )
        };
        if create_err != ERROR_SUCCESS {
            return Err(format!("No se pudo abrir/crear la clave Run: {create_err:?}"));
        }
        let _guard = RegKeyGuard(key);

        let del_err = unsafe { RegDeleteValueW(key, VALUE_NAME) };
        if del_err != ERROR_SUCCESS && del_err != ERROR_FILE_NOT_FOUND {
            return Err(format!(
                "No se pudo desactivar el inicio con Windows: {del_err:?}"
            ));
        }
        Ok(false)
    }
}

#[cfg(not(target_os = "windows"))]
pub fn set_autostart_enabled(_enabled: bool) -> Result<bool, String> {
    Ok(false)
}

#[tauri::command]
pub fn get_autostart_command() -> Result<bool, String> {
    is_autostart_enabled()
}

#[tauri::command]
pub fn set_autostart_command(enabled: bool) -> Result<bool, String> {
    set_autostart_enabled(enabled)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn formatea_comando_de_arranque_entre_comillas() {
        let path = PathBuf::from(r"C:\Program Files\Zoun\Zoun.exe");
        assert_eq!(
            format_run_command(&path),
            r#""C:\Program Files\Zoun\Zoun.exe""#
        );
    }

    #[test]
    fn detecta_rutas_de_compilacion_debug_de_cargo() {
        assert!(is_dev_executable_path(Path::new(
            r"C:\repo\src-tauri\target\debug\zoun.exe"
        )));
        assert!(is_dev_executable_path(Path::new(
            r"C:\repo\src-tauri\TARGET\DEBUG\zoun.exe"
        )));
        assert!(!is_dev_executable_path(Path::new(
            r"C:\repo\src-tauri\target\release\zoun.exe"
        )));
        assert!(!is_dev_executable_path(Path::new(
            r"C:\Users\demo\AppData\Local\Programs\Zoun\zoun.exe"
        )));
    }

    #[test]
    fn rechaza_activar_autostart_en_builds_de_desarrollo_o_debug() {
        let release_path = Path::new(r"C:\Users\demo\AppData\Local\Programs\Zoun\zoun.exe");
        let debug_path = Path::new(r"C:\repo\src-tauri\target\debug\zoun.exe");

        assert_eq!(
            validate_autostart_exe(release_path, true).unwrap_err(),
            DEV_AUTOSTART_ERROR
        );
        assert_eq!(
            validate_autostart_exe(debug_path, false).unwrap_err(),
            DEV_AUTOSTART_ERROR
        );
        assert!(validate_autostart_exe(release_path, false).is_ok());
    }

    #[test]
    fn extrae_ruta_de_ejecutable_desde_valor_del_registro() {
        assert_eq!(
            extract_exe_path_from_run_value(r#""C:\Program Files\Zoun\zoun.exe""#),
            Some(PathBuf::from(r"C:\Program Files\Zoun\zoun.exe"))
        );
        assert_eq!(
            extract_exe_path_from_run_value(r#""C:\Program Files\Zoun\zoun.exe" --silent"#),
            Some(PathBuf::from(r"C:\Program Files\Zoun\zoun.exe"))
        );
        assert_eq!(
            extract_exe_path_from_run_value("C:\\Programs\\Zoun\\zoun.exe --flag\0\0"),
            Some(PathBuf::from(r"C:\Programs\Zoun\zoun.exe"))
        );
        assert_eq!(
            extract_exe_path_from_run_value(r"C:\Program Files\Zoun\zoun.exe"),
            Some(PathBuf::from(r"C:\Program Files\Zoun\zoun.exe"))
        );
        assert_eq!(extract_exe_path_from_run_value("   \0"), None);
        assert_eq!(extract_exe_path_from_run_value(r#""""#), None);
    }

    #[test]
    fn invalida_entradas_de_registro_rotas_o_debug() {
        assert!(is_valid_registered_autostart_command(
            r#""C:\Programs\Zoun\zoun.exe""#,
            |_| true
        ));
        assert!(!is_valid_registered_autostart_command(
            r#""C:\Programs\Zoun\zoun.exe""#,
            |_| false
        ));
        assert!(!is_valid_registered_autostart_command(
            r#""C:\repo\src-tauri\target\debug\zoun.exe""#,
            |_| true
        ));
        assert!(!is_valid_registered_autostart_command("", |_| true));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn convierte_cadena_a_utf16_con_terminador_nulo() {
        let wide = to_wide_null("Zoun");
        assert_eq!(
            wide,
            vec![b'Z' as u16, b'o' as u16, b'u' as u16, b'n' as u16, 0]
        );
    }
}
