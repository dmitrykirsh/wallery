import { Heart, X } from "lucide-react";
import { useState } from "react";
import { motion } from "framer-motion";
import type { Wallpaper } from "../lib/types";
import WallpaperActions from "./WallpaperActions";
import FallbackImage from "./FallbackImage";
import ContextMenu, { type ContextMenuAction } from "./ContextMenu";
import { useLang } from "../lib/LangContext";
import { getCachedThumb, useFavoritesCacheVersion } from "../lib/favoritesCache";
import { useLongPress } from "../lib/useLongPress";

interface Props {
  wallpaper: Wallpaper;
  favorite: boolean;
  inRow?: boolean;
  /** When provided, right-clicking the card shows these as a context menu
   * instead of the browser's default one — used by the recommendation row
   * for "не рекомендовать / реже / чаще". */
  contextMenuActions?: (wallpaper: Wallpaper) => ContextMenuAction[];
  /** When provided, shows a simple like/dislike pair — used on the full
   * Wallery Recommendations page as a quicker alternative to the right-click
   * menu. Upvote reinforces the wallpaper's tags; downvote hides it and
   * nudges its tags down, same as "не рекомендовать". */
  onUpvote?: (wallpaper: Wallpaper) => void;
  onDownvote?: (wallpaper: Wallpaper) => void;
  upvoteTitle?: string;
  downvoteTitle?: string;
  onOpen: (wallpaper: Wallpaper) => void;
  onToggleFavorite: (wallpaper: Wallpaper) => void;
  /** When provided, shows a cross in the top-right corner on hover, used by
   * the view history to drop one entry instead of clearing everything. */
  onRemove?: (wallpaper: Wallpaper) => void;
  removeTitle?: string;
  onToast: (message: string) => void;
}

// A quiet purity indicator right on the card — muted, not the loud filter-pill
// colors, since this needs to sit on every single thumbnail without shouting.
// The badge label carries the meaning; the border is a secondary color cue,
// never the only one (color alone doesn't reach colorblind/low-vision users).
const PURITY_BADGE: Record<string, { border: string; label: string }> = {
  sketchy: { border: "#ebc473", label: "S" },
  nsfw: { border: "#ff7792", label: "18+" },
};

export default function WallpaperCard({
  wallpaper,
  favorite,
  inRow,
  contextMenuActions,
  onUpvote,
  onDownvote,
  upvoteTitle,
  downvoteTitle,
  onOpen,
  onToggleFavorite,
  onRemove,
  removeTitle,
  onToast,
}: Props) {
  const { t } = useLang();
  useFavoritesCacheVersion();
  const cachedThumb = getCachedThumb(wallpaper.id);
  const purityBadge = PURITY_BADGE[wallpaper.purity];
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);

  function handleContextMenu(e: React.MouseEvent) {
    if (!contextMenuActions) return;
    e.preventDefault();
    setMenuPos({ x: e.clientX, y: e.clientY });
  }

  const longPress = useLongPress((pos) => {
    if (contextMenuActions) setMenuPos(pos);
  });

  const thumbs = inRow || wallpaper.dimension_x > wallpaper.dimension_y
    ? [wallpaper.thumbs.large, wallpaper.thumbs.original]
    : [wallpaper.thumbs.original, wallpaper.thumbs.large];
  return (
    <article
      onContextMenu={handleContextMenu}
      {...longPress}
      className="wall-card"
      style={inRow ? undefined : { aspectRatio: `${wallpaper.dimension_x} / ${wallpaper.dimension_y}` }}
    >
      <button type="button" className="card-open" aria-label={wallpaper.resolution} onClick={() => onOpen(wallpaper)}>
        <FallbackImage sources={[...(cachedThumb ? [cachedThumb] : []), ...thumbs, wallpaper.thumbs.small]}
          decoding="async" alt="" className="block h-full w-full object-cover" />
      </button>
      <div className="card-top">
        {purityBadge && <span className="purity" style={{ background: purityBadge.border }} title={wallpaper.purity}>{purityBadge.label}</span>}
        {onRemove && <button className="photo-tool" type="button" onClick={() => onRemove(wallpaper)} aria-label={removeTitle} title={removeTitle}><X size={17} /></button>}
        <button type="button" className="photo-tool ml-auto" aria-pressed={favorite} onClick={() => onToggleFavorite(wallpaper)}
          title={t(favorite ? "lightbox.removeFavorite" : "lightbox.favoriteHint")} aria-label={t(favorite ? "lightbox.removeFavorite" : "lightbox.favoriteHint")}>
          <Heart size={17} fill={favorite ? "currentColor" : "none"} />
        </button>
      </div>
      <span className="card-resolution">{wallpaper.resolution.replace("x"," × ")}</span>
      <div className="card-actions">
        {(onUpvote || onDownvote) && (
          <div className="pointer-events-auto flex gap-1.5" onClick={(e) => e.stopPropagation()}>
            {onUpvote && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.85 }}
                onClick={() => onUpvote(wallpaper)}
                aria-label={upvoteTitle}
                title={upvoteTitle}
                className="glass flex h-7 w-7 items-center justify-center rounded-full"
                style={{ color: "var(--color-ink)" }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </motion.button>
            )}
            {onDownvote && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.85 }}
                onClick={() => onDownvote(wallpaper)}
                aria-label={downvoteTitle}
                title={downvoteTitle}
                className="glass flex h-7 w-7 items-center justify-center rounded-full"
                style={{ color: "var(--color-ink)" }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M12 5v14M5 12l7 7 7-7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </motion.button>
            )}
          </div>
        )}
        <div className="pointer-events-auto ml-auto flex flex-wrap justify-end gap-1.5">
          <WallpaperActions wallpaper={wallpaper} onToast={onToast} size="sm" />
        </div>
      </div>

      {contextMenuActions && (
        <ContextMenu pos={menuPos} actions={contextMenuActions(wallpaper)} onClose={() => setMenuPos(null)} />
      )}
    </article>
  );
}
