use windows::{
    Win32::{
        Foundation::HMODULE,
        System::LibraryLoader::{GetProcAddress, LoadLibraryW},
        UI::Input::XboxController::{
            XINPUT_STATE, XINPUT_VIBRATION, XInputGetState, XInputSetState, XUSER_MAX_COUNT,
        },
    },
    core::{PCSTR, w},
};

use super::types::{CanonicalButton, UnifiedGamepadState};

const BUTTON_GUIDE: u16 = 0x0400;
const BUTTON_START: u16 = 0x0010;
const BUTTON_BACK: u16 = 0x0020;
const BUTTON_LEFT_THUMB: u16 = 0x0040;
const BUTTON_RIGHT_THUMB: u16 = 0x0080;
const BUTTON_DPAD_UP: u16 = 0x0001;
const BUTTON_DPAD_DOWN: u16 = 0x0002;
const BUTTON_DPAD_LEFT: u16 = 0x0004;
const BUTTON_DPAD_RIGHT: u16 = 0x0008;
const BUTTON_A: u16 = 0x1000;
const BUTTON_B: u16 = 0x2000;
const BUTTON_X: u16 = 0x4000;
const BUTTON_Y: u16 = 0x8000;
const BUTTON_LB: u16 = 0x0100;
const BUTTON_RB: u16 = 0x0200;

const TRIGGER_THRESHOLD: u8 = 128;
const RESCAN_MS: u64 = 1000;

type GetStateEx = unsafe extern "system" fn(u32, *mut XINPUT_STATE) -> u32;

fn load_get_state_ex() -> Option<GetStateEx> {
    unsafe {
        let module: HMODULE = LoadLibraryW(w!("xinput1_4.dll")).ok()?;
        let proc = GetProcAddress(module, PCSTR(100usize as *const u8))?;
        Some(std::mem::transmute::<
            unsafe extern "system" fn() -> isize,
            GetStateEx,
        >(proc))
    }
}

fn read_slot(get_ex: Option<GetStateEx>, user: u32) -> Option<XINPUT_STATE> {
    let mut state = XINPUT_STATE::default();
    let result = unsafe {
        match get_ex {
            Some(f) => f(user, &mut state),
            None => XInputGetState(user, &mut state),
        }
    };
    (result == 0).then_some(state)
}

pub fn normalize_i16_axis(raw: i16) -> f32 {
    (raw as f32 / 32767.0).clamp(-1.0, 1.0)
}

pub fn translate_xinput(state: &XINPUT_STATE) -> UnifiedGamepadState {
    let pad = state.Gamepad;
    let buttons = pad.wButtons.0;
    let mut out = UnifiedGamepadState {
        lx: normalize_i16_axis(pad.sThumbLX),
        ly: normalize_i16_axis(pad.sThumbLY),
        ..Default::default()
    };

    if buttons & BUTTON_GUIDE != 0 {
        out.buttons.insert(CanonicalButton::Guide);
    }
    if buttons & BUTTON_A != 0 {
        out.buttons.insert(CanonicalButton::South);
    }
    if buttons & BUTTON_B != 0 {
        out.buttons.insert(CanonicalButton::East);
    }
    if buttons & BUTTON_X != 0 {
        out.buttons.insert(CanonicalButton::West);
    }
    if buttons & BUTTON_Y != 0 {
        out.buttons.insert(CanonicalButton::North);
    }
    if buttons & BUTTON_LB != 0 {
        out.buttons.insert(CanonicalButton::Lb);
    }
    if buttons & BUTTON_RB != 0 {
        out.buttons.insert(CanonicalButton::Rb);
    }
    if pad.bLeftTrigger >= TRIGGER_THRESHOLD {
        out.buttons.insert(CanonicalButton::Lt);
    }
    if pad.bRightTrigger >= TRIGGER_THRESHOLD {
        out.buttons.insert(CanonicalButton::Rt);
    }
    if buttons & BUTTON_BACK != 0 {
        out.buttons.insert(CanonicalButton::Back);
    }
    if buttons & BUTTON_START != 0 {
        out.buttons.insert(CanonicalButton::Start);
    }
    if buttons & BUTTON_LEFT_THUMB != 0 {
        out.buttons.insert(CanonicalButton::L3);
    }
    if buttons & BUTTON_RIGHT_THUMB != 0 {
        out.buttons.insert(CanonicalButton::R3);
    }
    if buttons & BUTTON_DPAD_UP != 0 {
        out.buttons.insert(CanonicalButton::DpadUp);
    }
    if buttons & BUTTON_DPAD_DOWN != 0 {
        out.buttons.insert(CanonicalButton::DpadDown);
    }
    if buttons & BUTTON_DPAD_LEFT != 0 {
        out.buttons.insert(CanonicalButton::DpadLeft);
    }
    if buttons & BUTTON_DPAD_RIGHT != 0 {
        out.buttons.insert(CanonicalButton::DpadRight);
    }

    out
}

pub struct XInputBackend {
    get_ex: Option<GetStateEx>,
    connected_slots: [bool; XUSER_MAX_COUNT as usize],
    last_scan_ms: u64,
    initialized: bool,
}

impl XInputBackend {
    pub fn new() -> Self {
        Self {
            get_ex: load_get_state_ex(),
            connected_slots: [false; XUSER_MAX_COUNT as usize],
            last_scan_ms: 0,
            initialized: false,
        }
    }

    pub fn guide_available(&self) -> bool {
        self.get_ex.is_some()
    }

    /// Lee los mandos XInput conectados. Para no penalizar CPU, los slots vacíos
    /// se reescanean una vez por segundo.
    pub fn poll(&mut self, now_ms: u64) -> Vec<(u32, UnifiedGamepadState)> {
        let should_scan_empty =
            !self.initialized || now_ms.saturating_sub(self.last_scan_ms) >= RESCAN_MS;
        if should_scan_empty {
            self.last_scan_ms = now_ms;
            self.initialized = true;
        }

        let mut results = Vec::new();
        for slot in 0..XUSER_MAX_COUNT {
            let idx = slot as usize;
            if !self.connected_slots[idx] && !should_scan_empty {
                continue;
            }
            match read_slot(self.get_ex, slot) {
                Some(raw) => {
                    self.connected_slots[idx] = true;
                    results.push((slot, translate_xinput(&raw)));
                }
                None => {
                    self.connected_slots[idx] = false;
                }
            }
        }
        results
    }

    pub fn set_rumble(&self, slot: u32, strength: u16) {
        let vibration = XINPUT_VIBRATION {
            wLeftMotorSpeed: strength,
            wRightMotorSpeed: strength,
        };
        unsafe {
            let _ = XInputSetState(slot, &vibration);
        }
    }
}
