use tauri::{image::Image, AppHandle, Manager};

pub const TRAY_ID: &str = "mibo";

// Windows can use different themes for the shell and for app content.
#[cfg(windows)]
fn dark_shell() -> bool {
    use windows::{
        core::w,
        Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD},
    };

    let mut light = 1u32;
    let mut size = std::mem::size_of_val(&light) as u32;
    // SAFETY: the DWORD output buffer and its length live for the whole call.
    let result = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"),
            w!("SystemUsesLightTheme"),
            RRF_RT_REG_DWORD,
            None,
            Some(std::ptr::addr_of_mut!(light).cast()),
            Some(&mut size),
        )
    };
    result.is_ok() && light == 0
}

#[cfg(not(windows))]
fn dark_shell() -> bool {
    false
}

pub fn current() -> Image<'static> {
    if dark_shell() {
        tauri::include_image!("./icons/shell-dark.png")
    } else {
        tauri::include_image!("./icons/shell-light.png")
    }
}

// Tao owns the 64px HICON but only assigns ICON_SMALL. Mirror that same handle
// into ICON_BIG on the window thread so the taskbar cannot fall back to the EXE.
pub fn sync_taskbar(window: &tauri::WebviewWindow) {
    #[cfg(windows)]
    {
        use windows::Win32::{
            Foundation::{HWND, LPARAM, WPARAM},
            UI::WindowsAndMessaging::{SendMessageW, ICON_BIG, ICON_SMALL, WM_GETICON, WM_SETICON},
        };
        let review = window.clone();
        let _ = window.run_on_main_thread(move || {
            let Ok(hwnd) = review.hwnd() else { return };
            let hwnd = HWND(hwnd.0);
            // SAFETY: both messages are synchronous on the owning thread. No handle
            // ownership is transferred, and each theme change refreshes both slots.
            unsafe {
                let icon = SendMessageW(hwnd, WM_GETICON, WPARAM(ICON_SMALL as usize), LPARAM(0));
                if icon.0 != 0 {
                    SendMessageW(hwnd, WM_SETICON, WPARAM(ICON_BIG as usize), LPARAM(icon.0));
                }
            }
        });
    }
}

pub fn refresh(app: &AppHandle) {
    let icon = current();
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_icon(Some(icon.clone()));
    }
    if let Some(review) = app.get_webview_window("beacon-review") {
        let _ = review.set_icon(icon);
        sync_taskbar(&review);
    }
}
