import { useCallback, useMemo, useRef, useState } from "react";
import { ArrowLeft, BookmarkPlus, Check, Crop, Download, Monitor, RotateCcw, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { useLang } from "../lib/LangContext";
import type { TranslationKey } from "../lib/i18n";
import type { Wallpaper } from "../lib/types";
import { saveEditedWallpaper } from "../lib/tauri";
import { useMonitors } from "../lib/useMonitors";
import { cropArea } from "../lib/colorGrade";
import { renderJpeg } from "../lib/photoRender";
import { LOOKS, NEUTRAL_ADJUSTMENTS, PRESET_FILTERS, isNeutral, type Adjustments } from "../lib/photoFilters";
import { loadCustomFilters, saveCustomFilters } from "../lib/customFilters";
import FilterPreview, { CompareButton, Sample } from "./FilterPreview";

interface Props {
  wallpaper: Wallpaper;
  source: HTMLImageElement;
  onToast: (message: string) => void;
  onBack: () => void;
  onClose: () => void;
}

type Slider = Exclude<keyof Adjustments, "duotone" | "shadowColor" | "lightColor">;
const center = { x: .5, y: .5 };
const groups = ["cinema", "film", "graphic"] as const;
const tools = [["filters", Sparkles], ["tune", SlidersHorizontal], ["crop", Crop]] as const;

export default function EditPanel({ wallpaper, source, onToast, onBack, onClose }: Props) {
  const { t } = useLang();
  const monitors = useMonitors();
  const [tab, setTab] = useState<(typeof tools)[number][0]>("filters");
  const [adjust, setAdjust] = useState(NEUTRAL_ADJUSTMENTS);
  const [active, setActive] = useState("");
  const [compare, setCompare] = useState(false);
  const [busy, setBusy] = useState<"set" | "save" | null>(null);
  const [custom, setCustom] = useState(loadCustomFilters);
  const [name, setName] = useState<string | null>(null);
  const [mode, setMode] = useState("original");
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [zoom, setZoom] = useState(100);
  const [point, setPoint] = useState(center);
  const scroller = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const onError = useCallback(() => setFailed(true), []);
  const original = { width: source.naturalWidth, height: source.naturalHeight };
  const screen = { width: Math.round(window.screen.width * devicePixelRatio), height: Math.round(window.screen.height * devicePixelRatio) };
  const monitor = monitors.find(m => "monitor-" + m.id === mode);
  const target = monitor ?? (mode === "original" ? original : mode === "custom" ? { width, height } : screen);
  const valid = [target.width, target.height].every(n => Number.isInteger(n) && n > 0 && n <= 16384) && target.width * target.height <= 64 * 1024 * 1024;
  const aspect = valid ? target.width / target.height : original.width / original.height;
  const crop = useMemo(() => cropArea(source.naturalWidth, source.naturalHeight, aspect, zoom / 100, point), [source, aspect, zoom, point]);

  function select(id: string, a: Adjustments) {
    setAdjust(a);
    setActive(id);
    if (!id) setCompare(false);
  }

  function change(patch: Partial<Adjustments>) {
    setAdjust(prev => ({ ...prev, ...patch }));
    if (!("strength" in patch)) setActive("");
  }

  function save() {
    if (!name?.trim()) return;
    const id = crypto.randomUUID();
    const next = [...custom, { id, name: name.trim(), adjust }];
    saveCustomFilters(next);
    setCustom(next);
    setName(null);
    setActive(id);
    onToast(t("edit.filterSaved"));
  }

  function tile(id: string, label: string, a: Adjustments) {
    return <button type="button" className="look" aria-pressed={active === id} onClick={() => select(id, a)}>
      <Sample source={source} adjust={a} />
      {active === id && <Check size={17} />}
      <span title={label}>{label}</span>
    </button>;
  }

  function slider(key: Slider, label: TranslationKey, min = 0, max = 100) {
    const value = adjust[key];
    return <label className="grade-slider">
      <span>{t(label)}<output>{value}{key === "strength" && "%"}</output></span>
      <input type="range" aria-label={t(label)} min={min} max={max} value={value}
        onChange={e => change({ [key]: +e.target.value })}
        onDoubleClick={() => change({ [key]: NEUTRAL_ADJUSTMENTS[key] })} />
    </label>;
  }

  async function apply(action: "save" | "set") {
    if (busy || !valid) return;
    setBusy(action);
    try {
      const data = await renderJpeg(source, crop, target.width, target.height, adjust);
      const path = await saveEditedWallpaper(wallpaper.id, data, monitor?.id ?? null, action, null);
      onToast(action === "set" ? t("crop.setDone") : t("crop.saveDone") + " · " + path);
    } catch (e) {
      onToast(t("studio.error") + " · " + String(e));
    } finally { setBusy(null); }
  }

  function dimension(id: string, label: string, size?: { width:number; height:number }) {
    return <button className="output-size" aria-pressed={mode === id} onClick={() => { setMode(id); setPoint(center); setZoom(100); }}>
      {label}<span>{size && size.width + " × " + size.height}</span>
    </button>;
  }

  return <>
    <section className="photo-proof">
      <div className="proof-bar">
        <button className="studio-btn" onClick={onBack} autoFocus><ArrowLeft size={16}/>{t("nav.back")}</button>
        <span>{valid && target.width + " × " + target.height}</span>
        <CompareButton active={compare} toggle={() => setCompare(!compare)} />
      </div>
      <FilterPreview source={source} adjust={adjust} crop={crop} compare={compare} canDrag={tab === "crop"} onPan={setPoint} onError={onError} />
    </section>
    <div className="studio-side photo-side">
      <div className="studio-head">
        <h2>{t("edit.title")}</h2>
        <button className="studio-icon" onClick={onClose} aria-label={t("lightbox.close")}><X size={18}/></button>
      </div>
      <div className="studio-tabs">
        {tools.map(([key, Icon]) => <button key={key} aria-pressed={tab === key}
          onClick={() => {setTab(key); scroller.current?.scrollTo(0,0);}}>
          <Icon size={15}/>{t(`studio.${key}`)}
        </button>)}
      </div>
      {tab !== "crop" && <div className="grade-power">
        {slider("strength", "studio.strength")}
        <button className="studio-icon" aria-label={t("edit.reset")} title={t("edit.reset")} onClick={() => select("", NEUTRAL_ADJUSTMENTS)}><RotateCcw size={16}/></button>
      </div>}
      <div className="studio-scroll" ref={scroller}>
        {tab === "filters" && <>
          {custom.length > 0 && <section><h3>{t("edit.myFilters")}</h3>
            <div className="looks">{custom.map(f => <div key={f.id} className="relative min-w-0">
              {tile(f.id, f.name, f.adjust)}
              <button className="look-delete" aria-label={t("edit.deleteFilter")} onClick={() => {
                const remaining = custom.filter(p => p.id !== f.id);
                saveCustomFilters(remaining); setCustom(remaining); if (active === f.id) setActive("");
              }}><X size={12}/></button>
            </div>)}</div>
          </section>}
          {groups.map(key => <section key={key}><h3>{t(`studio.${key}`)}</h3>
            <div className="looks">{LOOKS.filter(p => p.group === key).map(p =>
              <div key={p.id}>{tile(p.id, t(p.id), p.adjust)}</div>)}</div>
          </section>)}
          <details><summary>{t("studio.classic")}</summary><div className="looks">{PRESET_FILTERS.map(p =>
            <div key={p.id}>{tile(p.id, t(p.name), p.adjust)}</div>)}</div></details>
        </>}
        {tab === "tune" && <>
          <section><h3>{t("studio.light")}</h3>
            {slider("brightness", "color.brightness", 0, 200)}{slider("contrast", "color.contrast", 0, 200)}
            {slider("shadows", "studio.shadows", -100)}{slider("highlights", "studio.highlights", -100)}
          </section>
          <section><h3>{t("edit.colorTitle")}</h3>
            {slider("temperature", "studio.temperature", -100)}{slider("tint", "studio.tint", -100)}
            {slider("vibrance", "studio.vibrance", -100)}{slider("saturation", "color.saturation", 0, 200)}
          </section>
          <section><h3>{t("studio.tones")}</h3>
            <div className="studio-tabs">{[false,true].map(value => <button key={String(value)} aria-pressed={adjust.duotone === value}
              onClick={() => change({duotone: value, toning: adjust.toning || (value ? 100 : 45)})}>{t(value ? "studio.duotone" : "studio.split")}</button>)}</div>
            <div className="tone-wells">{(["shadowColor","lightColor"] as const).map((key,i) =>
              <label key={key}><input type="color" value={adjust[key]} onChange={e => change({[key]: e.target.value, toning: adjust.toning || 50})} />{t(i ? "studio.highlights":"studio.shadows")}</label>)}</div>
            {slider("toning", "studio.toning")}
          </section>
          <section><h3>{t("studio.texture")}</h3>
            {slider("fade", "studio.fade")}{slider("grain", "studio.grain")}{slider("vignette", "studio.vignette")}
          </section>
          <details><summary>{t("studio.classic")}</summary>
            {slider("hue","color.hue",-180,180)}{slider("grayscale","color.grayscale")}{slider("sepia","color.sepia")}{slider("invert","color.invert")}
          </details>
        </>}
        {tab === "crop" && <>
          <section><h3>{t("editor.size")}</h3>
            {dimension("original",t("studio.original"),original)}
            {dimension("screen",t("crop.myScreen"),screen)}
            {monitors.filter(m => m.width > 0).map(m => <div key={m.id}>{dimension("monitor-" + m.id, t("monitor.label") + " " + m.index, m)}</div>)}
            {dimension("custom",t("crop.custom"))}
            {mode === "custom" && <div className="studio-inline">
              <input aria-label={t("editor.width")} type="number" min={1} value={width || ""} onChange={e => setWidth(+e.target.value)} />
              × <input aria-label={t("editor.height")} type="number" min={1} value={height || ""} onChange={e => setHeight(+e.target.value)} />
            </div>}
          </section>
          <label className="grade-slider"><span>{t("studio.zoom")}<output>{zoom}%</output></span>
            <input aria-label={t("studio.zoom")} type="range" min={100} max={400} value={zoom} onChange={e => setZoom(+e.target.value)}/>
          </label>
          <p>{t("crop.dragHint")}</p>
          <button className="studio-btn" onClick={() => {setPoint(center); setZoom(100);}}><RotateCcw size={15}/>{t("edit.reset")}</button>
        </>}
      </div>
      <footer className="studio-footer">
        {(!valid || failed) && <p role="alert">{t(failed ? "studio.error" : "studio.badSize")}</p>}
        {tab !== "crop" && (name === null ?
          <button className="save-look" disabled={isNeutral(adjust)} onClick={() => setName("")}><BookmarkPlus size={16}/>{t("edit.saveFilter")}</button> :
          <div className="studio-inline">
            <input autoFocus value={name} placeholder={t("edit.filterNamePlaceholder")} maxLength={60}
              onKeyDown={e => { if(e.key === "Escape") {e.preventDefault(); setName(null);} if(e.key === "Enter") save(); }}
              onChange={e => setName(e.target.value)}/>
            <button className="studio-icon" aria-label={t("action.save")} onClick={save}><Check size={18}/></button>
            <button className="studio-icon" aria-label={t("action.cancel")} onClick={() => setName(null)}><X size={16}/></button>
          </div>)}
        <div className="studio-inline">
          <button className="studio-btn" disabled={!valid || !!busy || failed} onClick={() => apply("save")}><Download size={16}/>{t(busy === "save" ? "action.downloading" : "action.save")}</button>
          <button className="studio-btn primary" disabled={!valid || !!busy || failed} onClick={() => apply("set")}><Monitor size={16}/>{t(busy === "set" ? "action.setting" : "action.set")}</button>
        </div>
      </footer>
    </div>
  </>;
}
