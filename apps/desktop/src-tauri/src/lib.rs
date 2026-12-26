mod storage;
mod vault;

#[cfg(desktop)]
use serde::Deserialize;
use serde::Serialize;
use tauri::{AppHandle, Manager};

#[cfg(desktop)]
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, LogicalSize, Size, WindowEvent,
};

#[cfg(desktop)]
#[derive(Serialize, Deserialize)]
struct SavedWindowState {
    width: f64,
    height: f64,
    maximized: bool,
}

#[cfg(desktop)]
fn window_state_path(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("window_state.json"))
}

#[cfg(desktop)]
fn restore_window_state(app: &AppHandle) {
    let Some(path) = window_state_path(app) else { return };
    let Ok(raw) = std::fs::read_to_string(path) else { return };
    let Ok(saved) = serde_json::from_str::<SavedWindowState>(&raw) else { return };
    if let Some(win) = app.get_webview_window("main") {
        if saved.width >= 420.0 && saved.width <= 3840.0 && saved.height >= 600.0 && saved.height <= 2160.0 {
            let _ = win.set_size(Size::Logical(LogicalSize::new(saved.width, saved.height)));
            let _ = win.center();
        }
        if saved.maximized {
            let _ = win.maximize();
        }
    }
}

#[cfg(desktop)]
fn persist_window_state(window: &tauri::Window) {
    let Some(path) = window_state_path(window.app_handle()) else { return };
    let maximized = window.is_maximized().unwrap_or(false);
    let scale = window.scale_factor().unwrap_or(1.0);
    if let Ok(phys) = window.inner_size() {
        let width = (phys.width as f64) / scale;
        let height = (phys.height as f64) / scale;
        if width >= 420.0 && height >= 600.0 {
            if let Some(parent) = path.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            let state = SavedWindowState { width, height, maximized };
            if let Ok(json) = serde_json::to_string(&state) {
                let _ = std::fs::write(path, json);
            }
        }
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

    RuntimeInfo {
        is_tauri: true,
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        version: app.package_info().version.to_string(),
        app_data_dir: data_dir,
        global_shortcut: if cfg!(desktop) {
            Some("Alt+Space".to_string())
        } else {
            None
        },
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
    use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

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
                show_and_focus_main(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        tray_builder = tray_builder.icon(icon.clone());
    }
    let _ = tray_builder.build(app)?;

    // 2. Global Quick-Summon Hotkey (Alt + Space)
    let shortcut = Shortcut::new(Some(Modifiers::ALT), Code::Space);
    app.handle().plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |app, sc, event| {
                if sc == &shortcut && event.state() == ShortcutState::Pressed {
                    if let Some(win) = app.get_webview_window("main") {
                        let visible = win.is_visible().unwrap_or(false);
                        let focused = win.is_focused().unwrap_or(false);
                        if visible && focused {
                            let _ = win.hide();
                        } else {
                            show_and_focus_main(app);
                        }
                    }
                }
            })
            .build(),
    )?;
    // Ignore registration error if another app already owns Alt+Space
    let _ = app.global_shortcut().register(shortcut);

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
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
            persist_window_state(window);
            let _ = window.hide();
            api.prevent_close();
        }
        // Keep custom frameless titlebar maximize/restore button state synchronized
        WindowEvent::Resized(_) => {
            let is_max = window.is_maximized().unwrap_or(false);
            let _ = window.emit("forma://window-maximized", is_max);
            if !is_max {
                persist_window_state(window);
            }
        }
        _ => {}
    });

    builder
        .run(tauri::generate_context!())
        .expect("error while running Forma Tauri application");
}
