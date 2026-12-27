import { Check, Download, LayoutGrid, Move, Pencil, Trash2, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Monitor } from "@tauri-apps/api/window";
import { useDialog } from "../lib/useDialog";
import { loadWidgets, saveWidgets, type WidgetInstance } from "../lib/widgets";
import { CLOCK_PRESETS } from "../lib/clockPresets";
import type { ClockStyle } from "../lib/clockStyle";
import { getMonitors, spawnWidgetWindow, closeWidgetWindow, setWidgetEditing, readWidgetOffset, sendWidgetToBack, repositionWidget, emitStyleUpdate } from "../lib/widgetWindow";
import { exportWidget, importWidgetFile } from "../lib/widgetShare";
import { useLang } from "../lib/LangContext";
import WidgetEditorModal from "./WidgetEditorModal";
import { ClockPreview } from "./widgets/ClockWidget";

type Design = Pick<WidgetInstance,"style"|"width"|"height">;

export default function WidgetsModal({ onClose }: {onClose: () => void}) {
  const { t } = useLang();
  const dialog = useDialog(exit);
  const [widgets, setWidgets] = useState(loadWidgets);
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [addMonitor, setAddMonitor] = useState(0);
  const [moving, setMoving] = useState<WidgetInstance | null>(null);
  const [draft, setDraft] = useState<WidgetInstance | null>(null);
  const [remove, setRemove] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);

  useEffect(() => { getMonitors().then(setMonitors); }, []);
  const editing = widgets.some(w => w.id === draft?.id);
  function persist(next: WidgetInstance[]) {
    saveWidgets(next);
    setWidgets(next);
  }
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try { await task(); } catch { setError(true); }
    finally { setBusy(false); }
  }
  async function endMove(widget: WidgetInstance) {
    await setWidgetEditing(widget.id, false);
    await sendWidgetToBack(widget.id);
    setMoving(null);
    const offset = await readWidgetOffset(widget);
    if (offset) persist(widgets.map(w => w.id === widget.id ? {...w,...offset} : w));
  }
  function exit() {
    if (remove) return setRemove("");
    void run(async () => { if (moving) await endMove(moving); onClose(); });
  }
  function start(design: Design) {
    setError(false);
    setRemove("");
    setDraft({
      id: crypto.randomUUID(), type: "clock", monitorName: monitors[addMonitor]?.name ?? null,
      width: design.width, height: design.height, style: design.style, offsetX: 0, offsetY: 0,
    });
  }
  async function save(style: ClockStyle, size: { width:number; height:number }, anchor: number | null) {
    if (!draft) return;
    const screen = monitors.find(m => m.name === draft.monitorName) ?? monitors[0];
    const w = screen ? screen.size.width / screen.scaleFactor : window.screen.width;
    const h = screen ? screen.size.height / screen.scaleFactor : window.screen.height;
    const widget = placed({ ...draft, ...size, style }, w, h, anchor);
    const next = editing ? widgets.map(item => item.id === widget.id ? widget : item) : [...widgets, widget];
    // The overlay reads localStorage on its first render.
    saveWidgets(next);
    try {
      if (editing) {
        await repositionWidget(widget);
        await emitStyleUpdate(widget.id, style);
      } else {
        await spawnWidgetWindow(widget);
      }
    } catch (e) {
      saveWidgets(widgets);
      if (!editing) await closeWidgetWindow(widget.id).catch(() => {});
      throw e;
    }
    setWidgets(next);
    setDraft(null);
    scroll.current?.scrollTo(0,0);
  }
  function removeClock(w: WidgetInstance) {
    void run(async () => {
      await closeWidgetWindow(w.id);
      persist(widgets.filter(item => item.id !== w.id));
      setRemove("");
    });
  }
  function move(w: WidgetInstance) {
    void run(async () => {
      if (moving) return endMove(moving);
      await setWidgetEditing(w.id, true);
      setMoving(w);
    });
  }
  function designName(w: WidgetInstance) {
    return CLOCK_PRESETS.find(p => p.style.layout === w.style.layout && p.style.mode === w.style.mode)?.name ?? t("widgets.clockLabel");
  }
  return <div className="studio-shade" onClick={exit}>
    <div className="gallery-modal glass-strong" role="dialog" aria-modal="true" aria-label={t("widgets.title")} ref={dialog} tabIndex={-1} onClick={e => e.stopPropagation()}>
      <header className="studio-head">
        <h2 className="dialog-heading"><LayoutGrid size={21}/>{t("studio.clock")}</h2>
        <div className="studio-inline">
          <button className="studio-btn" disabled={busy || !!moving} onClick={() => run(async () => {
            const design = await importWidgetFile();
            if (design) start(design);
          })}><Upload size={15}/>{t("widgets.import")}</button>
          <button className="studio-icon" aria-label={t("lightbox.close")} onClick={exit}><X size={20}/></button>
        </div>
      </header>
      {error && <p className="studio-error" role="alert">{t("studio.error")}</p>}
      <div className="gallery-scroll" ref={scroll}>
        {widgets.length > 0 && <section className="installed">
          <h3>{t("studio.desktop")}</h3>
          {widgets.map(w => <div key={w.id} className="installed-clock">
            <div className="installed-thumb"><ClockPreview {...w} sample/></div>
            <div className="installed-name">{designName(w)}
              <small>{t("monitor.label")} {Math.max(1, monitors.findIndex(m => m.name === w.monitorName)+1)} · {w.width} × {w.height}</small>
            </div>
            {remove === w.id ? <div className="studio-inline"><span>{t("studio.remove")}</span>
              <button className="studio-btn" onClick={() => setRemove("")}>{t("action.cancel")}</button>
              <button className="studio-btn danger" disabled={busy} onClick={() => removeClock(w)}>{t("action.delete")}</button>
            </div> : <div className="studio-inline">
              <button className="studio-btn" disabled={busy || !!moving} onClick={() => {setRemove(""); setDraft(w);}}><Pencil size={14}/>{t("widgets.customize")}</button>
              <button className="studio-btn" disabled={busy || !!moving && moving.id !== w.id} aria-pressed={moving?.id === w.id} onClick={() => move(w)}>
                {moving?.id === w.id ? <Check size={16}/> : <Move size={16}/>}{t(moving?.id === w.id ? "widgets.donePosition" : "widgets.editPosition")}
              </button>
              <button className="studio-icon" disabled={busy} title={t("widgets.export")} aria-label={t("widgets.export")} onClick={() => run(async () => {await exportWidget(w);})}><Download size={16}/></button>
              <button className="studio-icon danger" disabled={!!moving || busy} title={t("action.delete")} aria-label={t("action.delete")} onClick={() => setRemove(w.id)}><Trash2 size={16}/></button>
            </div>}
          </div>)}
          {moving && <p role="status">{t("widgets.dragHint")} {t("studio.clockHint")}</p>}
        </section>}
        <div className="gallery-title">
          <div><h3>{t("studio.gallery")}</h3><p>{t("studio.placement")}</p></div>
          {monitors.length > 1 && <div className="studio-tabs">{monitors.map((m,i) =>
            <button key={m.name ?? i} aria-pressed={i===addMonitor} onClick={() => setAddMonitor(i)}>{t("monitor.label")} {i+1}</button>)}</div>}
        </div>
        <div className="clock-list">{CLOCK_PRESETS.map(p =>
          <button key={p.id} className="clock-option" data-face={p.id} disabled={busy || !!moving} onClick={() => start(p)}>
            <div className="gallery-watch"><ClockPreview {...p} sample/></div>
            <div className="watch-label"><strong>{p.name}</strong><span>{t(p.style.mode === "digital" ? "editor.modeDigital" : "studio.analog")}</span></div>
          </button>)}</div>
      </div>
    </div>
    {draft && <WidgetEditorModal widget={draft} existing={editing} onClose={() => setDraft(null)} onSave={save} />}
  </div>;
}

function placed(widget: WidgetInstance, width: number, height: number, anchor: number | null): WidgetInstance {
  const x = Math.max(0, width - widget.width);
  const y = Math.max(0, height - widget.height);
  const align = (room: number, index: number, end = 32) =>
    Math.round(index === 0 ? Math.min(32, room/2) : index === 1 ? room/2 : Math.max(room/2, room - end));
  return { ...widget,
    offsetX: anchor == null ? Math.max(0, Math.min(widget.offsetX, x)) : align(x, anchor%3),
    offsetY: anchor == null ? Math.max(0, Math.min(widget.offsetY, y)) : align(y, Math.floor(anchor/3), 76),
  };
}
