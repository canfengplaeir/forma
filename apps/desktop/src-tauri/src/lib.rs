mod storage;
mod vault;

use serde::Serialize;
use tauri::{AppHandle, Manager};

#[cfg(desktop)]
use serde::Deserialize;
#[cfg(desktop)]
use std::sync::atomic::{AtomicU64, Ordering};
#[cfg(desktop)]
use std::sync::Mutex;
#[cfg(desktop)]
use std::time::Duration;
#[cfg(desktop)]
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, LogicalSize, Monitor, PhysicalPosition, Position, Size, WebviewWindow, Window,
    WindowEvent,
};

/// Layer 1 self-healing init script injected BEFORE `<script type="module">` on both Windows
/// WebView2 and Android WebView.
///
/// Earlier versions registered a PWA Service Worker on `http://tauri.localhost/` (treated as a
/// secure context by Chromium). Across app upgrades, stale cached `index.html` requested deleted
/// hashed assets, Tauri's SPA fallback returned `index.html` with `200 OK` and `.js`/`.css` MIME
/// types, and the SW permanently cached HTML under JS/CSS keys — causing a white screen before
/// `main.tsx` could ever execute.
///
/// This script unregisters any SW and clears CacheStorage ONLY if an SW registration/controller
/// exists, then reloads once — preserving IndexedDB (`settings_v1`, API keys) and `workspace.json`.
const SW_CLEANUP_INIT_SCRIPT: &str = r#"
(function () {
  try {
    if (
      (location.hostname === 'tauri.localhost' || location.protocol === 'tauri:') &&
      'serviceWorker' in navigator
    ) {
      navigator.serviceWorker
        .getRegistrations()
        .then(function (regs) {
          var hasController = Boolean(navigator.serviceWorker.controller);
          if (!hasController && (!regs || regs.length === 0)) return;
          var tasks = (regs || []).map(function (r) {
            return r.unregister().catch(function () {});
          });
          if (typeof caches !== 'undefined' && caches && typeof caches.keys === 'function') {
            tasks.push(
              caches
                .keys()
                .then(function (keys) {
                  return Promise.all(
                    keys.map(function (k) {
                      return caches.delete(k).catch(function () {});
                    })
                  );
                })
                .catch(function () {})
            );
          }
          Promise.all(tasks).finally(function () {
            try {
              if (!sessionStorage.getItem('__forma_sw_healed')) {
                sessionStorage.setItem('__forma_sw_healed', '1');
                location.reload();
              }
            } catch (_) {
              location.reload();
            }
          });
        })
        .catch(function () {});
    }
  } catch (_) {}
})();
"#;

fn sw_cleanup_plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("forma-sw-cleanup")
        .js_init_script(SW_CLEANUP_INIT_SCRIPT)
        .build()
}

#[cfg(desktop)]
const MIN_WINDOW_WIDTH: f64 = 420.0;
#[cfg(desktop)]
const MIN_WINDOW_HEIGHT: f64 = 600.0;
#[cfg(desktop)]
const DEFAULT_GLOBAL_SHORTCUT_LABEL: &str = "Alt+Shift+Space";

#[cfg(desktop)]
#[derive(Serialize, Deserialize, Clone)]
struct SavedWindowState {
    width: f64,
    height: f64,
    #[serde(default)]
    x: Option<i32>,
    #[serde(default)]
    y: Option<i32>,
    #[serde(default)]
    maximized: bool,
}

#[cfg(desktop)]
struct WindowStateTracker {
    state: Mutex<SavedWindowState>,
    save_seq: AtomicU64,
}

#[cfg(desktop)]
impl Default for WindowStateTracker {
    fn default() -> Self {
        Self {
            state: Mutex::new(SavedWindowState {
                width: 1240.0,
                height: 840.0,
                x: None,
                y: None,
                maximized: false,
            }),
            save_seq: AtomicU64::new(0),
        }
    }
}

#[cfg(desktop)]
struct DesktopRuntimeState {
    global_shortcut: Mutex<Option<String>>,
}

#[cfg(desktop)]
impl Default for DesktopRuntimeState {
    fn default() -> Self {
        Self {
            global_shortcut: Mutex::new(None),
        }
    }
}

#[cfg(desktop)]
fn window_state_path(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|d| d.join("window_state.json"))
}

#[cfg(desktop)]
fn write_saved_window_state(app: &AppHandle, state: &SavedWindowState) {
    let Some(path) = window_state_path(app) else {
        return;
    };
    if let Ok(json) = serde_json::to_string(state) {
        let _ = storage::atomic_write_bytes(&path, json.as_bytes());
    }
}

#[cfg(desktop)]
fn monitor_contains_titlebar(mon: &Monitor, x: i32, y: i32) -> bool {
    let wa = mon.work_area();
    let probe_x = x.saturating_add(48);
    let probe_y = y.saturating_add(20);
    probe_x >= wa.position.x
        && probe_x < wa.position.x.saturating_add(wa.size.width as i32)
        && probe_y >= wa.position.y
        && probe_y < wa.position.y.saturating_add(wa.size.height as i32)
}

#[cfg(desktop)]
fn restore_window_state(app: &AppHandle) {
    let Some(path) = window_state_path(app) else {
        return;
    };
    let Ok(raw) = std::fs::read_to_string(path) else {
        return;
    };
    let Ok(saved) = serde_json::from_str::<SavedWindowState>(&raw) else {
        return;
    };
    let Some(win) = app.get_webview_window("main") else {
        return;
    };

    let available = win.available_monitors().unwrap_or_default();
    let matched_monitor = match (saved.x, saved.y) {
        (Some(sx), Some(sy)) => available
            .iter()
            .find(|m| monitor_contains_titlebar(m, sx, sy))
            .cloned(),
        _ => None,
    };

    let target_monitor = matched_monitor
        .clone()
        .or_else(|| win.current_monitor().ok().flatten())
        .or_else(|| win.primary_monitor().ok().flatten());

    let (max_w, max_h, work_origin, work_phys_size, scale) = if let Some(ref mon) = target_monitor {
        let scale = mon.scale_factor().max(0.5);
        let wa = mon.work_area();
        let lw = (wa.size.width as f64 / scale).max(MIN_WINDOW_WIDTH);
        let lh = (wa.size.height as f64 / scale).max(MIN_WINDOW_HEIGHT);
        (lw, lh, Some(wa.position), Some(wa.size), scale)
    } else {
        (1920.0, 1080.0, None, None, 1.0)
    };

    let width = if saved.width.is_finite() {
        saved.width.clamp(MIN_WINDOW_WIDTH, max_w)
    } else {
        1240.0_f64.min(max_w)
    };
    let height = if saved.height.is_finite() {
        saved.height.clamp(MIN_WINDOW_HEIGHT, max_h)
    } else {
        840.0_f64.min(max_h)
    };

    let _ = win.set_size(Size::Logical(LogicalSize::new(width, height)));

    let mut restored_x = None;
    let mut restored_y = None;
    if let (Some(_), Some(sx), Some(sy), Some(wa_pos), Some(wa_size)) = (
        matched_monitor,
        saved.x,
        saved.y,
        work_origin,
        work_phys_size,
    ) {
        let phys_w = (width * scale).round() as i32;
        let phys_h = (height * scale).round() as i32;
        let max_x = wa_pos
            .x
            .saturating_add(wa_size.width as i32 - phys_w)
            .max(wa_pos.x);
        let max_y = wa_pos
            .y
            .saturating_add(wa_size.height as i32 - phys_h)
            .max(wa_pos.y);
        let clamped_x = sx.clamp(wa_pos.x, max_x);
        let clamped_y = sy.clamp(wa_pos.y, max_y);
        let _ = win.set_position(Position::Physical(PhysicalPosition::new(
            clamped_x, clamped_y,
        )));
        restored_x = Some(clamped_x);
        restored_y = Some(clamped_y);
    } else {
        let _ = win.center();
    }

    if let Some(tracker) = app.try_state::<WindowStateTracker>() {
        let mut guard = tracker.state.lock().unwrap_or_else(|e| e.into_inner());
        *guard = SavedWindowState {
            width,
            height,
            x: restored_x,
            y: restored_y,
            maximized: saved.maximized,
        };
    }

    if saved.maximized {
        let _ = win.maximize();
    }
}

#[cfg(desktop)]
fn capture_window_bounds(
    app: &AppHandle,
    is_maximized: bool,
    is_minimized: bool,
    scale: f64,
    inner_size: Option<tauri::PhysicalSize<u32>>,
    outer_pos: Option<PhysicalPosition<i32>>,
) -> Option<SavedWindowState> {
    let tracker = app.try_state::<WindowStateTracker>()?;
    let mut guard = tracker.state.lock().unwrap_or_else(|e| e.into_inner());
    guard.maximized = is_maximized;

    if !is_maximized && !is_minimized {
        let safe_scale = scale.max(0.5);
        if let Some(phys) = inner_size {
            let width = (phys.width as f64) / safe_scale;
            let height = (phys.height as f64) / safe_scale;
            if width >= MIN_WINDOW_WIDTH && height >= MIN_WINDOW_HEIGHT {
                guard.width = width;
                guard.height = height;
            }
        }
        if let Some(pos) = outer_pos {
            // Skip Windows iconic off-screen sentinel (-32000, -32000)
            if pos.x > -16000 && pos.y > -16000 {
                guard.x = Some(pos.x);
                guard.y = Some(pos.y);
            }
        }
    }

    Some(guard.clone())
}

#[cfg(desktop)]
fn schedule_debounced_window_state_save(window: &Window) {
    let app = window.app_handle();
    let is_max = window.is_maximized().unwrap_or(false);
    let is_min = window.is_minimized().unwrap_or(false);
    let scale = window.scale_factor().unwrap_or(1.0);
    let inner_size = window.inner_size().ok();
    let outer_pos = window.outer_position().ok();

    let Some(snapshot) = capture_window_bounds(app, is_max, is_min, scale, inner_size, outer_pos)
    else {
        return;
    };
    let Some(tracker) = app.try_state::<WindowStateTracker>() else {
        return;
    };
    let ticket = tracker.save_seq.fetch_add(1, Ordering::SeqCst) + 1;
    let app_handle = app.clone();

    tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(Duration::from_millis(450));
        if let Some(t) = app_handle.try_state::<WindowStateTracker>() {
            if t.save_seq.load(Ordering::SeqCst) == ticket {
                write_saved_window_state(&app_handle, &snapshot);
            }
        }
    });
}

#[cfg(desktop)]
fn persist_window_state_from_window(window: &Window) {
    let app = window.app_handle();
    let is_max = window.is_maximized().unwrap_or(false);
    let is_min = window.is_minimized().unwrap_or(false);
    let scale = window.scale_factor().unwrap_or(1.0);
    let inner_size = window.inner_size().ok();
    let outer_pos = window.outer_position().ok();

    if let Some(snapshot) = capture_window_bounds(app, is_max, is_min, scale, inner_size, outer_pos)
    {
        if let Some(tracker) = app.try_state::<WindowStateTracker>() {
            tracker.save_seq.fetch_add(1, Ordering::SeqCst);
        }
        write_saved_window_state(app, &snapshot);
    }
}

#[cfg(desktop)]
fn persist_window_state_from_webview(win: &WebviewWindow) {
    let app = win.app_handle();
    let is_max = win.is_maximized().unwrap_or(false);
    let is_min = win.is_minimized().unwrap_or(false);
    let scale = win.scale_factor().unwrap_or(1.0);
    let inner_size = win.inner_size().ok();
    let outer_pos = win.outer_position().ok();

    if let Some(snapshot) = capture_window_bounds(app, is_max, is_min, scale, inner_size, outer_pos)
    {
        if let Some(tracker) = app.try_state::<WindowStateTracker>() {
            tracker.save_seq.fetch_add(1, Ordering::SeqCst);
        }
        write_saved_window_state(app, &snapshot);
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RuntimeInfo {
    is_tauri: bool,
    os: String,
    arch: String,
    version: String,
    app_data_dir: String,
    global_shortcut: Option<String>,
}

#[tauri::command]
fn get_runtime_info(app: AppHandle) -> RuntimeInfo {
    let data_dir = app
        .path()
        .app_data_dir()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    #[cfg(desktop)]
    let global_shortcut = app
        .try_state::<DesktopRuntimeState>()
        .and_then(|s| s.global_shortcut.lock().ok().and_then(|g| g.clone()));

    #[cfg(not(desktop))]
    let global_shortcut: Option<String> = None;

    RuntimeInfo {
        is_tauri: true,
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        version: app.package_info().version.to_string(),
        app_data_dir: data_dir,
        global_shortcut,
    }
}

#[tauri::command]
fn window_minimize(app: AppHandle) {
    #[cfg(desktop)]
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.minimize();
    }
    let _ = app;
}

#[tauri::command]
fn window_toggle_maximize(app: AppHandle) -> bool {
    #[cfg(desktop)]
    if let Some(win) = app.get_webview_window("main") {
        let is_max = win.is_maximized().unwrap_or(false);
        if is_max {
            let _ = win.unmaximize();
            return false;
        } else {
            let _ = win.maximize();
            return true;
        }
    }
    let _ = app;
    false
}

#[tauri::command]
fn window_is_maximized(app: AppHandle) -> bool {
    #[cfg(desktop)]
    if let Some(win) = app.get_webview_window("main") {
        return win.is_maximized().unwrap_or(false);
    }
    let _ = app;
    false
}

#[tauri::command]
fn window_hide_to_tray(app: AppHandle) {
    #[cfg(desktop)]
    if let Some(win) = app.get_webview_window("main") {
        persist_window_state_from_webview(&win);
        let _ = win.hide();
    }
    let _ = app;
}

#[tauri::command]
fn window_start_dragging(app: AppHandle) {
    #[cfg(desktop)]
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.start_dragging();
    }
    let _ = app;
}

#[cfg(desktop)]
fn show_and_focus_main(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

#[cfg(desktop)]
fn setup_desktop_features(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    use tauri_plugin_global_shortcut::{
        Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState,
    };

    // 1. System Tray with quick actions
    let open_item = MenuItem::with_id(app, "open", "打开 Forma", true, None::<&str>)?;
    let new_chat_item = MenuItem::with_id(app, "new_chat", "开启新对话", true, None::<&str>)?;
    let workspace_item = MenuItem::with_id(app, "workspace", "我的工作台", true, None::<&str>)?;
    let study_item = MenuItem::with_id(app, "study", "复习中心", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "退出 Forma", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &open_item,
            &new_chat_item,
            &workspace_item,
            &study_item,
            &sep,
            &quit_item,
        ],
    )?;

    let mut tray_builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("Forma — Intelligent UI 个人助手与学习工作台")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_and_focus_main(app),
            "new_chat" => {
                show_and_focus_main(app);
                let _ = app.emit("forma://new-chat", ());
            }
            "workspace" => {
                show_and_focus_main(app);
                let _ = app.emit("forma://navigate", "workspace");
            }
            "study" => {
                show_and_focus_main(app);
                let _ = app.emit("forma://navigate", "study");
            }
            "quit" => {
                if let Some(win) = app.get_webview_window("main") {
                    persist_window_state_from_webview(&win);
                    let _ = win.emit("forma://before-quit", ());
                }
                let handle = app.clone();
                tauri::async_runtime::spawn_blocking(move || {
                    // Brief grace period for frontend flush + wait for any in-flight atomic write
                    std::thread::sleep(Duration::from_millis(120));
                    storage::wait_for_pending_writes();
                    handle.exit(0);
                });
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
                show_and_focus_main(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        tray_builder = tray_builder.icon(icon.clone());
    }
    let _ = tray_builder.build(app)?;

    // 2. Non-hijacking Global Quick-Summon Hotkey (Alt + Shift + Space)
    // Avoids stealing Windows' built-in Alt+Space window system menu.
    let shortcut = Shortcut::new(Some(Modifiers::ALT | Modifiers::SHIFT), Code::Space);
    app.handle().plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |app, sc, event| {
                if sc == &shortcut && event.state() == ShortcutState::Pressed {
                    if let Some(win) = app.get_webview_window("main") {
                        let visible = win.is_visible().unwrap_or(false);
                        let focused = win.is_focused().unwrap_or(false);
                        let minimized = win.is_minimized().unwrap_or(false);
                        if visible && focused && !minimized {
                            persist_window_state_from_webview(&win);
                            let _ = win.hide();
                        } else {
                            show_and_focus_main(app);
                        }
                    }
                }
            })
            .build(),
    )?;

    let registered_label = match app.global_shortcut().register(shortcut) {
        Ok(()) => Some(DEFAULT_GLOBAL_SHORTCUT_LABEL.to_string()),
        Err(_) => None,
    };
    if let Some(rt_state) = app.try_state::<DesktopRuntimeState>() {
        if let Ok(mut guard) = rt_state.global_shortcut.lock() {
            *guard = registered_label;
        }
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    // Single-instance MUST be registered first on desktop so re-launching focuses the tray instance
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
        show_and_focus_main(app);
    }));

    #[cfg(desktop)]
    let builder = builder
        .manage(WindowStateTracker::default())
        .manage(DesktopRuntimeState::default());

    let builder = builder
        .plugin(sw_cleanup_plugin())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            get_runtime_info,
            window_minimize,
            window_toggle_maximize,
            window_is_maximized,
            window_hide_to_tray,
            window_start_dragging,
            storage::read_native_workspace,
            storage::write_native_workspace,
            vault::inspect_native_vault,
            vault::sync_native_vault,
        ])
        .setup(|app| {
            #[cfg(desktop)]
            {
                restore_window_state(app.handle());
                setup_desktop_features(app)?;
            }
            let _ = app;
            Ok(())
        });

    #[cfg(desktop)]
    let builder = builder.on_window_event(|window, event| match event {
        // Minimize to Windows System Tray instead of killing active timers & auto-sync
        WindowEvent::CloseRequested { api, .. } => {
            persist_window_state_from_window(window);
            let _ = window.hide();
            api.prevent_close();
        }
        // Keep custom frameless titlebar maximize/restore button synchronized & debounce disk writes
        WindowEvent::Resized(_) => {
            let is_max = window.is_maximized().unwrap_or(false);
            let _ = window.emit("forma://window-maximized", is_max);
            schedule_debounced_window_state_save(window);
        }
        WindowEvent::Moved(_) => {
            schedule_debounced_window_state_save(window);
        }
        _ => {}
    });

    builder
        .run(tauri::generate_context!())
        .expect("error while running Forma Tauri application");
}

#[cfg(test)]
mod tests {
    #[test]
    fn tauri_conf_has_no_invalid_notification_plugin_map() {
        let raw = include_str!("../tauri.conf.json");
        let parsed: serde_json::Value =
            serde_json::from_str(raw).expect("tauri.conf.json must be valid JSON");
        if let Some(notif_cfg) = parsed.pointer("/plugins/notification") {
            assert!(
                notif_cfg.is_null(),
                "tauri-plugin-notification expects unit config (), not a JSON map — pass Android icon/iconColor per notification instead"
            );
        }
    }
}
