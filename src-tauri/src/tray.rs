use tauri::{
    image::Image,
    include_image,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Runtime,
};

use crate::window::{show_menu, toggle_menu};

const TRAY_ID: &str = "quickbar-tray";

pub fn tray_icon() -> Image<'static> {
    include_image!("icons/tray.png")
}

pub fn tray_labels(language: &str) -> (&'static str, &'static str, &'static str, &'static str) {
    if language.trim().eq_ignore_ascii_case("en") {
        ("Open menu", "Settings", "Edit mode", "Quit")
    } else {
        ("Abrir menú", "Ajustes", "Modo edición", "Salir")
    }
}

fn build_menu<R: Runtime>(app: &AppHandle<R>, language: &str) -> tauri::Result<Menu<R>> {
    let (open_label, settings_label, edit_label, quit_label) = tray_labels(language);
    let open = MenuItem::with_id(app, "open", open_label, true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", settings_label, true, None::<&str>)?;
    let edit = MenuItem::with_id(app, "edit", edit_label, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", quit_label, true, None::<&str>)?;
    Menu::with_items(app, &[&open, &settings, &edit, &quit])
}

pub fn create<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let menu = build_menu(app, "es")?;

    let builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Zoun")
        .icon(tray_icon())
        .menu(&menu)
        .show_menu_on_left_click(false);
    builder
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => { let _ = show_menu(app); }
            "settings" => {
                let _ = show_menu(app);
                let _ = app.emit("quickbar://navigate-settings", ());
            }
            "edit" => {
                let _ = show_menu(app);
                let _ = app.emit("quickbar://enter-edit-mode", ());
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                let _ = toggle_menu(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

#[tauri::command]
pub fn set_tray_language_command(app: AppHandle, language: String) -> Result<(), String> {
    let menu = build_menu(&app, &language).map_err(|e| format!("Error creando menú de bandeja: {e}"))?;
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_menu(Some(menu))
            .map_err(|e| format!("Error actualizando menú de bandeja: {e}"))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{tray_icon, tray_labels};

    #[test]
    fn tray_icon_loads_expected_dimensions_with_visible_pixels() {
        let icon = tray_icon();
        assert_eq!(icon.width(), 64);
        assert_eq!(icon.height(), 64);
        assert_eq!(icon.rgba().len(), 64 * 64 * 4);
        assert!(icon.rgba().chunks_exact(4).any(|px| px[3] > 200));
    }

    #[test]
    fn tray_labels_devuelve_espanol_e_ingles() {
        assert_eq!(
            tray_labels("es"),
            ("Abrir menú", "Ajustes", "Modo edición", "Salir")
        );
        assert_eq!(
            tray_labels("en"),
            ("Open menu", "Settings", "Edit mode", "Quit")
        );
        assert_eq!(
            tray_labels("unknown"),
            ("Abrir menú", "Ajustes", "Modo edición", "Salir")
        );
    }
}
