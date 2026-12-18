use std::ffi::c_void;
use std::io::{self, BufRead, Write};
use std::mem::{size_of, zeroed};
use std::thread;
use std::time::Duration;

type HWND = *mut c_void;

#[repr(C)]
struct POINT {
    x: i32,
    y: i32,
}

#[repr(C)]
#[derive(Copy, Clone)]
struct KEYBDINPUT {
    w_vk: u16,
    w_scan: u16,
    dw_flags: u32,
    time: u32,
    dw_extra_info: usize,
}

#[repr(C)]
#[derive(Copy, Clone)]
union INPUT_UNION {
    ki: KEYBDINPUT,
    _pad: [u8; 32],
}

#[repr(C)]
#[derive(Copy, Clone)]
struct INPUT {
    input_type: u32,
    u: INPUT_UNION,
}

const INPUT_KEYBOARD: u32 = 1;
const KEYEVENTF_KEYUP: u32 = 0x0002;
const KEYEVENTF_UNICODE: u32 = 0x0004;
const VK_RETURN: u16 = 0x0D;
const VK_CONTROL: u16 = 0x11;
const VK_MENU: u16 = 0x12;
const VK_D: u16 = 0x44;
const VK_C: u16 = 0x43;

#[link(name = "user32")]
extern "system" {
    fn GetForegroundWindow() -> HWND;
    fn GetWindowTextW(hwnd: HWND, lp_string: *mut u16, n_max_count: i32) -> i32;
    fn GetCursorPos(lp_point: *mut POINT) -> i32;
    fn SendInput(c_inputs: u32, p_inputs: *const INPUT, cb_size: i32) -> u32;
}

fn foreground_game() -> &'static str {
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return "other";
        }
        let mut buf = [0u16; 256];
        let len = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if len <= 0 {
            return "other";
        }
        let title = String::from_utf16_lossy(&buf[..len as usize]);
        let lower = title.trim().to_lowercase();
        if lower == "path of exile 2" || lower.starts_with("path of exile 2 ") {
            "poe2"
        } else if lower == "path of exile" || lower.starts_with("path of exile ") {
            "poe1"
        } else {
            "other"
        }
    }
}

fn make_key_input(vk: u16, key_up: bool) -> INPUT {
    let mut input: INPUT = unsafe { zeroed() };
    input.input_type = INPUT_KEYBOARD;
    input.u = INPUT_UNION {
        ki: KEYBDINPUT {
            w_vk: vk,
            w_scan: 0,
            dw_flags: if key_up { KEYEVENTF_KEYUP } else { 0 },
            time: 0,
            dw_extra_info: 0,
        },
    };
    input
}

/// Releases D (in case user is still holding it from Ctrl+D) and taps Ctrl+Alt+C cleanly
/// so Path of Exile 1 & 2 include full Prefix/Suffix tier lines in the clipboard text.
fn send_ctrl_c() {
    let inputs = [
        make_key_input(VK_D, true),
        make_key_input(VK_CONTROL, false),
        make_key_input(VK_MENU, false),
        make_key_input(VK_C, false),
        make_key_input(VK_C, true),
        make_key_input(VK_MENU, true),
        make_key_input(VK_CONTROL, true),
    ];
    unsafe {
        SendInput(
            inputs.len() as u32,
            inputs.as_ptr(),
            size_of::<INPUT>() as i32,
        );
    }
}

fn make_unicode_input(code_unit: u16, key_up: bool) -> INPUT {
    let mut input: INPUT = unsafe { zeroed() };
    input.input_type = INPUT_KEYBOARD;
    input.u = INPUT_UNION {
        ki: KEYBDINPUT {
            w_vk: 0,
            w_scan: code_unit,
            dw_flags: if key_up {
                KEYEVENTF_UNICODE | KEYEVENTF_KEYUP
            } else {
                KEYEVENTF_UNICODE
            },
            time: 0,
            dw_extra_info: 0,
        },
    };
    input
}

/// Sends a single PoE chat command (Enter -> Unicode text -> Enter) without touching clipboard.
fn send_chat_command(cmd: &str) {
    let clean = cmd.lines().next().unwrap_or("").trim();
    if clean.is_empty() {
        return;
    }

    let open_chat = [
        make_key_input(VK_RETURN, false),
        make_key_input(VK_RETURN, true),
    ];
    unsafe {
        SendInput(
            open_chat.len() as u32,
            open_chat.as_ptr(),
            size_of::<INPUT>() as i32,
        );
    }

    thread::sleep(Duration::from_millis(35));

    let mut chars: Vec<INPUT> = Vec::with_capacity(clean.len() * 2);
    for unit in clean.encode_utf16() {
        chars.push(make_unicode_input(unit, false));
        chars.push(make_unicode_input(unit, true));
    }
    if !chars.is_empty() {
        unsafe {
            SendInput(
                chars.len() as u32,
                chars.as_ptr(),
                size_of::<INPUT>() as i32,
            );
        }
    }

    thread::sleep(Duration::from_millis(25));

    let submit_chat = [
        make_key_input(VK_RETURN, false),
        make_key_input(VK_RETURN, true),
    ];
    unsafe {
        SendInput(
            submit_chat.len() as u32,
            submit_chat.as_ptr(),
            size_of::<INPUT>() as i32,
        );
    }
}

fn get_cursor() -> (i32, i32) {
    let mut pt = POINT { x: 0, y: 0 };
    unsafe {
        GetCursorPos(&mut pt);
    }
    (pt.x, pt.y)
}

fn main() {
    // Thread 1: poll foreground window every 150ms, emit FOCUS:<poe1|poe2|other> on change
    thread::spawn(|| {
        let mut last = "";
        loop {
            let current = foreground_game();
            if current != last {
                last = current;
                let mut out = io::stdout().lock();
                let _ = writeln!(out, "FOCUS:{}", current);
                let _ = out.flush();
            }
            thread::sleep(Duration::from_millis(150));
        }
    });

    // Main thread: read commands from Electron over stdin
    let stdin = io::stdin();
    for line in stdin.lock().lines() {
        let cmd = match line {
            Ok(l) => l.trim().to_string(),
            Err(_) => break,
        };
        if cmd == "COPY" {
            send_ctrl_c();
            let (x, y) = get_cursor();
            let mut out = io::stdout().lock();
            let _ = writeln!(out, "COPIED:{},{}", x, y);
            let _ = out.flush();
        } else if let Some(chat_cmd) = cmd.strip_prefix("CHAT:") {
            send_chat_command(chat_cmd);
        } else if cmd == "QUIT" {
            break;
        }
    }
}
