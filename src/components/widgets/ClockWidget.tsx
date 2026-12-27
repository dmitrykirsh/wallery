import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ClockArt, AnalogFace, petalMask } from "./ClockArt";
import { backgroundCss, type ClockStyle } from "../../lib/clockStyle";
import { formatClockDate, currentLocale } from "../../lib/clockDate";
import { fontFamilyFor } from "../../lib/googleFonts";
import { fetchWeather, loadCachedWeather, weatherIcon, type WeatherData } from "../../lib/weather";

const WEATHER_REFRESH_MS = 20 * 60 * 1000;
// A failed fetch (network not up yet, provider hiccup) retries soon instead
// of leaving the widget without weather for the whole refresh period.
const WEATHER_RETRY_MS = 30 * 1000;

interface Props {
  style: ClockStyle;
  sample?: boolean;
}

function DigitalFace({ style, now, sample }: Props & {now: Date}) {
  const box = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  // Long dates, a larger font or a forecast must never clip the time.
  useLayoutEffect(() => {
    const parent = box.current!, child = measure.current!;
    const fit = () => {
      const ratio = Math.min(1, parent.clientWidth / Math.max(1, child.offsetWidth), parent.clientHeight / Math.max(1, child.offsetHeight));
      child.style.transform = "scale(" + ratio + ")";
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(parent);
    observer.observe(child);
    return () => observer.disconnect();
  }, []);
  const d = style.digital;

  const [weather, setWeather] = useState<WeatherData | null>(() => (d.showWeather ? loadCachedWeather() : null));
  useEffect(() => {
    if (sample || !d.showWeather) {
      setWeather(null);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    function load() {
      fetchWeather(d.weatherLocationMode, d.weatherLocationQuery, d.weatherUnit).then((w) => {
        if (cancelled) return;
        // Keep showing the previous reading if this attempt failed.
        if (w) setWeather(w);
        timer = setTimeout(load, w ? WEATHER_REFRESH_MS : WEATHER_RETRY_MS);
      });
    }
    timer = setTimeout(load, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sample, d.showWeather, d.weatherLocationMode, d.weatherLocationQuery, d.weatherUnit]);

  let hours = now.getHours();
  const suffix = d.format === "12h" ? (hours >= 12 ? "PM" : "AM") : "";
  if (d.format === "12h") {
    hours = hours % 12;
    if (hours === 0) hours = 12;
  }
  const hh = hours.toString().padStart(2, "0");
  const mm = now.getMinutes().toString().padStart(2, "0");
  const ss = now.getSeconds().toString().padStart(2, "0");
  const dateText = formatClockDate(now, d.dateFormat);
  const flip = style.layout === "flip", stack = style.layout === "stack";
  const parts = [hh, mm, ...(d.showSeconds ? [ss] : [])];
  return (
    <div ref={box} className="digital-box" data-layout={style.layout}>
    <div ref={measure} className="digital-content">
      <div className="time-face"
        style={{
          fontFamily: fontFamilyFor(d.fontId),
          fontWeight: d.fontWeight,
          fontStyle: d.italic ? "italic" : "normal",
          textTransform: d.uppercase ? "uppercase" : "none",
          color: d.color, letterSpacing: d.letterSpacing, fontSize: d.fontSize,
          textShadow: d.glow ? "0 0 .23em " + d.color : undefined,
        }}>
        {flip || stack ? parts.map((value,i) =>
          <span key={i} style={{color: stack && i === 1 ? style.accent : undefined}}>{value}</span>
        ) : parts.join(":")}
        {suffix && <small>{suffix}</small>}
      </div>
      {style.background.divider && <div style={{ width: "70%", height: 1, margin: "0.4em 0", background: style.background.dividerColor }} />}

      {d.showDate && (
        <span
          className="clock-date" style={{
            fontFamily: fontFamilyFor(d.dateFontId),
            color: d.dateColor,
            textTransform: d.dateUppercase ? "uppercase" : "none",
            fontSize: `${d.dateFontSize}px`,
            letterSpacing: d.dateUppercase ? "0.14em" : "0.02em",
            whiteSpace: "nowrap",
            marginTop: style.background.divider ? 0 : "0.3em",
          }}
        >
          {dateText}
        </span>
      )}

      {d.showWeather && weather && (
        <div className="flex items-center gap-2" style={{ marginTop: "0.35em", fontFamily: fontFamilyFor(d.fontId), color: d.weatherColor, fontSize: `${d.weatherFontSize}px`, whiteSpace: "nowrap" }}>
          <span>{weatherIcon(weather.code)}</span>
          <span>
            {weather.temperature > 0 ? "+" : ""}
            {weather.temperature}°{d.weatherUnit === "f" ? "F" : ""}
          </span>
          <span style={{ opacity: 0.75, fontSize: "0.7em" }}>{weather.locationName}</span>
        </div>
      )}

      {d.showWeather && weather && d.showForecast && weather.forecast.length > 0 && (
        <div className="flex gap-3" style={{ marginTop: "0.3em", fontFamily: fontFamilyFor(d.fontId), color: d.weatherColor, fontSize: `${d.weatherFontSize * 0.65}px`, opacity: 0.85 }}>
          {weather.forecast.map((day) => (
            <div key={day.date} className="flex flex-col items-center gap-0.5">
              <span>{new Intl.DateTimeFormat(currentLocale(), { weekday: "short" }).format(new Date(day.date))}</span>
              <span>{weatherIcon(day.code)}</span>
              <span>
                {day.tempMax > 0 ? "+" : ""}
                {day.tempMax}°
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
    </div>
  );
}

// The gallery uses a fixed hand position. Both the editor and desktop
// use the real local time, including clock changes after system sleep.
export default function ClockWidget({ style, sample = false }: Props) {
  const [now, setNow] = useState(() => {
    const value = new Date();
    if (sample) value.setHours(10, 8, 36, 0);
    return value;
  });
  const shell = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const seconds = style.mode === "analog" || style.digital.showSeconds || style.layout === "orbit";

  useEffect(() => {
    if (sample) return;
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const current = new Date();
      setNow(current);
      const step = seconds ? 1000 : 60000;
      timer = setTimeout(tick, step - current.getTime() % step + 10);
    }
    tick();
    return () => clearTimeout(timer);
  }, [sample, seconds]);

  useLayoutEffect(() => {
    const frame = shell.current!, face = plate.current!;
    const size = () => {
      const w = frame.clientWidth, h = frame.clientHeight;
      const rad = Math.abs(style.rotation) * Math.PI / 180;
      const c = Math.cos(rad), s = Math.sin(rad);
      const scale = Math.min(w / (c*w + s*h || 1), h / (s*w + c*h || 1));
      face.style.transform = "rotate(" + style.rotation + "deg) scale(" + scale + ")";
    };
    size();
    const observer = new ResizeObserver(size);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [style.rotation]);

  const bg = style.background;
  const border = bg.outline ? bg.outlineColor : bg.kind !== "none" ? bg.borderColor : "";
  const clipped = style.layout === "petal" && style.artwork;
  const analog = style.mode === "analog";

  return <div ref={shell} className="clock-shell" style={{ opacity: style.opacity / 100 }}>
    <div ref={plate} className="clock-plate">
      <div className="clock-skin" style={{
        borderRadius: bg.cornerRadius, clipPath: clipped ? petalMask : undefined,
        border: border ? "1px solid " + border : undefined,
      }}>
        <div className="clock-fill" style={backgroundCss(bg)} />
        <ClockArt style={style} now={now}/>
      </div>
      {analog ? <AnalogFace style={style} now={now} /> : <DigitalFace style={style} now={now} sample={sample}/>}
    </div>
  </div>;
}

/** Scale the actual widget, including font sizes and corner radii, to fit
 * its editor or gallery slot. Never use a hand-made stand-in screenshot. */
export function ClockPreview({ style, width, height, sample }: Props & {width:number; height:number}) {
  const holder = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const area = holder.current!;
    const fit = () => {
      const scale = Math.min(area.clientWidth / width, area.clientHeight / height, sample ? 1 : 1.3);
      area.style.setProperty("--fit", String(scale));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(area);
    return () => observer.disconnect();
  }, [width, height, sample]);
  return <div className="clock-preview" ref={holder} aria-hidden="true">
    <div style={{ width, height, transform: "scale(var(--fit, 0))" }}>
      <ClockWidget style={style} sample={sample}/>
    </div>
  </div>;
}
