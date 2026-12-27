//! In-app Tauri mobile plugin bridging Rust to Android's `WallpaperManager`.
//! The Kotlin side lives at
//! `gen/android/app/src/main/java/com/dkirs/wallery/wallpaper/WallpaperPlugin.kt`
//! — registered here by package + class name, not a separate published
//! plugin crate, since it's only ever used by this app.

use serde::Serialize;
use tauri::{
    plugin::{Builder as PluginBuilder, PluginHandle, TauriPlugin},
    AppHandle, Manager, Runtime,
};

const PLUGIN_IDENTIFIER: &str = "com.dkirs.wallery.wallpaper";
const PLUGIN_CLASS: &str = "WallpaperPlugin";

#[derive(Serialize)]
struct SetWallpaperArgs<'a> {
    path: &'a str,
    /// "home" or "lock" — WallpaperManager.FLAG_SYSTEM vs FLAG_LOCK.
    target: &'a str,
}

struct WallpaperHandle<R: Runtime>(PluginHandle<R>);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    PluginBuilder::new("wallery-wallpaper")
        .setup(|app, api| {
            let handle = api.register_android_plugin(PLUGIN_IDENTIFIER, PLUGIN_CLASS)?;
            app.manage(WallpaperHandle(handle));
            Ok(())
        })
        .build()
}

fn set(app: &AppHandle, path: &str, target: &str) -> Result<(), String> {
    app.state::<WallpaperHandle<tauri::Wry>>()
        .0
        .run_mobile_plugin::<()>("setWallpaper", SetWallpaperArgs { path, target })
        .map_err(|e| e.to_string())
}

pub fn set_home_wallpaper(app: &AppHandle, path: &str) -> Result<(), String> {
    set(app, path, "home")
}

pub fn set_lock_wallpaper(app: &AppHandle, path: &str) -> Result<(), String> {
    set(app, path, "lock")
}
