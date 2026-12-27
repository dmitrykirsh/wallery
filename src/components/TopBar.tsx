import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Clock3, Flame, Heart, History, House, LayoutGrid, Menu, Search, Settings, Shuffle, Sparkles, Trophy, Wallpaper, X, type LucideIcon } from "lucide-react";
import { useLang } from "../lib/LangContext";
import type { Filters, Sorting, TopRange } from "../lib/types";
import type { View } from "../App";

interface Props {
  query: string;
  view: View;
  filters: Filters;
  onQuickSort: (sorting: Sorting, topRange?: TopRange) => void;
  onOpenRecommendations: () => void;
  favoritesCount: number;
  slideshowActive: boolean;
  canGoBack: boolean;
  onBack: () => void;
  onSearch: (q: string) => void;
  onLogo: () => void;
  onOpenFavorites: () => void;
  onOpenHistory: () => void;
  onOpenSlideshow: () => void;
  onOpenWidgets: () => void;
  onOpenSettings: () => void;
}

export default function TopBar({
  query, view, filters, onQuickSort, onOpenRecommendations,
  favoritesCount,
  slideshowActive,
  canGoBack,
  onBack,
  onSearch,
  onLogo,
  onOpenFavorites,
  onOpenHistory,
  onOpenSlideshow,
  onOpenWidgets,
  onOpenSettings,
}: Props) {
  const [value, setValue] = useState(query);
  const [menuOpen, setMenuOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { t } = useLang();

  useEffect(() => setValue(query), [query, view, filters.sorting]);
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !document.querySelector('[aria-modal="true"]')) {
        event.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const sort = view === "results" && !query ? filters.sorting : null;
  const hot = sort === "toplist" && filters.topRange === "1w";

  function item(icon: LucideIcon, label: string, action: () => void, current = false, badge?: number) {
    const Icon = icon;
    return (
      <button type="button" className="nav-item" aria-label={label} title={label}
        aria-current={current ? "page" : undefined} onClick={() => { setMenuOpen(false); action(); }}>
        <Icon size={20} /><span>{label}</span>
        {!!badge && <span className="nav-count">{badge}</span>}
      </button>
    );
  }

  return (
    <>
      {menuOpen && <button className="menu-shade" type="button" aria-label={t("lightbox.close")} onClick={() => setMenuOpen(false)} />}
      <aside className="rail" data-open={menuOpen}>
        <button type="button" onClick={() => { setMenuOpen(false); onLogo(); }} className="brand" aria-label="Wallery">
          <svg width="37" height="32" viewBox="0 0 42 34" fill="none" aria-hidden="true">
            <path d="M1 4h9l7 17-4 10z" fill="#61bfae"/>
            <path d="M13 31 24 4h-9L9 20zM29 31 41 4h-9l-7 17z" fill="currentColor"/>
            <path d="m20 14 4-10 9 17-4 10z" fill="#56ad9e"/>
          </svg>
          <span>Wallery</span>
        </button>
        <nav>
          {item(House, t("nav.home"), onLogo, view === "home")}
          {item(Sparkles, t("settings.recTitle"), onOpenRecommendations, view === "recommendations")}
          <h2>{t("nav.browse")}</h2>
          {item(Clock3, t("quick.latest"), () => onQuickSort("date_added"), sort === "date_added")}
          {item(Flame, t("quick.hot"), () => onQuickSort("toplist","1w"), hot)}
          {item(Trophy, t("quick.toplist"), () => onQuickSort("toplist","1y"), sort === "toplist" && !hot)}
          {item(Shuffle, t("quick.random"), () => onQuickSort("random"), sort === "random")}
          <h2>{t("nav.library")}</h2>
          {item(Heart, t("nav.favorites"), onOpenFavorites, view === "favorites", favoritesCount)}
          {item(History, t("nav.recent"), onOpenHistory, view === "history")}
        </nav>
        <div className="rail-foot">{item(Settings, t("nav.settings"), onOpenSettings)}</div>
      </aside>

      <header className="toolbar">
        <button className="menu-trigger tool" type="button" aria-label={t("nav.menu")} aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu /></button>
        {canGoBack && <button type="button" className="tool back" onClick={onBack} aria-label={t("nav.back")} title={t("nav.back")}><ArrowLeft /></button>}
        <form className="searchbox" role="search" onSubmit={(event) => {
          event.preventDefault();
          input.current?.blur();
          onSearch(value.trim());
        }}>
          <button type="submit" aria-label={t("filter.results")}><Search size={20} /></button>
          <input ref={input} value={value} onChange={(e) => setValue(e.target.value)}
            aria-label={t("app.searchPlaceholder")} placeholder={t("app.searchPlaceholder")} />
          {value ? <button type="button" aria-label={t("nav.clear")} onClick={() => { setValue(""); input.current?.focus(); }}><X size={17} /></button> : <kbd>Ctrl K</kbd>}
        </form>
        <div className="toolbar-actions">
          <button className="tool" type="button" aria-label={t("nav.slideshow")} title={t("nav.slideshow")} onClick={onOpenSlideshow}>
            <Wallpaper size={19} /><span>{t("nav.auto")}</span>{slideshowActive && <i />}
          </button>
          <button className="tool" type="button" aria-label={t("nav.widgets")} title={t("nav.widgets")} onClick={onOpenWidgets}>
            <LayoutGrid size={18} /><span>{t("nav.widgets")}</span>
          </button>
        </div>
      </header>
    </>
  );
}
