#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use tauri::{LogicalSize, WebviewWindow};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EnginePayload {
    interval_ms: f64,
    hold_ms: f64,
    start_delay_ms: f64,
    repeat_max: u64,
    flags: u32,
    mouse_btn: u32,
    click_count: u32,
    fixed_x: i32,
    fixed_y: i32,
    target_vk: u32,
    text_payload: String,
    legacy_api: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct EngineStatus {
    running: bool,
    count: u64,
    action_req: i32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AhkStatus {
    alive: bool,
    pid: u32,
    docked: bool,
    has_window: bool,
    win_width: i32,
    win_height: i32,
    message: String,
}

#[cfg(windows)]
mod native {
    use super::{AhkStatus, EnginePayload, EngineStatus};
    use std::mem::size_of;
    use std::path::PathBuf;
    use std::process::{Child, Command};
    use std::sync::atomic::{AtomicBool, AtomicI32, AtomicU64, Ordering};
    use std::sync::{Mutex, OnceLock};
    use std::thread;
    use std::time::Duration;

    const INPUT_MOUSE: u32 = 0;
    const INPUT_KEYBOARD: u32 = 1;
    const KEYEVENTF_EXTENDEDKEY: u32 = 0x0001;
    const KEYEVENTF_KEYUP: u32 = 0x0002;
    const KEYEVENTF_UNICODE: u32 = 0x0004;
    const MOUSEEVENTF_MOVE: u32 = 0x0001;
    const MOUSEEVENTF_VIRTUALDESK: u32 = 0x4000;
    const MOUSEEVENTF_ABSOLUTE: u32 = 0x8000;

    const FLAG_KEY_MODE: u32 = 1 << 0;
    const FLAG_TEXT_MODE: u32 = 1 << 1;
    const FLAG_PRESS_ENTER: u32 = 1 << 2;
    const FLAG_FIXED_CURSOR: u32 = 1 << 3;
    const FLAG_MOD_CTRL: u32 = 1 << 4;
    const FLAG_MOD_SHIFT: u32 = 1 << 5;
    const FLAG_MOD_ALT: u32 = 1 << 6;
    const FLAG_MOD_WIN: u32 = 1 << 7;

    const GWL_STYLE: i32 = -16;
    const GWL_EXSTYLE: i32 = -20;
    const WS_CHILD: isize = 0x4000_0000;
    const WS_VISIBLE: isize = 0x1000_0000;
    const WS_CLIPSIBLINGS: isize = 0x0400_0000;
    const WS_POPUP: isize = 0x8000_0000u32 as isize;
    const WS_CAPTION: isize = 0x00C0_0000;
    const WS_THICKFRAME: isize = 0x0004_0000;
    const WS_SYSMENU: isize = 0x0008_0000;
    const WS_MINIMIZEBOX: isize = 0x0002_0000;
    const WS_MAXIMIZEBOX: isize = 0x0001_0000;
    const WS_EX_TOPMOST: isize = 0x0000_0008;

    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_FRAMECHANGED: u32 = 0x0020;
    const SWP_SHOWWINDOW: u32 = 0x0040;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOZORDER: u32 = 0x0004;

    #[repr(C)]
    #[derive(Copy, Clone)]
    struct MouseInput {
        dx: i32,
        dy: i32,
        mouse_data: u32,
        dw_flags: u32,
        time: u32,
        dw_extra_info: usize,
    }

    #[repr(C)]
    #[derive(Copy, Clone)]
    struct KeybdInput {
        w_vk: u16,
        w_scan: u16,
        dw_flags: u32,
        time: u32,
        dw_extra_info: usize,
    }

    #[repr(C)]
    #[derive(Copy, Clone)]
    struct HardwareInput {
        u_msg: u32,
        w_param_l: u16,
        w_param_h: u16,
    }

    #[repr(C)]
    #[derive(Copy, Clone)]
    union InputUnion {
        mi: MouseInput,
        ki: KeybdInput,
        hi: HardwareInput,
    }

    #[repr(C)]
    #[derive(Copy, Clone)]
    struct Input {
        kind: u32,
        u: InputUnion,
    }

    #[link(name = "user32")]
    extern "system" {
        fn SendInput(c_inputs: u32, p_inputs: *const Input, cb_size: i32) -> u32;
        fn mouse_event(dw_flags: u32, dx: i32, dy: i32, dw_data: u32, dw_extra_info: usize);
        fn keybd_event(b_vk: u8, b_scan: u8, dw_flags: u32, dw_extra_info: usize);
        fn SetCursorPos(x: i32, y: i32) -> i32;
        fn GetAsyncKeyState(v_key: i32) -> i16;
        fn MapVirtualKeyW(u_code: u32, u_map_type: u32) -> u32;
        fn GetSystemMetrics(n_index: i32) -> i32;
        fn EnumWindows(cb: extern "system" fn(isize, isize) -> i32, lparam: isize) -> i32;
        fn GetWindowThreadProcessId(hwnd: isize, lpdw_process_id: *mut u32) -> u32;
        fn IsWindow(hwnd: isize) -> i32;
        fn IsWindowVisible(hwnd: isize) -> i32;
        fn GetWindowRect(hwnd: isize, lp_rect: *mut Rect) -> i32;
        fn GetClientRect(hwnd: isize, lp_rect: *mut Rect) -> i32;
        fn GetClassNameW(hwnd: isize, lp_class_name: *mut u16, n_max_count: i32) -> i32;
        fn SetParent(hwnd_child: isize, hwnd_new_parent: isize) -> isize;
        fn RedrawWindow(hwnd: isize, lprc_update: isize, hrgn_update: isize, flags: u32) -> i32;
        fn SetWindowPos(
            hwnd: isize,
            hwnd_insert_after: isize,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            u_flags: u32,
        ) -> i32;
        fn GetWindowLongPtrW(hwnd: isize, n_index: i32) -> isize;
        fn SetWindowLongPtrW(hwnd: isize, n_index: i32, dw_new_long: isize) -> isize;
    }

    const RDW_INVALIDATE: u32 = 0x0001;
    const RDW_ERASE: u32 = 0x0004;
    const RDW_ALLCHILDREN: u32 = 0x0080;
    const RDW_UPDATENOW: u32 = 0x0100;

    #[repr(C)]
    #[derive(Copy, Clone, Default)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn QueryPerformanceCounter(lp_performance_count: *mut i64) -> i32;
        fn QueryPerformanceFrequency(lp_frequency: *mut i64) -> i32;
    }

    #[link(name = "winmm")]
    extern "system" {
        fn timeBeginPeriod(u_period: u32) -> u32;
        fn timeEndPeriod(u_period: u32) -> u32;
    }

    static RUNNING: AtomicBool = AtomicBool::new(false);
    static COUNT: AtomicU64 = AtomicU64::new(0);
    static HOT_VK: AtomicI32 = AtomicI32::new(0x75); // F6
    static KILL_VK: AtomicI32 = AtomicI32::new(0x77); // F8
    static HOLD_MODE: AtomicBool = AtomicBool::new(false);
    static HOTKEY_BLOCKED: AtomicBool = AtomicBool::new(false);
    static ACTION_REQ: AtomicI32 = AtomicI32::new(0); // 0=none, 1=start, 2=stop
    static WORKER_GEN: AtomicU64 = AtomicU64::new(0);

    #[inline(always)]
    fn qpc_now() -> i64 {
        let mut t = 0i64;
        unsafe { QueryPerformanceCounter(&mut t) };
        t
    }

    #[inline(always)]
    fn qpc_freq() -> f64 {
        let mut f = 1i64;
        unsafe { QueryPerformanceFrequency(&mut f) };
        f as f64
    }

    #[inline(always)]
    fn is_extended(vk: u16) -> bool {
        matches!(
            vk,
            0x21..=0x28 | 0x2D | 0x2E | 0x5B | 0x5C | 0x5D | 0x6F | 0xA3 | 0xA5
        )
    }

    #[inline(always)]
    fn mouse_flags_for(btn: u32) -> (u32, u32, u32) {
        match btn {
            1 => (0x0008, 0x0010, 0),
            2 => (0x0020, 0x0040, 0),
            3 => (0x0080, 0x0100, 1),
            4 => (0x0080, 0x0100, 2),
            _ => (0x0002, 0x0004, 0),
        }
    }

    #[inline(always)]
    fn key_input(vk: u16, up: bool) -> Input {
        let scan = unsafe { MapVirtualKeyW(vk as u32, 0) as u16 };
        let mut flags = if up { KEYEVENTF_KEYUP } else { 0 };
        if is_extended(vk) {
            flags |= KEYEVENTF_EXTENDEDKEY;
        }
        Input {
            kind: INPUT_KEYBOARD,
            u: InputUnion {
                ki: KeybdInput {
                    w_vk: vk,
                    w_scan: scan,
                    dw_flags: flags,
                    time: 0,
                    dw_extra_info: 0,
                },
            },
        }
    }

    #[inline(always)]
    fn send_legacy_key(vk: u16, up: bool) {
        let scan = unsafe { MapVirtualKeyW(vk as u32, 0) as u8 };
        let mut flags = if up { KEYEVENTF_KEYUP } else { 0 };
        if is_extended(vk) {
            flags |= KEYEVENTF_EXTENDEDKEY;
        }
        unsafe { keybd_event(vk as u8, scan, flags, 0) };
    }

    #[inline(always)]
    fn mouse_input(dx: i32, dy: i32, data: u32, flags: u32) -> Input {
        Input {
            kind: INPUT_MOUSE,
            u: InputUnion {
                mi: MouseInput {
                    dx,
                    dy,
                    mouse_data: data,
                    dw_flags: flags,
                    time: 0,
                    dw_extra_info: 0,
                },
            },
        }
    }

    #[inline(always)]
    fn norm_xy(x: i32, y: i32) -> (i32, i32) {
        unsafe {
            let l = GetSystemMetrics(76);
            let t = GetSystemMetrics(77);
            let w = (GetSystemMetrics(78) - 1).max(1) as i64;
            let h = (GetSystemMetrics(79) - 1).max(1) as i64;
            (
                (((x - l) as i64 * 65535) / w) as i32,
                (((y - t) as i64 * 65535) / h) as i32,
            )
        }
    }

    #[inline(always)]
    fn send_unicode_utf16(units: &[u16], running: &AtomicBool) {
        let sz = size_of::<Input>() as i32;
        for &unit in units {
            if !running.load(Ordering::Relaxed) {
                return;
            }
            let pair = [
                Input {
                    kind: INPUT_KEYBOARD,
                    u: InputUnion {
                        ki: KeybdInput {
                            w_vk: 0,
                            w_scan: unit,
                            dw_flags: KEYEVENTF_UNICODE,
                            time: 0,
                            dw_extra_info: 0,
                        },
                    },
                },
                Input {
                    kind: INPUT_KEYBOARD,
                    u: InputUnion {
                        ki: KeybdInput {
                            w_vk: 0,
                            w_scan: unit,
                            dw_flags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP,
                            time: 0,
                            dw_extra_info: 0,
                        },
                    },
                },
            ];
            unsafe { SendInput(2, pair.as_ptr(), sz) };
        }
    }

    #[inline(always)]
    fn wait_until(target_ticks: i64, freq: f64) {
        loop {
            if !RUNNING.load(Ordering::Relaxed) {
                return;
            }
            let rem = target_ticks - qpc_now();
            if rem <= 0 {
                return;
            }
            let rem_ms = (rem as f64) * 1000.0 / freq;
            if rem_ms > 2.2 {
                thread::sleep(Duration::from_millis((rem_ms - 1.5).min(15.0) as u64));
            } else {
                std::hint::spin_loop();
            }
        }
    }

    pub fn spawn_hotkey_watcher() {
        thread::spawn(|| {
            let mut prev_hot = false;
            let mut prev_kill = false;
            loop {
                let blocked = HOTKEY_BLOCKED.load(Ordering::Relaxed);
                let kill = KILL_VK.load(Ordering::Relaxed);
                let hot = HOT_VK.load(Ordering::Relaxed);
                let hold = HOLD_MODE.load(Ordering::Relaxed);

                let kill_down = kill > 0 && unsafe { GetAsyncKeyState(kill) } < 0;
                if kill_down && !prev_kill {
                    RUNNING.store(false, Ordering::SeqCst);
                    ACTION_REQ.store(2, Ordering::SeqCst);
                }
                prev_kill = kill_down;

                if !blocked && hot > 0 && hot != kill {
                    let hot_down = unsafe { GetAsyncKeyState(hot) } < 0;
                    if hold {
                        if hot_down && !prev_hot {
                            ACTION_REQ.store(1, Ordering::SeqCst);
                        } else if !hot_down && prev_hot {
                            RUNNING.store(false, Ordering::SeqCst);
                            ACTION_REQ.store(2, Ordering::SeqCst);
                        }
                    } else if hot_down && !prev_hot {
                        if RUNNING.load(Ordering::Relaxed) {
                            RUNNING.store(false, Ordering::SeqCst);
                            ACTION_REQ.store(2, Ordering::SeqCst);
                        } else {
                            ACTION_REQ.store(1, Ordering::SeqCst);
                        }
                    }
                    prev_hot = hot_down;
                } else {
                    prev_hot = false;
                }

                thread::sleep(Duration::from_millis(6));
            }
        });
    }

    pub fn sync_hotkeys(hot_vk: i32, kill_vk: i32, hold_mode: bool, blocked: bool) {
        HOT_VK.store(hot_vk, Ordering::Relaxed);
        KILL_VK.store(kill_vk, Ordering::Relaxed);
        HOLD_MODE.store(hold_mode, Ordering::Relaxed);
        HOTKEY_BLOCKED.store(blocked, Ordering::Relaxed);
    }

    pub fn start_engine(cfg: EnginePayload) -> bool {
        let gen = WORKER_GEN.fetch_add(1, Ordering::SeqCst) + 1;
        RUNNING.store(false, Ordering::SeqCst);
        COUNT.store(0, Ordering::SeqCst);
        ACTION_REQ.store(0, Ordering::SeqCst);
        thread::sleep(Duration::from_millis(4));

        if WORKER_GEN.load(Ordering::SeqCst) != gen {
            return false;
        }
        RUNNING.store(true, Ordering::SeqCst);

        thread::spawn(move || {
            unsafe { timeBeginPeriod(1) };
            let freq = qpc_freq();
            let sz = size_of::<Input>() as i32;

            if cfg.start_delay_ms > 0.0 {
                let target = qpc_now() + ((cfg.start_delay_ms / 1000.0) * freq) as i64;
                wait_until(target, freq);
            }

            let is_key = (cfg.flags & FLAG_KEY_MODE) != 0;
            let is_text = (cfg.flags & FLAG_TEXT_MODE) != 0;
            let press_enter = (cfg.flags & FLAG_PRESS_ENTER) != 0;
            let fixed_cursor = (cfg.flags & FLAG_FIXED_CURSOR) != 0;
            let mod_ctrl = (cfg.flags & FLAG_MOD_CTRL) != 0;
            let mod_shift = (cfg.flags & FLAG_MOD_SHIFT) != 0;
            let mod_alt = (cfg.flags & FLAG_MOD_ALT) != 0;
            let mod_win = (cfg.flags & FLAG_MOD_WIN) != 0;

            let mut mods = Vec::with_capacity(4);
            if mod_ctrl {
                mods.push(0xA2u16);
            }
            if mod_shift {
                mods.push(0xA0u16);
            }
            if mod_alt {
                mods.push(0xA4u16);
            }
            if mod_win {
                mods.push(0x5Bu16);
            }

            let text_utf16: Vec<u16> = cfg.text_payload.encode_utf16().collect();
            let (down_flag, up_flag, mouse_data) = mouse_flags_for(cfg.mouse_btn);
            let clicks = cfg.click_count.clamp(1, 3);
            let hold_ticks = if cfg.hold_ms > 0.0 {
                ((cfg.hold_ms / 1000.0) * freq) as i64
            } else {
                0
            };
            let interval_ticks = ((cfg.interval_ms.max(0.0) / 1000.0) * freq) as i64;

            let mut next_tick = qpc_now();
            while RUNNING.load(Ordering::Relaxed) && WORKER_GEN.load(Ordering::SeqCst) == gen {
                if is_key {
                    if is_text {
                        send_unicode_utf16(&text_utf16, &RUNNING);
                        if press_enter && RUNNING.load(Ordering::Relaxed) {
                            if cfg.legacy_api {
                                send_legacy_key(0x0D, false);
                                send_legacy_key(0x0D, true);
                            } else {
                                let pair = [key_input(0x0D, false), key_input(0x0D, true)];
                                unsafe { SendInput(2, pair.as_ptr(), sz) };
                            }
                        }
                    } else if cfg.target_vk > 0 {
                        let vk = cfg.target_vk as u16;
                        if cfg.legacy_api {
                            for &m in &mods {
                                send_legacy_key(m, false);
                            }
                            send_legacy_key(vk, false);
                            if hold_ticks > 0 {
                                wait_until(qpc_now() + hold_ticks, freq);
                            }
                            send_legacy_key(vk, true);
                            for &m in mods.iter().rev() {
                                send_legacy_key(m, true);
                            }
                        } else {
                            let mut downs = Vec::with_capacity(mods.len() + 1);
                            for &m in &mods {
                                downs.push(key_input(m, false));
                            }
                            downs.push(key_input(vk, false));
                            unsafe { SendInput(downs.len() as u32, downs.as_ptr(), sz) };
                            if hold_ticks > 0 {
                                wait_until(qpc_now() + hold_ticks, freq);
                            }
                            let mut ups = Vec::with_capacity(mods.len() + 1);
                            ups.push(key_input(vk, true));
                            for &m in mods.iter().rev() {
                                ups.push(key_input(m, true));
                            }
                            unsafe { SendInput(ups.len() as u32, ups.as_ptr(), sz) };
                        }
                    }
                    COUNT.fetch_add(1, Ordering::Relaxed);
                } else {
                    if fixed_cursor {
                        if cfg.legacy_api {
                            unsafe { SetCursorPos(cfg.fixed_x, cfg.fixed_y) };
                        } else {
                            let (nx, ny) = norm_xy(cfg.fixed_x, cfg.fixed_y);
                            let mv = mouse_input(
                                nx,
                                ny,
                                0,
                                MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK,
                            );
                            unsafe { SendInput(1, &mv, sz) };
                        }
                    }
                    for _ in 0..clicks {
                        if !RUNNING.load(Ordering::Relaxed) {
                            break;
                        }
                        if cfg.legacy_api {
                            unsafe { mouse_event(down_flag, 0, 0, mouse_data, 0) };
                            if hold_ticks > 0 {
                                wait_until(qpc_now() + hold_ticks, freq);
                            }
                            unsafe { mouse_event(up_flag, 0, 0, mouse_data, 0) };
                        } else {
                            let down = mouse_input(0, 0, mouse_data, down_flag);
                            unsafe { SendInput(1, &down, sz) };
                            if hold_ticks > 0 {
                                wait_until(qpc_now() + hold_ticks, freq);
                            }
                            let up = mouse_input(0, 0, mouse_data, up_flag);
                            unsafe { SendInput(1, &up, sz) };
                        }
                        COUNT.fetch_add(1, Ordering::Relaxed);
                    }
                }

                if cfg.repeat_max > 0 && COUNT.load(Ordering::Relaxed) >= cfg.repeat_max {
                    break;
                }

                if interval_ticks > 0 {
                    next_tick += interval_ticks;
                    let now = qpc_now();
                    if next_tick < now {
                        next_tick = now;
                    }
                    wait_until(next_tick, freq);
                } else {
                    thread::yield_now();
                }
            }

            if WORKER_GEN.load(Ordering::SeqCst) == gen {
                RUNNING.store(false, Ordering::SeqCst);
            }
            unsafe { timeEndPeriod(1) };
        });

        true
    }

    pub fn stop_engine() {
        RUNNING.store(false, Ordering::SeqCst);
        ACTION_REQ.store(0, Ordering::SeqCst);
    }

    pub fn poll_engine() -> EngineStatus {
        let req = ACTION_REQ.swap(0, Ordering::SeqCst);
        EngineStatus {
            running: RUNNING.load(Ordering::Relaxed),
            count: COUNT.load(Ordering::Relaxed),
            action_req: req,
        }
    }

    struct AhkState {
        child: Option<Child>,
        pid: u32,
        hwnd: isize,
        orig_style: isize,
        orig_exstyle: isize,
        orig_client_w: i32,
        orig_client_h: i32,
        docked: bool,
        rect: (i32, i32, i32, i32),
        message: String,
    }

    impl Default for AhkState {
        fn default() -> Self {
            Self {
                child: None,
                pid: 0,
                hwnd: 0,
                orig_style: 0,
                orig_exstyle: 0,
                orig_client_w: 0,
                orig_client_h: 0,
                docked: true,
                rect: (24, 100, 640, 320),
                message: String::new(),
            }
        }
    }

    fn ahk_state() -> &'static Mutex<AhkState> {
        static STATE: OnceLock<Mutex<AhkState>> = OnceLock::new();
        STATE.get_or_init(|| Mutex::new(AhkState::default()))
    }

    struct EnumSearch {
        target_pid: u32,
        found_hwnd: isize,
    }

    extern "system" fn enum_cb(hwnd: isize, lparam: isize) -> i32 {
        unsafe {
            let ctx = &mut *(lparam as *mut EnumSearch);
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid != ctx.target_pid || IsWindowVisible(hwnd) == 0 {
                return 1;
            }
            let mut rect = Rect::default();
            if GetWindowRect(hwnd, &mut rect) == 0 {
                return 1;
            }
            let w = rect.right - rect.left;
            let h = rect.bottom - rect.top;
            if w < 40 || h < 40 {
                return 1;
            }
            let mut cls_buf = [0u16; 64];
            let len = GetClassNameW(hwnd, cls_buf.as_mut_ptr(), cls_buf.len() as i32);
            if len > 0 {
                let cls = String::from_utf16_lossy(&cls_buf[..len as usize]);
                if matches!(
                    cls.as_str(),
                    "tooltips_class32" | "SysShadow" | "MSCTFIME UI" | "IME"
                ) {
                    return 1;
                }
            }
            ctx.found_hwnd = hwnd;
            return 0;
        }
    }

    fn find_window_for_pid(pid: u32) -> isize {
        if pid == 0 {
            return 0;
        }
        let mut ctx = EnumSearch {
            target_pid: pid,
            found_hwnd: 0,
        };
        unsafe {
            EnumWindows(enum_cb, (&mut ctx as *mut EnumSearch) as isize);
        }
        ctx.found_hwnd
    }

    fn measure_client_size(hwnd: isize) -> (i32, i32) {
        unsafe {
            let mut r = Rect::default();
            if GetClientRect(hwnd, &mut r) != 0 {
                let w = (r.right - r.left).max(0);
                let h = (r.bottom - r.top).max(0);
                if w >= 80 && h >= 60 {
                    return (w, h);
                }
            }
            if GetWindowRect(hwnd, &mut r) != 0 {
                let w = (r.right - r.left).max(0);
                let h = (r.bottom - r.top).max(0);
                if w >= 80 && h >= 60 {
                    return (w, h);
                }
            }
        }
        (0, 0)
    }

    fn dock_hwnd(hwnd: isize, parent_hwnd: isize, rect: (i32, i32, i32, i32)) -> (isize, isize) {
        unsafe {
            let orig_style = GetWindowLongPtrW(hwnd, GWL_STYLE);
            let orig_exstyle = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let child_style = (orig_style
                & !(WS_POPUP
                    | WS_CAPTION
                    | WS_THICKFRAME
                    | WS_SYSMENU
                    | WS_MINIMIZEBOX
                    | WS_MAXIMIZEBOX))
                | WS_CHILD
                | WS_VISIBLE
                | WS_CLIPSIBLINGS;
            let child_exstyle = orig_exstyle & !WS_EX_TOPMOST;
            SetWindowLongPtrW(hwnd, GWL_STYLE, child_style);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, child_exstyle);
            SetParent(hwnd, parent_hwnd);
            // Pass HWND_TOP (0) without SWP_NOZORDER so the reparented GUI renders above WebView2.
            SetWindowPos(
                hwnd,
                0,
                rect.0,
                rect.1,
                rect.2,
                rect.3,
                SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW,
            );
            RedrawWindow(
                hwnd,
                0,
                0,
                RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN | RDW_UPDATENOW,
            );
            (orig_style, orig_exstyle)
        }
    }

    fn undock_hwnd(hwnd: isize, orig_style: isize, orig_exstyle: isize) {
        unsafe {
            SetParent(hwnd, 0);
            if orig_style != 0 {
                SetWindowLongPtrW(hwnd, GWL_STYLE, orig_style);
            }
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, orig_exstyle);
            SetWindowPos(
                hwnd,
                0,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW,
            );
        }
    }

    fn resolve_ahk_exe(custom: &str) -> Option<PathBuf> {
        let trimmed = custom.trim().trim_matches('"');
        if !trimmed.is_empty() {
            let p = PathBuf::from(trimmed);
            if p.exists() {
                return Some(p);
            }
        }
        let mut candidates = vec![
            r"C:\Program Files\AutoHotkey\v2\AutoHotkey64.exe".to_string(),
            r"C:\Program Files\AutoHotkey\v2\AutoHotkey.exe".to_string(),
            r"C:\Program Files\AutoHotkey\AutoHotkeyU64.exe".to_string(),
            r"C:\Program Files\AutoHotkey\AutoHotkey.exe".to_string(),
            r"C:\Program Files (x86)\AutoHotkey\AutoHotkeyU32.exe".to_string(),
            r"C:\Program Files (x86)\AutoHotkey\AutoHotkey.exe".to_string(),
        ];
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            candidates.push(format!(r"{local}\Programs\AutoHotkey\v2\AutoHotkey64.exe"));
            candidates.push(format!(r"{local}\Programs\AutoHotkey\v2\AutoHotkey.exe"));
            candidates.push(format!(r"{local}\Programs\AutoHotkey\AutoHotkey.exe"));
        }
        for c in candidates {
            let p = PathBuf::from(c);
            if p.exists() {
                return Some(p);
            }
        }
        None
    }

    fn stop_locked(st: &mut AhkState) {
        if st.hwnd != 0 && unsafe { IsWindow(st.hwnd) } != 0 {
            undock_hwnd(st.hwnd, st.orig_style, st.orig_exstyle);
        }
        if let Some(mut child) = st.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
        st.pid = 0;
        st.hwnd = 0;
        st.orig_style = 0;
        st.orig_exstyle = 0;
        st.orig_client_w = 0;
        st.orig_client_h = 0;
        st.message.clear();
    }

    pub fn launch_ahk(
        parent_hwnd: isize,
        script: String,
        exe_path: String,
        script_path_opt: Option<String>,
        x: i32,
        y: i32,
        width: i32,
        height: i32,
    ) -> AhkStatus {
        let mut st = ahk_state().lock().unwrap();
        stop_locked(&mut st);

        let exe = match resolve_ahk_exe(&exe_path) {
            Some(p) => p,
            None => {
                return AhkStatus {
                    alive: false,
                    pid: 0,
                    docked: true,
                    has_window: false,
                    win_width: 0,
                    win_height: 0,
                    message: "AutoHotkey executable not found. Install AutoHotkey v2/v1 or set its path.".into(),
                };
            }
        };

        let explicit_path = script_path_opt
            .unwrap_or_default()
            .trim()
            .trim_matches('"')
            .to_string();

        let (target_script, work_dir) = if !explicit_path.is_empty() {
            let p = PathBuf::from(&explicit_path);
            if !p.exists() {
                return AhkStatus {
                    alive: false,
                    pid: 0,
                    docked: true,
                    has_window: false,
                    win_width: 0,
                    win_height: 0,
                    message: format!("Script file not found: {}", explicit_path),
                };
            }
            let dir = p.parent().map(|d| d.to_path_buf());
            (p, dir)
        } else {
            let temp_path = std::env::temp_dir().join("expietask_run.ahk");
            if let Err(err) = std::fs::write(&temp_path, script) {
                return AhkStatus {
                    alive: false,
                    pid: 0,
                    docked: true,
                    has_window: false,
                    win_width: 0,
                    win_height: 0,
                    message: format!("Failed to write temp script: {err}"),
                };
            }
            (temp_path, None)
        };

        let mut cmd = Command::new(&exe);
        cmd.arg(&target_script);
        if let Some(dir) = work_dir {
            cmd.current_dir(dir);
        }

        let child = match cmd.spawn() {
            Ok(c) => c,
            Err(err) => {
                return AhkStatus {
                    alive: false,
                    pid: 0,
                    docked: true,
                    has_window: false,
                    win_width: 0,
                    win_height: 0,
                    message: format!("Failed to start AutoHotkey: {err}"),
                };
            }
        };

        st.pid = child.id();
        st.child = Some(child);
        st.docked = true;
        st.rect = (x, y, width.max(120), height.max(90));
        st.message = "Running script…".into();

        // Give GUI scripts time to create and show their main window
        for _ in 0..16 {
            thread::sleep(Duration::from_millis(60));
            let found = find_window_for_pid(st.pid);
            if found != 0 {
                st.hwnd = found;
                // Measure real native client dimensions BEFORE stripping window borders
                let (cw, ch) = measure_client_size(found);
                st.orig_client_w = cw;
                st.orig_client_h = ch;
                let dock_rect = if cw >= 80 && ch >= 60 {
                    (st.rect.0, st.rect.1, cw, ch)
                } else {
                    st.rect
                };
                st.rect = dock_rect;
                let (os, oe) = dock_hwnd(found, parent_hwnd, dock_rect);
                st.orig_style = os;
                st.orig_exstyle = oe;
                st.message = "Docked live inside monitor".into();
                break;
            }
        }

        AhkStatus {
            alive: true,
            pid: st.pid,
            docked: st.docked,
            has_window: st.hwnd != 0,
            win_width: st.orig_client_w,
            win_height: st.orig_client_h,
            message: st.message.clone(),
        }
    }

    pub fn move_ahk_dock(x: i32, y: i32, width: i32, height: i32) {
        let mut st = ahk_state().lock().unwrap();
        st.rect = (x, y, width.max(120), height.max(90));
        if st.docked && st.hwnd != 0 && unsafe { IsWindow(st.hwnd) } != 0 {
            unsafe {
                // Keep reparented window above WebView2 on every resize/move.
                SetWindowPos(
                    st.hwnd,
                    0,
                    st.rect.0,
                    st.rect.1,
                    st.rect.2,
                    st.rect.3,
                    SWP_NOACTIVATE | SWP_SHOWWINDOW,
                );
                RedrawWindow(
                    st.hwnd,
                    0,
                    0,
                    RDW_INVALIDATE | RDW_ALLCHILDREN | RDW_UPDATENOW,
                );
            }
        }
    }

    pub fn set_ahk_docked(parent_hwnd: isize, docked: bool, x: i32, y: i32, width: i32, height: i32) {
        let mut st = ahk_state().lock().unwrap();
        st.docked = docked;
        st.rect = (x, y, width.max(120), height.max(90));
        if st.hwnd == 0 || unsafe { IsWindow(st.hwnd) } == 0 {
            return;
        }
        if docked {
            if st.orig_client_w == 0 || st.orig_client_h == 0 {
                let (cw, ch) = measure_client_size(st.hwnd);
                st.orig_client_w = cw;
                st.orig_client_h = ch;
            }
            let (os, oe) = dock_hwnd(st.hwnd, parent_hwnd, st.rect);
            if st.orig_style == 0 {
                st.orig_style = os;
                st.orig_exstyle = oe;
            }
            st.message = "Docked live inside monitor".into();
        } else {
            undock_hwnd(st.hwnd, st.orig_style, st.orig_exstyle);
            st.message = "Popped out".into();
        }
    }

    pub fn poll_ahk(parent_hwnd: isize) -> AhkStatus {
        let mut st = ahk_state().lock().unwrap();
        if let Some(child) = st.child.as_mut() {
            match child.try_wait() {
                Ok(Some(_)) => {
                    stop_locked(&mut st);
                    return AhkStatus {
                        alive: false,
                        pid: 0,
                        docked: true,
                        has_window: false,
                        win_width: 0,
                        win_height: 0,
                        message: "Script exited".into(),
                    };
                }
                Ok(None) => {}
                Err(_) => {
                    stop_locked(&mut st);
                    return AhkStatus {
                        alive: false,
                        pid: 0,
                        docked: true,
                        has_window: false,
                        win_width: 0,
                        win_height: 0,
                        message: "Stopped".into(),
                    };
                }
            }
        } else {
            return AhkStatus {
                alive: false,
                pid: 0,
                docked: st.docked,
                has_window: false,
                win_width: 0,
                win_height: 0,
                message: String::new(),
            };
        }

        if st.hwnd == 0 || unsafe { IsWindow(st.hwnd) } == 0 {
            let found = find_window_for_pid(st.pid);
            if found != 0 {
                st.hwnd = found;
                let (cw, ch) = measure_client_size(found);
                st.orig_client_w = cw;
                st.orig_client_h = ch;
                if st.docked {
                    let dock_rect = if cw >= 80 && ch >= 60 {
                        (st.rect.0, st.rect.1, cw, ch)
                    } else {
                        st.rect
                    };
                    st.rect = dock_rect;
                    let (os, oe) = dock_hwnd(found, parent_hwnd, dock_rect);
                    st.orig_style = os;
                    st.orig_exstyle = oe;
                    st.message = "Docked live inside monitor".into();
                }
            }
        }

        AhkStatus {
            alive: true,
            pid: st.pid,
            docked: st.docked,
            has_window: st.hwnd != 0,
            win_width: st.orig_client_w,
            win_height: st.orig_client_h,
            message: st.message.clone(),
        }
    }

    pub fn stop_ahk() {
        let mut st = ahk_state().lock().unwrap();
        stop_locked(&mut st);
    }
}

#[cfg(not(windows))]
mod native {
    use super::{AhkStatus, EnginePayload, EngineStatus};

    pub fn spawn_hotkey_watcher() {}
    pub fn sync_hotkeys(_hot_vk: i32, _kill_vk: i32, _hold_mode: bool, _blocked: bool) {}
    pub fn start_engine(_cfg: EnginePayload) -> bool {
        false
    }
    pub fn stop_engine() {}
    pub fn poll_engine() -> EngineStatus {
        EngineStatus {
            running: false,
            count: 0,
            action_req: 0,
        }
    }
    pub fn launch_ahk(
        _parent_hwnd: isize,
        _script: String,
        _exe_path: String,
        _script_path_opt: Option<String>,
        _x: i32,
        _y: i32,
        _width: i32,
        _height: i32,
    ) -> AhkStatus {
        AhkStatus {
            alive: false,
            pid: 0,
            docked: true,
            has_window: false,
            win_width: 0,
            win_height: 0,
            message: "AutoHotkey docking is available on Windows only.".into(),
        }
    }
    pub fn move_ahk_dock(_x: i32, _y: i32, _width: i32, _height: i32) {}
    pub fn set_ahk_docked(
        _parent_hwnd: isize,
        _docked: bool,
        _x: i32,
        _y: i32,
        _width: i32,
        _height: i32,
    ) {
    }
    pub fn poll_ahk(_parent_hwnd: isize) -> AhkStatus {
        AhkStatus {
            alive: false,
            pid: 0,
            docked: true,
            has_window: false,
            win_width: 0,
            win_height: 0,
            message: String::new(),
        }
    }
    pub fn stop_ahk() {}
}

fn get_hwnd(window: &WebviewWindow) -> isize {
    #[cfg(windows)]
    {
        if let Ok(hwnd) = window.hwnd() {
            return hwnd.0 as isize;
        }
    }
    let _ = window;
    0
}

#[tauri::command]
fn set_always_on_top(window: WebviewWindow, pinned: bool) {
    let _ = window.set_always_on_top(pinned);
}

#[tauri::command]
fn resize_window(window: WebviewWindow, width: f64, height: f64) {
    let _ = window.set_size(LogicalSize::new(width.max(360.0), height.max(460.0)));
}

#[tauri::command]
fn sync_hotkeys(hot_vk: i32, kill_vk: i32, hold_mode: bool, blocked: bool) {
    native::sync_hotkeys(hot_vk, kill_vk, hold_mode, blocked);
}

#[tauri::command]
fn start_engine(payload: EnginePayload) -> bool {
    native::start_engine(payload)
}

#[tauri::command]
fn stop_engine() {
    native::stop_engine();
}

#[tauri::command]
fn poll_engine() -> EngineStatus {
    native::poll_engine()
}

#[tauri::command]
fn launch_ahk(
    window: WebviewWindow,
    script: String,
    exe_path: String,
    script_path: Option<String>,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
) -> AhkStatus {
    native::launch_ahk(
        get_hwnd(&window),
        script,
        exe_path,
        script_path,
        x,
        y,
        width,
        height,
    )
}

#[tauri::command]
fn move_ahk_dock(x: i32, y: i32, width: i32, height: i32) {
    native::move_ahk_dock(x, y, width, height);
}

#[tauri::command]
fn set_ahk_docked(window: WebviewWindow, docked: bool, x: i32, y: i32, width: i32, height: i32) {
    native::set_ahk_docked(get_hwnd(&window), docked, x, y, width, height);
}

#[tauri::command]
fn poll_ahk(window: WebviewWindow) -> AhkStatus {
    native::poll_ahk(get_hwnd(&window))
}

#[tauri::command]
fn stop_ahk() {
    native::stop_ahk();
}

fn main() {
    tauri::Builder::default()
        .setup(|_app| {
            native::spawn_hotkey_watcher();
            Ok(())
        })
        .on_window_event(|_window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                native::stop_engine();
                native::stop_ahk();
            }
        })
        .invoke_handler(tauri::generate_handler![
            set_always_on_top,
            resize_window,
            sync_hotkeys,
            start_engine,
            stop_engine,
            poll_engine,
            launch_ahk,
            move_ahk_dock,
            set_ahk_docked,
            poll_ahk,
            stop_ahk
        ])
        .run(tauri::generate_context!())
        .expect("error while running ExpieTask");
}
