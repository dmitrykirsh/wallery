import { BookmarkPlus, Check, X } from "lucide-react";
import { ClockPreview } from "./widgets/ClockWidget";
import { useState } from "react";
import { useDialog } from "../lib/useDialog";
import type { WidgetInstance } from "../lib/widgets";
import { normalizeClockStyle, type AnalogFace, type BackgroundKind, type ClockStyle } from "../lib/clockStyle";
import { CLOCK_PRESETS, CLASSIC_CLOCK_PRESETS } from "../lib/clockPresets";
import { loadCustomClockStyles, saveCustomClockStyles, type CustomClockStyle } from "../lib/customClockStyles";
import { emitStyleUpdate, resizeWidgetWindow } from "../lib/widgetWindow";
import { FONT_OPTIONS, fontFamilyFor } from "../lib/googleFonts";
import { useLang } from "../lib/LangContext";

interface Props {
  widget: WidgetInstance;
  onClose: () => void;
  existing: boolean;
  onSave: (style: ClockStyle, size: { width: number; height: number }, anchor: number | null) => Promise<void>;
}

const MAX_TEXTURE_BYTES = 600_000;
const sections = ["studio.style", "editor.face", "editor.background", "editor.size"] as const;
const scenes = ["landscape", "dark", "bright"] as const;
const accents = ["#9affdd","#ffb5ce","#ff6545","#ffe198","#b6a9ff","#8cd7ff","#d5ff64","#ffffff"];

function ChipRow<T extends string>({ options, value, onChange, labels }: { options: T[]; value: T; onChange: (v: T) => void; labels: Record<T, string> }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => (
        <button key={opt} type="button" className="chip" aria-pressed={value === opt} data-active={value === opt} onClick={() => onChange(opt)}>
          {labels[opt]}
        </button>
      ))}
    </div>
  );
}

function SliderField({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs" style={{ color: "var(--color-ink-muted)" }}>
        <span>{label}</span>
        <span style={{ color: "var(--color-ink-faint)", fontVariantNumeric: "tabular-nums" }}>{value}</span>
      </div>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </div>
  );
}

function CheckboxField({ label, checked, onChange, className }: { label: string; checked: boolean; onChange: (v: boolean) => void; className?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex w-fit cursor-pointer select-none items-center gap-2 text-sm ${className ?? ""}`}
      style={{ color: "var(--color-ink)" }}
    >
      <span
        className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors"
        style={{ borderColor: checked ? "var(--color-accent)" : "var(--color-border)", background: checked ? "var(--gradient-accent)" : "transparent" }}
      >
        {checked && (
          <svg width="10" height="10" viewBox="0 0 10 10">
            <path d="M1.5 5L4 7.5L8.5 2" stroke="var(--color-accent-ink)" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      {label}
    </button>
  );
}

function ColorField({ label, value, onChange, onClear }: { label: string; value: string; onChange: (v: string) => void; onClear?: () => void }) {
  const { t } = useLang();
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs" style={{ color: "var(--color-ink-muted)" }}>
        {label}
      </span>
      <div className="flex items-center gap-1.5">
        <input type="color" aria-label={label} value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#ffffff"} onChange={(e) => onChange(e.target.value)} className="h-7 w-9 rounded border-0 bg-transparent" />
        {onClear && (
          <button type="button" aria-label={t("edit.reset") + " " + label} className="text-xs underline" style={{ color: "var(--color-ink-faint)" }} onClick={onClear}>
            ✕
          </button>
        )}
      </div>
    </div>
  );
}

export default function WidgetEditorModal({ widget, existing, onClose, onSave }: Props) {
  const dialog = useDialog(handleClose);
  const { t } = useLang();
  const [style, setStyle] = useState<ClockStyle>(widget.style);
  const [size, setSize] = useState({ width: widget.width, height: widget.height });
  const [customStyles, setCustomStyles] = useState<CustomClockStyle[]>(() => loadCustomClockStyles());
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const [section, setSection] = useState<(typeof sections)[number]>("studio.style");
  const [scene, setScene] = useState<(typeof scenes)[number]>("landscape");
  const [anchor, setAnchor] = useState<number | null>(existing ? null : 2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  function updateSize(next: { width:number; height:number }) {
    setSize(next);
    if (existing) void resizeWidgetWindow(widget.id, next.width, next.height);
  }
  function update(next: ClockStyle) {
    setStyle(next);
    if (existing) void emitStyleUpdate(widget.id, next);
  }
  function choose(p: {style: ClockStyle; width?: number; height?: number}) {
    update(p.style);
    if (p.width && p.height) updateSize({width: p.width, height: p.height});
  }

  function patch(p: Partial<ClockStyle>) {
    update(normalizeClockStyle({ ...style, ...p }));
  }
  function patchDigital(p: Partial<ClockStyle["digital"]>) {
    update(normalizeClockStyle({ ...style, digital: { ...style.digital, ...p } }));
  }
  function patchAnalog(p: Partial<ClockStyle["analog"]>) {
    update(normalizeClockStyle({ ...style, analog: { ...style.analog, ...p } }));
  }
  function patchBackground(p: Partial<ClockStyle["background"]>) {
    update(normalizeClockStyle({ ...style, background: { ...style.background, ...p } }));
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_TEXTURE_BYTES) {
      window.alert(t("editor.imageTooBig"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => patchBackground({ imageDataUrl: reader.result as string });
    reader.readAsDataURL(file);
  }

  function saveAsStyle() {
    const trimmed = name.trim();
    if (!trimmed) return;
    const next = [...customStyles, { id: crypto.randomUUID(), name: trimmed, style, ...size }];
    try { saveCustomClockStyles(next); } catch { setError(true); return; }
    setCustomStyles(next);
    setNaming(false);
  }

  function removeCustomStyle(id: string) {
    const next = customStyles.filter((s) => s.id !== id);
    setCustomStyles(next);
    saveCustomClockStyles(next);
  }

  function handleClose() {
    if (busy) return;
    if (naming) {setNaming(false); return;}
    if (existing) {
      void emitStyleUpdate(widget.id, widget.style);
      void resizeWidgetWindow(widget.id, widget.width, widget.height);
    }
    onClose();
  }
  async function handleSave() {
    setBusy(true);
    try { await onSave(style, size, anchor); }
    catch { setError(true); setBusy(false); }
  }

  const supportsArt = !["classic","flip","stack"].includes(style.layout);
  function palette(accent: string) {
    const patchClock = style.layout === "flip"
      ? { digital: {...style.digital, color: accent} }
      : style.layout === "classic"
      ? { digital: {...style.digital, dateColor: accent}, background: {...style.background, dividerColor: accent} }
      : style.mode === "analog" ? { analog: {...style.analog, handSecond: accent} } : {};
    patch({accent, ...patchClock});
  }
  return <div className="studio-shade clock-backdrop" onClick={e => {e.stopPropagation(); handleClose();}}>
    <div ref={dialog} role="dialog" aria-modal="true" tabIndex={-1} aria-label={t("editor.title")}
      className="clock-studio glass-strong" onClick={e => e.stopPropagation()}>
      <div className="clock-stage" data-scene={scene}>
        {scene === "landscape" && <svg className="landscape-art" viewBox="0 0 640 680" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="494" cy="122" r="44" fill="#fff5ce" opacity=".8"/>
          <path fill="#638097" d="M0 312 77 236 153 261 245 190 420 340 541 236 618 225 640 190V680H0Z"/>
          <path fill="#475f78" d="M0 230 111 269 290 394 373 345 423 391 560 259 650 231V680H0Z"/>
          <path fill="#293e58" d="M0 322 83 283 290 431 430 470 580 330 640 345V680H0Z"/>
          <path fill="#142837" d="M0 395 88 372 248 480 365 502 525 428 640 365V680H0Z"/>
          <path fill="#0d1924" d="M0 436 78 432 360 584 640 446V680H0Z"/>
          {Array.from({length:110},(_,i) => {
            const x = i * 6;
            return <path key={i} fill="#0d1924" transform={`translate(${x} ${607-Math.abs(x-340)*.46}) scale(${.55+(i*19%14)/11})`}
              d="M0-70 -7-45 -3-48 -12-28 -7-31 -16-12 -2-15 -2 0H2V-15L16-12 7-31 12-28 3-48 7-45Z"/>;
          })}
        </svg>}
        <div className="clock-on-wall"><ClockPreview style={style} {...size}/></div>
        <div className="scene-switch">
          {scenes.map(key => <button key={key} className="scene-dot" aria-label={t(`studio.${key}`)} title={t(`studio.${key}`)}
            data-scene={key} aria-pressed={scene === key} onClick={() => setScene(key)} />)}
          <span>{size.width} × {size.height}</span>
        </div>
      </div>
      <div className="studio-side clock-controls">
        <header className="studio-head">
          <h2>{t("editor.title")}</h2>
          <button type="button" className="studio-icon" aria-label={t("lightbox.close")} onClick={handleClose}><X size={19}/></button>
        </header>
        <nav className="studio-tabs">{sections.map(key => <button key={key} aria-pressed={section === key} onClick={() => setSection(key)}>{t(key)}</button>)}</nav>
        <div className="studio-scroll" key={section}>
          {section === "studio.style" && <>
            <section>
              <div className="clock-choices">
                {CLOCK_PRESETS.map(p => <button key={p.id} aria-pressed={p.style.layout === style.layout && p.style.mode === style.mode} onClick={() => choose(p)}>
                  <ClockPreview {...p} sample/><span>{p.name}</span>
                </button>)}
              </div>
            </section>
            <section>
              <ColorField label={t("studio.accent")} value={style.accent} onChange={palette}/>
              <div className="palette">{accents.map(c => <button key={c} aria-label={c} aria-pressed={style.accent === c} style={{background:c}} onClick={() => palette(c)}/>)}</div>
            </section>
            {customStyles.length > 0 && <section>
              <h3>{t("editor.myStyles")}</h3>
              {customStyles.map(p => <div className="studio-inline" key={p.id}>
                <button className="studio-btn" onClick={() => choose(p)}>{p.name}</button>
                <button className="studio-icon" onClick={() => removeCustomStyle(p.id)} aria-label={t("editor.deleteStyle")}><X size={15}/></button>
              </div>)}
            </section>}
            <details><summary>{t("studio.classic")}</summary><div className="flex flex-wrap gap-2">
              {CLASSIC_CLOCK_PRESETS.map(p => <button key={p.id} className="chip" onClick={() => choose(p)}>{p.name}</button>)}
            </div></details>
          </>}
          {section === "editor.size" && <>
            <section>
              <h3>{t("studio.anchor")}</h3>
              <div className="anchor-map">{Array.from({length:9},(_,i) => {
                const row = (["top","middle","bottom"] as const)[Math.floor(i/3)];
                const col = (["left","center","right"] as const)[i%3];
                const label = t(`studio.${row}`) + " " + t(`studio.${col}`);
                return <button key={i} aria-label={label} title={label} aria-pressed={i===anchor} onClick={() => setAnchor(i)}><i/></button>;
              })}</div>
            </section>
          <div className="border-t pt-4" style={{ borderColor: "var(--color-border)" }}>
            <p className="mb-1.5 text-xs font-medium" style={{ color: "var(--color-ink-muted)" }}>
              {t("editor.size")}
            </p>
            <div className="flex flex-col gap-2.5">
              <SliderField label={t("editor.width")} value={size.width} min={80} max={1400} step={10} onChange={(width) => updateSize({ ...size, width })} />
              <SliderField label={t("editor.height")} value={size.height} min={60} max={800} step={10} onChange={(height) => updateSize({ ...size, height })} />
            </div>
            <button type="button" className="mt-2 inline-block text-xs underline" style={{ color: "var(--color-ink-faint)" }} onClick={() => updateSize({ width: Math.min(800, Math.max(size.width, size.height)), height: Math.min(800, Math.max(size.width, size.height)) })}>
              {t("editor.square")}
            </button>
          </div>

          <div className="border-t pt-4" style={{ borderColor: "var(--color-border)" }}>
            <p className="mb-1.5 text-xs font-medium" style={{ color: "var(--color-ink-muted)" }}>
              {t("editor.transform")}
            </p>
            <div className="flex flex-col gap-2.5">
              <SliderField label={t("editor.rotation")} value={style.rotation} min={-45} max={45} onChange={(rotation) => patch({ rotation })} />
              <SliderField label={t("editor.opacity")} value={style.opacity} min={10} max={100} onChange={(opacity) => patch({ opacity })} />
            </div>
          </div>
          </>}
          {section === "editor.background" && <>
            {supportsArt && <CheckboxField label={t("studio.pattern")} checked={style.artwork} onChange={artwork => patch({artwork})}/>}
          <div className="border-t pt-4" style={{ borderColor: "var(--color-border)" }}>
            <p className="mb-1.5 text-xs font-medium" style={{ color: "var(--color-ink-muted)" }}>
              {t("editor.background")}
            </p>
            <ChipRow
              options={["none", "solid", "gradient", "glass", "image"] as BackgroundKind[]}
              value={style.background.kind}
              onChange={(kind) => patchBackground({ kind })}
              labels={{ none: t("editor.bgNone"), solid: t("editor.bgSolid"), gradient: t("editor.bgGradient"), glass: t("editor.bgGlass"), image: t("editor.bgImage") }}
            />

            {style.background.kind !== "none" && (
              <div className="mt-3 flex flex-col gap-2.5">
                {style.background.kind === "image" ? (
                  <label className="cursor-pointer rounded-lg border px-3 py-2 text-center text-sm" style={{ borderColor: "var(--color-border)", color: "var(--color-ink-muted)" }}>
                    {t("editor.uploadImage")}
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                  </label>
                ) : (
                  <>
                    <ColorField label={t("editor.color")} value={style.background.color} onChange={(color) => patchBackground({ color })} />
                    {style.background.kind === "gradient" && <ColorField label={t("editor.color2")} value={style.background.color2} onChange={(color2) => patchBackground({ color2 })} />}
                  </>
                )}
                <SliderField label={t("editor.opacity")} value={style.background.opacity} min={0} max={100} onChange={(opacity) => patchBackground({ opacity })} />
                {style.background.kind === "glass" && <SliderField label={t("editor.blur")} value={style.background.blur} min={0} max={40} onChange={(blur) => patchBackground({ blur })} />}
                <SliderField label={t("editor.cornerRadius")} value={Math.min(style.background.cornerRadius, 60)} min={0} max={60} onChange={(cornerRadius) => patchBackground({ cornerRadius })} />
                <div className="flex items-center gap-2">
                  <button type="button" className="chip" data-active={style.background.cornerRadius >= 999} onClick={() => patchBackground({ cornerRadius: 999 })}>
                    {t("editor.round")}
                  </button>
                </div>
                <ColorField
                  label={t("editor.border")}
                  value={style.background.borderColor || "#ffffff"}
                  onChange={(borderColor) => patchBackground({ borderColor })}
                  onClear={style.background.borderColor ? () => patchBackground({ borderColor: "" }) : undefined}
                />
              </div>
            )}

            <div className="mt-3 flex flex-col gap-2.5 border-t pt-3" style={{ borderColor: "var(--color-border)" }}>
              <CheckboxField label={t("editor.outline")} checked={style.background.outline} onChange={(outline) => patchBackground({ outline })} />
              {style.background.outline && <ColorField label={t("editor.outlineColor")} value={style.background.outlineColor} onChange={(outlineColor) => patchBackground({ outlineColor })} />}

            {style.mode === "digital" && <>
              <CheckboxField label={t("editor.divider")} checked={style.background.divider} onChange={(divider) => patchBackground({ divider })} />
              {style.background.divider && <ColorField label={t("editor.dividerColor")} value={style.background.dividerColor} onChange={(dividerColor) => patchBackground({ dividerColor })} />}
            </>}
            </div>
          </div>
          </>}
          {section === "editor.face" && <>
            <section>
              <ChipRow options={["digital","analog"]} labels={{digital: t("editor.modeDigital"), analog: t("studio.analog")}} value={style.mode}
                onChange={mode => {if (mode !== style.mode) choose(CLOCK_PRESETS[mode === "analog" ? 1 : 0]);}}/>
            </section>
          {style.mode === "digital" ? (
            <div className="border-t pt-4" style={{ borderColor: "var(--color-border)" }}>
              <p className="mb-1.5 text-xs font-medium" style={{ color: "var(--color-ink-muted)" }}>
                {t("editor.font")}
              </p>
              <div className="type-options">
                {FONT_OPTIONS.map((f) => (
                  <button key={f.id} type="button" aria-pressed={style.digital.fontId === f.id} data-active={style.digital.fontId === f.id} onClick={() => patchDigital({ fontId: f.id })}>
                  <span style={{fontFamily:fontFamilyFor(f.id)}}>12:34</span><small>{f.label}</small>
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-2.5">
                <SliderField label={t("editor.fontSize")} value={style.digital.fontSize} min={16} max={320} step={2} onChange={(fontSize) => patchDigital({ fontSize })} />
                <SliderField label={t("editor.fontWeight")} value={style.digital.fontWeight} min={200} max={800} step={100} onChange={(fontWeight) => patchDigital({ fontWeight })} />
                <SliderField label={t("editor.letterSpacing")} value={style.digital.letterSpacing} min={-2} max={8} onChange={(letterSpacing) => patchDigital({ letterSpacing })} />
                <ColorField label={t("editor.color")} value={style.digital.color} onChange={(color) => patchDigital({ color })} />
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-sm" style={{ color: "var(--color-ink)" }}>
                <CheckboxField label={t("editor.showSeconds")} checked={style.digital.showSeconds} onChange={(showSeconds) => patchDigital({ showSeconds })} />
                <CheckboxField label={t("editor.glow")} checked={style.digital.glow} onChange={(glow) => patchDigital({ glow })} />
                <CheckboxField label={t("editor.italic")} checked={style.digital.italic} onChange={(italic) => patchDigital({ italic })} />
                <CheckboxField label={t("editor.uppercase")} checked={style.digital.uppercase} onChange={(uppercase) => patchDigital({ uppercase })} />
              </div>
              <div className="mt-3">
                <ChipRow options={["24h", "12h"]} value={style.digital.format} onChange={(format) => patchDigital({ format })} labels={{ "24h": t("editor.format24"), "12h": t("editor.format12") }} />
              </div>

              <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--color-border)" }}>
                <CheckboxField className="mb-2 font-medium" label={t("editor.showDate")} checked={style.digital.showDate} onChange={(showDate) => patchDigital({ showDate })} />
                {style.digital.showDate && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {FONT_OPTIONS.map((f) => (
                        <button key={f.id} type="button" className="chip" data-active={style.digital.dateFontId === f.id} onClick={() => patchDigital({ dateFontId: f.id })}>
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <SliderField label={t("editor.fontSize")} value={style.digital.dateFontSize} min={10} max={100} onChange={(dateFontSize) => patchDigital({ dateFontSize })} />
                    <ColorField label={t("editor.color")} value={style.digital.dateColor} onChange={(dateColor) => patchDigital({ dateColor })} />
                    <ChipRow
                      options={["long", "short"]}
                      value={style.digital.dateFormat}
                      onChange={(dateFormat) => patchDigital({ dateFormat })}
                      labels={{ long: t("editor.dateLong"), short: t("editor.dateShort") }}
                    />
                    <CheckboxField label={t("editor.uppercase")} checked={style.digital.dateUppercase} onChange={(dateUppercase) => patchDigital({ dateUppercase })} />
                  </div>
                )}
              </div>

              <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--color-border)" }}>
                <CheckboxField className="mb-2 font-medium" label={t("editor.showWeather")} checked={style.digital.showWeather} onChange={(showWeather) => patchDigital({ showWeather })} />
                {style.digital.showWeather && (
                  <div className="flex flex-col gap-2.5">
                    <ChipRow
                      options={["auto", "manual"]}
                      value={style.digital.weatherLocationMode}
                      onChange={(weatherLocationMode) => patchDigital({ weatherLocationMode })}
                      labels={{ auto: t("editor.weatherAuto"), manual: t("editor.weatherManual") }}
                    />
                    {style.digital.weatherLocationMode === "manual" && (
                      <input
                        value={style.digital.weatherLocationQuery}
                        onChange={(e) => patchDigital({ weatherLocationQuery: e.target.value })}
                        placeholder={t("editor.weatherCityPlaceholder")}
                        className="rounded-lg border px-3 py-2 text-sm outline-none"
                        style={{ borderColor: "var(--color-border)", background: "var(--color-surface)", color: "var(--color-ink)" }}
                      />
                    )}
                    <ChipRow options={["c", "f"]} value={style.digital.weatherUnit} onChange={(weatherUnit) => patchDigital({ weatherUnit })} labels={{ c: "°C", f: "°F" }} />
                    <SliderField label={t("editor.fontSize")} value={style.digital.weatherFontSize} min={10} max={80} onChange={(weatherFontSize) => patchDigital({ weatherFontSize })} />
                    <ColorField label={t("editor.color")} value={style.digital.weatherColor} onChange={(weatherColor) => patchDigital({ weatherColor })} />
                    <CheckboxField label={t("editor.showForecast")} checked={style.digital.showForecast} onChange={(showForecast) => patchDigital({ showForecast })} />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="border-t pt-4" style={{ borderColor: "var(--color-border)" }}>
              <p className="mb-1.5 text-xs font-medium" style={{ color: "var(--color-ink-muted)" }}>
                {t("editor.face")}
              </p>
              <div className="mb-3">
                <ChipRow
                  options={["minimal", "ticks", "numerals", "roman"] as AnalogFace[]}
                  value={style.analog.face}
                  onChange={(face) => patchAnalog({ face })}
                  labels={{ minimal: t("editor.faceMinimal"), ticks: t("editor.faceTicks"), numerals: t("editor.faceNumerals"), roman: t("editor.faceRoman") }}
                />
              </div>
              <div className="flex flex-col gap-2.5">
                <ColorField
                  label={t("editor.faceColor")}
                  value={style.analog.faceColor || "#ffffff"}
                  onChange={(faceColor) => patchAnalog({ faceColor })}
                  onClear={style.analog.faceColor ? () => patchAnalog({ faceColor: "" }) : undefined}
                />
                <ColorField label={t("editor.tickColor")} value={style.analog.tickColor} onChange={(tickColor) => patchAnalog({ tickColor })} />
                <ColorField label={t("editor.handHour")} value={style.analog.handHour} onChange={(handHour) => patchAnalog({ handHour })} />
                <ColorField label={t("editor.handMinute")} value={style.analog.handMinute} onChange={(handMinute) => patchAnalog({ handMinute })} />
                <ColorField label={t("editor.handSecond")} value={style.analog.handSecond} onChange={(handSecond) => patchAnalog({ handSecond })} />
              </div>
              <CheckboxField className="mt-3" label={t("editor.showSecondHand")} checked={style.analog.showSecondHand} onChange={(showSecondHand) => patchAnalog({ showSecondHand })} />
            </div>
          )}
          </>}
        </div>
        <footer className="studio-footer">
          {error && <p className="studio-error" role="alert">{t("studio.error")}</p>}
          {naming ? <div className="studio-inline">
            <input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={60}
              onKeyDown={e => {if (e.key === "Enter") saveAsStyle();}} placeholder={t("editor.styleNamePlaceholder")} />
            <button className="studio-icon" onClick={saveAsStyle} aria-label={t("action.save")}><Check size={18}/></button>
            <button className="studio-icon" onClick={() => setNaming(false)} aria-label={t("action.cancel")}><X size={18}/></button>
          </div> : <button className="save-look" onClick={() => {setName(""); setNaming(true);}}><BookmarkPlus size={16}/>{t("editor.saveStyle")}</button>}
          <div className="studio-inline">
            <button className="studio-btn" disabled={busy} onClick={handleClose}>{t("action.cancel")}</button>
            <button className="studio-btn primary" disabled={busy} onClick={handleSave}>{t(existing ? "action.save" : "studio.place")}</button>
          </div>
        </footer>
      </div>
    </div>
  </div>;
}
