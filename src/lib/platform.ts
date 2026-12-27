import { isTauri } from "./tauri";

/** True on the Android build (Tauri mobile), where several desktop-only
 * concepts don't apply: multi-monitor targeting, OS-level autostart, the
 * system tray, and force-quitting the app. Cached at module load since the
 * OS never changes within a running session. */
export const isAndroid: boolean =
  isTauri() && typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);

/** True on any desktop Tauri build (Windows today; excludes Android and the
 * plain-web dev/preview build). */
export const isDesktopTauri: boolean = isTauri() && !isAndroid;
