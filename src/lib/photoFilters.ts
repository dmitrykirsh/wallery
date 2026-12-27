import type { TranslationKey } from "./i18n";

export interface Adjustments {
  brightness: number; // 100 = neutral
  contrast: number; // 100 = neutral
  saturation: number; // 100 = neutral
  hue: number; // degrees, 0 = neutral
  sepia: number; // 0 = neutral
  grayscale: number; // 0 = neutral
  invert: number;
  strength: number;
  shadows: number;
  highlights: number;
  temperature: number;
  tint: number;
  vibrance: number;
  fade: number;
  grain: number;
  vignette: number;
  shadowColor: string;
  lightColor: string;
  toning: number;
  duotone: boolean;
}

export const NEUTRAL_ADJUSTMENTS: Adjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  sepia: 0,
  grayscale: 0,
  invert: 0,
  strength: 100,
  shadows: 0, highlights: 0, temperature: 0, tint: 0, vibrance: 0,
  fade: 0, grain: 0, vignette: 0,
  shadowColor: "#19667b", lightColor: "#ffb363", toning: 0, duotone: false,
};

/** Saved presets from earlier releases only have the first seven fields. */
export function normalizeAdjustments(input: Partial<Adjustments>): Adjustments {
  return { ...NEUTRAL_ADJUSTMENTS, ...input };
}

export function isNeutral(a: Adjustments): boolean {
  return a.strength === 0 || (Object.keys(NEUTRAL_ADJUSTMENTS) as (keyof Adjustments)[]).every(
    key => ["strength", "shadowColor", "lightColor", "duotone"].includes(key) || a[key] === NEUTRAL_ADJUSTMENTS[key],
  );
}

export interface Look {
  id: TranslationKey;
  group: "film" | "cinema" | "graphic";
  adjust: Adjustments;
}

function look(group: Look["group"], id: TranslationKey, shadowColor: string, lightColor: string, toning: number, patch: Partial<Adjustments>): Look {
  return { group, id, adjust: normalizeAdjustments({ shadowColor, lightColor, toning, ...patch }) };
}

export const LOOKS: Look[] = [
  look("cinema", "look.coast", "#086875", "#ffae64", 55, { contrast: 118, shadows: 18, highlights: -24, vibrance: 30, vignette: 24 }),
  look("cinema", "look.dusk", "#302064", "#ff8172", 62, { contrast: 110, temperature: 17, fade: 8, highlights: 12, grain: 10 }),
  look("cinema", "look.north", "#052d57", "#acf2ff", 65, { saturation: 66, contrast: 116, brightness: 87, tint: -11, vignette: 34 }),
  look("cinema", "look.ember", "#461616", "#ffd171", 68, { contrast: 125, highlights: -18, temperature: 32, shadows: 7, vignette: 35 }),
  look("film", "look.porcelain", "#58476b", "#fff1df", 31, { brightness: 110, fade: 36, saturation: 69, highlights: -15, shadows: 32, grain: 15 }),
  look("film", "look.pine", "#123a30", "#fff1ac", 58, { contrast: 112, saturation: 72, highlights: -35, fade: 17, grain: 24, vignette: 21 }),
  look("film", "look.honey", "#612f25", "#ffde8a", 39, { brightness: 108, temperature: 27, shadows: 24, contrast: 114, grain: 32, fade: 26 }),
  look("film", "look.silver", "#161721", "#fff5e3", 25, { grayscale: 100, contrast: 133, highlights: -16, grain: 47, vignette: 28 }),
  look("graphic", "look.riso", "#191345", "#ff8056", 100, { duotone: true, contrast: 140, grain: 40 }),
  look("graphic", "look.ink", "#0b36a7", "#fffad8", 100, { duotone: true, brightness: 110, contrast: 130, grain: 26 }),
  look("graphic", "look.lime", "#0a1922", "#dbff70", 100, { duotone: true, contrast: 150, vignette: 24 }),
  look("graphic", "look.iris", "#37077a", "#f7abf9", 100, { duotone: true, contrast: 117, fade: 8, grain: 13 }),
];

export interface FilterPreset {
  id: string;
  name: TranslationKey;
  adjust: Adjustments;
}

function preset(id: string, name: TranslationKey, overrides: Partial<Adjustments>): FilterPreset {
  return { id, name, adjust: { ...NEUTRAL_ADJUSTMENTS, ...overrides } };
}

// The previous named filters remain available under Classic.
export const PRESET_FILTERS: FilterPreset[] = [
  preset("vivid", "classic.vivid", { contrast: 112, saturation: 145 }),
  preset("vivid-warm", "classic.vivid-warm", { contrast: 108, saturation: 130, hue: -8, brightness: 104 }),
  preset("vivid-cool", "classic.vivid-cool", { contrast: 110, saturation: 125, hue: 10, brightness: 102 }),
  preset("dramatic", "classic.dramatic", { contrast: 140, saturation: 90, brightness: 95 }),
  preset("dramatic-cool", "classic.dramatic-cool", { contrast: 135, saturation: 85, hue: 12, brightness: 92 }),
  preset("mono", "classic.mono", { grayscale: 100, contrast: 108 }),
  preset("noir", "classic.noir", { grayscale: 100, contrast: 145, brightness: 88 }),
  preset("silvertone", "classic.silvertone", { grayscale: 100, brightness: 112, contrast: 95 }),
  preset("sepia", "classic.sepia", { sepia: 75, contrast: 105, saturation: 95 }),
  preset("vintage", "classic.vintage", { sepia: 35, saturation: 80, contrast: 92, brightness: 106 }),
  preset("faded", "classic.faded", { contrast: 82, saturation: 65, brightness: 110 }),
  preset("chrome", "classic.chrome", { saturation: 140, contrast: 118, brightness: 102 }),
  preset("cool", "classic.cool", { hue: 15, saturation: 108, brightness: 102 }),
  preset("warm", "classic.warm", { hue: -12, saturation: 112, brightness: 104 }),
  preset("golden-hour", "classic.golden-hour", { sepia: 25, saturation: 122, hue: -8, brightness: 106 }),
  preset("moody-blue", "classic.moody-blue", { hue: 25, saturation: 90, contrast: 116, brightness: 90 }),
  preset("pastel", "classic.pastel", { saturation: 55, brightness: 114, contrast: 88 }),
  preset("high-key", "classic.high-key", { brightness: 122, contrast: 88, saturation: 95 }),
  preset("low-key", "classic.low-key", { brightness: 78, contrast: 132, saturation: 100 }),
  preset("inverted", "classic.inverted", { invert: 100 }),
];
