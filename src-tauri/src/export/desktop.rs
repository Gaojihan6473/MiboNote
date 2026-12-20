use thiserror::Error;

#[derive(Debug, Error)]
pub enum DesktopError {
    #[error("Clipboard write failed: {0}")]
    Clipboard(String),
    #[error("Failed to open external target: {0}")]
    Launch(String),
}

/// 安全打开外部链接（仅放行 http/https）或已存在的本地文件/目录路径。
pub fn open_external_target(target: &str) -> Result<(), DesktopError> {
    let trimmed = target.trim();
    if trimmed.is_empty() {
        return Err(DesktopError::Launch("目标地址为空".to_string()));
    }
    let lower = trimmed.to_ascii_lowercase();
    let is_http = lower.starts_with("http://") || lower.starts_with("https://");
    let is_existing_path = std::path::Path::new(trimmed).exists();
    if !is_http && !is_existing_path {
        return Err(DesktopError::Launch(
            "仅支持打开 http(s) 链接或已存在的本地路径".to_string(),
        ));
    }
    open_external_url(trimmed)
}

#[cfg(windows)]
pub fn write_clipboard_unicode(text: &str) -> Result<(), DesktopError> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};

    const CF_UNICODETEXT_U32: u32 = 13;

    let mut utf16: Vec<u16> = text.encode_utf16().collect();
    utf16.push(0);
    let byte_len = utf16.len() * std::mem::size_of::<u16>();

    unsafe {
        if OpenClipboard(HWND::default()).is_err() {
            return Err(DesktopError::Clipboard("OpenClipboard failed".to_string()));
        }

        struct ClipboardGuard;
        impl Drop for ClipboardGuard {
            fn drop(&mut self) {
                unsafe {
                    let _ = CloseClipboard();
                }
            }
        }
        let _guard = ClipboardGuard;

        if EmptyClipboard().is_err() {
            return Err(DesktopError::Clipboard("EmptyClipboard failed".to_string()));
        }

        let hmem = GlobalAlloc(GMEM_MOVEABLE, byte_len)
            .map_err(|e| DesktopError::Clipboard(e.to_string()))?;
        let ptr = GlobalLock(hmem) as *mut u16;
        if ptr.is_null() {
            return Err(DesktopError::Clipboard(
                "GlobalLock returned null".to_string(),
            ));
        }
        std::ptr::copy_nonoverlapping(utf16.as_ptr(), ptr, utf16.len());
        let _ = GlobalUnlock(hmem);

        let handle = windows::Win32::Foundation::HANDLE(hmem.0);
        SetClipboardData(CF_UNICODETEXT_U32, handle)
            .map_err(|e| DesktopError::Clipboard(e.to_string()))?;
    }

    Ok(())
}

#[cfg(not(windows))]
pub fn write_clipboard_unicode(_text: &str) -> Result<(), DesktopError> {
    Ok(())
}

#[cfg(windows)]
fn open_external_url(url: &str) -> Result<(), DesktopError> {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let op: Vec<u16> = "open\0".encode_utf16().collect();
    let target: Vec<u16> = url.encode_utf16().chain(std::iter::once(0)).collect();

    let res = unsafe {
        ShellExecuteW(
            HWND::default(),
            PCWSTR(op.as_ptr()),
            PCWSTR(target.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };
    if (res.0 as isize) <= 32 {
        return Err(DesktopError::Launch(format!(
            "ShellExecuteW returned code {}",
            res.0 as isize
        )));
    }
    Ok(())
}

#[cfg(not(windows))]
fn open_external_url(_url: &str) -> Result<(), DesktopError> {
    Ok(())
}
