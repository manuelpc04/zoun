use std::str::FromStr;

use tauri::{AppHandle, Runtime};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::window::toggle_menu;

pub const DEFAULT_PRIMARY_SHORTCUT: &str = "Ctrl+Shift+Space";
pub const DEFAULT_SECONDARY_SHORTCUT: &str = "F8";

pub fn parse_shortcut_spec(spec: &str) -> Result<Shortcut, String> {
    let trimmed = spec.trim();
    if trimmed.is_empty() {
        return Err("Atajo vacío".to_string());
    }
    Shortcut::from_str(trimmed).map_err(|e| format!("Atajo inválido ({trimmed}): {e}"))
}

pub fn apply_shortcuts<R: Runtime>(
    app: &AppHandle<R>,
    specs: &[String],
) -> Result<Vec<String>, String> {
    let _ = app.global_shortcut().unregister_all();

    let mut warnings = Vec::new();
    let mut registered: Vec<Shortcut> = Vec::new();

    for raw in specs {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        let shortcut = match parse_shortcut_spec(trimmed) {
            Ok(s) => s,
            Err(err) => {
                warnings.push(err);
                continue;
            }
        };
        if registered.contains(&shortcut) {
            continue;
        }
        let result = app
            .global_shortcut()
            .on_shortcut(shortcut, |app, _, event| {
                if event.state == ShortcutState::Pressed {
                    if let Err(error) = toggle_menu(app) {
                        eprintln!("No se pudo alternar Zoun: {error}");
                    }
                }
            });
        match result {
            Ok(()) => registered.push(shortcut),
            Err(error) => {
                let msg = format!("No se pudo registrar {trimmed}: {error}");
                eprintln!("{msg}");
                warnings.push(msg);
            }
        }
    }

    Ok(warnings)
}

pub fn register<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let defaults = vec![
        DEFAULT_PRIMARY_SHORTCUT.to_string(),
        DEFAULT_SECONDARY_SHORTCUT.to_string(),
    ];
    let _ = apply_shortcuts(app, &defaults);
    Ok(())
}

#[tauri::command]
pub fn set_global_shortcuts_command(
    app: AppHandle,
    primary: String,
    secondary: String,
) -> Result<Vec<String>, String> {
    apply_shortcuts(&app, &[primary, secondary])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parsea_atajos_por_defecto_y_combinaciones_comunes() {
        assert!(parse_shortcut_spec("Ctrl+Shift+Space").is_ok());
        assert!(parse_shortcut_spec("F8").is_ok());
        assert!(parse_shortcut_spec("Alt+F10").is_ok());
        assert!(parse_shortcut_spec("Ctrl+Alt+KeyZ").is_ok());
    }

    #[test]
    fn rechaza_atajos_vacios_o_invalidos() {
        assert!(parse_shortcut_spec("").is_err());
        assert!(parse_shortcut_spec("   ").is_err());
        assert!(parse_shortcut_spec("NoExisteEstaTecla123").is_err());
    }
}
