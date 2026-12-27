import { DEFAULT_CLOCK_STYLE, type AnalogStyle, type ClockBackground, type ClockStyle, type DigitalStyle } from "./clockStyle";

export interface ClockPreset {
  id: string;
  name: string;
  width: number;
  height: number;
  style: ClockStyle;
}

interface ClockStyleOverrides extends Partial<Omit<ClockStyle, "background" | "digital" | "analog">> {
  background?: Partial<ClockBackground>;
  digital?: Partial<DigitalStyle>;
  analog?: Partial<AnalogStyle>;
}

function preset(id: string, name: string, overrides: ClockStyleOverrides, width = 420, height = 160): ClockPreset {
  return {
    id,
    name, width, height,
    style: {
      ...DEFAULT_CLOCK_STYLE,
      ...overrides,
      background: { ...DEFAULT_CLOCK_STYLE.background, ...overrides.background },
      digital: { ...DEFAULT_CLOCK_STYLE.digital, ...overrides.digital },
      analog: { ...DEFAULT_CLOCK_STYLE.analog, ...overrides.analog },
    },
  };
}

const clean = { glow: false, dateFontId: "golos", dateFontSize: 16, dateFormat: "short" as const };
const dial = { kind: "solid" as const, cornerRadius: 999, opacity: 100, borderColor: "" };

export const CLOCK_PRESETS: ClockPreset[] = [
  preset("summit", "Alpine", {
    layout: "summit", accent: "#ffdb93",
    background: { kind: "gradient", color: "#54396e", color2: "#ff9577", opacity: 100, cornerRadius: 32 },
    digital: { ...clean, fontId: "fraunces", fontWeight: 400, fontSize: 94, letterSpacing: -2, dateFontSize: 15 },
  }, 420, 230),
  preset("studio", "Forma", {
    mode: "analog", layout: "studio", accent: "#fa542e",
    background: { ...dial, color: "#f6f1e4" },
    analog: { face: "numerals", tickColor: "#25262a", handHour: "#232327", handMinute: "#232327", handSecond: "#fa542e" },
  }, 260, 260),
  preset("flip", "Terminal", {
    layout: "flip", accent: "#e7eaff",
    background: { kind: "none", color: "#181924", opacity: 96, cornerRadius: 22 },
    digital: { ...clean, fontId: "oswald", fontWeight: 600, fontSize: 116, dateFontId: "mono", dateFontSize: 17, color: "#fafaff" },
  }, 420, 230),
  preset("orbit", "Orbit", {
    layout: "orbit", accent: "#8affdc",
    background: { ...dial, color: "#091823", opacity: 94 },
    digital: { ...clean, fontId: "space", fontSize: 54, fontWeight: 600, dateFontSize: 13, dateColor: "#9ceedd" },
  }, 290, 290),
  preset("ribbon", "Wave", {
    layout: "ribbon", accent: "#84ecff",
    background: { kind: "gradient", color: "#2128cd", color2: "#ba67ef", cornerRadius: 36, opacity: 100 },
    digital: { ...clean, fontId: "space", fontSize: 108, fontWeight: 700, letterSpacing: -2 },
  }, 410, 210),
  preset("petal", "Bloom", {
    mode: "analog", layout: "petal", accent: "#ffbbd3",
    background: { ...dial, color: "#ffbbd3" },
    analog: { face: "ticks", tickColor: "#782d51", handHour: "#802b55", handMinute: "#802b55", handSecond: "#f53462" },
  }, 270, 270),
  preset("stack", "Signal", {
    layout: "stack", accent: "#ccfa56",
    digital: { ...clean, fontId: "space", fontSize: 124, fontWeight: 700, showDate: false, letterSpacing: -2 },
    background: { kind: "solid", color: "#171b17", cornerRadius: 32, opacity: 96 },
  }, 215, 280),
  preset("classic", "Édition", {
    digital: { ...clean, fontId: "fraunces", fontSize: 100, fontWeight: 300, dateFontId: "lora", dateFontSize: 21, dateFormat: "long", dateUppercase: false },
    background: { divider: true, dividerColor: "#ffffff99", kind: "none" },
  }, 440, 175),
  preset("lunar", "Luna", {
    mode: "analog", layout: "lunar", accent: "#f9d79b",
    background: { ...dial, kind: "gradient", color: "#352659", color2: "#10112a" },
    analog: { face: "roman", tickColor: "#ffedc7", handHour: "#ffe2ab", handMinute: "#fff2dd", handSecond: "#ffa77c", showSecondHand: false },
  }, 290, 290),
];

export const CLASSIC_CLOCK_PRESETS: ClockPreset[] = [
  preset("glow-minimal", "Glow Minimal", {
    digital: { fontId: "inter", fontWeight: 800, fontSize: 84, color: "#ffffff", glow: true, showDate: true, dateFontSize: 20, dateUppercase: true },
  }),
  preset("clean-sans", "Clean Sans", {
    digital: { fontId: "system", fontWeight: 700, fontSize: 76, color: "#ffffff", glow: false, showDate: true, dateFormat: "long", dateUppercase: true, dateFontSize: 18 },
  }),
  preset("neon-pink", "Neon Pink", {
    digital: { fontId: "orbitron", fontWeight: 700, fontSize: 64, color: "#ff4fd8", letterSpacing: 1, glow: true, showDate: false },
  }),
  preset("fire-script", "Fire Script", {
    background: { divider: true, dividerColor: "rgba(255,255,255,0.6)" },
    digital: { fontId: "oswald", fontWeight: 700, fontSize: 68, color: "#f0a04b", italic: true, uppercase: true, glow: false, showDate: true, dateFontId: "oswald", dateFontSize: 22, dateUppercase: true, dateColor: "#ffffff" },
  }),
  preset("ring-outline", "Ring Outline", {
    background: { outline: true, outlineColor: "rgba(255,255,255,0.55)", cornerRadius: 999 },
    digital: { fontId: "inter", fontWeight: 500, fontSize: 44, color: "#ffffff", glow: false, showDate: true, dateFontSize: 15, dateUppercase: true },
  }),
  preset("frosted-bars", "Frosted Bars", {
    background: { kind: "solid", color: "#ffffff", opacity: 12, cornerRadius: 4 },
    digital: { fontId: "system", fontWeight: 300, fontSize: 46, color: "#ffffff", letterSpacing: 4, glow: false, showDate: false },
  }),
  preset("thin-editorial", "Thin Editorial", {
    digital: { fontId: "georgia", fontWeight: 400, fontSize: 60, color: "#ffffff", glow: false, showDate: true, dateFormat: "long", dateUppercase: false, dateFontId: "georgia", dateFontSize: 20 },
  }),
  preset("retro-mono", "Retro Mono", {
    digital: { fontId: "mono", fontWeight: 700, fontSize: 58, color: "#e8e8e8", letterSpacing: 4, glow: false, showDate: true, dateFormat: "short", dateUppercase: true, dateFontId: "mono", dateFontSize: 16 },
  }),
  preset("ultra-thin", "Ultra Thin", {
    digital: { fontId: "system", fontWeight: 200, fontSize: 120, color: "rgba(255,255,255,0.85)", glow: false, showSeconds: false, showDate: false },
  }),
  preset("divider-classic", "Divider Classic", {
    background: { divider: true, dividerColor: "rgba(255,255,255,0.45)" },
    digital: {
      fontId: "playfair",
      fontWeight: 600,
      fontSize: 66,
      color: "#ffffff",
      glow: false,
      showDate: true,
      dateFontId: "playfair",
      dateFontSize: 19,
      dateUppercase: true,
      showWeather: true,
      weatherFontSize: 22,
      weatherColor: "#ffffff",
      showForecast: true,
    },
  }),
];
