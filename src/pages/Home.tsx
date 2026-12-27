import { useEffect, useState } from "react";
import HeroCarousel from "../components/HeroCarousel";
import TagCloud from "../components/TagCloud";
import TagRowFeed from "../components/TagRowFeed";
import ApiDownNotice from "../components/ApiDownNotice";
import { isApiDownError } from "../lib/connectivity";
import WallpaperRow from "../components/WallpaperRow";
import type { ContextMenuAction } from "../components/ContextMenu";
import { searchWallpapers } from "../lib/api";
import { defaultFilters } from "../lib/filters";
import { dedupeById } from "../lib/dedupe";
import { excludeWallpaper, bumpTagStats } from "../lib/recommendationEngine";
import { useRecommendationFeed } from "../lib/useRecommendationFeed";
import { useLang } from "../lib/LangContext";
import type { HeroSettings } from "../lib/heroSettings";
import type { RecommendationSettings } from "../lib/recommendationSettings";
import type { Filters, Sorting, TopRange, Wallpaper } from "../lib/types";

interface Props {
  apiKey: string;
  nsfwAllowed: boolean;
  sketchyAllowed: boolean;
  heroSettings: HeroSettings;
  recommendationSettings: RecommendationSettings;
  favoritesVersion: number;
  favoritesCount: number;
  onOpenFavorites: () => void;
  isFavorite: (id: string) => boolean;
  onSelectTag: (tag: string) => void;
  onQuickSort: (sorting: Sorting, topRange?: TopRange) => void;
  onOpenRecommendations: () => void;
  onOpen: (wallpaper: Wallpaper, list: Wallpaper[]) => void;
  onToggleFavorite: (wallpaper: Wallpaper) => void;
  onToast: (message: string) => void;
}

function heroFilters(h: HeroSettings): Filters {
  const purities = { sfw: true, sketchy: h.sketchyEnabled, nsfw: h.nsfwEnabled };
  if (h.mode === "latest") return { ...defaultFilters(), purities, sorting: "date_added" };
  if (h.mode === "toplist") return { ...defaultFilters(), purities, sorting: "toplist", topRange: "1y" };
  if (h.mode === "custom") return { ...defaultFilters(), purities, query: h.customQuery, sorting: h.customSorting };
  return { ...defaultFilters(), purities, sorting: "toplist", topRange: "1w" };
}

export default function Home({
  apiKey,
  nsfwAllowed,
  sketchyAllowed,
  heroSettings,
  recommendationSettings,
  favoritesVersion,
  favoritesCount,
  onOpenFavorites,
  isFavorite,
  onSelectTag,
  onQuickSort,
  onOpenRecommendations,
  onOpen,
  onToggleFavorite,
  onToast,
}: Props) {
  const { t } = useLang();
  const [hero, setHero] = useState<Wallpaper[]>([]);
  const [heroLoading, setHeroLoading] = useState(true);
  const [siteDownError, setSiteDownError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [latest, setLatest] = useState<Wallpaper[] | null>(null);

  // The first visible image needs one page, not four pages and nine
  // completed thumbnail requests. Start it ahead of the optional rows.
  useEffect(() => {
    let cancelled = false;
    setSiteDownError(null);
    setHeroLoading(true);
    setHero([]);
    searchWallpapers(heroFilters(heroSettings), apiKey)
      .then(({ data }) => { if (!cancelled) setHero(dedupeById(data)); })
      .catch((err) => { if (!cancelled) setSiteDownError(String(err)); })
      .finally(() => { if (!cancelled) setHeroLoading(false); });
    return () => { cancelled = true; };
  }, [apiKey, heroSettings, retryNonce]);

  const {
    wallpapers: recWallpapers,
    loading: recLoading,
    loadingMore: recLoadingMore,
    loadMore: loadMoreRecommendations,
    removeWallpaper: removeRecWallpaper,
  } = useRecommendationFeed({
    apiKey,
    nsfwAllowed,
    sketchyAllowed,
    recommendationSettings,
    extraFilters: {
      categories: recommendationSettings.categories,
      purities: recommendationSettings.purities,
      atleast: recommendationSettings.atleast,
      ratios: recommendationSettings.ratios,
      colors: [],
    },
    refreshKey: favoritesVersion,
  });

  const showLatest = !recLoading && !recWallpapers.length;
  useEffect(() => {
    if (!showLatest) return;
    let cancelled = false;
    setLatest(null);
    searchWallpapers({ ...defaultFilters(), purities: { sfw: true, sketchy: sketchyAllowed, nsfw: nsfwAllowed } }, apiKey)
      .then(({ data }) => { if (!cancelled) setLatest(dedupeById(data)); })
      .catch(() => { if (!cancelled) setLatest([]); });
    return () => { cancelled = true; };
  }, [showLatest, apiKey, nsfwAllowed, sketchyAllowed, retryNonce]);

  function recommendationContextMenu(wallpaper: Wallpaper): ContextMenuAction[] {
    return [
      {
        label: t("menu.recommendMore"),
        onClick: () => {
          bumpTagStats(wallpaper, "more");
          onToast(t("toast.recommendMore"));
        },
      },
      {
        label: t("menu.recommendLess"),
        onClick: () => {
          bumpTagStats(wallpaper, "less");
          onToast(t("toast.recommendLess"));
        },
      },
      {
        label: t("menu.dontRecommend"),
        danger: true,
        onClick: () => {
          excludeWallpaper(wallpaper);
          removeRecWallpaper(wallpaper.id);
          onToast(t("toast.dontRecommend"));
        },
      },
    ];
  }

  if (siteDownError && isApiDownError(siteDownError)) {
    return <ApiDownNotice error={siteDownError} favoritesCount={favoritesCount}
      onOpenFavorites={onOpenFavorites} onRetry={() => setRetryNonce((n) => n + 1)} />;
  }

  const title = heroSettings.mode === "custom" ? heroSettings.customQuery || t("quick.custom")
    : heroSettings.mode === "hot" ? t("home.week")
    : heroSettings.mode === "toplist" ? t("home.year") : t("quick.latest");

  return (
    <main className="page home">
      {heroLoading ? <div className="showcase skeleton" aria-label={t("empty.loading")} /> :
        hero.length ? (
          <HeroCarousel wallpapers={hero} label={title} onOpen={onOpen} onToast={onToast}
            isFavorite={isFavorite} onToggleFavorite={onToggleFavorite} />
        ) : (
          <div className="showcase empty-state">
            {siteDownError ? t("home.failure") : t("home.heroEmpty")}
            <button type="button" className="chip" onClick={() => setRetryNonce((n) => n + 1)}>{t("apiDown.retry")}</button>
          </div>
        )}

      <WallpaperRow
        title={showLatest ? t("quick.latest") : t("home.recommendedForYou")}
        onTitleClick={showLatest ? () => onQuickSort("date_added") : onOpenRecommendations}
        wallpapers={showLatest ? latest ?? [] : recWallpapers}
        loading={showLatest ? !latest : recLoading}
        loadingMore={recLoadingMore}
        onReachEnd={showLatest ? undefined : loadMoreRecommendations}
        contextMenuActions={showLatest ? undefined : recommendationContextMenu}
        isFavorite={isFavorite}
        onOpen={onOpen}
        onToggleFavorite={onToggleFavorite}
        onToast={onToast}
      />

      <TagCloud onSelect={onSelectTag} includeNsfw={nsfwAllowed} />
      {!heroLoading && <TagRowFeed apiKey={apiKey} nsfwAllowed={nsfwAllowed} sketchyAllowed={sketchyAllowed}
        onSelectTag={onSelectTag} isFavorite={isFavorite} onOpen={onOpen}
        onToggleFavorite={onToggleFavorite} onToast={onToast} />}
    </main>
  );
}
