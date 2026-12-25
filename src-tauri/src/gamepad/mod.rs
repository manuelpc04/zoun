/// Hilo de fondo universal de mandos (XInput + Win32 Raw Input/HID):
/// - Soporta mandos Xbox/XInput, PlayStation (DualShock 4, DualSense, DualSense Edge),
///   Nintendo Switch Pro y cualquier mando HID genérico USB/Bluetooth en segundo plano.
/// - Permite abrir/cerrar Zoun con el botón Guide/PS/Xbox/Home o cualquier botón o
///   combinación elegida por el usuario (pulsación corta o mantenida).
/// - Ofrece modo de grabación en vivo para capturar combinaciones desde el mando.
pub mod logic;
pub mod parsers;
mod raw_input;
pub mod types;
mod xinput;

use std::{
    collections::BTreeSet,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicU64, Ordering},
    },
    thread,
    time::{Duration, Instant},
};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::window::{self, MenuState};

use self::{
    logic::{
        CaptureOutcome, CaptureSession, ComboHoldDetector, DEFAULT_HOLD_MS, MAX_HOLD_MS,
        MIN_HOLD_MS, Repeater, analog_x_norm, map_nav_action, sanitize_trigger_buttons,
    },
    raw_input::RawInputBackend,
    types::{
        CanonicalButton, ControllerFamily, GamepadBackend, GamepadStatus, UnifiedGamepadState,
    },
    xinput::XInputBackend,
};

const POLL_OPEN_MS: u64 = 16;
const POLL_CLOSED_MS: u64 = 50;

/// Vibración de confirmación en mandos XInput.
const RUMBLE_MS: u64 = 120;
const RUMBLE_STRENGTH: u16 = 28000;

/// Evento emitido al frontend cuando cambia el estado del mando conectado.
const GAMEPAD_STATUS_EVENT: &str = "quickbar://gamepad-status";
/// Evento emitido durante el modo grabación con la vista previa actual.
const GAMEPAD_CAPTURE_PREVIEW_EVENT: &str = "quickbar://gamepad-capture-preview";
/// Evento emitido al finalizar o expirar la grabación en el mando.
const GAMEPAD_CAPTURE_RESULT_EVENT: &str = "quickbar://gamepad-capture-result";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ActiveSource {
    XInput(u32),
    Hid(isize),
}

struct ControllerEntry {
    source: ActiveSource,
    name: String,
    family: ControllerFamily,
    backend: GamepadBackend,
    rumble_supported: bool,
    guide_available: bool,
    state: UnifiedGamepadState,
}

/// Configuración y estado compartidos con el resto de la app.
pub struct GamepadConfig {
    hold_ms: AtomicU64,
    vibration: AtomicBool,
    capture_requested: AtomicBool,
    trigger_buttons: Mutex<Vec<CanonicalButton>>,
    status: Mutex<GamepadStatus>,
}

impl GamepadConfig {
    pub fn new() -> Self {
        Self {
            hold_ms: AtomicU64::new(DEFAULT_HOLD_MS),
            vibration: AtomicBool::new(true),
            capture_requested: AtomicBool::new(false),
            trigger_buttons: Mutex::new(vec![CanonicalButton::Guide]),
            status: Mutex::new(GamepadStatus::default()),
        }
    }

    fn current_trigger(&self) -> Vec<CanonicalButton> {
        self.trigger_buttons
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_else(|_| vec![CanonicalButton::Guide])
    }

    fn update_status(&self, next: GamepadStatus) -> bool {
        let Ok(mut guard) = self.status.lock() else {
            return false;
        };
        if *guard == next {
            return false;
        }
        *guard = next;
        true
    }

    fn snapshot_status(&self) -> GamepadStatus {
        self.status
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_default()
    }
}

#[derive(Serialize, Clone)]
struct AnalogPayload {
    #[serde(rename = "type")]
    kind: &'static str,
    value: f32,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CaptureResultPayload {
    buttons: Option<Vec<CanonicalButton>>,
    timed_out: bool,
}

/// Arranca el hilo de lectura universal de mandos.
pub fn start_watcher<R: Runtime>(app: AppHandle<R>, config: Arc<GamepadConfig>) {
    thread::Builder::new()
        .name("gamepad-watcher".to_string())
        .spawn(move || run(app, config))
        .expect("no se pudo iniciar el hilo gamepad-watcher");
}

fn run<R: Runtime>(app: AppHandle<R>, config: Arc<GamepadConfig>) {
    let mut xinput = XInputBackend::new();
    let mut raw_input = RawInputBackend::new();

    let epoch = Instant::now();
    let mut active_source: Option<ActiveSource> = None;
    let mut hold = ComboHoldDetector::default();
    let mut repeater = Repeater::default();
    let mut capture = CaptureSession::default();
    let mut was_open = false;
    let mut armed = false;
    let mut rumble_active: Option<(u32, u64)> = None;

    loop {
        let now_ms = epoch.elapsed().as_millis() as u64;
        let is_open = app.state::<MenuState>().open.load(Ordering::SeqCst);

        // 1. Recolectar estado de todos los mandos conectados (XInput + Raw Input HID).
        let mut controllers: Vec<ControllerEntry> = Vec::new();

        for (slot, state) in xinput.poll(now_ms) {
            controllers.push(ControllerEntry {
                source: ActiveSource::XInput(slot),
                name: format!("Xbox Controller #{}", slot + 1),
                family: ControllerFamily::Xbox,
                backend: GamepadBackend::XInput,
                rumble_supported: true,
                guide_available: xinput.guide_available(),
                state,
            });
        }

        if let Some(ref mut hid) = raw_input {
            for dev in hid.poll() {
                controllers.push(ControllerEntry {
                    source: ActiveSource::Hid(dev.handle),
                    name: dev.name,
                    family: dev.family,
                    backend: GamepadBackend::Hid,
                    rumble_supported: false,
                    guide_available: true,
                    state: dev.state,
                });
            }
        }

        // 2. Seleccionar el mando activo (prioriza cualquier mando con actividad reciente).
        if let Some(moving) = controllers.iter().find(|c| c.state.has_activity()) {
            active_source = Some(moving.source);
        }
        let active_idx = active_source
            .and_then(|src| controllers.iter().position(|c| c.source == src))
            .or_else(|| (!controllers.is_empty()).then_some(0));

        if let Some(idx) = active_idx {
            active_source = Some(controllers[idx].source);
        } else {
            active_source = None;
        }

        // 3. Actualizar y emitir GamepadStatus si cambió.
        let next_status = if let Some(idx) = active_idx {
            let active = &controllers[idx];
            GamepadStatus {
                connected: true,
                guide_available: active.guide_available,
                device_name: Some(active.name.clone()),
                family: active.family,
                backend: Some(active.backend),
                rumble_supported: active.rumble_supported,
                connected_count: controllers.len(),
            }
        } else {
            GamepadStatus {
                connected: false,
                guide_available: xinput.guide_available(),
                device_name: None,
                family: ControllerFamily::Generic,
                backend: None,
                rumble_supported: false,
                connected_count: 0,
            }
        };

        if config.update_status(next_status.clone()) {
            let _ = app.emit(GAMEPAD_STATUS_EVENT, next_status);
        }

        // 4. Modo grabación en vivo (para capturar botón o combinación de apertura).
        let capture_wanted = config.capture_requested.load(Ordering::Relaxed);
        if capture_wanted && !capture.is_active() {
            let initial_pressed: BTreeSet<CanonicalButton> = active_idx
                .map(|i| controllers[i].state.buttons.clone())
                .unwrap_or_default();
            capture.start(now_ms, &initial_pressed);
            hold.reset();
            repeater.reset();
        } else if !capture_wanted && capture.is_active() {
            capture.stop();
        }

        if capture.is_active() {
            let pressed: BTreeSet<CanonicalButton> = active_idx
                .map(|i| controllers[i].state.buttons.clone())
                .unwrap_or_default();
            match capture.update(now_ms, &pressed) {
                CaptureOutcome::None => {}
                CaptureOutcome::Preview(btns) => {
                    let _ = app.emit(GAMEPAD_CAPTURE_PREVIEW_EVENT, btns);
                }
                CaptureOutcome::Captured(btns) => {
                    config.capture_requested.store(false, Ordering::Relaxed);
                    let _ = app.emit(
                        GAMEPAD_CAPTURE_RESULT_EVENT,
                        CaptureResultPayload {
                            buttons: Some(btns),
                            timed_out: false,
                        },
                    );
                    // Evitar que el botón recién soltado se interprete al volver a modo normal.
                    armed = false;
                }
                CaptureOutcome::TimedOut => {
                    config.capture_requested.store(false, Ordering::Relaxed);
                    let _ = app.emit(
                        GAMEPAD_CAPTURE_RESULT_EVENT,
                        CaptureResultPayload {
                            buttons: None,
                            timed_out: true,
                        },
                    );
                }
            }
        } else if let Some(idx) = active_idx {
            let active = &controllers[idx];

            // 5. Detección de disparador de apertura/cierre (botón único o combinación).
            let hold_ms = config
                .hold_ms
                .load(Ordering::Relaxed)
                .clamp(MIN_HOLD_MS, MAX_HOLD_MS);
            let mut trigger = config.current_trigger();
            // Si en XInput no está disponible XInputGetStateEx y el usuario tiene el
            // disparador por defecto [Guide], usamos Start como respaldo seguro.
            if active.backend == GamepadBackend::XInput
                && !active.guide_available
                && trigger.as_slice() == [CanonicalButton::Guide]
            {
                trigger = vec![CanonicalButton::Start];
            }

            if hold.update(now_ms, &active.state.buttons, &trigger, hold_ms) {
                if config.vibration.load(Ordering::Relaxed) {
                    if let ActiveSource::XInput(slot) = active.source {
                        xinput.set_rumble(slot, RUMBLE_STRENGTH);
                        rumble_active = Some((slot, now_ms + RUMBLE_MS));
                    }
                }
                let _ = window::toggle_menu(&app);
            }

            // 6. Navegación solo cuando el menú está abierto.
            if is_open {
                if !was_open {
                    // Exige soltar botones y stick antes de navegar para no heredar la pulsación de apertura.
                    armed = false;
                    repeater.reset();
                }
                let digital = map_nav_action(&active.state);
                let analog = analog_x_norm(active.state.lx);
                if !armed {
                    armed = active.state.buttons.is_empty() && digital.is_none() && analog == 0.0;
                } else {
                    if let Some(action) = repeater.update(now_ms, digital) {
                        let _ = app.emit("quickbar://gamepad", action.as_str());
                    }
                    if digital.is_none() && analog != 0.0 {
                        let _ = app.emit(
                            "quickbar://gamepad",
                            AnalogPayload {
                                kind: "analog-x",
                                value: analog,
                            },
                        );
                    }
                }
            } else {
                repeater.reset();
            }
        } else {
            hold.reset();
            repeater.reset();
        }
        was_open = is_open;

        if let Some((slot, until)) = rumble_active {
            if now_ms >= until {
                xinput.set_rumble(slot, 0);
                rumble_active = None;
            }
        }

        let sleep_ms = if is_open || capture.is_active() || rumble_active.is_some() {
            POLL_OPEN_MS
        } else {
            POLL_CLOSED_MS
        };
        thread::sleep(Duration::from_millis(sleep_ms));
    }
}

#[tauri::command]
pub fn set_gamepad_config_command(
    config: tauri::State<'_, Arc<GamepadConfig>>,
    hold_ms: u64,
    vibration: bool,
    trigger_buttons: Option<Vec<String>>,
) {
    config
        .hold_ms
        .store(hold_ms.clamp(MIN_HOLD_MS, MAX_HOLD_MS), Ordering::Relaxed);
    config.vibration.store(vibration, Ordering::Relaxed);

    if let Some(raw_buttons) = trigger_buttons {
        let parsed: Vec<CanonicalButton> = raw_buttons
            .iter()
            .filter_map(|code| CanonicalButton::from_code(code))
            .collect();
        let sanitized = sanitize_trigger_buttons(&parsed);
        if let Ok(mut guard) = config.trigger_buttons.lock() {
            *guard = sanitized;
        }
    }
}

#[tauri::command]
pub fn get_gamepad_status_command(config: tauri::State<'_, Arc<GamepadConfig>>) -> GamepadStatus {
    config.snapshot_status()
}

#[tauri::command]
pub fn set_gamepad_capture_mode_command(
    config: tauri::State<'_, Arc<GamepadConfig>>,
    enabled: bool,
) {
    config.capture_requested.store(enabled, Ordering::Relaxed);
}
