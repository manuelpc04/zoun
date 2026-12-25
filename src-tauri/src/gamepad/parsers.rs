use super::types::{CanonicalButton, ControllerFamily, UnifiedGamepadState};

pub const VID_SONY: u16 = 0x054C;
pub const VID_NINTENDO: u16 = 0x057E;
pub const VID_MICROSOFT: u16 = 0x045E;

pub const PID_DS4_V1: u16 = 0x05C4;
pub const PID_DS4_V2: u16 = 0x09CC;
pub const PID_DS4_DONGLE: u16 = 0x0BA0;
pub const PID_DUALSENSE: u16 = 0x0CE6;
pub const PID_DUALSENSE_EDGE: u16 = 0x0DF2;
pub const PID_SWITCH_PRO: u16 = 0x2009;

/// Umbral para gatillos analógicos (0..255).
const TRIGGER_THRESHOLD_U8: u8 = 128;

/// Indica si la ruta del dispositivo Raw Input pertenece a un dispositivo XInput
/// (Windows incluye `IG_` en la ruta HID de todos los mandos XInput).
pub fn is_xinput_device_path(path: &str) -> bool {
    path.to_ascii_uppercase().contains("IG_")
}

/// Determina la familia y nombre legible de un mando HID por VID/PID y cadena de producto.
pub fn identify_hid_device(
    vid: u16,
    pid: u16,
    product_name: Option<&str>,
) -> (ControllerFamily, String) {
    let cleaned = product_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);

    match (vid, pid) {
        (VID_SONY, PID_DUALSENSE) => (ControllerFamily::PlayStation, "DualSense".to_string()),
        (VID_SONY, PID_DUALSENSE_EDGE) => {
            (ControllerFamily::PlayStation, "DualSense Edge".to_string())
        }
        (VID_SONY, PID_DS4_V1 | PID_DS4_V2 | PID_DS4_DONGLE) => {
            (ControllerFamily::PlayStation, "DualShock 4".to_string())
        }
        (VID_SONY, _) => (
            ControllerFamily::PlayStation,
            cleaned.unwrap_or_else(|| "PlayStation Controller".to_string()),
        ),
        (VID_NINTENDO, PID_SWITCH_PRO) => (
            ControllerFamily::Nintendo,
            "Switch Pro Controller".to_string(),
        ),
        (VID_NINTENDO, _) => (
            ControllerFamily::Nintendo,
            cleaned.unwrap_or_else(|| "Nintendo Controller".to_string()),
        ),
        (VID_MICROSOFT, _) => (
            ControllerFamily::Xbox,
            cleaned.unwrap_or_else(|| "Xbox Controller".to_string()),
        ),
        _ => {
            let name = cleaned.unwrap_or_else(|| format!("HID Gamepad ({vid:04X}:{pid:04X})"));
            let lower = name.to_ascii_lowercase();
            let family = if lower.contains("dualsense")
                || lower.contains("dualshock")
                || lower.contains("playstation")
            {
                ControllerFamily::PlayStation
            } else if lower.contains("nintendo")
                || lower.contains("switch")
                || lower.contains("joy-con")
            {
                ControllerFamily::Nintendo
            } else if lower.contains("xbox") {
                ControllerFamily::Xbox
            } else {
                ControllerFamily::Generic
            };
            (family, name)
        }
    }
}

/// Intenta parsear un reporte HID crudo con parser específico por fabricante.
/// Devuelve `None` si el dispositivo o Report ID debe pasar al parser genérico `HidP_*`.
pub fn parse_vendor_report(vid: u16, pid: u16, data: &[u8]) -> Option<UnifiedGamepadState> {
    match (vid, pid) {
        (VID_SONY, PID_DUALSENSE | PID_DUALSENSE_EDGE) => parse_dualsense_report(data),
        (VID_SONY, PID_DS4_V1 | PID_DS4_V2 | PID_DS4_DONGLE) => parse_ds4_report(data),
        (VID_NINTENDO, PID_SWITCH_PRO) => parse_switch_pro_report(data),
        _ => None,
    }
}

/// Normaliza un eje de 8 bits [0..255] a [-1.0, 1.0].
pub fn normalize_u8_axis(raw: u8) -> f32 {
    ((raw as f32 - 127.5) / 127.5).clamp(-1.0, 1.0)
}

/// Normaliza un eje de 16 bits sin signo [0..65535] a [-1.0, 1.0].
pub fn normalize_u16_axis(raw: u16) -> f32 {
    ((raw as f32 - 32767.5) / 32767.5).clamp(-1.0, 1.0)
}

/// Normaliza un eje HID arbitrario con rango lógico `[min, max]` a [-1.0, 1.0].
pub fn normalize_hid_axis(raw: i64, logical_min: i64, logical_max: i64) -> f32 {
    if logical_max <= logical_min {
        return 0.0;
    }
    let span = (logical_max - logical_min) as f32;
    let center = logical_min as f32 + span * 0.5;
    ((raw as f32 - center) / (span * 0.5)).clamp(-1.0, 1.0)
}

fn apply_hat_8dir(state: &mut UnifiedGamepadState, hat: u8) {
    match hat {
        0 => {
            state.buttons.insert(CanonicalButton::DpadUp);
        }
        1 => {
            state.buttons.insert(CanonicalButton::DpadUp);
            state.buttons.insert(CanonicalButton::DpadRight);
        }
        2 => {
            state.buttons.insert(CanonicalButton::DpadRight);
        }
        3 => {
            state.buttons.insert(CanonicalButton::DpadDown);
            state.buttons.insert(CanonicalButton::DpadRight);
        }
        4 => {
            state.buttons.insert(CanonicalButton::DpadDown);
        }
        5 => {
            state.buttons.insert(CanonicalButton::DpadDown);
            state.buttons.insert(CanonicalButton::DpadLeft);
        }
        6 => {
            state.buttons.insert(CanonicalButton::DpadLeft);
        }
        7 => {
            state.buttons.insert(CanonicalButton::DpadUp);
            state.buttons.insert(CanonicalButton::DpadLeft);
        }
        _ => {}
    }
}

fn apply_playstation_buttons(
    state: &mut UnifiedGamepadState,
    b0: u8,
    b1: u8,
    b2: u8,
    l2_analog: u8,
    r2_analog: u8,
    has_mute: bool,
) {
    apply_hat_8dir(state, b0 & 0x0F);
    if b0 & 0x10 != 0 {
        state.buttons.insert(CanonicalButton::West); // Cuadrado
    }
    if b0 & 0x20 != 0 {
        state.buttons.insert(CanonicalButton::South); // Cruz
    }
    if b0 & 0x40 != 0 {
        state.buttons.insert(CanonicalButton::East); // Círculo
    }
    if b0 & 0x80 != 0 {
        state.buttons.insert(CanonicalButton::North); // Triángulo
    }

    if b1 & 0x01 != 0 {
        state.buttons.insert(CanonicalButton::Lb); // L1
    }
    if b1 & 0x02 != 0 {
        state.buttons.insert(CanonicalButton::Rb); // R1
    }
    if b1 & 0x04 != 0 || l2_analog >= TRIGGER_THRESHOLD_U8 {
        state.buttons.insert(CanonicalButton::Lt); // L2
    }
    if b1 & 0x08 != 0 || r2_analog >= TRIGGER_THRESHOLD_U8 {
        state.buttons.insert(CanonicalButton::Rt); // R2
    }
    if b1 & 0x10 != 0 {
        state.buttons.insert(CanonicalButton::Back); // Share / Create
    }
    if b1 & 0x20 != 0 {
        state.buttons.insert(CanonicalButton::Start); // Options
    }
    if b1 & 0x40 != 0 {
        state.buttons.insert(CanonicalButton::L3);
    }
    if b1 & 0x80 != 0 {
        state.buttons.insert(CanonicalButton::R3);
    }

    if b2 & 0x01 != 0 {
        state.buttons.insert(CanonicalButton::Guide); // Botón PS
    }
    if b2 & 0x02 != 0 {
        state.buttons.insert(CanonicalButton::Touchpad);
    }
    if has_mute && (b2 & 0x04 != 0) {
        state.buttons.insert(CanonicalButton::Mute);
    }
}

/// Parsea reportes de Sony DualShock 4 (USB `0x01`, Bluetooth básico `0x01` y extendido `0x11`).
pub fn parse_ds4_report(data: &[u8]) -> Option<UnifiedGamepadState> {
    let report_id = *data.first()?;
    let (lx, ly, b0, b1, b2, l2, r2) = match report_id {
        0x01 if data.len() >= 10 => (
            data[1], data[2], data[5], data[6], data[7], data[8], data[9],
        ),
        0x11 if data.len() >= 12 => (
            data[3], data[4], data[7], data[8], data[9], data[10], data[11],
        ),
        _ => return None,
    };

    let mut state = UnifiedGamepadState {
        lx: normalize_u8_axis(lx),
        ly: -normalize_u8_axis(ly),
        ..Default::default()
    };
    apply_playstation_buttons(&mut state, b0, b1, b2, l2, r2, false);
    Some(state)
}

/// Parsea reportes de Sony DualSense y DualSense Edge:
/// - USB (`0x01`, >= 64 bytes)
/// - Bluetooth básico (`0x01`, 10..63 bytes)
/// - Bluetooth extendido (`0x31`, >= 12 bytes)
pub fn parse_dualsense_report(data: &[u8]) -> Option<UnifiedGamepadState> {
    let report_id = *data.first()?;
    let (lx, ly, b0, b1, b2, l2, r2, has_mute) = match report_id {
        0x01 if data.len() >= 64 => (
            data[1], data[2], data[8], data[9], data[10], data[5], data[6], true,
        ),
        0x01 if data.len() >= 10 => (
            data[1], data[2], data[5], data[6], data[7], data[8], data[9], true,
        ),
        0x31 if data.len() >= 12 => (
            data[2], data[3], data[9], data[10], data[11], data[6], data[7], true,
        ),
        _ => return None,
    };

    let mut state = UnifiedGamepadState {
        lx: normalize_u8_axis(lx),
        ly: -normalize_u8_axis(ly),
        ..Default::default()
    };
    apply_playstation_buttons(&mut state, b0, b1, b2, l2, r2, has_mute);
    Some(state)
}

/// Parsea reportes de Nintendo Switch Pro Controller:
/// - Bluetooth HID simple (`0x3F`, >= 12 bytes)
/// - Modo completo USB/Bluetooth (`0x30`, >= 9 bytes)
pub fn parse_switch_pro_report(data: &[u8]) -> Option<UnifiedGamepadState> {
    let report_id = *data.first()?;
    let mut state = UnifiedGamepadState::default();

    match report_id {
        0x3F if data.len() >= 12 => {
            let b0 = data[1];
            let b1 = data[2];
            let hat = data[3];

            if b0 & 0x01 != 0 {
                state.buttons.insert(CanonicalButton::South); // B (posición sur)
            }
            if b0 & 0x02 != 0 {
                state.buttons.insert(CanonicalButton::East); // A (posición este)
            }
            if b0 & 0x04 != 0 {
                state.buttons.insert(CanonicalButton::West); // Y (posición oeste)
            }
            if b0 & 0x08 != 0 {
                state.buttons.insert(CanonicalButton::North); // X (posición norte)
            }
            if b0 & 0x10 != 0 {
                state.buttons.insert(CanonicalButton::Lb); // L
            }
            if b0 & 0x20 != 0 {
                state.buttons.insert(CanonicalButton::Rb); // R
            }
            if b0 & 0x40 != 0 {
                state.buttons.insert(CanonicalButton::Lt); // ZL
            }
            if b0 & 0x80 != 0 {
                state.buttons.insert(CanonicalButton::Rt); // ZR
            }

            if b1 & 0x01 != 0 {
                state.buttons.insert(CanonicalButton::Back); // -
            }
            if b1 & 0x02 != 0 {
                state.buttons.insert(CanonicalButton::Start); // +
            }
            if b1 & 0x04 != 0 {
                state.buttons.insert(CanonicalButton::L3);
            }
            if b1 & 0x08 != 0 {
                state.buttons.insert(CanonicalButton::R3);
            }
            if b1 & 0x10 != 0 {
                state.buttons.insert(CanonicalButton::Guide); // Home
            }
            if b1 & 0x20 != 0 {
                state.buttons.insert(CanonicalButton::Capture);
            }

            apply_hat_8dir(&mut state, hat);
            let raw_lx = u16::from_le_bytes([data[4], data[5]]);
            let raw_ly = u16::from_le_bytes([data[6], data[7]]);
            state.lx = normalize_u16_axis(raw_lx);
            state.ly = -normalize_u16_axis(raw_ly);
            Some(state)
        }
        0x30 if data.len() >= 9 => {
            let b_right = data[3];
            let b_shared = data[4];
            let b_left = data[5];

            if b_right & 0x01 != 0 {
                state.buttons.insert(CanonicalButton::West); // Y
            }
            if b_right & 0x02 != 0 {
                state.buttons.insert(CanonicalButton::North); // X
            }
            if b_right & 0x04 != 0 {
                state.buttons.insert(CanonicalButton::South); // B
            }
            if b_right & 0x08 != 0 {
                state.buttons.insert(CanonicalButton::East); // A
            }
            if b_right & 0x40 != 0 {
                state.buttons.insert(CanonicalButton::Rb); // R
            }
            if b_right & 0x80 != 0 {
                state.buttons.insert(CanonicalButton::Rt); // ZR
            }

            if b_shared & 0x01 != 0 {
                state.buttons.insert(CanonicalButton::Back); // -
            }
            if b_shared & 0x02 != 0 {
                state.buttons.insert(CanonicalButton::Start); // +
            }
            if b_shared & 0x04 != 0 {
                state.buttons.insert(CanonicalButton::R3);
            }
            if b_shared & 0x08 != 0 {
                state.buttons.insert(CanonicalButton::L3);
            }
            if b_shared & 0x10 != 0 {
                state.buttons.insert(CanonicalButton::Guide); // Home
            }
            if b_shared & 0x20 != 0 {
                state.buttons.insert(CanonicalButton::Capture);
            }

            if b_left & 0x01 != 0 {
                state.buttons.insert(CanonicalButton::DpadDown);
            }
            if b_left & 0x02 != 0 {
                state.buttons.insert(CanonicalButton::DpadUp);
            }
            if b_left & 0x04 != 0 {
                state.buttons.insert(CanonicalButton::DpadRight);
            }
            if b_left & 0x08 != 0 {
                state.buttons.insert(CanonicalButton::DpadLeft);
            }
            if b_left & 0x40 != 0 {
                state.buttons.insert(CanonicalButton::Lb); // L
            }
            if b_left & 0x80 != 0 {
                state.buttons.insert(CanonicalButton::Lt); // ZL
            }

            let raw_x = (data[6] as u16) | (((data[7] & 0x0F) as u16) << 8);
            let raw_y = ((data[7] >> 4) as u16) | ((data[8] as u16) << 4);
            // En el reporte 0x30 de Switch Pro, el rango típico es ~[400..3700] centrado en 2048
            // y el eje Y es positivo hacia arriba.
            state.lx = ((raw_x as f32 - 2048.0) / 1600.0).clamp(-1.0, 1.0);
            state.ly = ((raw_y as f32 - 2048.0) / 1600.0).clamp(-1.0, 1.0);
            Some(state)
        }
        _ => None,
    }
}

/// Traduce botones, usos Consumer, cruceta Hat Switch y ejes extraídos mediante
/// `HidP_*` para cualquier mando HID genérico.
pub fn map_generic_hid(
    pressed_button_usages: &[u16],
    consumer_usages: &[u16],
    hat_value: Option<(i64, i64, i64)>,
    lx: f32,
    ly: f32,
) -> UnifiedGamepadState {
    let mut state = UnifiedGamepadState {
        lx: lx.clamp(-1.0, 1.0),
        ly: ly.clamp(-1.0, 1.0),
        ..Default::default()
    };

    for &usage in consumer_usages {
        // AC Home (0x0223) o Menu (0x0040)
        if usage == 0x0223 || usage == 0x0040 {
            state.buttons.insert(CanonicalButton::Guide);
        }
    }

    if let Some((val, min, max)) = hat_value {
        if val >= min && val <= max {
            let offset = val - min;
            let count = max - min + 1;
            let dir8 = if count == 8 {
                offset as u8
            } else if count == 4 {
                (offset * 2) as u8
            } else {
                8
            };
            apply_hat_8dir(&mut state, dir8);
        }
    }

    for &btn in pressed_button_usages {
        let mapped = match btn {
            1 => CanonicalButton::South,
            2 => CanonicalButton::East,
            3 => CanonicalButton::West,
            4 => CanonicalButton::North,
            5 => CanonicalButton::Lb,
            6 => CanonicalButton::Rb,
            7 => CanonicalButton::Lt,
            8 => CanonicalButton::Rt,
            9 => CanonicalButton::Back,
            10 => CanonicalButton::Start,
            11 => CanonicalButton::L3,
            12 => CanonicalButton::R3,
            13 => CanonicalButton::Guide,
            n if (14..=32).contains(&n) => CanonicalButton::Extra(n as u8),
            _ => continue,
        };
        state.buttons.insert(mapped);
    }

    state
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detecta_rutas_xinput_ig() {
        assert!(is_xinput_device_path(
            r"\\?\HID#VID_045E&PID_02FF&IG_00#7&1234#..."
        ));
        assert!(is_xinput_device_path(r"\\?\hid#vid_045e&ig_01#"));
        assert!(!is_xinput_device_path(
            r"\\?\HID#VID_054C&PID_0CE6#7&5678#..."
        ));
    }

    #[test]
    fn identifica_familias_de_mandos() {
        assert_eq!(
            identify_hid_device(VID_SONY, PID_DUALSENSE, Some("Wireless Controller")),
            (ControllerFamily::PlayStation, "DualSense".to_string())
        );
        assert_eq!(
            identify_hid_device(VID_SONY, PID_DS4_V2, None),
            (ControllerFamily::PlayStation, "DualShock 4".to_string())
        );
        assert_eq!(
            identify_hid_device(VID_NINTENDO, PID_SWITCH_PRO, None),
            (
                ControllerFamily::Nintendo,
                "Switch Pro Controller".to_string()
            )
        );
        assert_eq!(
            identify_hid_device(0x2DC8, 0x3106, Some("8BitDo Ultimate")),
            (ControllerFamily::Generic, "8BitDo Ultimate".to_string())
        );
    }

    #[test]
    fn parsea_dualsense_usb_con_ps_touchpad_y_mute() {
        let mut report = [0u8; 64];
        report[0] = 0x01;
        report[1] = 128; // LX centro
        report[2] = 0; // LY arriba
        report[5] = 200; // L2 analog
        report[8] = 0x20 | 0x02; // Cruz + Dpad derecha (hat=2)
        report[9] = 0x01 | 0x20; // L1 + Options
        report[10] = 0x01 | 0x02 | 0x04; // PS + Touchpad + Mute

        let state = parse_dualsense_report(&report).expect("debe parsear USB");
        assert!(state.buttons.contains(&CanonicalButton::Guide));
        assert!(state.buttons.contains(&CanonicalButton::Touchpad));
        assert!(state.buttons.contains(&CanonicalButton::Mute));
        assert!(state.buttons.contains(&CanonicalButton::South));
        assert!(state.buttons.contains(&CanonicalButton::DpadRight));
        assert!(state.buttons.contains(&CanonicalButton::Lb));
        assert!(state.buttons.contains(&CanonicalButton::Start));
        assert!(state.buttons.contains(&CanonicalButton::Lt));
        assert!(state.ly > 0.9);
    }

    #[test]
    fn parsea_dualsense_bluetooth_basico_y_extendido() {
        // Bluetooth básico (0x01, 10 bytes)
        let mut bt_basic = [0u8; 10];
        bt_basic[0] = 0x01;
        bt_basic[1] = 128;
        bt_basic[2] = 128;
        bt_basic[5] = 0x08; // hat neutral
        bt_basic[6] = 0x02; // R1
        bt_basic[7] = 0x01; // PS
        let s1 = parse_dualsense_report(&bt_basic).expect("debe parsear BT básico");
        assert!(s1.buttons.contains(&CanonicalButton::Guide));
        assert!(s1.buttons.contains(&CanonicalButton::Rb));

        // Bluetooth extendido (0x31, 78 bytes)
        let mut bt_ext = [0u8; 78];
        bt_ext[0] = 0x31;
        bt_ext[2] = 255; // LX derecha
        bt_ext[3] = 128;
        bt_ext[9] = 0x80 | 0x08; // Triángulo + hat neutral
        bt_ext[11] = 0x01 | 0x02; // PS + Touchpad
        let s2 = parse_dualsense_report(&bt_ext).expect("debe parsear BT extendido");
        assert!(s2.buttons.contains(&CanonicalButton::Guide));
        assert!(s2.buttons.contains(&CanonicalButton::Touchpad));
        assert!(s2.buttons.contains(&CanonicalButton::North));
        assert!(s2.lx > 0.9);
    }

    #[test]
    fn parsea_ds4_usb_y_bluetooth() {
        let mut usb = [0u8; 64];
        usb[0] = 0x01;
        usb[1] = 128;
        usb[2] = 255; // abajo
        usb[5] = 0x40 | 0x08; // Círculo + neutral
        usb[7] = 0x01; // PS
        let s1 = parse_ds4_report(&usb).expect("debe parsear DS4 USB");
        assert!(s1.buttons.contains(&CanonicalButton::Guide));
        assert!(s1.buttons.contains(&CanonicalButton::East));
        assert!(s1.ly < -0.9);

        let mut bt = [0u8; 78];
        bt[0] = 0x11;
        bt[3] = 128;
        bt[4] = 128;
        bt[7] = 0x10; // Cuadrado + Dpad arriba (hat = 0)
        bt[9] = 0x01 | 0x02; // PS + Touchpad
        let s2 = parse_ds4_report(&bt).expect("debe parsear DS4 BT");
        assert!(s2.buttons.contains(&CanonicalButton::Guide));
        assert!(s2.buttons.contains(&CanonicalButton::Touchpad));
        assert!(s2.buttons.contains(&CanonicalButton::West));
        assert!(s2.buttons.contains(&CanonicalButton::DpadUp));
    }

    #[test]
    fn parsea_switch_pro_simple_y_completo() {
        let mut simple = [0u8; 12];
        simple[0] = 0x3F;
        simple[1] = 0x01 | 0x10; // B (South) + L (Lb)
        simple[2] = 0x10 | 0x20; // Home + Capture
        simple[3] = 0x04; // Dpad abajo
        simple[4..6].copy_from_slice(&32768u16.to_le_bytes());
        simple[6..8].copy_from_slice(&32768u16.to_le_bytes());

        let s1 = parse_switch_pro_report(&simple).expect("debe parsear 0x3F");
        assert!(s1.buttons.contains(&CanonicalButton::Guide));
        assert!(s1.buttons.contains(&CanonicalButton::Capture));
        assert!(s1.buttons.contains(&CanonicalButton::South));
        assert!(s1.buttons.contains(&CanonicalButton::Lb));
        assert!(s1.buttons.contains(&CanonicalButton::DpadDown));

        let mut full = [0u8; 16];
        full[0] = 0x30;
        full[3] = 0x04; // B (South)
        full[4] = 0x10; // Home
        full[5] = 0x02; // Dpad arriba
        // Stick centrado: x=2048 (0x800), y=2048 (0x800)
        full[6] = 0x00;
        full[7] = 0x08;
        full[8] = 0x80;
        let s2 = parse_switch_pro_report(&full).expect("debe parsear 0x30");
        assert!(s2.buttons.contains(&CanonicalButton::Guide));
        assert!(s2.buttons.contains(&CanonicalButton::South));
        assert!(s2.buttons.contains(&CanonicalButton::DpadUp));
        assert!(s2.lx.abs() < 0.1 && s2.ly.abs() < 0.1);
    }

    #[test]
    fn mapea_hid_generico_con_consumer_home_y_extras() {
        let state = map_generic_hid(&[1, 5, 15], &[0x0223], Some((2, 0, 7)), 0.5, -0.2);
        assert!(state.buttons.contains(&CanonicalButton::South));
        assert!(state.buttons.contains(&CanonicalButton::Lb));
        assert!(state.buttons.contains(&CanonicalButton::Extra(15)));
        assert!(state.buttons.contains(&CanonicalButton::Guide));
        assert!(state.buttons.contains(&CanonicalButton::DpadRight));
        assert_eq!(state.lx, 0.5);
        assert_eq!(state.ly, -0.2);
    }
}
