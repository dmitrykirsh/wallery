import { useEffect, useRef, useState } from "react";
import type { Wallpaper } from "../lib/types";
import WallpaperCard from "./WallpaperCard";
import type { ContextMenuAction } from "./ContextMenu";
import { useLang } from "../lib/LangContext";
import { ChevronLeft, ChevronRight, ArrowUpRight } from "lucide-react";

interface Props {
  title: string;
  wallpapers: Wallpaper[];
  loading?: boolean;
  loadingMore?: boolean;
  /** Fired when the user scrolls near the right edge — lets the row load more items. */
  onReachEnd?: () => void;
  /** When set, the title becomes clickable (e.g. a "#tag" row title runs that tag's search). */
  onTitleClick?: () => void;
  /** When set, right-clicking a card in this row shows these actions. */
  contextMenuActions?: (wallpaper: Wallpaper) => ContextMenuAction[];
  isFavorite: (id: string) => boolean;
  onOpen: (wallpaper: Wallpaper, list: Wallpaper[]) => void;
  onToggleFavorite: (wallpaper: Wallpaper) => void;
  onToast: (message: string) => void;
}

export default function WallpaperRow({
  title,
  wallpapers,
  loading,
  loadingMore,
  onReachEnd,
  onTitleClick,
  contextMenuActions,
  isFavorite,
  onOpen,
  onToggleFavorite,
  onToast,
}: Props) {
  const { t } = useLang();
  const scrollerRef = useRef<HTMLDivElement>(null);

  const [edges, setEdges] = useState({ start: true, end: false });
  function scrollBy(direction: number) {
    const row = scrollerRef.current;
    if (!row) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gap = parseFloat(getComputedStyle(row).columnGap);
    row.scrollBy({ left: direction * (row.clientWidth + gap), behavior: reduce ? "instant" : "smooth" });
  }

  function updateEdges() {
    const el = scrollerRef.current;
    if (!el) return;
    const start = el.scrollLeft < 1;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
    setEdges((prev) => start === prev.start && end === prev.end ? prev : { start, end });
  }
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateEdges();
    const observer = new ResizeObserver(updateEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [wallpapers.length, loading]);

  function handleScroll() {
    updateEdges();
    const el = scrollerRef.current;
    if (!el || !onReachEnd) return;
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 400) onReachEnd();
  }

  // Lets the row scroll horizontally with a plain vertical mouse wheel while
  // hovered. React's onWheel is passive, so preventDefault has to happen via
  // a manually-attached non-passive listener instead. Runs unconditionally
  // (before the early return below) so hook order never changes between renders.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        // At either end of the row the wheel goes back to scrolling the
        // page — otherwise the cursor resting on a row traps it in place.
        const atStart = el!.scrollLeft <= 0;
        const atEnd = el!.scrollLeft + el!.clientWidth >= el!.scrollWidth - 1;
        if (Math.abs(e.deltaY) < 1 || (e.deltaY < 0 && atStart) || (e.deltaY > 0 && atEnd)) return;
        e.preventDefault();
        el!.scrollLeft += e.deltaY;
        handleScroll();
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onReachEnd, loading]);

  if (!loading && wallpapers.length === 0) return null;

  return (
    <section className="shelf">
      <div className="row-head">
        <h2>{onTitleClick ? <button type="button" onClick={onTitleClick}>{title}</button> : title}</h2>
        {onTitleClick && <button type="button" className="row-more" onClick={onTitleClick}>{t("home.more")}<ArrowUpRight size={16} /></button>}
        {!(edges.start && edges.end) && (
          <div className="row-arrows">
            <button type="button" disabled={edges.start} aria-label={t("nav.scrollLeft")} onClick={() => scrollBy(-1)}><ChevronLeft /></button>
            <button type="button" disabled={edges.end} aria-label={t("nav.scrollRight")} onClick={() => scrollBy(1)}><ChevronRight /></button>
          </div>
        )}
      </div>
      <div ref={scrollerRef} onScroll={handleScroll} className="row-track no-scrollbar">
        {loading ? Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton" />)
          : wallpapers.map((w) => (
            <WallpaperCard key={w.id} wallpaper={w} favorite={isFavorite(w.id)} inRow
              contextMenuActions={contextMenuActions} onOpen={(wallpaper) => onOpen(wallpaper, wallpapers)}
              onToggleFavorite={onToggleFavorite} onToast={onToast} />
          ))}
        {loadingMore && <div className="skeleton" />}
      </div>
    </section>
  );
}
