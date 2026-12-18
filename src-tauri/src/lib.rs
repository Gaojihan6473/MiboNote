mod commands;
mod engine;
mod export;
pub mod external_read;
mod llm;
mod models;
mod os;
mod shell_icon;
mod storage;
mod voice;

use crate::commands::{AppState, WindowDragState};
use crate::engine::{queue, reveal_gate};
use crate::models::{CaptureOpenedPayload, CaptureSessionContext, ContextSource, ReviewTab};
use crate::os::context::screenshot::{self, CaptureScreenshotState, RawWindowFrame};
use crate::os::edge_probe::{self, EdgeProbeEvent, CAPTURE_OPEN};
use crate::os::focus;
use crate::os::hotkey::{self, CAPTURE_PAUSED};
use crate::os::window_chrome;
use crate::storage::attachments;
use crate::storage::sqlite::Database;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Instant;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindowBuilder,
};
use tokio::sync::Notify;

static SPLASH_HANDOFF_REQUESTED: AtomicBool = AtomicBool::new(false);
static SPLASH_HANDOFF_DONE: AtomicBool = AtomicBool::new(false);
static EDGE_DOCK_PREPARED: Notify = Notify::const_new();
static CAPTURE_IN_FLIGHT: AtomicBool = AtomicBool::new(false);

struct CaptureRequest;

impl Drop for CaptureRequest {
    fn drop(&mut self) {
        CAPTURE_IN_FLIGHT.store(false, Ordering::Release);
    }
}

pub(crate) const EDGE_WIN_LOGICAL_W: f64 = 292.0;
pub(crate) const EDGE_WIN_LOGICAL_H: f64 = 136.0;
pub(crate) const CAPTURE_WIN_LOGICAL_W: f64 = 524.0;
pub(crate) const CAPTURE_PAD_TOP: f64 = 24.0;
pub(crate) const CAPTURE_PAD_BOTTOM: f64 = 32.0;
pub(crate) const CAPTURE_DEFAULT_CARD_H: f64 = 106.0;
// Full scroll area plus the 8px gap above the preview.
const CAPTURE_SELECTION_PREVIEW_SPACE: f64 = 104.0;
const CAPTURE_IMAGE_PREVIEW_SPACE: f64 = 82.0;

pub(crate) fn position_edge_window(app: &AppHandle) {
    let Some(win) = app.get_webview_window("beacon-edge") else {
        return;
    };
    window_chrome::strip_transparent_window_frame(&win);

    let ratio = edge_probe::get_edge_anchor_y_ratio();
    if let Some(work) = window_chrome::primary_work_area_px() {
        let scale = win.scale_factor().unwrap_or(1.0);
        edge_probe::set_edge_scale_factor(scale);
        let win_w = (EDGE_WIN_LOGICAL_W * scale).round() as i32;
        let win_h = (EDGE_WIN_LOGICAL_H * scale).round() as i32;
        let anchor_y = work.top + (work.height() as f64 * ratio).round() as i32;
        let x = work.right - win_w;
        let y = (anchor_y - win_h / 2).clamp(work.top, (work.bottom - win_h).max(work.top));
        if window_chrome::set_window_pos_px(&win, x, y, Some((win_w, win_h))) {
            return;
        }
    }

    if let Ok(Some(monitor)) = win.primary_monitor() {
        let scale = monitor.scale_factor();
        edge_probe::set_edge_scale_factor(scale);
        let size = monitor.size();
        let pos = monitor.position();
        let logical_w = size.width as f64 / scale;
        let logical_h = size.height as f64 / scale;
        let origin_x = pos.x as f64 / scale;
        let origin_y = pos.y as f64 / scale;

        let x = origin_x + logical_w - EDGE_WIN_LOGICAL_W;
        let y = origin_y + logical_h * ratio - EDGE_WIN_LOGICAL_H / 2.0;
        let _ = win.set_position(LogicalPosition::new(x, y));
    }
}

pub(crate) fn position_capture_window(app: &AppHandle, card_height: f64) {
    let Some(win) = app.get_webview_window("beacon-capture") else {
        return;
    };
    window_chrome::strip_transparent_window_frame(&win);

    let clamped_card_h = card_height.clamp(84.0, 460.0);
    let win_logical_h = clamped_card_h + CAPTURE_PAD_TOP + CAPTURE_PAD_BOTTOM;
    let ratio = edge_probe::get_edge_anchor_y_ratio();

    if let Some(work) = window_chrome::primary_work_area_px() {
        let scale = win.scale_factor().unwrap_or(1.0);
        let win_w = (CAPTURE_WIN_LOGICAL_W * scale).round() as i32;
        let win_h = (win_logical_h * scale).round() as i32;
        let anchor_y = work.top + (work.height() as f64 * ratio).round() as i32;
        // 卡片在透明窗内顶部锚定，打开时以默认卡片中心对齐右缘停靠小块
        let card_center_offset =
            ((CAPTURE_PAD_TOP + CAPTURE_DEFAULT_CARD_H / 2.0) * scale).round() as i32;
        let x = work.right - win_w;
        let y =
            (anchor_y - card_center_offset).clamp(work.top, (work.bottom - win_h).max(work.top));
        if window_chrome::set_window_pos_px(&win, x, y, Some((win_w, win_h))) {
            return;
        }
    }

    if let Ok(Some(monitor)) = win.primary_monitor() {
        let scale = monitor.scale_factor();
        let size = monitor.size();
        let pos = monitor.position();
        let logical_w = size.width as f64 / scale;
        let logical_h = size.height as f64 / scale;
        let origin_x = pos.x as f64 / scale;
        let origin_y = pos.y as f64 / scale;

        let x = origin_x + logical_w - CAPTURE_WIN_LOGICAL_W;
        let y = origin_y + logical_h * ratio - (CAPTURE_PAD_TOP + CAPTURE_DEFAULT_CARD_H / 2.0);
        let _ = win.set_size(LogicalSize::new(CAPTURE_WIN_LOGICAL_W, win_logical_h));
        let _ = win.set_position(LogicalPosition::new(x, y));
    }
}

fn is_app_window_foreground(app: &AppHandle, label: &str) -> bool {
    #[cfg(windows)]
    {
        app.get_webview_window(label)
            .and_then(|win| win.hwnd().ok())
            .map(|hwnd| focus::is_window_foreground(hwnd.0 as isize))
            .unwrap_or(false)
    }
    #[cfg(not(windows))]
    {
        let _ = (app, label);
        false
    }
}

pub(crate) fn trigger_capture(app: &AppHandle, state: &AppState) {
    let start = Instant::now();

    let settings = match state.db.get_settings() {
        Ok(s) => s,
        Err(_) => return,
    };
    if settings.capture_paused {
        return;
    }

    // 边缘兜底：若捕获窗已展开且正处于前台，避免重复触发导致上下文被自身覆盖或窗口闪烁，直接重新聚焦即可
    if CAPTURE_OPEN.load(Ordering::Acquire) && is_app_window_foreground(app, "beacon-capture") {
        if let Some(win) = app.get_webview_window("beacon-capture") {
            let _ = win.set_focus();
        }
        return;
    }
    if CAPTURE_IN_FLIGHT.swap(true, Ordering::AcqRel) {
        return;
    }
    let request = CaptureRequest;

    let from_review = is_app_window_foreground(app, "beacon-review");
    focus::CAPTURE_FROM_REVIEW.store(from_review, Ordering::Release);
    if from_review {
        show_capture(app, state, CaptureSessionContext::default(), None, 0, start);
        return;
    }

    focus::capture_prev_hwnd();
    focus::clear_prev_hwnd_if_invalid();
    let prev_raw = focus::current_prev_hwnd_raw();
    let restoring_focus = prev_raw != 0 && focus::is_foreground_current_process();
    if restoring_focus {
        focus::restore_prev_hwnd();
    }
    #[cfg(windows)]
    let clipboard_hwnd = app
        .get_webview_window("beacon-capture")
        .and_then(|window| window.hwnd().ok())
        .map_or(0, |hwnd| hwnd.0 as isize);
    #[cfg(not(windows))]
    let clipboard_hwnd = 0;

    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        if restoring_focus {
            for _ in 0..5 {
                if focus::is_window_foreground(prev_raw) {
                    break;
                }
                std::thread::sleep(std::time::Duration::from_millis(8));
            }
        }
        let (ctx, staged_raw) = match os::context::l1_selection::read_window_meta(prev_raw) {
            None => (CaptureSessionContext::default(), None),
            Some((source_app, source_title))
                if os::context::l1_selection::is_privacy_blocked(
                    &source_app,
                    &source_title,
                    &settings,
                ) =>
            {
                (
                    CaptureSessionContext {
                        source: ContextSource::PrivacyBlocked,
                        source_app,
                        source_title,
                        ..Default::default()
                    },
                    None,
                )
            }
            Some((source_app, source_title)) => std::thread::scope(|scope| {
                // 并行抓取原始窗口位图（~5-20ms）与 L1 选区，耗时 JPEG 编码与浏览器 URL 回填后置至弹窗之后
                let shot_handle = scope.spawn(|| screenshot::capture_window_raw(prev_raw));
                let ctx = os::context::l1_selection::capture_foreground_context_with_meta(
                    prev_raw,
                    clipboard_hwnd,
                    source_app,
                    source_title,
                );
                let staged_raw = shot_handle.join().ok().flatten();
                (ctx, staged_raw)
            }),
        };
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            let _request = request;
            let state = handle.state::<AppState>();
            if !CAPTURE_PAUSED.load(Ordering::Acquire) {
                show_capture(&handle, &state, ctx, staged_raw, prev_raw, start);
            }
        });
    });
}

fn show_capture(
    app: &AppHandle,
    state: &AppState,
    mut ctx: CaptureSessionContext,
    staged_raw: Option<RawWindowFrame>,
    prev_raw: isize,
    start: Instant,
) {
    let latency = start.elapsed().as_millis() as u64;
    ctx.open_latency_ms = latency;

    let capture_gen = state
        .capture_generation
        .fetch_add(1, Ordering::AcqRel)
        .wrapping_add(1);

    let staged_encode_job = if let Ok(mut shot) = state.capture_screenshot.lock() {
        shot.reopen_draft(Instant::now());
        // 保留草稿暂存期已附带的图片（如有），同时刷新本次触发的最新窗口预缓原始帧
        let (shot_gen, raw_arc) = shot.set_staged_raw(staged_raw);
        commands::sync_screenshot_meta(&mut ctx, &shot);
        raw_arc.map(|raw| (shot_gen, raw))
    } else {
        None
    };

    if let Ok(mut guard) = state.current_capture.lock() {
        *guard = ctx.clone();
    }

    let browser_anchor_job = if prev_raw != 0
        && ctx.source != ContextSource::PrivacyBlocked
        && os::context::l1_selection::is_browser_app(&ctx.source_app)
    {
        Some((prev_raw, ctx.source_app.clone()))
    } else {
        None
    };

    CAPTURE_OPEN.store(true, Ordering::Release);
    // An explicit capture takes priority. Finish native window changes before focusing input.
    if !SPLASH_HANDOFF_DONE.load(Ordering::Acquire) {
        SPLASH_HANDOFF_REQUESTED.store(true, Ordering::Release);
        show_dock_after_splash(app.clone());
    }
    if let Some(edge_win) = app.get_webview_window("beacon-edge") {
        let _ = edge_win.set_ignore_cursor_events(true);
        let _ = edge_win.emit("beacon:edge-capture-open", true);
    }

    let selection_preview_space = if ctx.selection_text().is_some() {
        CAPTURE_SELECTION_PREVIEW_SPACE
    } else if ctx.has_attached_image || ctx.has_staged_screenshot {
        CAPTURE_IMAGE_PREVIEW_SPACE
    } else {
        0.0
    };
    position_capture_window(app, CAPTURE_DEFAULT_CARD_H + selection_preview_space);
    if let Some(win) = app.get_webview_window("beacon-capture") {
        window_chrome::strip_transparent_window_frame(&win);
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_always_on_top(true);
        let _ = win.set_focus();
    }

    let _ = app.emit_to(
        "beacon-capture",
        "beacon:capture-opened",
        CaptureOpenedPayload {
            context: ctx,
            selection_preview_space,
        },
    );
    let _ = state
        .db
        .record_telemetry("capture_open", Some(latency), None);

    // 弹窗后异步完成耗时的 JPEG 压缩（并释放原始 BGRA 内存）以及浏览器地址栏 URL 回填
    if let Some((shot_gen, raw)) = staged_encode_job {
        let app_handle = app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            let encoded = screenshot::encode_raw_frame_to_jpeg(&raw);
            drop(raw);
            let state = app_handle.state::<AppState>();
            if let Ok(mut shot) = state.capture_screenshot.lock() {
                shot.finish_staged_encode(shot_gen, encoded);
            };
        });
    }

    if let Some((target_hwnd, source_app)) = browser_anchor_job {
        let app_handle = app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            let Some(anchor) =
                os::context::l1_selection::capture_browser_anchor(target_hwnd, &source_app)
            else {
                return;
            };
            let state = app_handle.state::<AppState>();
            if state.capture_generation.load(Ordering::Acquire) != capture_gen {
                return;
            }
            if let Ok(mut guard) = state.current_capture.lock() {
                if state.capture_generation.load(Ordering::Acquire) == capture_gen
                    && guard.source != ContextSource::Stripped
                    && guard.source_anchor.is_none()
                {
                    guard.source_anchor = Some(anchor);
                }
            };
        });
    }
}

pub(crate) fn apply_edge_visibility(app: &AppHandle, hidden: bool) {
    edge_probe::EDGE_HIDDEN.store(hidden, Ordering::Release);
    let Some(edge_win) = app.get_webview_window("beacon-edge") else {
        return;
    };
    if hidden {
        let _ = edge_win.set_ignore_cursor_events(true);
        let _ = edge_win.emit("beacon:edge-hover", false);
        let _ = edge_win.hide();
    } else {
        position_edge_window(app);
        window_chrome::strip_transparent_window_frame(&edge_win);
        let _ = edge_win.set_ignore_cursor_events(true);
        let _ = edge_win.show();
    }
}

fn edge_toggle_menu_label(hidden: bool) -> &'static str {
    if hidden {
        "显示边缘信标"
    } else {
        "隐藏边缘信标"
    }
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_main = MenuItem::with_id(app, "open_main", "打开主面板", true, None::<&str>)?;
    let open_settings = MenuItem::with_id(app, "open_settings", "设置", true, None::<&str>)?;
    let initial_hidden = edge_probe::EDGE_HIDDEN.load(Ordering::Acquire);
    let toggle_edge_hidden = MenuItem::with_id(
        app,
        "toggle_edge_hidden",
        edge_toggle_menu_label(initial_hidden),
        true,
        None::<&str>,
    )?;
    let toggle_pause =
        MenuItem::with_id(app, "toggle_pause", "暂停 / 恢复捕获", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出 Mibo Note", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &open_main,
            &open_settings,
            &toggle_edge_hidden,
            &toggle_pause,
            &quit,
        ],
    )?;

    let toggle_edge_item = toggle_edge_hidden.clone();
    let _builder = TrayIconBuilder::with_id(shell_icon::TRAY_ID)
        .icon(shell_icon::current())
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("Mibo Note 认知信标")
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "open_main" => {
                commands::open_or_focus_review(app, ReviewTab::Records);
            }
            "open_settings" => {
                commands::open_or_focus_review(app, ReviewTab::Settings);
            }
            "toggle_edge_hidden" => {
                let state = app.state::<AppState>();
                let next_hidden = !edge_probe::EDGE_HIDDEN.load(Ordering::Acquire);
                if let Ok(mut settings) = state.db.get_settings() {
                    settings.edge_hidden = next_hidden;
                    let _ = state.db.save_settings(&settings);
                }
                apply_edge_visibility(app, next_hidden);
                let _ = toggle_edge_item.set_text(edge_toggle_menu_label(next_hidden));
            }
            "toggle_pause" => {
                let state = app.state::<AppState>();
                if let Ok(mut settings) = state.db.get_settings() {
                    settings.capture_paused = !settings.capture_paused;
                    if state.db.save_settings(&settings).is_ok() {
                        CAPTURE_PAUSED.store(settings.capture_paused, Ordering::Release);
                        let _ = app.emit("beacon:capture-paused-changed", settings.capture_paused);
                        reveal_gate::evaluate_and_emit(app, &state.db);
                    }
                }
            }
            "quit" => {
                app.state::<AppState>().voice.abort_session();
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                commands::open_or_focus_review(tray.app_handle(), ReviewTab::Records);
            }
        })
        .build(app)?;

    Ok(())
}

const LEGACY_APP_ID: &str = "com.querybeacon.app";
const LEGACY_DB_NAME: &str = "querybeacon.db";
const DB_NAME: &str = "mibo-note.db";

fn resolve_test_data_dir() -> Option<std::path::PathBuf> {
    std::env::var_os("MIBO_NOTE_TEST_DATA_DIR")
        .filter(|dir| !dir.is_empty())
        .or_else(|| std::env::var_os("QUERYBEACON_TEST_DATA_DIR").filter(|dir| !dir.is_empty()))
        .map(std::path::PathBuf::from)
}

/// 防止通过桌面快捷方式重复双击拉起多个实例（叠加托盘与全局键盘钩子）。
/// 使用 Windows 内核级独占文件句柄（share_mode(0)）：零 unsafe、零新增依赖，
/// 进程正常退出或异常强杀时均由操作系统自动释放锁，不会残留死锁。
#[cfg(windows)]
fn acquire_single_instance() -> Option<std::fs::File> {
    use std::os::windows::fs::OpenOptionsExt;

    let lock_path = match resolve_test_data_dir() {
        Some(p) => {
            let _ = std::fs::create_dir_all(&p);
            p.join("mibo-note.single_instance.lock")
        }
        None => std::env::temp_dir().join("mibo-note.single_instance.lock"),
    };
    std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(false)
        .share_mode(0)
        .open(lock_path)
        .ok()
}

#[cfg(not(windows))]
fn acquire_single_instance() -> Option<()> {
    Some(())
}

fn compute_edge_anchor_y_in_work_area(app: &AppHandle) -> f64 {
    let ratio = edge_probe::get_edge_anchor_y_ratio();
    let edge_rect = app
        .get_webview_window("beacon-edge")
        .and_then(|window| window_chrome::get_window_rect_px(&window));
    if let (Some(work), Some(edge)) = (window_chrome::primary_work_area_px(), edge_rect) {
        let center_y = f64::from(edge.y) + f64::from(edge.height) / 2.0;
        return ((center_y - f64::from(work.top)) / f64::from(work.height())).clamp(0.0, 1.0);
    }
    ratio.clamp(0.0, 1.0)
}

fn spawn_splash_window(app: &AppHandle) -> bool {
    if edge_probe::EDGE_HIDDEN.load(Ordering::Acquire) {
        return false;
    }
    let target_y_ratio = compute_edge_anchor_y_in_work_area(app);
    let url = format!("index.html?window=splash&anchorY={target_y_ratio:.5}");

    let Ok(win) = WebviewWindowBuilder::new(app, "beacon-splash", WebviewUrl::App(url.into()))
        .title("Mibo Note Intro")
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .focused(false)
        .visible(false)
        .build()
    else {
        return false;
    };

    if SPLASH_HANDOFF_REQUESTED.load(Ordering::Acquire) {
        let _ = win.close();
        return false;
    }
    window_chrome::strip_transparent_window_frame(&win);
    window_chrome::disable_window_transitions(&win);
    let _ = win.set_ignore_cursor_events(true);

    if let Some(work) = window_chrome::primary_work_area_px() {
        let work_w = (work.right - work.left).max(1);
        let work_h = work.height();
        let _ = window_chrome::set_window_pos_px(&win, work.left, work.top, Some((work_w, work_h)));
    } else if let Ok(Some(monitor)) = win.primary_monitor() {
        let pos = monitor.position();
        let size = monitor.size();
        let _ = window_chrome::set_window_pos_px(
            &win,
            pos.x,
            pos.y,
            Some((size.width as i32, size.height as i32)),
        );
    }

    true
}

pub(crate) fn reveal_splash_window(app: &AppHandle) {
    if SPLASH_HANDOFF_REQUESTED.load(Ordering::Acquire) {
        return;
    }
    if let Some(win) = app.get_webview_window("beacon-splash") {
        window_chrome::strip_transparent_window_frame(&win);
        let _ = win.set_ignore_cursor_events(true);
        let _ = win.show();
    }
}

pub(crate) fn mark_edge_dock_prepared() -> bool {
    let completed = SPLASH_HANDOFF_DONE.load(Ordering::Acquire);
    EDGE_DOCK_PREPARED.notify_one();
    completed
}

pub(crate) fn complete_splash_handoff(app: &AppHandle) {
    if SPLASH_HANDOFF_REQUESTED.swap(true, Ordering::AcqRel) {
        return;
    }

    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        // Keep the final pose briefly if the destination WebView is still starting.
        let _ = tokio::time::timeout(
            std::time::Duration::from_millis(200),
            EDGE_DOCK_PREPARED.notified(),
        )
        .await;
        let display_app = handle.clone();
        let _ = handle.run_on_main_thread(move || show_dock_after_splash(display_app));
    });
}

fn show_dock_after_splash(app: AppHandle) {
    // Main-thread callbacks serialize normal completion, timeout and capture interruption.
    if SPLASH_HANDOFF_DONE.load(Ordering::Acquire) {
        return;
    }
    let splash = app.get_webview_window("beacon-splash");
    let edge = app.get_webview_window("beacon-edge");
    let intro_was_visible = splash
        .as_ref()
        .is_some_and(|win| win.is_visible().unwrap_or(false));
    let hidden = edge_probe::EDGE_HIDDEN.load(Ordering::Acquire);
    if hidden {
        apply_edge_visibility(&app, true);
    } else if let Some(edge_win) = &edge {
        // Let Tao record visibility before hover changes rebuild the native window styles.
        let _ = edge_win.show();
    }
    if let Some(splash) = splash {
        let _ = splash.hide();
        let _ = splash.close();
    }
    SPLASH_HANDOFF_DONE.store(true, Ordering::Release);
    if let Some(edge) = edge {
        let _ = edge.emit("beacon:edge-docked", intro_was_visible && !hidden);
    }

    // 若首次尚未配置 API Key，在开场归位右侧后再温和弹出设置引导窗
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(185)).await;
        if let Ok(key_status) = storage::credentials::get_api_key_status() {
            if !key_status.configured && !CAPTURE_OPEN.load(Ordering::Acquire) {
                commands::open_or_focus_review(&app, ReviewTab::Settings);
            }
        }
    });
}

fn copy_dir_missing(src: &std::path::Path, dst: &std::path::Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dst)?;
    for entry in std::fs::read_dir(src)? {
        let entry = entry?;
        let src_path = entry.path();
        let dst_path = dst.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir_missing(&src_path, &dst_path)?;
        } else if !dst_path.exists() {
            std::fs::copy(&src_path, &dst_path)?;
        }
    }
    Ok(())
}

/// 首次升级至 Mibo Note 独立数据目录时，若新库尚不存在且旧版 QueryBeacon 数据存在，
/// 通过 `VACUUM INTO` 无损合并 WAL 事务到新库并复制 `attachments/`，旧目录保留作备份。
fn migrate_legacy_data_if_needed(
    new_data_dir: &std::path::Path,
    new_db_path: &std::path::Path,
    legacy_data_dir: &std::path::Path,
) -> Result<bool, Box<dyn std::error::Error>> {
    if new_db_path.exists() {
        return Ok(false);
    }
    let legacy_db = legacy_data_dir.join(LEGACY_DB_NAME);
    if !legacy_db.exists() {
        return Ok(false);
    }

    std::fs::create_dir_all(new_data_dir)?;
    let tmp_db = new_data_dir.join(format!("{DB_NAME}.migrating"));
    if tmp_db.exists() {
        let _ = std::fs::remove_file(&tmp_db);
    }
    let conn = rusqlite::Connection::open(&legacy_db)?;
    conn.execute("VACUUM INTO ?1", [tmp_db.to_string_lossy().as_ref()])?;
    drop(conn);
    std::fs::rename(&tmp_db, new_db_path)?;

    let legacy_attachments = legacy_data_dir.join("attachments");
    if legacy_attachments.is_dir() {
        copy_dir_missing(&legacy_attachments, &new_data_dir.join("attachments"))?;
    }
    Ok(true)
}

fn prepare_app_state(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let (data_dir, db_path, default_export) = match resolve_test_data_dir() {
        Some(root) => (
            root.clone(),
            root.join(DB_NAME),
            root.join("export").to_string_lossy().into_owned(),
        ),
        None => {
            let app_data = app.path().app_data_dir()?;
            let db_path = app_data.join(DB_NAME);
            if let Some(legacy_dir) = app_data.parent().map(|parent| parent.join(LEGACY_APP_ID)) {
                match migrate_legacy_data_if_needed(&app_data, &db_path, &legacy_dir) {
                    Ok(true) => tracing::info!(
                        "Migrated legacy QueryBeacon database and attachments into Mibo Note data directory"
                    ),
                    Ok(false) => {}
                    Err(err) => tracing::warn!(
                        "Legacy QueryBeacon data migration skipped due to error: {err}"
                    ),
                }
            }
            let default_export = app
                .path()
                .document_dir()
                .unwrap_or_else(|_| app_data.clone())
                .join("Mibo Note")
                .to_string_lossy()
                .into_owned();
            (app_data, db_path, default_export)
        }
    };

    let db = Arc::new(Database::open(&db_path, default_export)?);
    if let Ok(active_paths) = db.list_all_image_paths() {
        let removed = attachments::cleanup_orphan_attachments(&data_dir, &active_paths);
        if removed > 0 {
            tracing::info!("Cleaned {removed} orphan attachment file(s) on startup");
        }
    }
    if let Ok(settings) = db.get_settings() {
        CAPTURE_PAUSED.store(settings.capture_paused, Ordering::Release);
        edge_probe::set_edge_anchor_y_ratio(settings.edge_anchor_y_ratio);
        edge_probe::EDGE_HIDDEN.store(settings.edge_hidden, Ordering::Release);
    }

    app.manage(AppState {
        db,
        data_dir,
        queue_notify: Arc::new(Notify::new()),
        current_capture: Mutex::new(CaptureSessionContext::default()),
        capture_generation: AtomicU64::new(0),
        capture_screenshot: Mutex::new(CaptureScreenshotState::default()),
        drag_state: Mutex::new(WindowDragState::default()),
        voice: voice::VoiceSessionManager::default(),
    });
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    let Some(_instance_guard) = acquire_single_instance() else {
        tracing::info!("Mibo Note 已在后台运行，跳过重复实例启动");
        return;
    };

    let app = tauri::Builder::default()
        .setup(|app| {
            let state = app.state::<AppState>();
            let db = &state.db;
            let handle = app.handle().clone();
            if let Some(edge_win) = handle.get_webview_window("beacon-edge") {
                window_chrome::disable_window_transitions(&edge_win);
                let _ = edge_win.set_focusable(false);
                let _ = edge_win.set_ignore_cursor_events(true);
                let app = handle.clone();
                edge_win.on_window_event(move |event| {
                    if matches!(event, tauri::WindowEvent::ThemeChanged(_)) {
                        shell_icon::refresh(&app);
                    }
                });
            }
            position_edge_window(&handle);
            position_capture_window(&handle, CAPTURE_DEFAULT_CARD_H);
            setup_tray(&handle)?;
            reveal_gate::evaluate_and_emit(&handle, db);

            queue::spawn_inference_worker(
                handle.clone(),
                Arc::clone(db),
                state.data_dir.clone(),
                Arc::clone(&state.queue_notify),
            );
            reveal_gate::spawn_reveal_gate_scheduler(handle.clone(), Arc::clone(db));
            engine::metabolism::spawn_metabolism_scheduler(
                handle.clone(),
                Arc::clone(db),
                state.data_dir.clone(),
            );

            // 键盘双击触发通道
            let (hk_tx, hk_rx) = mpsc::sync_channel::<()>(4);
            hotkey::spawn_hotkey_listener(hk_tx);
            let hk_app = handle.clone();
            std::thread::Builder::new()
                .name("qb-hotkey-dispatch".to_string())
                .spawn(move || {
                    while hk_rx.recv().is_ok() {
                        let app_clone = hk_app.clone();
                        let _ = hk_app.run_on_main_thread(move || {
                            if let Some(edge_win) = app_clone.get_webview_window("beacon-edge") {
                                let _ = edge_win.emit("beacon:hotkey-capture", ());
                            }
                            let state = app_clone.state::<AppState>();
                            trigger_capture(&app_clone, &state);
                        });
                    }
                })
                .ok();

            // 25Hz 右边缘停靠小块悬停探测通道（仅负责悬停态与点击/拖拽交互，不自动展开）
            let (edge_tx, edge_rx) = mpsc::sync_channel::<EdgeProbeEvent>(16);
            edge_probe::spawn_edge_probe(edge_tx);
            let edge_app = handle.clone();
            std::thread::Builder::new()
                .name("qb-edge-dispatch".to_string())
                .spawn(move || {
                    while let Ok(evt) = edge_rx.recv() {
                        let app_clone = edge_app.clone();
                        let _ = edge_app.run_on_main_thread(move || match evt {
                            EdgeProbeEvent::HoverChanged(hovered) => {
                                if hovered && !CAPTURE_IN_FLIGHT.load(Ordering::Acquire) {
                                    // 鼠标悬停到右缘耳片瞬间即提前锁定外部活动窗口，避免点击耳片时丢失选区来源
                                    focus::capture_prev_hwnd();
                                }
                                if let Some(win) = app_clone.get_webview_window("beacon-edge") {
                                    let _ = win.set_ignore_cursor_events(!hovered);
                                    let _ = win.emit("beacon:edge-hover", hovered);
                                }
                            }
                        });
                    }
                })
                .ok();

            // 启动时先播放 2.3s 中央 Logo 开场并自然收束归位至右缘，再无缝交接给真实停靠小块
            tauri::async_runtime::spawn(async move {
                let splash_created = spawn_splash_window(&handle);
                let fallback_ms = if splash_created { 3400 } else { 120 };
                tokio::time::sleep(std::time::Duration::from_millis(fallback_ms)).await;
                complete_splash_handoff(&handle);
            });

            tracing::info!(
                "Mibo Note 已启动就绪：双击右 Alt 或点击主屏右缘停靠小块即可吹出气泡，双态均支持自由拖动，展开后 10 秒无操作自动收起"
            );

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_capture_context,
            commands::strip_capture_context,
            commands::attach_capture_screenshot,
            commands::attach_clipboard_image,
            commands::crop_capture_screenshot,
            commands::restore_capture_screenshot,
            commands::remove_capture_screenshot,
            commands::get_capture_image_preview,
            commands::get_beacon_image_data_url,
            commands::submit_beacon,
            commands::escape_to_ai,
            commands::cancel_capture,
            commands::finish_capture_hide,
            commands::open_capture_from_edge,
            commands::resize_capture_window,
            commands::begin_edge_drag,
            commands::update_edge_drag,
            commands::end_edge_drag,
            commands::begin_capture_drag,
            commands::update_capture_drag,
            commands::end_capture_drag,
            commands::get_edge_state,
            commands::open_review_window,
            commands::close_review_window,
            commands::minimize_review_window,
            commands::toggle_maximize_review_window,
            commands::is_review_window_maximized,
            commands::trigger_capture_test,
            commands::list_ready_beacons,
            commands::list_all_records,
            commands::list_trashed_records,
            commands::list_drawer_groups,
            commands::get_drawer_unfiled_sort_order,
            commands::create_drawer_group,
            commands::rename_drawer_group,
            commands::delete_drawer_group,
            commands::move_beacon_to_group,
            commands::move_beacon_to_draft,
            commands::reorder_drawer_groups,
            commands::mark_beacon_viewed,
            commands::create_blank_draft,
            commands::trash_beacon,
            commands::undo_trash_beacon,
            commands::restore_from_trash,
            commands::permanently_delete_beacon,
            commands::empty_trash,
            commands::batch_move_beacons_to_group,
            commands::batch_move_beacons_to_draft,
            commands::batch_set_beacons_starred,
            commands::batch_trash_beacons,
            commands::batch_undo_trash_beacons,
            commands::batch_restore_from_trash,
            commands::batch_permanently_delete_beacons,
            commands::batch_copy_beacons,
            commands::save_user_note,
            commands::save_beacon_text,
            commands::save_beacon_tags,
            commands::set_beacon_starred,
            commands::reanalyze_beacon_with_hint,
            commands::review_export_beacon,
            commands::review_archive_beacon,
            commands::restore_beacon_to_ready,
            commands::retry_single_beacon,
            commands::delete_beacon,
            commands::undo_delete_beacon,
            commands::escape_record_to_ai,
            commands::open_external_anchor,
            commands::open_export_directory,
            commands::copy_text_to_clipboard,
            commands::test_llm_connection,
            commands::get_telemetry_summary,
            commands::retry_failed_beacons,
            commands::get_settings,
            commands::save_settings,
            commands::get_cli_registration_status,
            commands::register_cli_in_path,
            commands::unregister_cli_from_path,
            commands::copy_cli_ai_guidance,
            commands::get_api_key_status,
            commands::save_api_key,
            commands::delete_api_key,
            commands::get_voice_credential_status,
            commands::save_voice_credentials,
            commands::delete_voice_credentials,
            commands::test_voice_connection,
            commands::start_voice_input,
            commands::stop_voice_input,
            commands::splash_ready,
            commands::finish_splash,
            commands::edge_dock_prepared,
            commands::set_edge_hint_visible,
        ])
        .build(tauri::generate_context!());

    match app {
        Ok(app) => {
            // Tauri creates the configured WebViews before running the setup hook.
            if let Err(err) = prepare_app_state(app.handle()) {
                tracing::error!("Mibo Note state initialization failed: {err}");
                return;
            }
            app.run(|_, _| {});
        }
        Err(err) => tracing::error!("Tauri application failed: {err}"),
    }
}

#[cfg(test)]
mod migration_tests {
    use super::*;

    #[test]
    fn migrates_legacy_wal_database_and_attachments_without_deleting_source() {
        let root = std::env::temp_dir().join(format!("mibo_legacy_mig_{}", uuid::Uuid::new_v4()));
        let legacy_dir = root.join(LEGACY_APP_ID);
        let new_dir = root.join("com.mibo.note");
        std::fs::create_dir_all(legacy_dir.join("attachments")).expect("create legacy dirs");

        let legacy_db = legacy_dir.join(LEGACY_DB_NAME);
        {
            let conn = rusqlite::Connection::open(&legacy_db).expect("open legacy db");
            conn.pragma_update(None, "journal_mode", "WAL")
                .expect("enable WAL");
            conn.execute_batch(
                "CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT NOT NULL);
                 INSERT INTO notes (body) VALUES ('kept in wal');",
            )
            .expect("seed legacy db");
            // 保留打开状态下的 WAL 事务直接落盘，验证 VACUUM INTO 能完整合入
        }
        std::fs::write(legacy_dir.join("attachments").join("a.jpg"), b"img-bytes")
            .expect("seed attachment");

        let new_db = new_dir.join(DB_NAME);
        let migrated =
            migrate_legacy_data_if_needed(&new_dir, &new_db, &legacy_dir).expect("run migration");
        assert!(migrated);
        assert!(legacy_db.exists(), "legacy source db must stay intact");

        let conn = rusqlite::Connection::open(&new_db).expect("open migrated db");
        let body: String = conn
            .query_row("SELECT body FROM notes WHERE id = 1", [], |row| row.get(0))
            .expect("read migrated row");
        assert_eq!(body, "kept in wal");
        assert_eq!(
            std::fs::read(new_dir.join("attachments").join("a.jpg")).expect("read attachment"),
            b"img-bytes"
        );

        // 二次调用应直接跳过，不覆写新库
        let migrated_again = migrate_legacy_data_if_needed(&new_dir, &new_db, &legacy_dir)
            .expect("skip second migration");
        assert!(!migrated_again);

        let _ = std::fs::remove_dir_all(&root);
    }
}
