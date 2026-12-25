use std::{collections::HashMap, ffi::c_void, mem::size_of};

use windows::{
    Win32::{
        Devices::HumanInterfaceDevice::{
            HIDP_BUTTON_CAPS, HIDP_CAPS, HIDP_STATUS_SUCCESS, HIDP_VALUE_CAPS, HidD_GetProductString,
            HidP_GetButtonCaps, HidP_GetCaps, HidP_GetUsageValue, HidP_GetUsages,
            HidP_GetValueCaps, HidP_Input, PHIDP_PREPARSED_DATA,
        },
        Foundation::{CloseHandle, HANDLE, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM},
        Storage::FileSystem::{
            CreateFileW, FILE_FLAGS_AND_ATTRIBUTES, FILE_SHARE_READ, FILE_SHARE_WRITE,
            OPEN_EXISTING,
        },
        System::LibraryLoader::GetModuleHandleW,
        UI::{
            Input::{
                GetRawInputData, GetRawInputDeviceInfoW, GetRawInputDeviceList, HRAWINPUT,
                RAWINPUT, RAWINPUTDEVICE, RAWINPUTDEVICELIST, RAWINPUTHEADER, RID_DEVICE_INFO,
                RID_INPUT, RIDEV_DEVNOTIFY, RIDEV_INPUTSINK, RIDI_DEVICEINFO, RIDI_DEVICENAME,
                RIDI_PREPARSEDDATA, RIM_TYPEHID, RegisterRawInputDevices,
            },
            WindowsAndMessaging::{
                CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW,
                GWLP_USERDATA, GetWindowLongPtrW, HWND_MESSAGE, MSG, PM_REMOVE, PeekMessageW,
                RegisterClassW, SetWindowLongPtrW, TranslateMessage, WINDOW_EX_STYLE,
                WINDOW_STYLE, WM_INPUT, WM_INPUT_DEVICE_CHANGE, WNDCLASSW,
            },
        },
    },
    core::{PCWSTR, w},
};

use super::{
    parsers::{
        identify_hid_device, is_xinput_device_path, map_generic_hid, normalize_hid_axis,
        parse_vendor_report,
    },
    types::{ControllerFamily, UnifiedGamepadState},
};

const USAGE_PAGE_GENERIC_DESKTOP: u16 = 0x01;
const USAGE_JOYSTICK: u16 = 0x04;
const USAGE_GAMEPAD: u16 = 0x05;
const USAGE_PAGE_BUTTON: u16 = 0x09;
const USAGE_PAGE_CONSUMER: u16 = 0x0C;

const USAGE_AXIS_X: u16 = 0x30;
const USAGE_AXIS_Y: u16 = 0x31;
const USAGE_HAT_SWITCH: u16 = 0x39;

const GIDC_ARRIVAL: usize = 1;
const GIDC_REMOVAL: usize = 2;

#[derive(Debug, Clone)]
pub struct HidDeviceSnapshot {
    pub handle: isize,
    pub name: String,
    pub family: ControllerFamily,
    pub state: UnifiedGamepadState,
}

struct HidDeviceEntry {
    handle: isize,
    vid: u16,
    pid: u16,
    name: String,
    family: ControllerFamily,
    preparsed: Vec<u8>,
    button_caps: Vec<HIDP_BUTTON_CAPS>,
    value_caps: Vec<HIDP_VALUE_CAPS>,
    state: UnifiedGamepadState,
}

struct RawInputInner {
    devices: HashMap<isize, HidDeviceEntry>,
}

impl RawInputInner {
    fn new() -> Self {
        Self {
            devices: HashMap::new(),
        }
    }

    fn ensure_device(&mut self, handle: HANDLE) {
        let key = handle.0 as isize;
        if self.devices.contains_key(&key) {
            return;
        }
        if let Some(entry) = inspect_hid_device(handle) {
            self.devices.insert(key, entry);
        }
    }

    fn remove_device(&mut self, handle: HANDLE) {
        self.devices.remove(&(handle.0 as isize));
    }

    fn handle_raw_input(&mut self, hrawinput: HRAWINPUT) {
        unsafe {
            let mut size: u32 = 0;
            let header_size = size_of::<RAWINPUTHEADER>() as u32;
            if GetRawInputData(hrawinput, RID_INPUT, None, &mut size, header_size) != 0
                || size == 0
            {
                return;
            }
            let mut buffer = vec![0u8; size as usize];
            let read = GetRawInputData(
                hrawinput,
                RID_INPUT,
                Some(buffer.as_mut_ptr() as *mut c_void),
                &mut size,
                header_size,
            );
            if read == u32::MAX || read < header_size {
                return;
            }

            let raw = &*(buffer.as_ptr() as *const RAWINPUT);
            if raw.header.dwType != RIM_TYPEHID.0 {
                return;
            }

            let dev_handle = raw.header.hDevice;
            self.ensure_device(dev_handle);
            let Some(entry) = self.devices.get_mut(&(dev_handle.0 as isize)) else {
                return;
            };

            let hid_size = raw.data.hid.dwSizeHid as usize;
            let hid_count = raw.data.hid.dwCount as usize;
            if hid_size == 0 || hid_count == 0 {
                return;
            }

            let data_ptr = raw.data.hid.bRawData.as_ptr();
            let buf_end = buffer.as_ptr().add(read as usize);
            let available = (buf_end as usize).saturating_sub(data_ptr as usize);
            let total_needed = hid_size.saturating_mul(hid_count);
            if total_needed > available {
                return;
            }

            // Procesamos cada reporte contenido en el paquete (conservando el último estado).
            for i in 0..hid_count {
                let report = std::slice::from_raw_parts(data_ptr.add(i * hid_size), hid_size);
                if let Some(parsed) = parse_hid_report(entry, report) {
                    entry.state = parsed;
                }
            }
        }
    }
}

fn query_device_path(handle: HANDLE) -> Option<String> {
    unsafe {
        let mut chars: u32 = 0;
        let res = GetRawInputDeviceInfoW(Some(handle), RIDI_DEVICENAME, None, &mut chars);
        if res == u32::MAX || chars == 0 {
            return None;
        }
        let mut wide = vec![0u16; chars as usize];
        let res = GetRawInputDeviceInfoW(
            Some(handle),
            RIDI_DEVICENAME,
            Some(wide.as_mut_ptr() as *mut c_void),
            &mut chars,
        );
        if res == u32::MAX {
            return None;
        }
        let end = wide.iter().position(|&c| c == 0).unwrap_or(wide.len());
        Some(String::from_utf16_lossy(&wide[..end]))
    }
}

fn query_product_string(device_path: &str) -> Option<String> {
    unsafe {
        let wide_path: Vec<u16> = device_path.encode_utf16().chain(std::iter::once(0)).collect();
        let file = CreateFileW(
            PCWSTR(wide_path.as_ptr()),
            0, // Solo metadatos: nunca pide acceso de lectura/escritura exclusivo.
            FILE_SHARE_READ | FILE_SHARE_WRITE,
            None,
            OPEN_EXISTING,
            FILE_FLAGS_AND_ATTRIBUTES(0),
            None,
        )
        .ok()?;
        let mut buf = [0u16; 128];
        let ok = HidD_GetProductString(
            file,
            buf.as_mut_ptr() as *mut c_void,
            (buf.len() * size_of::<u16>()) as u32,
        );
        let _ = CloseHandle(file);
        if !ok {
            return None;
        }
        let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        let text = String::from_utf16_lossy(&buf[..end]).trim().to_string();
        (!text.is_empty()).then_some(text)
    }
}

fn inspect_hid_device(handle: HANDLE) -> Option<HidDeviceEntry> {
    unsafe {
        let mut info = RID_DEVICE_INFO {
            cbSize: size_of::<RID_DEVICE_INFO>() as u32,
            ..Default::default()
        };
        let mut info_size = size_of::<RID_DEVICE_INFO>() as u32;
        if GetRawInputDeviceInfoW(
            Some(handle),
            RIDI_DEVICEINFO,
            Some(&mut info as *mut _ as *mut c_void),
            &mut info_size,
        ) == u32::MAX
        {
            return None;
        }
        if info.dwType != RIM_TYPEHID {
            return None;
        }
        let hid_info = info.Anonymous.hid;
        if hid_info.usUsagePage != USAGE_PAGE_GENERIC_DESKTOP
            || (hid_info.usUsage != USAGE_GAMEPAD && hid_info.usUsage != USAGE_JOYSTICK)
        {
            return None;
        }

        let path = query_device_path(handle)?;
        if is_xinput_device_path(&path) {
            return None;
        }

        let vid = hid_info.dwVendorId as u16;
        let pid = hid_info.dwProductId as u16;
        let product_name = query_product_string(&path);
        let (family, name) = identify_hid_device(vid, pid, product_name.as_deref());

        let mut preparsed_size: u32 = 0;
        if GetRawInputDeviceInfoW(
            Some(handle),
            RIDI_PREPARSEDDATA,
            None,
            &mut preparsed_size,
        ) == u32::MAX
            || preparsed_size == 0
        {
            return None;
        }
        let mut preparsed = vec![0u8; preparsed_size as usize];
        if GetRawInputDeviceInfoW(
            Some(handle),
            RIDI_PREPARSEDDATA,
            Some(preparsed.as_mut_ptr() as *mut c_void),
            &mut preparsed_size,
        ) == u32::MAX
        {
            return None;
        }

        let pp = PHIDP_PREPARSED_DATA(preparsed.as_mut_ptr() as isize);
        let mut caps = HIDP_CAPS::default();
        if HidP_GetCaps(pp, &mut caps) != HIDP_STATUS_SUCCESS {
            return None;
        }

        let mut button_caps = vec![HIDP_BUTTON_CAPS::default(); caps.NumberInputButtonCaps as usize];
        if !button_caps.is_empty() {
            let mut len = button_caps.len() as u16;
            if HidP_GetButtonCaps(HidP_Input, button_caps.as_mut_ptr(), &mut len, pp)
                == HIDP_STATUS_SUCCESS
            {
                button_caps.truncate(len as usize);
            } else {
                button_caps.clear();
            }
        }

        let mut value_caps = vec![HIDP_VALUE_CAPS::default(); caps.NumberInputValueCaps as usize];
        if !value_caps.is_empty() {
            let mut len = value_caps.len() as u16;
            if HidP_GetValueCaps(HidP_Input, value_caps.as_mut_ptr(), &mut len, pp)
                == HIDP_STATUS_SUCCESS
            {
                value_caps.truncate(len as usize);
            } else {
                value_caps.clear();
            }
        }

        Some(HidDeviceEntry {
            handle: handle.0 as isize,
            vid,
            pid,
            name,
            family,
            preparsed,
            button_caps,
            value_caps,
            state: UnifiedGamepadState::default(),
        })
    }
}

fn parse_hid_report(entry: &HidDeviceEntry, report: &[u8]) -> Option<UnifiedGamepadState> {
    if let Some(vendor_state) = parse_vendor_report(entry.vid, entry.pid, report) {
        return Some(vendor_state);
    }

    // Parser genérico mediante HidP_* para cualquier mando HID estándar.
    unsafe {
        let pp = PHIDP_PREPARSED_DATA(entry.preparsed.as_ptr() as isize);
        let mut report_buf = report.to_vec();
        let mut pressed_buttons: Vec<u16> = Vec::new();
        let mut consumer_usages: Vec<u16> = Vec::new();

        for cap in &entry.button_caps {
            if cap.UsagePage != USAGE_PAGE_BUTTON && cap.UsagePage != USAGE_PAGE_CONSUMER {
                continue;
            }
            let max_count: u32 = if cap.IsRange {
                let r = cap.Anonymous.Range;
                (r.UsageMax.saturating_sub(r.UsageMin) as u32) + 1
            } else {
                1
            };
            if max_count == 0 || max_count > 128 {
                continue;
            }
            let mut usages = vec![0u16; max_count as usize];
            let mut usage_len = max_count;
            let status = HidP_GetUsages(
                HidP_Input,
                cap.UsagePage,
                Some(cap.LinkCollection),
                usages.as_mut_ptr(),
                &mut usage_len,
                pp,
                &mut report_buf,
            );
            if status == HIDP_STATUS_SUCCESS {
                for &u in &usages[..(usage_len as usize).min(usages.len())] {
                    if cap.UsagePage == USAGE_PAGE_BUTTON {
                        pressed_buttons.push(u);
                    } else if cap.UsagePage == USAGE_PAGE_CONSUMER {
                        consumer_usages.push(u);
                    }
                }
            }
        }

        let mut lx: f32 = 0.0;
        let mut ly: f32 = 0.0;
        let mut hat_value: Option<(i64, i64, i64)> = None;

        for cap in &entry.value_caps {
            if cap.UsagePage != USAGE_PAGE_GENERIC_DESKTOP {
                continue;
            }
            let usage = if cap.IsRange {
                cap.Anonymous.Range.UsageMin
            } else {
                cap.Anonymous.NotRange.Usage
            };
            if usage != USAGE_AXIS_X && usage != USAGE_AXIS_Y && usage != USAGE_HAT_SWITCH {
                continue;
            }

            let mut raw_val: u32 = 0;
            let status = HidP_GetUsageValue(
                HidP_Input,
                cap.UsagePage,
                Some(cap.LinkCollection),
                usage,
                &mut raw_val,
                pp,
                report,
            );
            if status != HIDP_STATUS_SUCCESS {
                continue;
            }

            let lmin = cap.LogicalMin as i64;
            let mut lmax = cap.LogicalMax as i64;
            if lmax <= lmin && cap.BitSize > 0 && cap.BitSize <= 31 {
                lmax = (1i64 << cap.BitSize) - 1;
            }

            let signed_val: i64 = if lmin < 0 && cap.BitSize > 0 && cap.BitSize < 32 {
                let sign_bit = 1u32 << (cap.BitSize - 1);
                if raw_val & sign_bit != 0 {
                    let mask = !((1u32 << cap.BitSize) - 1);
                    (raw_val | mask) as i32 as i64
                } else {
                    raw_val as i64
                }
            } else {
                raw_val as i64
            };

            match usage {
                USAGE_AXIS_X => lx = normalize_hid_axis(signed_val, lmin, lmax),
                // En HID Generic Desktop, Y=min es arriba -> invertimos signo.
                USAGE_AXIS_Y => ly = -normalize_hid_axis(signed_val, lmin, lmax),
                USAGE_HAT_SWITCH => hat_value = Some((signed_val, lmin, lmax)),
                _ => {}
            }
        }

        Some(map_generic_hid(
            &pressed_buttons,
            &consumer_usages,
            hat_value,
            lx,
            ly,
        ))
    }
}

unsafe extern "system" fn raw_input_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = unsafe { GetWindowLongPtrW(hwnd, GWLP_USERDATA) } as *mut RawInputInner;
    if !ptr.is_null() {
        let inner = unsafe { &mut *ptr };
        match msg {
            WM_INPUT => {
                inner.handle_raw_input(HRAWINPUT(lparam.0 as *mut c_void));
                return LRESULT(0);
            }
            WM_INPUT_DEVICE_CHANGE => {
                let dev_handle = HANDLE(lparam.0 as *mut c_void);
                match wparam.0 {
                    GIDC_ARRIVAL => inner.ensure_device(dev_handle),
                    GIDC_REMOVAL => inner.remove_device(dev_handle),
                    _ => {}
                }
                return LRESULT(0);
            }
            _ => {}
        }
    }
    unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) }
}

pub struct RawInputBackend {
    hwnd: HWND,
    inner: Box<RawInputInner>,
}

impl RawInputBackend {
    /// Crea la ventana oculta `HWND_MESSAGE` en el hilo actual y registra los
    /// dispositivos HID GamePad/Joystick en segundo plano (`RIDEV_INPUTSINK`).
    pub fn new() -> Option<Self> {
        unsafe {
            let hmodule = GetModuleHandleW(None).ok()?;
            let hinstance = HINSTANCE(hmodule.0);
            let class_name = w!("ZounGamepadRawInput");

            let wc = WNDCLASSW {
                lpfnWndProc: Some(raw_input_wnd_proc),
                hInstance: hinstance,
                lpszClassName: class_name,
                ..Default::default()
            };
            // Puede devolver 0 si ya estaba registrada; seguimos igualmente.
            let _ = RegisterClassW(&wc);

            let hwnd = CreateWindowExW(
                WINDOW_EX_STYLE(0),
                class_name,
                w!("ZounRawInput"),
                WINDOW_STYLE(0),
                0,
                0,
                0,
                0,
                Some(HWND_MESSAGE),
                None,
                Some(hinstance),
                None,
            )
            .ok()?;

            let mut inner = Box::new(RawInputInner::new());
            let inner_ptr: *mut RawInputInner = &mut *inner;
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, inner_ptr as isize);

            let devices = [
                RAWINPUTDEVICE {
                    usUsagePage: USAGE_PAGE_GENERIC_DESKTOP,
                    usUsage: USAGE_GAMEPAD,
                    dwFlags: RIDEV_INPUTSINK | RIDEV_DEVNOTIFY,
                    hwndTarget: hwnd,
                },
                RAWINPUTDEVICE {
                    usUsagePage: USAGE_PAGE_GENERIC_DESKTOP,
                    usUsage: USAGE_JOYSTICK,
                    dwFlags: RIDEV_INPUTSINK | RIDEV_DEVNOTIFY,
                    hwndTarget: hwnd,
                },
            ];

            if RegisterRawInputDevices(&devices, size_of::<RAWINPUTDEVICE>() as u32).is_err() {
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
                let _ = DestroyWindow(hwnd);
                return None;
            }

            // Enumerar mandos ya conectados antes de arrancar.
            let mut count: u32 = 0;
            let entry_size = size_of::<RAWINPUTDEVICELIST>() as u32;
            if GetRawInputDeviceList(None, &mut count, entry_size) == 0 && count > 0 {
                let mut list = vec![RAWINPUTDEVICELIST::default(); count as usize];
                let got = GetRawInputDeviceList(Some(list.as_mut_ptr()), &mut count, entry_size);
                if got != u32::MAX {
                    for dev in list.into_iter().take(got as usize) {
                        if dev.dwType == RIM_TYPEHID {
                            inner.ensure_device(dev.hDevice);
                        }
                    }
                }
            }

            Some(Self { hwnd, inner })
        }
    }

    /// Vacía la cola de mensajes Win32 pendientes y devuelve una instantánea de
    /// los mandos HID conectados.
    pub fn poll(&mut self) -> Vec<HidDeviceSnapshot> {
        unsafe {
            let mut msg = MSG::default();
            while PeekMessageW(&mut msg, Some(self.hwnd), 0, 0, PM_REMOVE).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        }
        self.inner
            .devices
            .values()
            .map(|entry| HidDeviceSnapshot {
                handle: entry.handle,
                name: entry.name.clone(),
                family: entry.family,
                state: entry.state.clone(),
            })
            .collect()
    }
}

impl Drop for RawInputBackend {
    fn drop(&mut self) {
        unsafe {
            SetWindowLongPtrW(self.hwnd, GWLP_USERDATA, 0);
            let _ = DestroyWindow(self.hwnd);
        }
    }
}
