use std::collections::BTreeSet;

use serde::{Deserialize, Deserializer, Serialize, Serializer};

/// Familia visual/física del mando detectado.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum ControllerFamily {
    Xbox,
    PlayStation,
    Nintendo,
    #[default]
    Generic,
}

/// Backend de lectura utilizado por el mando activo.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GamepadBackend {
    XInput,
    Hid,
}

/// Representación canónica de botones válida para Xbox, PlayStation, Nintendo y
/// mandos HID genéricos.
///
/// El orden de variantes define el orden determinista en combinaciones (`BTreeSet`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum CanonicalButton {
    /// Botón central: Xbox / PS / Home.
    Guide,
    /// Bumper izquierdo: LB / L1 / L.
    Lb,
    /// Bumper derecho: RB / R1 / R.
    Rb,
    /// Gatillo izquierdo: LT / L2 / ZL.
    Lt,
    /// Gatillo derecho: RT / R2 / ZR.
    Rt,
    /// Botón izquierdo central: View / Back / Share / Create / Minus.
    Back,
    /// Botón derecho central: Menu / Start / Options / Plus.
    Start,
    /// Clic del stick izquierdo: L3.
    L3,
    /// Clic del stick derecho: R3.
    R3,
    /// Clic del panel táctil (DualShock 4 / DualSense).
    Touchpad,
    /// Botón de silenciar micrófono (DualSense).
    Mute,
    /// Botón de captura (Nintendo Switch Pro).
    Capture,
    /// Botón frontal superior: Y / Triángulo / X (Nintendo).
    North,
    /// Botón frontal izquierdo: X / Cuadrado / Y (Nintendo).
    West,
    /// Botón frontal inferior: A / Cruz / B (Nintendo).
    South,
    /// Botón frontal derecho: B / Círculo / A (Nintendo).
    East,
    DpadUp,
    DpadDown,
    DpadLeft,
    DpadRight,
    /// Cualquier botón HID adicional numerado (1..=32).
    Extra(u8),
}

impl CanonicalButton {
    pub fn as_code(self) -> String {
        match self {
            Self::Guide => "Guide".to_string(),
            Self::Lb => "Lb".to_string(),
            Self::Rb => "Rb".to_string(),
            Self::Lt => "Lt".to_string(),
            Self::Rt => "Rt".to_string(),
            Self::Back => "Back".to_string(),
            Self::Start => "Start".to_string(),
            Self::L3 => "L3".to_string(),
            Self::R3 => "R3".to_string(),
            Self::Touchpad => "Touchpad".to_string(),
            Self::Mute => "Mute".to_string(),
            Self::Capture => "Capture".to_string(),
            Self::North => "North".to_string(),
            Self::West => "West".to_string(),
            Self::South => "South".to_string(),
            Self::East => "East".to_string(),
            Self::DpadUp => "DpadUp".to_string(),
            Self::DpadDown => "DpadDown".to_string(),
            Self::DpadLeft => "DpadLeft".to_string(),
            Self::DpadRight => "DpadRight".to_string(),
            Self::Extra(n) => format!("Extra{n}"),
        }
    }

    pub fn from_code(raw: &str) -> Option<Self> {
        let trimmed = raw.trim();
        if let Some(rest) = trimmed
            .strip_prefix("Extra")
            .or_else(|| trimmed.strip_prefix("extra"))
        {
            let num: u8 = rest.parse().ok()?;
            if (1..=32).contains(&num) {
                return Some(Self::Extra(num));
            }
            return None;
        }
        match trimmed.to_ascii_lowercase().as_str() {
            "guide" | "ps" | "xbox" | "home" => Some(Self::Guide),
            "lb" | "l1" => Some(Self::Lb),
            "rb" | "r1" => Some(Self::Rb),
            "lt" | "l2" => Some(Self::Lt),
            "rt" | "r2" => Some(Self::Rt),
            "back" | "view" | "share" | "create" | "select" => Some(Self::Back),
            "start" | "menu" | "options" => Some(Self::Start),
            "l3" => Some(Self::L3),
            "r3" => Some(Self::R3),
            "touchpad" => Some(Self::Touchpad),
            "mute" => Some(Self::Mute),
            "capture" => Some(Self::Capture),
            "north" | "y" | "triangle" => Some(Self::North),
            "west" | "x" | "square" => Some(Self::West),
            "south" | "a" | "cross" => Some(Self::South),
            "east" | "b" | "circle" => Some(Self::East),
            "dpadup" | "dpad-up" => Some(Self::DpadUp),
            "dpaddown" | "dpad-down" => Some(Self::DpadDown),
            "dpadleft" | "dpad-left" => Some(Self::DpadLeft),
            "dpadright" | "dpad-right" => Some(Self::DpadRight),
            _ => None,
        }
    }
}

impl Serialize for CanonicalButton {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.as_code())
    }
}

impl<'de> Deserialize<'de> for CanonicalButton {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let s = String::deserialize(deserializer)?;
        CanonicalButton::from_code(&s)
            .ok_or_else(|| serde::de::Error::custom(format!("botón de mando desconocido: {s}")))
    }
}

/// Estado instantáneo normalizado de un mando, independiente del backend.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct UnifiedGamepadState {
    pub buttons: BTreeSet<CanonicalButton>,
    /// Stick izquierdo horizontal en [-1.0, 1.0] (positivo hacia la derecha).
    pub lx: f32,
    /// Stick izquierdo vertical en [-1.0, 1.0] (positivo hacia arriba).
    pub ly: f32,
}

impl UnifiedGamepadState {
    pub fn has_activity(&self) -> bool {
        !self.buttons.is_empty() || self.lx.abs() > 0.25 || self.ly.abs() > 0.25
    }
}

/// Estado público del sistema de mandos enviado al frontend.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GamepadStatus {
    pub connected: bool,
    pub guide_available: bool,
    pub device_name: Option<String>,
    pub family: ControllerFamily,
    pub backend: Option<GamepadBackend>,
    pub rumble_supported: bool,
    pub connected_count: usize,
}

impl Default for GamepadStatus {
    fn default() -> Self {
        Self {
            connected: false,
            guide_available: true,
            device_name: None,
            family: ControllerFamily::Generic,
            backend: None,
            rumble_supported: false,
            connected_count: 0,
        }
    }
}
