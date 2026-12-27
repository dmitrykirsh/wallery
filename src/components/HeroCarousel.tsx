import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Heart, Monitor, Pause, Play } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { useLang } from "../lib/LangContext";
import { useOriginal } from "../lib/useOriginal";
import { getCachedThumb } from "../lib/favoritesCache";
import type { Wallpaper } from "../lib/types";
import WallpaperActions from "./WallpaperActions";

interface Props {
  wallpapers: Wallpaper[];
  label: string;
  isFavorite: (id: string) => boolean;
  onToggleFavorite: (wallpaper: Wallpaper) => void;
  onOpen: (wallpaper: Wallpaper, list: Wallpaper[]) => void;
  onToast: (message: string) => void;
}

const GROUP = 5;

function OriginalSlide({ wallpaper }: { wallpaper: Wallpaper }) {
  // Shares the request and original bytes with the viewer.
  const image = useOriginal(wallpaper);
  return image.src ? (
    <img src={image.src} alt="" decoding="async" style={{ opacity: image.loaded ? 1 : 0 }}
      onLoad={image.onLoad} onError={image.onError} />
  ) : null;
}

export default function HeroCarousel({ wallpapers, label, isFavorite, onToggleFavorite, onOpen, onToast }: Props) {
  const { t, lang } = useLang();
  const element = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    return Boolean(reduced || connection?.saveData);
  });
  const [index, setIndex] = useState(0);
  const [manual, setManual] = useState(false);
  // Promote widescreen images to the front without dropping portraits.
  const list = useMemo(() => {
    const wide = (w: Wallpaper) => w.dimension_x / w.dimension_y >= 1.65;
    return [...wallpapers.filter(wide), ...wallpapers.filter((w) => !wide(w))];
  }, [wallpapers]);
  const current = list[index] ?? list[0];
  const start = Math.floor(index / GROUP) * GROUP;
  const favorite = isFavorite(current.id);
  // Keep the slideshow sharp without continually downloading originals.
  // Auto-advance within the current strip. Arrows still traverse the full list.
  const strip = list.slice(start, start + GROUP);

  function choose(i: number) {
    setManual(true);
    setIndex((i + list.length) % list.length);
  }

  useEffect(() => {
    if (paused || list.length < 2) return;
    const timer = setInterval(() => {
      const el = element.current;
      if (!el || document.hidden || !document.hasFocus() || el.matches(":hover") ||
        (el.matches(":focus-within") && !el.querySelector(".play:focus")) ||
        el.getBoundingClientRect().bottom <= 0 || document.querySelector('[aria-modal="true"]')) return;
      setManual(false);
      setIndex((i) => start + (i - start + 1) % strip.length);
    }, 18000);
    return () => clearInterval(timer);
  }, [paused, list, start, strip.length]);

  return (
    <section className="showcase" ref={element} aria-label={label}>
      <button className="showcase-image" type="button" aria-label={current.resolution} onClick={() => onOpen(current, list)}>
        <img key={current.id} src={getCachedThumb(current.id) ?? current.thumbs.large} alt="" fetchPriority="high"
          onError={(e) => { if (e.currentTarget.src !== current.thumbs.original) e.currentTarget.src = current.thumbs.original; }} />
        {(manual || current.file_size <= 8000000) &&
          (manual || index === 0
            ? <OriginalSlide key={current.path} wallpaper={current} />
            : <img key={current.path} alt="" decoding="async" src={current.path} onError={(e) => { e.currentTarget.hidden = true; }} />)}
      </button>
      <div className="showcase-info">
        <h1>{label}</h1>
        <div className="photo-meta">
          <span><Monitor />{current.resolution.replace("x", " × ")}</span>
          <span title={t("sort.views")}><Eye />{current.views.toLocaleString(lang)}</span>
          <span title={t("sort.favorites")}><Heart />{current.favorites.toLocaleString(lang)}</span>
        </div>
        <div className="showcase-actions">
          <WallpaperActions key={current.id} wallpaper={current} onToast={onToast} size="md" />
          <button type="button" className="photo-tool" aria-label={t(favorite ? "lightbox.removeFavorite" : "lightbox.favoriteHint")} aria-pressed={favorite}
            title={t(favorite ? "lightbox.removeFavorite" : "lightbox.favoriteHint")} onClick={() => onToggleFavorite(current)}>
            <Heart size={20} fill={favorite ? "currentColor" : "none"} />
          </button>
        </div>
      </div>
      {list.length > 1 && (
        <div className="slide-controls">
          <button type="button" className="photo-tool play" aria-label={paused ? t("home.play") : t("home.pause")}
            title={paused ? t("home.play") : t("home.pause")} onClick={() => { setPaused(!paused); }}>
            {paused ? <Play size={16}/> : <Pause size={16}/>}
          </button>
          <button type="button" className="photo-tool" onClick={() => choose(index - 1)} aria-label={t("lightbox.prev")}><ChevronLeft /></button>
          <div className="filmstrip">
            {strip.map((w, i) => (
              <button type="button" key={w.id} aria-current={current.id === w.id} aria-label={`${i + start + 1} · ${w.resolution}`} onClick={() => choose(start + i)}>
                <img alt="" src={getCachedThumb(w.id) ?? w.thumbs.large} />
              </button>
            ))}
          </div>
          <button type="button" className="photo-tool" onClick={() => choose(index + 1)} aria-label={t("lightbox.next")}><ChevronRight /></button>
        </div>
      )}
    </section>
  );
}
