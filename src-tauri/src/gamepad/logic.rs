use std::collections::BTreeSet;

use super::types::{CanonicalButton, UnifiedGamepadState};

/// Pulsación mínima (0 = instantánea) y máxima configurables para abrir/cerrar.
pub const MIN_HOLD_MS: u64 = 0;
pub const MAX_HOLD_MS: u64 = 3000;
pub const DEFAULT_HOLD_MS: u64 = 1000;

/// Máximo de botones simultáneos permitidos en una combinación de apertura.
pub const MAX_TRIGGER_BUTTONS: usize = 3;

/// Tiempo máximo esperando entrada en el modo grabación.
pub const CAPTURE_TIMEOUT_MS: u64 = 10_000;

/// Umbral del stick para navegación digital y zona muerta para sliders (0..1).
pub const STICK_NAV_THRESHOLD: f32 = 0.5;
pub const STICK_DEAD_ZONE: f32 = 0.2;

/// Repetición al mantener una dirección.
pub const REPEAT_DELAY_MS: u64 = 400;
pub const REPEAT_INTERVAL_MS: u64 = 120;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NavAction {
    Up,
    Down,
    Left,
    Right,
    Select,
    Back,
    BtnLb,
    BtnRb,
    BtnX,
    BtnY,
    BtnLt,
    BtnRt,
    BtnL3,
    BtnR3,
    BtnBack,
    BtnTouchpad,
}

impl NavAction {
    pub fn as_str(self) -> &'static str {
        match self {
            NavAction::Up => "up",
            NavAction::Down => "down",
            NavAction::Left => "left",
            NavAction::Right => "right",
            NavAction::Select => "select",
            NavAction::Back => "back",
            NavAction::BtnLb => "btn-lb",
            NavAction::BtnRb => "btn-rb",
            NavAction::BtnX => "btn-x",
            NavAction::BtnY => "btn-y",
            NavAction::BtnLt => "btn-lt",
            NavAction::BtnRt => "btn-rt",
            NavAction::BtnL3 => "btn-l3",
            NavAction::BtnR3 => "btn-r3",
            NavAction::BtnBack => "btn-back",
            NavAction::BtnTouchpad => "btn-touchpad",
        }
    }

    pub fn repeats(self) -> bool {
        matches!(
            self,
            NavAction::Up | NavAction::Down | NavAction::Left | NavAction::Right
        )
    }
}

/// Limpia y ordena una lista de botones de disparador (sin duplicados, máx. 3).
pub fn sanitize_trigger_buttons(raw: &[CanonicalButton]) -> Vec<CanonicalButton> {
    let mut set = BTreeSet::new();
    for &btn in raw {
        set.insert(btn);
        if set.len() >= MAX_TRIGGER_BUTTONS {
            break;
        }
    }
    set.into_iter().collect()
}

/// Traduce un `UnifiedGamepadState` a la acción digital prioritaria.
pub fn map_nav_action(state: &UnifiedGamepadState) -> Option<NavAction> {
    let b = &state.buttons;
    if b.contains(&CanonicalButton::South) {
        return Some(NavAction::Select);
    }
    if b.contains(&CanonicalButton::East) {
        return Some(NavAction::Back);
    }
    if b.contains(&CanonicalButton::Lb) {
        return Some(NavAction::BtnLb);
    }
    if b.contains(&CanonicalButton::Rb) {
        return Some(NavAction::BtnRb);
    }
    if b.contains(&CanonicalButton::West) {
        return Some(NavAction::BtnX);
    }
    if b.contains(&CanonicalButton::North) {
        return Some(NavAction::BtnY);
    }
    if b.contains(&CanonicalButton::Lt) {
        return Some(NavAction::BtnLt);
    }
    if b.contains(&CanonicalButton::Rt) {
        return Some(NavAction::BtnRt);
    }
    if b.contains(&CanonicalButton::L3) {
        return Some(NavAction::BtnL3);
    }
    if b.contains(&CanonicalButton::R3) {
        return Some(NavAction::BtnR3);
    }
    if b.contains(&CanonicalButton::Back) {
        return Some(NavAction::BtnBack);
    }
    if b.contains(&CanonicalButton::Touchpad) {
        return Some(NavAction::BtnTouchpad);
    }
    if b.contains(&CanonicalButton::DpadUp) {
        return Some(NavAction::Up);
    }
    if b.contains(&CanonicalButton::DpadDown) {
        return Some(NavAction::Down);
    }
    if b.contains(&CanonicalButton::DpadLeft) {
        return Some(NavAction::Left);
    }
    if b.contains(&CanonicalButton::DpadRight) {
        return Some(NavAction::Right);
    }

    if state.ly > STICK_NAV_THRESHOLD {
        return Some(NavAction::Up);
    }
    if state.ly < -STICK_NAV_THRESHOLD {
        return Some(NavAction::Down);
    }
    if state.lx < -STICK_NAV_THRESHOLD {
        return Some(NavAction::Left);
    }
    if state.lx > STICK_NAV_THRESHOLD {
        return Some(NavAction::Right);
    }
    None
}

/// Valor analógico del eje X para sliders: entre la zona muerta y el umbral de
/// navegación digital. Fuera de ese rango devuelve 0 (lo cubre la digital).
pub fn analog_x_norm(lx: f32) -> f32 {
    let x = lx.clamp(-1.0, 1.0);
    let magnitude = x.abs();
    if !(STICK_DEAD_ZONE..STICK_NAV_THRESHOLD).contains(&magnitude) {
        return 0.0;
    }
    x.signum() * (magnitude - STICK_DEAD_ZONE) / (1.0 - STICK_DEAD_ZONE)
}

/// Lógica pura de repetición: emite al pulsar y repite al mantener direcciones.
#[derive(Default)]
pub struct Repeater {
    last: Option<NavAction>,
    next_at_ms: u64,
}

impl Repeater {
    pub fn update(&mut self, now_ms: u64, action: Option<NavAction>) -> Option<NavAction> {
        let Some(action) = action else {
            self.last = None;
            return None;
        };
        if self.last != Some(action) {
            self.last = Some(action);
            self.next_at_ms = now_ms + REPEAT_DELAY_MS;
            return Some(action);
        }
        if action.repeats() && now_ms >= self.next_at_ms {
            self.next_at_ms = now_ms + REPEAT_INTERVAL_MS;
            return Some(action);
        }
        None
    }

    pub fn reset(&mut self) {
        self.last = None;
    }
}

/// Detector de botón único o combinación simultánea con tiempo de mantenimiento
/// opcional (incluye `hold_ms == 0` para pulsación instantánea).
#[derive(Default)]
pub struct ComboHoldDetector {
    pressed_since_ms: Option<u64>,
    fired: bool,
}

impl ComboHoldDetector {
    pub fn update(
        &mut self,
        now_ms: u64,
        pressed: &BTreeSet<CanonicalButton>,
        trigger: &[CanonicalButton],
        hold_ms: u64,
    ) -> bool {
        if trigger.is_empty() {
            self.reset();
            return false;
        }
        let all_pressed = trigger.iter().all(|b| pressed.contains(b));
        if !all_pressed {
            self.reset();
            return false;
        }
        let since = *self.pressed_since_ms.get_or_insert(now_ms);
        if !self.fired && now_ms.saturating_sub(since) >= hold_ms {
            self.fired = true;
            return true;
        }
        false
    }

    pub fn reset(&mut self) {
        self.pressed_since_ms = None;
        self.fired = false;
    }
}

/// Resultado de un paso del modo de grabación de botones.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CaptureOutcome {
    None,
    Preview(Vec<CanonicalButton>),
    Captured(Vec<CanonicalButton>),
    TimedOut,
}

/// Máquina de estados para grabar un botón o combinación pulsada en el mando.
#[derive(Debug, Default)]
pub struct CaptureSession {
    active: bool,
    awaiting_release: bool,
    started_at_ms: u64,
    peak: BTreeSet<CanonicalButton>,
    had_press: bool,
    last_preview: Vec<CanonicalButton>,
}

impl CaptureSession {
    pub fn start(&mut self, now_ms: u64, currently_pressed: &BTreeSet<CanonicalButton>) {
        self.active = true;
        self.awaiting_release = !currently_pressed.is_empty();
        self.started_at_ms = now_ms;
        self.peak.clear();
        self.had_press = false;
        self.last_preview.clear();
    }

    pub fn stop(&mut self) {
        self.active = false;
        self.awaiting_release = false;
        self.peak.clear();
        self.had_press = false;
        self.last_preview.clear();
    }

    pub fn is_active(&self) -> bool {
        self.active
    }

    pub fn update(
        &mut self,
        now_ms: u64,
        pressed: &BTreeSet<CanonicalButton>,
    ) -> CaptureOutcome {
        if !self.active {
            return CaptureOutcome::None;
        }

        if self.awaiting_release {
            if pressed.is_empty() {
                self.awaiting_release = false;
                self.started_at_ms = now_ms;
            } else if now_ms.saturating_sub(self.started_at_ms) >= CAPTURE_TIMEOUT_MS {
                self.stop();
                return CaptureOutcome::TimedOut;
            }
            return CaptureOutcome::None;
        }

        if !pressed.is_empty() {
            self.had_press = true;
            for &btn in pressed {
                if self.peak.len() < MAX_TRIGGER_BUTTONS {
                    self.peak.insert(btn);
                }
            }
            let current: Vec<CanonicalButton> = self.peak.iter().copied().collect();
            if current != self.last_preview {
                self.last_preview = current.clone();
                return CaptureOutcome::Preview(current);
            }
            return CaptureOutcome::None;
        }

        if self.had_press {
            let captured: Vec<CanonicalButton> = self.peak.iter().copied().collect();
            self.stop();
            return CaptureOutcome::Captured(captured);
        }

        if now_ms.saturating_sub(self.started_at_ms) >= CAPTURE_TIMEOUT_MS {
            self.stop();
            return CaptureOutcome::TimedOut;
        }

        CaptureOutcome::None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn set(btns: &[CanonicalButton]) -> BTreeSet<CanonicalButton> {
        btns.iter().copied().collect()
    }

    #[test]
    fn combo_hold_un_boton_espera_umbral_y_se_rearma() {
        let mut hold = ComboHoldDetector::default();
        let trigger = [CanonicalButton::Guide];
        let pressed = set(&[CanonicalButton::Guide]);
        let empty = BTreeSet::new();

        assert!(!hold.update(0, &pressed, &trigger, 1000));
        assert!(!hold.update(999, &pressed, &trigger, 1000));
        assert!(hold.update(1000, &pressed, &trigger, 1000));
        assert!(!hold.update(1500, &pressed, &trigger, 1000));
        assert!(!hold.update(1600, &empty, &trigger, 1000));
        assert!(!hold.update(2000, &pressed, &trigger, 1000));
        assert!(hold.update(3000, &pressed, &trigger, 1000));
    }

    #[test]
    fn combo_hold_instantaneo_dispara_una_sola_vez_hasta_soltar() {
        let mut hold = ComboHoldDetector::default();
        let trigger = [CanonicalButton::Lb, CanonicalButton::Rb];
        let only_lb = set(&[CanonicalButton::Lb]);
        let both = set(&[CanonicalButton::Lb, CanonicalButton::Rb]);

        assert!(!hold.update(0, &only_lb, &trigger, 0));
        assert!(hold.update(16, &both, &trigger, 0));
        assert!(!hold.update(32, &both, &trigger, 0));
        assert!(!hold.update(48, &only_lb, &trigger, 0));
        assert!(hold.update(64, &both, &trigger, 0));
    }

    #[test]
    fn combo_hold_vacio_esta_desactivado() {
        let mut hold = ComboHoldDetector::default();
        let pressed = set(&[CanonicalButton::Guide]);
        assert!(!hold.update(0, &pressed, &[], 0));
        assert!(!hold.update(5000, &pressed, &[], 0));
    }

    #[test]
    fn captura_espera_soltar_boton_previo_y_graba_combinacion() {
        let mut cap = CaptureSession::default();
        let south = set(&[CanonicalButton::South]);
        let empty = BTreeSet::new();
        let lb = set(&[CanonicalButton::Lb]);
        let lb_rb = set(&[CanonicalButton::Lb, CanonicalButton::Rb]);

        // Inicia mientras el usuario aún mantiene South (ej. al pulsar Grabar con mando)
        cap.start(100, &south);
        assert_eq!(cap.update(116, &south), CaptureOutcome::None);
        assert_eq!(cap.update(132, &empty), CaptureOutcome::None);

        // Pulsa LB, luego añade RB, luego suelta ambos
        assert_eq!(
            cap.update(200, &lb),
            CaptureOutcome::Preview(vec![CanonicalButton::Lb])
        );
        assert_eq!(
            cap.update(240, &lb_rb),
            CaptureOutcome::Preview(vec![CanonicalButton::Lb, CanonicalButton::Rb])
        );
        // Suelta RB primero, mantiene LB -> aún no termina
        assert_eq!(cap.update(280, &lb), CaptureOutcome::None);
        // Suelta todo -> confirma el pico máximo (LB + RB)
        assert_eq!(
            cap.update(300, &empty),
            CaptureOutcome::Captured(vec![CanonicalButton::Lb, CanonicalButton::Rb])
        );
        assert!(!cap.is_active());
    }

    #[test]
    fn captura_expira_por_timeout_sin_entrada() {
        let mut cap = CaptureSession::default();
        let empty = BTreeSet::new();
        cap.start(0, &empty);
        assert_eq!(cap.update(9999, &empty), CaptureOutcome::None);
        assert_eq!(cap.update(10_000, &empty), CaptureOutcome::TimedOut);
        assert!(!cap.is_active());
    }

    #[test]
    fn mapea_navegacion_botones_y_stick() {
        let mut state = UnifiedGamepadState::default();
        assert_eq!(map_nav_action(&state), None);

        state.buttons.insert(CanonicalButton::South);
        assert_eq!(map_nav_action(&state), Some(NavAction::Select));
        state.buttons.clear();

        state.buttons.insert(CanonicalButton::Touchpad);
        assert_eq!(map_nav_action(&state), Some(NavAction::BtnTouchpad));
        state.buttons.clear();

        state.ly = 0.8;
        assert_eq!(map_nav_action(&state), Some(NavAction::Up));
        state.ly = -0.8;
        assert_eq!(map_nav_action(&state), Some(NavAction::Down));
        state.ly = 0.0;
        state.lx = -0.8;
        assert_eq!(map_nav_action(&state), Some(NavAction::Left));
        state.lx = 0.8;
        assert_eq!(map_nav_action(&state), Some(NavAction::Right));
    }

    #[test]
    fn analogico_solo_entre_zona_muerta_y_umbral() {
        assert_eq!(analog_x_norm(0.0), 0.0);
        assert_eq!(analog_x_norm(0.1), 0.0);
        assert!(analog_x_norm(0.35) > 0.0);
        assert!(analog_x_norm(-0.35) < 0.0);
        assert_eq!(analog_x_norm(0.8), 0.0);
    }

    #[test]
    fn repetidor_emite_y_repite_solo_direcciones() {
        let mut r = Repeater::default();
        assert_eq!(r.update(0, Some(NavAction::Down)), Some(NavAction::Down));
        assert_eq!(r.update(399, Some(NavAction::Down)), None);
        assert_eq!(r.update(400, Some(NavAction::Down)), Some(NavAction::Down));
        assert_eq!(r.update(520, Some(NavAction::Down)), Some(NavAction::Down));
        assert_eq!(r.update(600, Some(NavAction::Select)), Some(NavAction::Select));
        assert_eq!(r.update(2000, Some(NavAction::Select)), None);
    }
}
