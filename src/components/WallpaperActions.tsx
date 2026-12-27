import { useEffect, useRef, useState } from "react";
import { Download, Monitor } from "lucide-react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import type { Wallpaper } from "../lib/types";
import { setWallpaper, setLockScreen, saveWallpaper, pickFolder, type WallpaperStyle } from "../lib/tauri";
import { useMonitors } from "../lib/useMonitors";
import { loadWallpaperPrefs, saveWallpaperPrefs } from "../lib/wallpaperPrefs";
import { useLang } from "../lib/LangContext";

const STYLES: WallpaperStyle[] = ["fill", "fit", "stretch", "span", "center", "tile"];
const MARGIN = 10;

interface Props {
  wallpaper: Wallpaper;
  onToast: (message: string) => void;
  size?: "sm" | "md";
  /** Make the Set/Download buttons split the row evenly instead of hugging
   * the right edge — keeps them visually stable when the label's width
   * changes across languages (a right-anchored row jumps left/right). */
  fill?: boolean;
}

interface MenuPos {
  top: number;
  left: number;
  origin: "top" | "bottom";
}

function computeMenuPos(trigger: HTMLElement, estWidth: number, estHeight: number): MenuPos {
  const rect = trigger.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom;
  const spaceAbove = rect.top;
  const openDown = spaceBelow >= estHeight + MARGIN || spaceBelow >= spaceAbove;

  const top = openDown
    ? Math.min(rect.bottom + 8, window.innerHeight - estHeight - MARGIN)
    : Math.max(rect.top - estHeight - 8, MARGIN);

  let left = rect.right - estWidth;
  left = Math.max(MARGIN, Math.min(left, window.innerWidth - estWidth - MARGIN));

  return { top: Math.max(MARGIN, top), left, origin: openDown ? "top" : "bottom" };
}

export default function WallpaperActions({ wallpaper, onToast, size = "sm", fill = false }: Props) {
  const monitors = useMonitors();
  const { t } = useLang();
  const [prefs, setPrefs] = useState(() => loadWallpaperPrefs());
  const [open, setOpen] = useState<"set" | "save" | null>(null);
  const [menuPos, setMenuPos] = useState<MenuPos | null>(null);
  const [busy, setBusy] = useState<"set" | "save" | "lock" | null>(null);
  const [folder, setFolder] = useState<string | null>(prefs.saveFolder);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    if (menu) {
      menu.style.maxHeight = `${window.innerHeight - menu.offsetTop - MARGIN}px`;
      menu.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    }
    function onDocClick(e: MouseEvent) {
      if (
        ref.current &&
        !ref.current.contains(e.target as Node) &&
        menuRef.current &&
        !menuRef.current.contains(e.target as Node)
      ) {
        setOpen(null);
      }
    }
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      ref.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
      setOpen(null);
    }
    function onResize() { setOpen(null); }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", dismiss, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", dismiss, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  function toggleMenu(which: "set" | "save") {
    if (open === which) {
      setOpen(null);
      return;
    }
    if (ref.current) {
      const estHeight = which === "set" ? 60 + monitors.length * 34 + STYLES.length * 15 + 165 : 140;
      setMenuPos(computeMenuPos(ref.current, which === "set" ? 224 : 256, estHeight));
    }
    setOpen(which);
  }

  function updatePrefs(next: Partial<typeof prefs>) {
    const merged = { ...prefs, ...next };
    setPrefs(merged);
    saveWallpaperPrefs(merged);
  }

  async function applySet() {
    setBusy("set");
    try {
      await setWallpaper(wallpaper.id, wallpaper.path, prefs.monitor, prefs.style);
      onToast(t("toast.wallpaperSet"));
      setOpen(null);
    } catch (err) {
      onToast(String(err));
    } finally {
      setBusy(null);
    }
  }

  async function applyLock() {
    setBusy("lock");
    try {
      await setLockScreen(wallpaper.id, wallpaper.path);
      onToast(t("toast.lockSet"));
      setOpen(null);
    } catch (err) {
      onToast(String(err));
    } finally {
      setBusy(null);
    }
  }

  async function applySave(targetFolder: string | null) {
    setBusy("save");
    try {
      const path = await saveWallpaper(wallpaper.id, wallpaper.path, targetFolder);
      onToast(`${t("toast.saved")}: ${path}`);
      setOpen(null);
    } catch (err) {
      onToast(String(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleChooseFolder() {
    const picked = await pickFolder();
    if (picked) {
      setFolder(picked);
      updatePrefs({ saveFolder: picked });
    }
  }

  const pad = size === "sm" ? "px-1.5 py-1 text-xs" : "px-4 py-2 text-sm";
  const containerClass = fill ? "flex w-full gap-1.5" : "relative flex flex-wrap justify-end gap-1.5";
  const btnWrapClass = fill ? "flex flex-1 overflow-hidden rounded-lg" : "flex overflow-hidden rounded-lg";
  const labelClass = fill ? "flex-1 text-center font-medium" : "font-medium";

  return (
    <div ref={ref} className={`action-pair ${size} ${fill ? "wide" : ""} ${containerClass}`} onClick={(e) => e.stopPropagation()}>
      <motion.div whileTap={{ scale: 0.96 }} className={btnWrapClass} style={{ background: "var(--gradient-accent)" }}>
        <button type="button" onClick={applySet} disabled={!!busy} aria-label={t("action.set")} title={t("action.set")} className={`${labelClass} ${pad}`} style={{ color: "var(--color-accent-ink)" }}>
          {busy === "set" ? <span className="busy-ring" /> : <Monitor size={17} />}
          <span className="action-text">{busy === "set" ? t("action.setting") : t("action.set")}</span>
        </button>
        <button
          type="button"
          aria-expanded={open === "set"}
          onClick={() => toggleMenu("set")}
          aria-label={t("menu.monitor")}
          className="flex items-center border-l px-1.5"
          style={{ borderColor: "rgba(0,0,0,0.15)", color: "var(--color-accent-ink)" }}
        >
          <svg width="10" height="10" viewBox="0 0 10 10">
            <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          </svg>
        </button>
      </motion.div>

      <motion.div whileTap={{ scale: 0.96 }} className={`glass ${btnWrapClass}`}>
        <button type="button" onClick={() => applySave(folder)} disabled={!!busy} aria-label={t("action.download")} title={t("action.download")} className={`${labelClass} ${pad}`} style={{ color: "var(--color-ink)" }}>
          {busy === "save" ? <span className="busy-ring" /> : <Download size={17} />}
          <span className="action-text">{busy === "save" ? t("action.downloading") : t("action.download")}</span>
        </button>
        <button
          type="button"
          aria-expanded={open === "save"}
          onClick={() => toggleMenu("save")}
          aria-label={t("menu.folder")}
          className="flex items-center border-l px-1.5"
          style={{ borderColor: "var(--color-border)", color: "var(--color-ink)" }}
        >
          <svg width="10" height="10" viewBox="0 0 10 10">
            <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          </svg>
        </button>
      </motion.div>

      {open === "set" &&
        menuPos &&
        createPortal(
          <motion.div
            ref={menuRef}
            data-action-menu=""
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.94, y: menuPos.origin === "top" ? -6 : 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="glass-strong fixed max-h-[85dvh] overflow-y-auto z-[100] w-56 rounded-2xl p-3 text-left"
            style={{ top: menuPos.top, left: menuPos.left }}
          >
            <p className="mb-1.5 text-xs font-medium uppercase" style={{ color: "var(--color-ink-faint)" }}>
              {t("menu.monitor")}
            </p>
            <div className="mb-3 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => updatePrefs({ monitor: null })} className="chip" data-active={prefs.monitor === null}>
                {t("menu.all")}
              </button>
              {monitors.map((m) => (
                <button key={m.id} type="button" onClick={() => updatePrefs({ monitor: m.id })} className="chip" data-active={prefs.monitor === m.id}>
                  {t("monitor.label")} {m.index}
                </button>
              ))}
            </div>

            <p className="mb-1.5 text-xs font-medium uppercase" style={{ color: "var(--color-ink-faint)" }}>
              {t("menu.fillStyle")}
            </p>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {STYLES.map((s) => (
                <button key={s} type="button" onClick={() => updatePrefs({ style: s })} className="chip" data-active={prefs.style === s}>
                  {t(`style.${s}` as const)}
                </button>
              ))}
            </div>

            <button
              onClick={applySet}
              className="w-full rounded-lg py-1.5 text-sm font-medium"
              style={{ background: "var(--gradient-accent)", color: "var(--color-accent-ink)" }}
            >
              {t("action.apply")}
            </button>

            <button
              type="button"
              onClick={applyLock}
              disabled={busy === "lock"}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-sm"
              style={{ borderColor: "var(--color-border)", color: "var(--color-ink)" }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="5" y="11" width="14" height="9" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" strokeLinecap="round" />
              </svg>
              {busy === "lock" ? t("action.settingLock") : t("action.setLock")}
            </button>
          </motion.div>,
          document.body,
        )}

      {open === "save" &&
        menuPos &&
        createPortal(
          <motion.div
            ref={menuRef}
            data-action-menu=""
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.94, y: menuPos.origin === "top" ? -6 : 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="glass-strong fixed max-h-[85dvh] overflow-y-auto z-[100] w-64 rounded-2xl p-3 text-left"
            style={{ top: menuPos.top, left: menuPos.left }}
          >
            <p className="mb-1.5 text-xs font-medium uppercase" style={{ color: "var(--color-ink-faint)" }}>
              {t("menu.folder")}
            </p>
            <p className="mb-2 truncate text-sm" style={{ color: "var(--color-ink-muted)" }} title={folder ?? undefined}>
              {folder ?? t("settings.defaultFolder")}
            </p>
            <div className="flex gap-2">
              <button
                onClick={handleChooseFolder}
                className="flex-1 rounded-lg border py-1.5 text-sm"
                style={{ borderColor: "var(--color-border)", color: "var(--color-ink)" }}
              >
                {t("action.choose")}
              </button>
              <button
                onClick={() => applySave(folder)}
                className="flex-1 rounded-lg py-1.5 text-sm font-medium"
                style={{ background: "var(--gradient-accent)", color: "var(--color-accent-ink)" }}
              >
                {t("action.save")}
              </button>
            </div>
          </motion.div>,
          document.body,
        )}
    </div>
  );
}
