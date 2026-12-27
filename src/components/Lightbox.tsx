import { useDialog } from "../lib/useDialog";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { Tag, Wallpaper } from "../lib/types";
import { getWallpaper } from "../lib/api";
import WallpaperActions from "./WallpaperActions";
import { useOriginal } from "../lib/useOriginal";
import { RotateCw, SlidersHorizontal } from "lucide-react";
import EditPanel from "./EditPanel";
import ContextMenu, { type ContextMenuAction } from "./ContextMenu";
import { blockTag, bumpTagStatByName } from "../lib/recommendationEngine";
import { requireQuery, resolveSimilarQuery } from "../lib/similarSearch";
import { getCachedThumb, useFavoritesCacheVersion } from "../lib/favoritesCache";
import { useLang } from "../lib/LangContext";
import { isTauri, openInBrowser } from "../lib/tauri";
import { longPressHandlers, usePressState } from "../lib/useLongPress";

const VIEW_MIN_ZOOM = 1;
const VIEW_MAX_ZOOM = 5;

interface Props {
  wallpaper: Wallpaper;
  apiKey: string;
  favorite: boolean;
  hasMultiple: boolean;
  /** Tag names already starred for recommendation favorites. */
  favoriteTags: string[];
  /** Toggles a tag in the recommendation-favorites list; returns the new starred state. */
  onToggleFavoriteTag: (tag: string) => boolean;
  /** Whether Settings → "use custom tags for recommendations" is currently
   * on — decides which toast wording to show after adding a tag. */
  myTagsEnabled: boolean;
  nsfwAllowed: boolean;
  sketchyAllowed: boolean;
  onClose: () => void;
  onNext: () => void;
  onPrev: () => void;
  onTagClick: (tag: string) => void;
  /** Runs the resolved "similar" query through the normal search flow. */
  onFindSimilar: (query: string) => void;
  onToggleFavorite: (wallpaper: Wallpaper) => void;
  onToast: (message: string) => void;
}

export default function Lightbox({
  wallpaper,
  apiKey,
  favorite,
  hasMultiple,
  favoriteTags,
  onToggleFavoriteTag,
  myTagsEnabled,
  nsfwAllowed,
  sketchyAllowed,
  onClose,
  onNext,
  onPrev,
  onTagClick,
  onFindSimilar,
  onToggleFavorite,
  onToast,
}: Props) {
  const [editOpen, setEditOpen] = useState(false);
  const original = useRef<HTMLImageElement>(null);
  const dialog = useDialog(editOpen ? () => setEditOpen(false) : onClose);
  const { t } = useLang();
  const [detail, setDetail] = useState<Wallpaper>(wallpaper);
  const preview = useOriginal(wallpaper);
  const thumb = getCachedThumb(wallpaper.id) ??
    (wallpaper.dimension_x >= wallpaper.dimension_y ? wallpaper.thumbs.large : wallpaper.thumbs.original);

  const [tagMenu, setTagMenu] = useState<{ tag: Tag; pos: { x: number; y: number } } | null>(null);
  const tagPressState = usePressState();
  const [findingSimilar, setFindingSimilar] = useState(false);
  const [similarPickerOpen, setSimilarPickerOpen] = useState(false);
  const [pickedTags, setPickedTags] = useState<string[]>([]);
  useFavoritesCacheVersion();

  const [viewZoom, setViewZoom] = useState(1);
  const [viewPan, setViewPan] = useState({ x: 0, y: 0 });
  const viewDragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);
  const viewContainerRef = useRef<HTMLDivElement>(null);
  const pinchPointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStart = useRef<{ dist: number; zoom: number; pan: { x: number; y: number } } | null>(null);

  function clampViewPan(p: { x: number; y: number }, zoom: number) {
    const el = viewContainerRef.current;
    const maxX = el ? (el.clientWidth * (zoom - 1)) / 2 : 0;
    const maxY = el ? (el.clientHeight * (zoom - 1)) / 2 : 0;
    return { x: Math.min(maxX, Math.max(-maxX, p.x)), y: Math.min(maxY, Math.max(-maxY, p.y)) };
  }

  // Ctrl + wheel zooms the main preview in and out, keeping whatever point
  // is under the cursor fixed in place — a plain wheel keeps scrolling the
  // page as normal, only the modifier repurposes it for zoom.
  function onViewWheel(e: WheelEvent) {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const el = viewContainerRef.current;
    const nextZoom = Math.min(VIEW_MAX_ZOOM, Math.max(VIEW_MIN_ZOOM, viewZoom * (1 - e.deltaY * 0.0015)));
    if (el) {
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left - rect.width / 2;
      const cy = e.clientY - rect.top - rect.height / 2;
      setViewPan(
        clampViewPan(
          {
            x: cx - (cx - viewPan.x) * (nextZoom / viewZoom),
            y: cy - (cy - viewPan.y) * (nextZoom / viewZoom),
          },
          nextZoom,
        ),
      );
    }
    setViewZoom(nextZoom);
  }

  // React wheel handlers are passive, so they cannot suppress WebView zoom.
  useEffect(() => {
    const el = viewContainerRef.current;
    el?.addEventListener("wheel", onViewWheel, { passive: false });
    return () => el?.removeEventListener("wheel", onViewWheel);
  }, [viewZoom, viewPan]);

  function pinchDistance() {
    const pts = [...pinchPointers.current.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  function onViewPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "touch") {
      pinchPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinchPointers.current.size === 2) {
        viewDragRef.current = null;
        pinchStart.current = { dist: pinchDistance(), zoom: viewZoom, pan: viewPan };
        return;
      }
    }
    if (viewZoom <= 1 || pinchPointers.current.size >= 2) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    viewDragRef.current = { startX: e.clientX, startY: e.clientY, panX: viewPan.x, panY: viewPan.y };
  }
  function onViewPointerMove(e: React.PointerEvent) {
    if (e.pointerType === "touch" && pinchPointers.current.has(e.pointerId)) {
      pinchPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pinchStart.current && pinchPointers.current.size === 2) {
      const dist = pinchDistance();
      if (dist > 0 && pinchStart.current.dist > 0) {
        const nextZoom = Math.min(
          VIEW_MAX_ZOOM,
          Math.max(VIEW_MIN_ZOOM, pinchStart.current.zoom * (dist / pinchStart.current.dist)),
        );
        setViewZoom(nextZoom);
        setViewPan(clampViewPan(pinchStart.current.pan, nextZoom));
      }
      return;
    }
    if (!viewDragRef.current) return;
    const dx = e.clientX - viewDragRef.current.startX;
    const dy = e.clientY - viewDragRef.current.startY;
    setViewPan(clampViewPan({ x: viewDragRef.current.panX + dx, y: viewDragRef.current.panY + dy }, viewZoom));
  }
  function onViewPointerUp(e: React.PointerEvent) {
    pinchPointers.current.delete(e.pointerId);
    if (pinchPointers.current.size < 2) pinchStart.current = null;
    viewDragRef.current = null;
  }

  async function findSimilar() {
    if (findingSimilar) return;
    setFindingSimilar(true);
    try {
      const query = await resolveSimilarQuery(detail, {
        apiKey,
        categories: { general: true, anime: true, people: true },
        purities: { sfw: true, sketchy: sketchyAllowed, nsfw: nsfwAllowed },
      });
      if (query) {
        onFindSimilar(query);
      } else {
        onToast(t("lightbox.noSimilar"));
      }
    } finally {
      setFindingSimilar(false);
    }
  }

  function togglePickedTag(name: string) {
    setPickedTags((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  }

  function searchByPickedTags() {
    if (pickedTags.length === 0) return;
    onFindSimilar(requireQuery(pickedTags));
  }

  function tagMenuActions(tag: Tag): ContextMenuAction[] {
    const isMyTag = favoriteTags.includes(tag.name);
    return [
      {
        label: isMyTag ? t("tag.removeFromMyTags") : t("tag.addToMyTags"),
        onClick: () => {
          const nowAdded = onToggleFavoriteTag(tag.name);
          if (!nowAdded) {
            onToast(t("tag.favRemoved"));
          } else {
            onToast(myTagsEnabled ? t("tag.favAdded") : t("tag.favAddedDisabled"));
          }
        },
      },
      {
        label: t("tag.showMore"),
        onClick: () => {
          bumpTagStatByName(tag.name, "more");
          onToast(t("toast.recommendMore"));
        },
      },
      {
        label: t("tag.showLess"),
        onClick: () => {
          bumpTagStatByName(tag.name, "less");
          onToast(t("toast.recommendLess"));
        },
      },
      {
        label: t("tag.blockTag"),
        danger: true,
        onClick: () => {
          blockTag(tag.name);
          onToast(`${t("tag.blocked")}: #${tag.name}`);
        },
      },
    ];
  }

  useEffect(() => {
    let active = true;
    getWallpaper(wallpaper.id, apiKey)
      .then((result) => { if (active && result.id === wallpaper.id) setDetail(result); })
      .catch(() => {});
    return () => { active = false; };
  }, [wallpaper.id, apiKey]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (editOpen || e.defaultPrevented || e.target instanceof HTMLInputElement || document.querySelector("[data-action-menu]")) return;
      if (e.key === "ArrowRight" && hasMultiple) onNext();
      if (e.key === "ArrowLeft" && hasMultiple) onPrev();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [editOpen, onClose, onNext, onPrev, hasMultiple]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6" onClick={onClose}>
      <motion.div
        ref={dialog} tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
        role="dialog" aria-modal="true" aria-label={detail.resolution} className="viewer glass-strong" data-edit={editOpen}
      >
        <div
          ref={viewContainerRef}
          className="relative flex flex-1 items-center justify-center overflow-hidden touch-none"
          style={{ background: "var(--color-bg)", cursor: viewZoom > 1 ? (viewDragRef.current ? "grabbing" : "grab") : undefined }}
          onPointerDown={onViewPointerDown}
          onPointerMove={onViewPointerMove}
          onPointerUp={onViewPointerUp}
          onPointerLeave={onViewPointerUp}
        >
          {!preview.loaded && (
            <img src={thumb}
              alt="" draggable={false} className="absolute inset-0 h-full w-full object-contain"
              onError={(e) => {
                const fallback = thumb === wallpaper.thumbs.large ? wallpaper.thumbs.original : wallpaper.thumbs.large;
                if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
              }}
            />
          )}
          {preview.src && (
            <img
              ref={original}
              key={preview.src}
              src={preview.src}
              alt={wallpaper.id}
              onLoad={preview.onLoad}
              onError={preview.onError}
              crossOrigin={isTauri() ? "anonymous" : undefined}
              fetchPriority="high"
              decoding="async"
              draggable={false}
              className="relative h-full w-full object-contain"
              style={{
                opacity: preview.loaded ? 1 : 0,

                transform: viewZoom > 1 ? `translate(${viewPan.x}px, ${viewPan.y}px) scale(${viewZoom})` : undefined,
              }}
            />
          )}
          {!preview.loaded && (
            <div className="viewer-progress" role="status">
              {!preview.failed && <span className="busy-ring" />}
              {preview.failed ? t("preview.unavailable") : t("preview.loading")}
              {preview.failed && <button type="button" className="pointer-events-auto text-accent" onClick={preview.reload}>{t("apiDown.retry")}</button>}
            </div>
          )}
          <button type="button" className="photo-tool absolute right-3 top-3 z-10" onClick={preview.reload}
            aria-label={t("crop.forceReload")} title={t("crop.forceReload")}><RotateCw size={17} /></button>
          {hasMultiple && (
            <>
              <button
                type="button"
                onClick={onPrev}
                aria-label={t("lightbox.prev")}
                className="absolute left-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full shadow-lg transition-colors"
                style={{ background: "rgba(10,12,17,0.75)", color: "var(--color-ink)" }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label={t("lightbox.next")}
                className="absolute right-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full shadow-lg transition-colors"
                style={{ background: "rgba(10,12,17,0.75)", color: "var(--color-ink)" }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </>
          )}
        </div>

        <div className="viewer-info">
          <div className="viewer-heading">
            <span className="font-semibold text-heading" style={{ color: "var(--color-ink)" }}>
              {detail.resolution.replace("x", " × ")}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => openInBrowser(`https://wallhaven.cc/w/${detail.id}`)}
                aria-label={t("lightbox.openInBrowser")}
                title={t("lightbox.openInBrowser")}
                style={{ color: "var(--color-ink-muted)" }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M15 3h6v6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M10 14 21 3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <button type="button" aria-pressed={favorite} onClick={() => onToggleFavorite(detail)} aria-label={t(favorite ? "lightbox.removeFavorite" : "lightbox.favoriteHint")} title={t(favorite ? "lightbox.removeFavorite" : "lightbox.favoriteHint")}>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill={favorite ? "var(--color-favorite)" : "none"}
                  stroke={favorite ? "var(--color-favorite)" : "var(--color-ink-muted)"}
                  strokeWidth="2"
                >
                  <path d="M12 21s-7.5-4.6-10-9.3C0.3 8 1.7 4 5.6 3.2 8 2.7 10.4 4 12 6.3 13.6 4 16 2.7 18.4 3.2 22.3 4 23.7 8 22 11.7 19.5 16.4 12 21 12 21Z" />
                </svg>
              </button>
              <button type="button" onClick={onClose} aria-label={t("lightbox.close")} className="text-sm" style={{ color: "var(--color-ink-muted)" }}>
                ✕
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs" style={{ color: "var(--color-ink-muted)" }}>
            <span className="rounded-md border px-2 py-1 capitalize" style={{ borderColor: "var(--color-border)" }}>
              {t(`filter.${detail.category}`)}
            </span>
            <span className="rounded-md border px-2 py-1 uppercase" style={{ borderColor: "var(--color-border)" }}>
              {detail.purity}
            </span>
            <span className="rounded-md border px-2 py-1" style={{ borderColor: "var(--color-border)" }}>
              {(detail.file_size / 1024 / 1024).toFixed(1)} {t("unit.mb")}
            </span>
          </div>

          <WallpaperActions wallpaper={detail} onToast={onToast} size="md" fill />
          {isTauri() && <button className="studio-btn studio-open" type="button" disabled={!preview.loaded}
            onClick={() => setEditOpen(true)} title={preview.loaded ? undefined : t(preview.failed ? "lightbox.notLoaded" : "empty.loading")}>
            <SlidersHorizontal size={16} />{t("studio.open")}
          </button>}

          <div className="flex shrink-0 gap-1.5">
            <button
              onClick={findSimilar}
              disabled={findingSimilar}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-2 text-sm"
              style={{ borderColor: "var(--color-border)", color: "var(--color-ink)" }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="10" cy="10" r="6.5" />
                <path d="M15 15l5 5" strokeLinecap="round" />
              </svg>
              {findingSimilar ? t("lightbox.findingSimilar") : t("lightbox.findSimilar")}
            </button>
            <button
              type="button"
              onClick={() => setSimilarPickerOpen((o) => !o)}
              aria-expanded={similarPickerOpen}
              aria-label={t("lightbox.similarSettings")}
              title={t("lightbox.similarSettings")}
              className="flex w-10 shrink-0 items-center justify-center rounded-lg border transition-colors"
              style={{
                borderColor: similarPickerOpen ? "var(--color-accent)" : "var(--color-border)",
                color: similarPickerOpen ? "var(--color-accent)" : "var(--color-ink-muted)",
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 7h9M17 7h3M4 17h3M11 17h9" strokeLinecap="round" />
                <circle cx="15" cy="7" r="2.2" />
                <circle cx="9" cy="17" r="2.2" />
              </svg>
            </button>
          </div>

          {similarPickerOpen && (
            <div className="flex shrink-0 flex-col gap-2.5 rounded-xl border p-3" style={{ borderColor: "var(--color-border)", background: "var(--color-surface)" }}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs" style={{ color: "var(--color-ink-muted)" }}>
                  {(detail.tags ?? []).length > 0 ? t("lightbox.similarPick") : t("lightbox.similarNoTags")}
                </p>
                {pickedTags.length > 0 && (
                  <button type="button" onClick={() => setPickedTags([])} className="shrink-0 text-xs underline" style={{ color: "var(--color-ink-faint)" }}>
                    {t("lightbox.similarClear")}
                  </button>
                )}
              </div>
              <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
                {(detail.tags ?? []).map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => togglePickedTag(tag.name)}
                    aria-pressed={pickedTags.includes(tag.name)}
                    className="chip !px-2 !py-1 !text-xs"
                    data-active={pickedTags.includes(tag.name)}
                  >
                    #{tag.name}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={searchByPickedTags}
                disabled={pickedTags.length === 0}
                className="w-full rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-40"
                style={{ background: "var(--gradient-accent)", color: "var(--color-accent-ink)" }}
              >
                {t("lightbox.similarSearch")}
                {pickedTags.length > 0 ? ` (${pickedTags.length})` : ""}
              </button>
            </div>
          )}

          <div className="flex shrink-0 flex-wrap gap-1.5">
            {(detail.tags ?? []).map((tag) => (
              <motion.button
                key={tag.id}
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => onTagClick(tag.name)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setTagMenu({ tag, pos: { x: e.clientX, y: e.clientY } });
                }}
                {...longPressHandlers(tagPressState, (pos) => setTagMenu({ tag, pos }))}
                title={t("tag.hint")}
                className="flex cursor-pointer items-center gap-1 rounded-full border px-2 py-1 text-xs transition-colors"
                style={{ borderColor: "var(--color-border)", color: "var(--color-ink-muted)" }}
              >
                #{tag.name}
              </motion.button>
            ))}
          </div>

          <ContextMenu pos={tagMenu?.pos ?? null} actions={tagMenu ? tagMenuActions(tagMenu.tag) : []} onClose={() => setTagMenu(null)} />

        </div>
        {editOpen && original.current && (
          <EditPanel wallpaper={detail} source={original.current} onToast={onToast} onBack={() => setEditOpen(false)} onClose={onClose} />
        )}
      </motion.div>
    </div>
  );
}
