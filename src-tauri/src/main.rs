// src-tauri/src/main.rs
// 成语卡片 — Tauri v2 后端

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::path::{Path, PathBuf};
use tauri::{
    AppHandle, Manager, WindowEvent,
    menu::{Menu, MenuItem},
    tray::{TrayIconBuilder, TrayIconEvent, MouseButton, MouseButtonState},
};

// ─── 路径工具 ────────────────────────────────────────────

fn data_dir(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| {
            std::env::current_exe()
                .ok()
                .and_then(|p| p.parent().map(|d| d.to_path_buf()))
                .unwrap_or_else(|| PathBuf::from("."))
        })
        .join("data");
    fs::create_dir_all(&dir).ok();
    dir
}

/// 递归搜索目录树，找到目标文件
fn find_file_recursive(root: &Path, filename: &str, max_depth: u32) -> Option<PathBuf> {
    if max_depth == 0 || !root.is_dir() { return None; }

    let entries: Vec<PathBuf> = fs::read_dir(root).ok()
        .map(|rd| rd.filter_map(|e| e.ok()).map(|e| e.path()).collect())
        .unwrap_or_default();

    // 先查当前目录的文件
    for path in &entries {
        if path.is_file() && path.file_name().map(|n| n == filename).unwrap_or(false) {
            return Some(path.clone());
        }
    }
    // 递归子目录
    for path in &entries {
        if path.is_dir() {
            let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if name == "node_modules" || name == "target" || name.starts_with('.') {
                continue;
            }
            if let Some(found) = find_file_recursive(path, filename, max_depth - 1) {
                return Some(found);
            }
        }
    }
    None
}

/// 尝试读取数据文件: 先查已知路径，找不到就递归搜索
fn try_read_data(app: &AppHandle, filename: &str) -> Option<String> {
    let read_ok = |p: &Path| -> Option<String> {
        if p.exists() {
            fs::read_to_string(p).ok().filter(|s| !s.is_empty())
        } else {
            None
        }
    };

    // ── 快速路径 ──
    // 1) app_data_dir/data/
    if let Some(s) = read_ok(&data_dir(app).join(filename)) { return Some(s); }

    // 2) exe 周围
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            // 2a) exe旁 resources/
            if let Some(s) = read_ok(&parent.join("resources").join(filename)) { return Some(s); }
            // 2b) exe旁 resources/data/
            if let Some(s) = read_ok(&parent.join("resources").join("data").join(filename)) { return Some(s); }
            // 2c) exe旁 data/
            if let Some(s) = read_ok(&parent.join("data").join(filename)) { return Some(s); }
            // 2d) resource_dir (Tauri API)
            if let Some(s) = read_ok(&parent.join(filename)) { return Some(s); }
        }
    }

    // 3) resource_dir
    if let Ok(res_dir) = app.path().resource_dir() {
        if let Some(s) = read_ok(&res_dir.join(filename)) { return Some(s); }
        if let Some(s) = read_ok(&res_dir.join("data").join(filename)) { return Some(s); }
        if let Some(s) = read_ok(&res_dir.join("resources").join(filename)) { return Some(s); }
    }

    // 4) cwd/data/
    if let Some(s) = read_ok(&PathBuf::from("data").join(filename)) { return Some(s); }

    // ── 递归搜索: 从 exe 所在目录向下找 ──
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            if let Some(found) = find_file_recursive(parent, filename, 4) {
                if let Some(s) = read_ok(&found) { return Some(s); }
            }
        }
    }

    None
}

/// 初始化: 确保数据文件在 app_data_dir/data/ 中
fn init_data(app: &AppHandle) {
    let target_dir = data_dir(app);
    let names = ["idioms.json", "words.json"];

    for name in &names {
        let dst = target_dir.join(name);
        // 已有有效文件则跳过
        if dst.exists() {
            if let Ok(meta) = fs::metadata(&dst) {
                if meta.len() > 0 { continue; }
            }
        }
        // 用 try_read_data 找到文件内容，写入目标
        if let Some(content) = try_read_data(app, name) {
            fs::write(&dst, &content).ok();
        }
    }
}

// ─── Tauri 命令 ──────────────────────────────────────────

#[tauri::command]
fn read_data_file(app: AppHandle, filename: String) -> Result<String, String> {
    try_read_data(&app, &filename)
        .ok_or_else(|| {
            // 调试信息：输出 exe 路径和搜索过的目录
            let exe = std::env::current_exe()
                .map(|p| p.display().to_string())
                .unwrap_or_else(|_| "unknown".into());
            let res_dir = app.path().resource_dir()
                .map(|p| p.display().to_string())
                .unwrap_or_else(|_| "unknown".into());
            let app_data = app.path().app_data_dir()
                .map(|p| p.display().to_string())
                .unwrap_or_else(|_| "unknown".into());
            format!(
                "找不到 {}。\nexe: {}\nresource_dir: {}\napp_data: {}",
                filename, exe, res_dir, app_data
            )
        })
}

#[tauri::command]
fn read_progress(app: AppHandle) -> Result<String, String> {
    let path = data_dir(&app).join("progress.json");
    if path.exists() {
        fs::read_to_string(&path).map_err(|e| format!("读取进度失败: {}", e))
    } else {
        Ok("{}".to_string())
    }
}

#[tauri::command]
fn save_progress(app: AppHandle, data: String) -> Result<(), String> {
    let path = data_dir(&app).join("progress.json");
    fs::write(&path, &data).map_err(|e| format!("保存进度失败: {}", e))
}

#[tauri::command]
fn force_quit(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn hide_window(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        win.hide().ok();
    }
}

#[tauri::command]
fn set_always_on_top(app: AppHandle, value: bool) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        win.set_always_on_top(value).map_err(|e| format!("设置置顶失败: {}", e))?;
    }
    Ok(())
}

// ─── 主函数 ──────────────────────────────────────────────

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            read_data_file,
            read_progress,
            save_progress,
            force_quit,
            hide_window,
            set_always_on_top,
        ])
        .setup(|app| {
            // ── 系统托盘 ──
            let show_item = MenuItem::with_id(app, "show", "显示窗口", true, None::<&str>)?;
            let hide_item = MenuItem::with_id(app, "hide", "隐藏窗口", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出程序", true, None::<&str>)?;

            let tray_menu = Menu::with_items(app, &[
                &show_item,
                &hide_item,
                &quit_item,
            ])?;

            // ── 托盘图标: 使用应用默认图标 ──
            let tray_icon = app
                .default_window_icon()
                .cloned()
                .expect("no default icon");

            TrayIconBuilder::with_id("main-tray")
                .icon(tray_icon)
                .menu(&tray_menu)
                .on_menu_event(move |app, event| {
                    match event.id.as_ref() {
                        "show" => {
                            if let Some(win) = app.get_webview_window("main") {
                                win.show().ok();
                                win.set_focus().ok();
                            }
                        }
                        "hide" => {
                            if let Some(win) = app.get_webview_window("main") {
                                win.hide().ok();
                            }
                        }
                        "quit" => {
                            app.exit(0);
                        }
                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            if win.is_visible().unwrap_or(false) {
                                win.hide().ok();
                            } else {
                                win.show().ok();
                                win.set_focus().ok();
                            }
                        }
                    }
                })
                .build(app)?;

            // ── 初始化数据 ──
            init_data(app.handle());

            // ── 拦截关闭 → 弹窗 ──
            if let Some(win) = app.get_webview_window("main") {
                let win_clone = win.clone();
                win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        win_clone.eval("window.__showCloseDialog && window.__showCloseDialog()").ok();
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("成语卡片启动失败");
}
