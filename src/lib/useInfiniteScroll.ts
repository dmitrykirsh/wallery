import { useEffect, useRef, useState } from "react";

/** Reveals more items (in batches) as the user scrolls near the bottom of
 * the page. Uses a plain scroll listener rather than IntersectionObserver
 * because a sentinel that stays within the viewport right after a batch
 * loads (e.g. on a short window) would otherwise never re-fire.
 *
 * `cooldownMs` throttles how often a new batch can be revealed — needed
 * whenever revealing a batch triggers real network requests (e.g. fetching
 * wallpapers per tag), so a short/fast-growing page can't blow through
 * Wallhaven's rate limit by cascading through many batches at once. Leave
 * it at 0 for purely client-side batches (e.g. a static tag cloud). */
export function useInfiniteScroll(total: number, batchSize: number, cooldownMs = 0): number {
  const [visibleCount, setVisibleCount] = useState(batchSize);
  const lastFireRef = useRef(Date.now());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function onScroll() {
      clearTimeout(timer);
      if (window.innerHeight + window.scrollY < document.documentElement.scrollHeight - 360) return;
      if (visibleCount >= total) return;
      const wait = cooldownMs - (Date.now() - lastFireRef.current);
      if (wait > 0) {
        timer = setTimeout(onScroll, wait);
        return;
      }
      lastFireRef.current = Date.now();
      setVisibleCount(Math.min(visibleCount + batchSize, total));
    }
    window.addEventListener("scroll", onScroll);
    timer = setTimeout(onScroll, 50);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [total, batchSize, cooldownMs, visibleCount]);

  return Math.min(visibleCount, total);
}
