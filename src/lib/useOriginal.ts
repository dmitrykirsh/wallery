import { useEffect, useState } from "react";
import { isTauri, previewWallpaper } from "./tauri";
import type { Wallpaper } from "./types";

// The viewer is keyed by wallpaper id. Its thumbnail stays visible while
// either the native download or the direct browser fallback is decoding.
export function useOriginal({ id, path, file_type }: Wallpaper) {
  const [attempt, setAttempt] = useState(0);
  const [src, setSrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    let objectUrl: string | undefined;
    if (isTauri()) {
      previewWallpaper(id, path, file_type, attempt > 0)
        .then((blob) => {
          if (disposed) return;
          objectUrl = URL.createObjectURL(blob);
          setSrc(objectUrl);
        })
        .catch(() => { if (!disposed) setSrc(path); });
    } else {
      setSrc(path);
    }
    return () => {
      disposed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, path, file_type, attempt]);

  function onError() {
    if (src !== path) setSrc(path);
    else setFailed(true);
  }

  useEffect(() => {
    if (!src || loaded || failed) return;
    const timeout = setTimeout(onError, 20000);
    return () => clearTimeout(timeout);
  }, [src, loaded, failed]);

  function reload() {
    setLoaded(false);
    setFailed(false);
    setSrc(null);
    setAttempt((n) => n + 1);
  }

  return { src, loaded, failed, reload, onError, onLoad: () => { setLoaded(true); setFailed(false); } };
}
