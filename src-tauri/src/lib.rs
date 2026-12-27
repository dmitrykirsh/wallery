use std::collections::HashMap;
use std::path::PathBuf;

use serde::Serialize;

#[cfg(target_os = "android")]
mod android;

const WALLHAVEN_API_BASE: &str = "https://wallhaven.cc/api/v1";

fn http_client() -> reqwest::Client {
    static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .connect_timeout(std::time::Duration::from_secs(8))
                .user_agent("Wallery/0.1 (desktop wallpaper app)")
                .build()
                .expect("failed to build http client")
        })
        .clone()
}

/// Proxies a GET request to the Wallhaven API so the frontend never has to deal with CORS.
#[tauri::command]
async fn api_get(path: String, params: HashMap<String, String>) -> Result<serde_json::Value, String> {
    let url = format!("{WALLHAVEN_API_BASE}{path}");
    let client = http_client();
    let response = client
        .get(&url)
        .query(&params)
        .timeout(std::time::Duration::from_secs(20))
        .send()
        .await
        .map_err(|e| format!("Network error: {e}"))?;

    let status = response.status();
    if !status.is_success() {
        return Err(format!("Wallhaven API returned {status}"));
    }

    response
        .json::<serde_json::Value>()
        .await
        .map_err(|e| format!("Failed to parse API response: {e}"))
}

async fn download_bytes(url: &str) -> Result<(bytes::Bytes, String), String> {
    let client = http_client();
    let response = client
        .get(url)
        .timeout(std::time::Duration::from_secs(45))
        .send()
        .await
        .map_err(|e| format!("Network error: {e}"))?;

    if !response.status().is_success() {
        return Err(format!("Failed to download image ({})", response.status()));
    }

    let extension = url
        .rsplit('.')
        .next()
        .filter(|ext| ext.len() <= 4 && !ext.contains('/'))
        .unwrap_or("jpg")
        .to_string();

    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("Failed to read image data: {e}"))?;

    Ok((bytes, extension))
}

/// Use the same offline files and HTTP path as Set Wallpaper. Tauri can
/// transfer the encoded image as binary without base64 or JPEG conversion.
#[tauri::command]
async fn preview_wallpaper(
    app: tauri::AppHandle,
    id: String,
    url: String,
    refresh: bool,
) -> Result<tauri::ipc::Response, String> {
    if !valid_id(&id) || !url.starts_with("https://w.wallhaven.cc/full/") {
        return Err("Invalid wallpaper".into());
    }
    let (bytes, _) = if refresh {
        download_original(&url).await?
    } else {
        bytes_for(&app, &id, &url).await?
    };
    Ok(tauri::ipc::Response::new(bytes.to_vec()))
}

// IDesktopWallpaper::SetWallpaper refuses files under %LOCALAPPDATA% (returns
// ERROR_FILE_NOT_FOUND even though the file exists) but accepts anything under
// the Pictures folder, so the cache lives there instead of the OS cache dir.
fn cache_dir() -> Result<PathBuf, String> {
    let mut dir = dirs::picture_dir().ok_or("Could not resolve Pictures directory")?;
    dir.push("Wallery");
    dir.push(".cache");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create cache dir: {e}"))?;
    Ok(dir)
}

// No localized label here — the frontend builds "Monitor N" in whichever
// language is currently active from `index`, so this stays language-neutral.
#[derive(Serialize, Clone)]
struct MonitorInfo {
    id: String,
    index: i32,
    width: i32,
    height: i32,
}

/// Saves an image already cropped, resized, and color-adjusted client-side
/// (via a canvas 2D context, so the crop area and color filters both bake
/// into the pixels exactly as previewed), then either sets it as the
/// wallpaper (already an exact resolution match, so "fill" never has to
/// scale or letterbox it) or saves it to `save_folder`. `data_base64` is a
/// raw base64-encoded JPEG payload, no `data:...;base64,` prefix.
#[tauri::command]
async fn save_edited_wallpaper(
    app: tauri::AppHandle,
    id: String,
    data_base64: String,
    monitor: Option<String>,
    mode: String,
    save_folder: Option<String>,
) -> Result<String, String> {
    let bytes = base64::Engine::decode(&base64::engine::general_purpose::STANDARD, &data_base64)
        .map_err(|e| format!("Failed to decode image data: {e}"))?;

    let mut path = cache_dir()?;
    path.push(format!("{id}-edit.jpg"));
    std::fs::write(&path, &bytes).map_err(|e| format!("Failed to save image: {e}"))?;

    if mode == "save" {
        let dir = match save_folder {
            Some(f) => PathBuf::from(f),
            None => {
                let mut dir = dirs::picture_dir().ok_or("Could not resolve Pictures directory")?;
                dir.push("Wallery");
                dir
            }
        };
        std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create folder: {e}"))?;
        let mut dest = dir;
        dest.push(format!("wallhaven-{id}-edit.jpg"));
        std::fs::copy(&path, &dest).map_err(|e| format!("Failed to copy image: {e}"))?;
        return Ok(dest.to_string_lossy().to_string());
    }

    apply_wallpaper(&app, &path, monitor.as_deref(), "fill")?;
    Ok(path.to_string_lossy().to_string())
}

// ---- Durable copy of the app's localStorage -------------------------------
//
// WebView2 writes localStorage to disk lazily, and the app never closes its
// webview gracefully (the window only hides to the tray; Quit and a Windows
// shutdown end the process outright), so recent changes — a new favorite —
// could be gone on the next launch. The frontend mirrors every `wallery:*`
// key into this file as it changes and restores from it on startup.

fn storage_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve app data directory: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data directory: {e}"))?;
    Ok(dir.join("storage.json"))
}

#[tauri::command]
fn storage_load(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = storage_file(&app)?;
    match std::fs::read_to_string(&path) {
        Ok(data) => Ok(Some(data)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("Failed to read saved data: {e}")),
    }
}

/// Written to a temp file first and renamed over the old one, so a crash
/// mid-write leaves the previous copy intact rather than a truncated file.
#[tauri::command]
fn storage_save(app: tauri::AppHandle, data: String) -> Result<(), String> {
    let path = storage_file(&app)?;
    let tmp = path.with_extension("json.part");
    std::fs::write(&tmp, data.as_bytes()).map_err(|e| format!("Failed to save data: {e}"))?;
    std::fs::rename(&tmp, &path).map_err(|e| format!("Failed to save data: {e}"))?;
    Ok(())
}

// ---- Offline copy of favorites -------------------------------------------
//
// Every favorited wallpaper gets its thumbnail and full-size file copied to
// `<app local data>/favorites/`, named `<id>.thumb.<ext>` / `<id>.full.<ext>`.
// The webview reads them through the asset protocol (scope in tauri.conf.json),
// so favorites keep working when Wallhaven itself is down; un-favoriting
// deletes the files again.

fn favorites_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    let mut dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Could not resolve app data directory: {e}"))?;
    dir.push("favorites");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create favorites cache: {e}"))?;
    Ok(dir)
}

/// Wallhaven ids are short alphanumeric strings; anything else must never
/// reach a file name.
fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 32 && id.chars().all(|c| c.is_ascii_alphanumeric())
}

fn find_cached(dir: &std::path::Path, id: &str, kind: &str) -> Option<PathBuf> {
    let prefix = format!("{id}.{kind}.");
    std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .find(|entry| {
            let name = entry.file_name().to_string_lossy().to_string();
            name.starts_with(&prefix) && !name.ends_with(".part")
        })
        .map(|entry| entry.path())
}

fn read_cached_full(app: &tauri::AppHandle, id: &str) -> Option<(bytes::Bytes, String)> {
    if !valid_id(id) {
        return None;
    }
    let path = find_cached(&favorites_dir(app).ok()?, id, "full")?;
    let ext = path.extension()?.to_string_lossy().to_string();
    let data = std::fs::read(&path).ok()?;
    Some((bytes::Bytes::from(data), ext))
}

// Keep at most one original for a quick preview → set/save (or the
// reverse). Never hold the lock over a file read or a network request.
struct RecentImage {
    url: String,
    bytes: bytes::Bytes,
    extension: String,
}

static RECENT_IMAGE: std::sync::Mutex<Option<RecentImage>> = std::sync::Mutex::new(None);

async fn download_original(url: &str) -> Result<(bytes::Bytes, String), String> {
    let (bytes, extension) = download_bytes(url).await?;
    if bytes.len() <= 32 * 1024 * 1024 {
        if let Ok(mut slot) = RECENT_IMAGE.lock() {
            *slot = Some(RecentImage {
                url: url.to_owned(),
                bytes: bytes.clone(),
                extension: extension.clone(),
            });
        }
    }
    Ok((bytes, extension))
}

async fn bytes_for(app: &tauri::AppHandle, id: &str, url: &str) -> Result<(bytes::Bytes, String), String> {
    if let Ok(slot) = RECENT_IMAGE.lock() {
        if let Some(image) = slot.as_ref().filter(|image| image.url == url) {
            return Ok((image.bytes.clone(), image.extension.clone()));
        }
    }
    match read_cached_full(app, id) {
        Some(cached) => Ok(cached),
        None => download_original(url).await,
    }
}

#[derive(Serialize)]
struct CachedFavorite {
    id: String,
    thumb: Option<String>,
    full: Option<String>,
}

/// Downloads a favorite's thumbnail and full-size file (whichever isn't
/// already on disk).
#[tauri::command]
async fn cache_favorite(app: tauri::AppHandle, id: String, thumb_url: String, full_url: String) -> Result<(), String> {
    if !valid_id(&id) {
        return Err("Invalid wallpaper id".to_string());
    }
    let dir = favorites_dir(&app)?;
    for (kind, url) in [("thumb", thumb_url), ("full", full_url)] {
        if find_cached(&dir, &id, kind).is_some() {
            continue;
        }
        let (bytes, ext) = if kind == "full" {
            bytes_for(&app, &id, &url).await?
        } else {
            download_bytes(&url).await?
        };
        let tmp = dir.join(format!("{id}.{kind}.part"));
        std::fs::write(&tmp, &bytes).map_err(|e| format!("Failed to cache image: {e}"))?;
        std::fs::rename(&tmp, dir.join(format!("{id}.{kind}.{ext}"))).map_err(|e| format!("Failed to cache image: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn uncache_favorite(app: tauri::AppHandle, id: String) -> Result<(), String> {
    if !valid_id(&id) {
        return Ok(());
    }
    let dir = favorites_dir(&app)?;
    let prefix = format!("{id}.");
    for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        if entry.file_name().to_string_lossy().starts_with(&prefix) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
    Ok(())
}

/// Everything currently cached, as absolute file paths the frontend turns
/// into asset-protocol URLs. Half-written `.part` files are ignored.
#[tauri::command]
fn list_cached_favorites(app: tauri::AppHandle) -> Result<Vec<CachedFavorite>, String> {
    let dir = favorites_dir(&app)?;
    let mut map: HashMap<String, CachedFavorite> = HashMap::new();
    for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        let parts: Vec<&str> = name.split('.').collect();
        if parts.len() != 3 || parts[2] == "part" {
            continue;
        }
        let path = entry.path().to_string_lossy().to_string();
        let item = map.entry(parts[0].to_string()).or_insert_with(|| CachedFavorite {
            id: parts[0].to_string(),
            thumb: None,
            full: None,
        });
        match parts[1] {
            "thumb" => item.thumb = Some(path),
            "full" => item.full = Some(path),
            _ => {}
        }
    }
    Ok(map.into_values().collect())
}

/// Downloads a wallpaper and sets it as the Windows desktop background.
/// `monitor` is a device path from `list_monitors`, or `null`/omitted for all monitors.
/// `style` is one of: fill, fit, stretch, tile, center, span.
#[tauri::command]
async fn set_wallpaper(app: tauri::AppHandle, id: String, url: String, monitor: Option<String>, style: String) -> Result<(), String> {
    let (bytes, extension) = bytes_for(&app, &id, &url).await?;

    let mut path = cache_dir()?;
    path.push(format!("{id}.{extension}"));
    std::fs::write(&path, &bytes).map_err(|e| format!("Failed to save image: {e}"))?;

    apply_wallpaper(&app, &path, monitor.as_deref(), &style)
}

/// Downloads a wallpaper and sets it as the Windows lock screen picture.
#[tauri::command]
async fn set_lock_screen(app: tauri::AppHandle, id: String, url: String) -> Result<(), String> {
    let (bytes, extension) = bytes_for(&app, &id, &url).await?;

    let mut path = cache_dir()?;
    path.push(format!("{id}-lock.{extension}"));
    std::fs::write(&path, &bytes).map_err(|e| format!("Failed to save image: {e}"))?;

    tauri::async_runtime::spawn_blocking(move || apply_lock_screen(&app, &path))
        .await
        .map_err(|e| format!("Lock screen task failed: {e}"))?
}

#[cfg(target_os = "windows")]
fn apply_lock_screen(_app: &tauri::AppHandle, path: &PathBuf) -> Result<(), String> {
    use windows::core::HSTRING;
    use windows::core::Interface;
    use windows::Storage::{IStorageFile, StorageFile};
    use windows::System::UserProfile::LockScreen;
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

    unsafe {
        let init = CoInitializeEx(None, COINIT_MULTITHREADED);
        let result: Result<(), String> = (|| {
            let file = StorageFile::GetFileFromPathAsync(&HSTRING::from(path.to_string_lossy().as_ref()))
                .and_then(|op| op.get())
                .map_err(|e| format!("Failed to open image for the lock screen: {e}"))?;
            LockScreen::SetImageFileAsync(&file.cast::<IStorageFile>().map_err(|e| format!("Failed to open image for the lock screen: {e}"))?)
                .and_then(|op| op.get())
                .map_err(|e| format!("Failed to set the lock screen: {e}"))?;
            Ok(())
        })();

        if init.is_ok() {
            CoUninitialize();
        }
        result
    }
}

#[cfg(target_os = "android")]
fn apply_lock_screen(app: &tauri::AppHandle, path: &PathBuf) -> Result<(), String> {
    android::set_lock_wallpaper(app, &path.to_string_lossy())
}

#[cfg(not(any(target_os = "windows", target_os = "android")))]
fn apply_lock_screen(_app: &tauri::AppHandle, _path: &PathBuf) -> Result<(), String> {
    Err("Setting the lock screen is only supported on Windows and Android".to_string())
}

#[derive(Serialize)]
struct LatestRelease {
    tag: String,
    url: String,
    notes: String,
}

const RELEASES_API: &str = "https://api.github.com/repos/dmitrykirsh/wallery/releases/latest";

/// Latest published GitHub release — fetched from Rust so the webview never
/// deals with CORS or GitHub's required User-Agent.
#[tauri::command]
async fn fetch_latest_release() -> Result<LatestRelease, String> {
    let response = http_client()
        .get(RELEASES_API)
        .header("Accept", "application/vnd.github+json")
        .timeout(std::time::Duration::from_secs(10))
        .send()
        .await
        .map_err(|e| format!("Network error: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("GitHub returned {}", response.status()));
    }
    let json = response
        .json::<serde_json::Value>()
        .await
        .map_err(|e| format!("Failed to parse release info: {e}"))?;
    let text = |key: &str| json.get(key).and_then(|v| v.as_str()).unwrap_or_default().to_string();
    Ok(LatestRelease { tag: text("tag_name"), url: text("html_url"), notes: text("body") })
}

/// Downloads a wallpaper into the given folder (or Pictures/Wallery by default) and returns the saved path.
#[tauri::command]
async fn save_wallpaper(app: tauri::AppHandle, id: String, url: String, folder: Option<String>) -> Result<String, String> {
    let (bytes, extension) = bytes_for(&app, &id, &url).await?;

    let dir = match folder {
        Some(f) => PathBuf::from(f),
        None => {
            let mut dir = dirs::picture_dir().ok_or("Could not resolve Pictures directory")?;
            dir.push("Wallery");
            dir
        }
    };
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create folder: {e}"))?;

    let mut path = dir.clone();
    path.push(format!("wallhaven-{id}.{extension}"));
    std::fs::write(&path, &bytes).map_err(|e| format!("Failed to save image: {e}"))?;

    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
async fn list_monitors() -> Result<Vec<MonitorInfo>, String> {
    monitors_impl()
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}

/// Drops a widget window to the bottom of the Z-order — below every other
/// top-level window, but still above the desktop wallpaper/icons layer
/// (which is always behind everything regardless). Unlike reparenting into
/// the desktop's WorkerW, this never touches the window's parent, so it
/// can't break the layered/transparent rendering that trick did. It's a
/// one-shot placement, not a standing "always at the back" rule — call it
/// again (e.g. after the window is briefly focused) if something bumps it
/// forward.
#[cfg(target_os = "windows")]
#[tauri::command]
fn send_widget_to_back(app: tauri::AppHandle, label: String) -> Result<(), String> {
    use tauri::Manager;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{SetWindowPos, HWND_BOTTOM, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE};

    let window = app.get_webview_window(&label).ok_or_else(|| "Widget window not found".to_string())?;
    let raw_hwnd = window.hwnd().map_err(|e| format!("Failed to get window handle: {e}"))?;
    let target = HWND(raw_hwnd.0);

    unsafe {
        SetWindowPos(target, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE).map_err(|e| format!("SetWindowPos failed: {e}"))?;
    }
    Ok(())
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn send_widget_to_back(_app: tauri::AppHandle, _label: String) -> Result<(), String> {
    Ok(())
}

#[cfg(target_os = "windows")]
fn monitors_impl() -> Result<Vec<MonitorInfo>, String> {
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_APARTMENTTHREADED};
    use windows::Win32::UI::Shell::{DesktopWallpaper, IDesktopWallpaper};

    unsafe {
        let init = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let result: Result<Vec<MonitorInfo>, String> = (|| {
            let wallpaper: IDesktopWallpaper = CoCreateInstance(&DesktopWallpaper, None, CLSCTX_ALL)
                .map_err(|e| format!("Failed to create wallpaper COM object: {e}"))?;
            let count = wallpaper
                .GetMonitorDevicePathCount()
                .map_err(|e| format!("Failed to count monitors: {e}"))?;

            let mut monitors = Vec::new();
            for i in 0..count {
                if let Ok(mid) = wallpaper.GetMonitorDevicePathAt(i) {
                    let id = mid.to_string().unwrap_or_default();
                    let (width, height) = wallpaper
                        .GetMonitorRECT(mid)
                        .map(|rect| (rect.right - rect.left, rect.bottom - rect.top))
                        .unwrap_or((0, 0));
                    monitors.push(MonitorInfo { id, index: (i + 1) as i32, width, height });
                }
            }
            Ok(monitors)
        })();

        if init.is_ok() {
            CoUninitialize();
        }
        result
    }
}

#[cfg(not(target_os = "windows"))]
fn monitors_impl() -> Result<Vec<MonitorInfo>, String> {
    Ok(Vec::new())
}

#[cfg(target_os = "windows")]
pub fn apply_wallpaper(_app: &tauri::AppHandle, path: &PathBuf, monitor: Option<&str>, style: &str) -> Result<(), String> {
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_APARTMENTTHREADED};
    use windows::Win32::UI::Shell::{
        DesktopWallpaper, IDesktopWallpaper, DWPOS_CENTER, DWPOS_FILL, DWPOS_FIT, DWPOS_SPAN, DWPOS_STRETCH, DWPOS_TILE,
    };

    let position = match style {
        "fit" => DWPOS_FIT,
        "stretch" => DWPOS_STRETCH,
        "tile" => DWPOS_TILE,
        "center" => DWPOS_CENTER,
        "span" => DWPOS_SPAN,
        _ => DWPOS_FILL,
    };

    // The modern per-monitor-aware API (Windows 8+). Passing a null monitor id applies
    // the same picture to every monitor, which avoids the legacy SPI_SETDESKWALLPAPER
    // black-screen glitch on machines where wallpaper is managed per-monitor.
    unsafe {
        let init = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let result: Result<(), String> = (|| {
            let wallpaper: IDesktopWallpaper = CoCreateInstance(&DesktopWallpaper, None, CLSCTX_ALL)
                .map_err(|e| format!("Failed to create wallpaper COM object: {e}"))?;

            let hpath = HSTRING::from(path.to_string_lossy().as_ref());
            let hmonitor = monitor.map(HSTRING::from);
            let monitor_pcwstr = hmonitor.as_ref().map(|h| PCWSTR(h.as_ptr())).unwrap_or(PCWSTR::null());

            wallpaper
                .SetPosition(position)
                .map_err(|e| format!("Failed to set wallpaper position: {e}"))?;
            wallpaper
                .SetWallpaper(monitor_pcwstr, &hpath)
                .map_err(|e| format!("Failed to set wallpaper: {e}"))?;
            Ok(())
        })();

        if init.is_ok() {
            CoUninitialize();
        }
        result
    }
}

// `monitor`/`style` have no Android equivalent (single display, and the OS's
// own wallpaper scaling always crops-to-fill) — the crop tool already bakes
// the exact target resolution into the image, so both are ignored here.
#[cfg(target_os = "android")]
pub fn apply_wallpaper(app: &tauri::AppHandle, path: &PathBuf, _monitor: Option<&str>, _style: &str) -> Result<(), String> {
    android::set_home_wallpaper(app, &path.to_string_lossy())
}

#[cfg(not(any(target_os = "windows", target_os = "android")))]
pub fn apply_wallpaper(_app: &tauri::AppHandle, _path: &PathBuf, _monitor: Option<&str>, _style: &str) -> Result<(), String> {
    Err("Setting the wallpaper is only supported on Windows and Android".to_string())
}

/// The tray menu is native OS UI, outside the React app, so it can't read
/// the app's i18n dictionary directly — the frontend calls this (on load and
/// whenever the language changes) to rebuild it with translated text.
#[cfg(desktop)]
#[tauri::command]
fn set_tray_labels(app: tauri::AppHandle, show: String, quit: String) -> Result<(), String> {
    use tauri::menu::{Menu, MenuItem};

    let show_item = MenuItem::with_id(&app, "show", show, true, None::<&str>).map_err(|e| e.to_string())?;
    let quit_item = MenuItem::with_id(&app, "quit", quit, true, None::<&str>).map_err(|e| e.to_string())?;
    let menu = Menu::with_items(&app, &[&show_item, &quit_item]).map_err(|e| e.to_string())?;

    if let Some(tray) = app.tray_by_id("main-tray") {
        tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

// No system tray on Android — the frontend calls this unconditionally on
// load/language-change, so it stays a registered no-op command rather than
// making every call site branch on platform.
#[cfg(not(desktop))]
#[tauri::command]
fn set_tray_labels(_app: tauri::AppHandle, _show: String, _quit: String) -> Result<(), String> {
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(desktop)]
    use tauri::menu::{Menu, MenuItem};
    #[cfg(desktop)]
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    #[cfg(desktop)]
    use tauri::Manager;
    #[cfg(desktop)]
    use tauri::WindowEvent;

    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default();

    // Single-instance relaunch-focuses-existing-window and OS-level autostart
    // are desktop-only concepts (Android has its own task-launch semantics
    // and a WorkManager-driven background job instead of an autostart
    // registration) — see the Android port plan.
    #[cfg(desktop)]
    {
        builder = builder
            // A second launch (e.g. clicking the shortcut while the first copy is
            // sitting in the tray, or a copy left over from a crash) must not start
            // another process — each one spawned its own set of widget windows,
            // stacking them on top of each other. It just brings the existing
            // window forward instead.
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.show();
                    let _ = w.unminimize();
                    let _ = w.set_focus();
                }
            }))
            .plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                Some(vec!["--autostart".into()]),
            ));
    }

    #[cfg(target_os = "android")]
    {
        builder = builder.plugin(android::init());
    }

    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            api_get,
            set_wallpaper,
            set_lock_screen,
            save_wallpaper,
            cache_favorite,
            uncache_favorite,
            list_cached_favorites,
            fetch_latest_release,
            save_edited_wallpaper,
            list_monitors,
            quit_app,
            storage_load,
            storage_save,
            set_tray_labels,
            preview_wallpaper,
            send_widget_to_back
        ])
        .setup(|_app| {
            #[cfg(desktop)]
            {
                // English fallback until the frontend's first setTrayLabels call
                // (moments after launch) replaces it with the active UI language.
                let show_item = MenuItem::with_id(_app, "show", "Show Wallery", true, None::<&str>)?;
                let quit_item = MenuItem::with_id(_app, "quit", "Quit", true, None::<&str>)?;
                let menu = Menu::with_items(_app, &[&show_item, &quit_item])?;

                TrayIconBuilder::with_id("main-tray")
                    .icon(_app.default_window_icon().unwrap().clone())
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "show" => {
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.show();
                                let _ = w.set_focus();
                            }
                        }
                        "quit" => app.exit(0),
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                            let app = tray.app_handle();
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.show();
                                let _ = w.set_focus();
                            }
                        }
                    })
                    .build(_app)?;

                // The main window is created hidden (see tauri.conf.json) so a
                // normal launch can show it with no flash of an unstyled/empty
                // frame; autostart's whole point is to start quietly in the
                // tray, so it's the one case that skips this and stays hidden.
                let launched_via_autostart = std::env::args().any(|a| a == "--autostart");
                if !launched_via_autostart {
                    if let Some(w) = _app.get_webview_window("main") {
                        let _ = w.show();
                    }
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Desktop: closing the window hides it to the tray instead, so the
            // slideshow keeps running (see set_tray_labels/quit_app). Android
            // has no tray to hide to — the OS's own back-button/recents
            // handling is what backgrounds the app there, so this is a no-op
            // on that platform.
            #[cfg(desktop)]
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
            #[cfg(not(desktop))]
            let _ = (window, event);
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
