use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use std::time::{Duration, Instant};

use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Runtime, WebviewUrl,
    WebviewWindowBuilder,
};

#[cfg(target_os = "windows")]
use windows::Win32::{
    Foundation::HWND,
    UI::WindowsAndMessaging::{SWP_NOACTIVATE, SWP_NOZORDER, SetWindowPos},
};

const BLUR_CLOSE_GRACE: Duration = Duration::from_millis(250);
pub const DOCK_LOGICAL_WIDTH: f64 = 480.0;
pub const SCREEN_MARGIN_LOGICAL: f64 = 16.0;
pub const MIN_WINDOW_LOGICAL_HEIGHT: f64 = 520.0;

pub struct MenuState {
    pub open: AtomicBool,
    pub last_opened_at: Mutex<Option<Instant>>,
}

impl MenuState {
    pub fn new() -> Self {
        Self {
            open: AtomicBool::new(false),
            last_opened_at: Mutex::new(None),
        }
    }

    pub fn should_close_on_blur(&self, now: Instant) -> bool {
        if !self.open.load(Ordering::SeqCst) {
            return false;
        }
        let guard = match self.last_opened_at.lock() {
            Ok(g) => g,
            Err(_) => return true,
        };
        match *guard {
            Some(opened) => now.saturating_duration_since(opened) >= BLUR_CLOSE_GRACE,
            None => true,
        }
    }
}

/// Calcula posición y tamaño físico de la ventana principal ocupando casi toda
/// la altura útil del monitor (centrada verticalmente) y anclada al borde derecho.
pub fn compute_dock_geometry(
    work_position: PhysicalPosition<i32>,
    work_size: PhysicalSize<u32>,
    scale_factor: f64,
) -> (PhysicalPosition<i32>, PhysicalSize<u32>) {
    let scale = if scale_factor.is_finite() && scale_factor > 0.0 {
        scale_factor
    } else {
        1.0
    };
    let margin = (SCREEN_MARGIN_LOGICAL * scale).round().max(0.0) as u32;
    let width = ((DOCK_LOGICAL_WIDTH * scale).round().max(1.0) as u32).min(work_size.width);
    let min_height = (MIN_WINDOW_LOGICAL_HEIGHT * scale).round().max(1.0) as u32;
    let available_height = work_size.height.saturating_sub(margin.saturating_mul(2));
    let height = available_height.max(min_height).min(work_size.height);

    let x_offset = (work_size.width as i32 - width as i32 - margin as i32).max(0);
    let y_offset = (work_size.height as i32 - height as i32) / 2;

    (
        PhysicalPosition::new(work_position.x + x_offset, work_position.y + y_offset),
        PhysicalSize::new(width, height),
    )
}

pub fn position_main_window<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| tauri::Error::WindowNotFound)?;
    let monitor = window
        .current_monitor()?
        .or(window.primary_monitor()?)
        .ok_or_else(|| tauri::Error::WindowNotFound)?;
    let work_area = monitor.work_area();
    let (position, size) = compute_dock_geometry(
        work_area.position,
        work_area.size,
        monitor.scale_factor(),
    );
    #[cfg(target_os = "windows")]
    {
        if let Ok(raw_hwnd) = window.hwnd() {
            let applied = unsafe {
                SetWindowPos(
                    HWND(raw_hwnd.0),
                    None,
                    position.x,
                    position.y,
                    size.width as i32,
                    size.height as i32,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                )
            };
            if applied.is_ok() {
                return Ok(());
            }
        }
    }
    window.set_size(size)?;
    window.set_position(position)?;
    Ok(())
}

fn create_main_window<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<tauri::WebviewWindow<R>> {
    WebviewWindowBuilder::new(app, "main", WebviewUrl::App("/".into()))
        .title("Zoun")
        .inner_size(DOCK_LOGICAL_WIDTH, 740.0)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible(false)
        .shadow(false)
        .build()
}

pub fn show_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let window = match app.get_webview_window("main") {
        Some(window) => window,
        None => create_main_window(app)?,
    };
    let state = app.state::<MenuState>();
    position_main_window(app)?;
    window.set_ignore_cursor_events(false)?;
    window.unminimize()?;
    window.show()?;
    window.set_focus()?;
    state.open.store(true, Ordering::SeqCst);
    if let Ok(mut opened_at) = state.last_opened_at.lock() {
        *opened_at = Some(Instant::now());
    }
    app.emit("quickbar://opened", ())?;
    Ok(())
}

pub fn hide_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let window = match app.get_webview_window("main") {
        Some(window) => window,
        None => return Ok(()),
    };
    window.set_ignore_cursor_events(true)?;
    // Ignorar eventos del cursor ANTES de ocultar para evitar
    // que la ventana siga recibiendo clics mientras la animacion
    // de salida todavia se ejecuta en el frontend.
    window.hide()?;
    let state = app.state::<MenuState>();
    state.open.store(false, Ordering::SeqCst);
    Ok(())
}

pub fn request_hide<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let menu_state = app.state::<MenuState>();
    if menu_state.open.load(Ordering::SeqCst) {
        app.emit("quickbar://close-requested", ())?;
    }
    Ok(())
}

pub fn handle_focus_lost<R: Runtime>(app: &AppHandle<R>) {
    let menu_state = app.state::<MenuState>();
    if menu_state.should_close_on_blur(Instant::now()) {
        let _ = request_hide(app);
    }
}

pub fn toggle_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let menu_state = app.state::<MenuState>();
    if menu_state.open.load(Ordering::SeqCst) {
        request_hide(app)
    } else {
        show_menu(app)
    }
}

#[tauri::command]
pub fn show_menu_command<R: Runtime>(app: AppHandle<R>) -> tauri::Result<()> {
    show_menu(&app)
}

#[tauri::command]
pub fn hide_menu_command<R: Runtime>(app: AppHandle<R>) -> tauri::Result<()> {
    hide_menu(&app)
}

#[tauri::command]
pub fn request_hide_command<R: Runtime>(app: AppHandle<R>) -> tauri::Result<()> {
    request_hide(&app)
}

#[tauri::command]
pub fn toggle_menu_command<R: Runtime>(app: AppHandle<R>) -> tauri::Result<()> {
    toggle_menu(&app)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ocupa_altura_util_centrada_en_el_borde_derecho() {
        let (pos, size) = compute_dock_geometry(
            PhysicalPosition::new(0, 0),
            PhysicalSize::new(1920, 1040),
            1.0,
        );
        assert_eq!(size, PhysicalSize::new(480, 1008));
        assert_eq!(pos, PhysicalPosition::new(1424, 16));
    }

    #[test]
    fn escala_correctamente_ancho_y_margen_en_distintos_dpi() {
        for scale in [1.0, 1.25, 1.5] {
            let work_pos = PhysicalPosition::new(100, 0);
            let work_size = PhysicalSize::new(2560, 1400);

            let (pos, size) = compute_dock_geometry(work_pos, work_size, scale);
            let expected_width = (DOCK_LOGICAL_WIDTH * scale).round() as u32;
            let expected_margin = (SCREEN_MARGIN_LOGICAL * scale).round() as i32;

            assert_eq!(size.width, expected_width);
            assert_eq!(
                pos.x + size.width as i32,
                work_pos.x + work_size.width as i32 - expected_margin
            );
        }
    }

    #[test]
    fn respeta_margen_de_proteccion_al_perder_foco() {
        let state = MenuState::new();
        let t0 = Instant::now();

        // Cerrado: no cierra por blur
        assert!(!state.should_close_on_blur(t0));

        // Recién abierto: ignora blur durante los primeros 250ms
        state.open.store(true, Ordering::SeqCst);
        *state.last_opened_at.lock().unwrap() = Some(t0);
        assert!(!state.should_close_on_blur(t0 + Duration::from_millis(100)));

        // Pasado el margen: sí cierra al perder foco
        assert!(state.should_close_on_blur(t0 + Duration::from_millis(300)));
    }
}
