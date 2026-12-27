import { describe, expect, it } from "vitest";
import { cropArea, grade } from "./colorGrade";
import { normalizeAdjustments, LOOKS, PRESET_FILTERS, type Adjustments } from "./photoFilters";
import { CLOCK_PRESETS } from "./clockPresets";
import { normalizeClockStyle } from "./clockStyle";
import { getChangelog } from "./changelog";
import { LANGUAGES, translate } from "./i18n";
import { getHelp } from "./help";

const sample = [32,56,94,255,129,160,119,128,203,220,217,240];
function render(adjust: Partial<Adjustments>, values = sample) {
  const pixels = new Uint8ClampedArray(values);
  grade(pixels, values.length / 4, 1, normalizeAdjustments(adjust));
  return [...pixels];
}

describe("photo grading", () => {
  it("preserves the original image with neutral or zero-strength settings", () => {
    expect(render({})).toEqual(sample);
    for (const p of LOOKS) expect(render({ ...p.adjust, strength: 0 })).toEqual(sample);
  });
  it("keeps all 12 new looks distinct, repeatable and alpha-safe", () => {
    const results = new Set<string>();
    for (const p of LOOKS) {
      const result = render(p.adjust);
      expect(render(p.adjust)).toEqual(result);
      expect(result.filter((_,i) => i % 4 === 3)).toEqual([255,128,240]);
      results.add(result.join());
    }
    expect(results.size).toBe(12);
  });
  it("uses the chosen colors at the ends of the duotone curve", () => {
    expect(render({duotone:true, toning:100, shadowColor:"#010203", lightColor:"#fcfbfa"},[0,0,0,255,255,255,255,255]))
      .toEqual([1,2,3,255,252,251,250,255]);
  });
  it("retains classic filters saved before 1.4", () => {
    const saved = { brightness:100, contrast:100, saturation:100, hue:0, sepia:0, grayscale:0, invert:100 };
    expect(render(saved)).toEqual(sample.map((v,i)=> i%4===3 ? v : 255-v));
  });
  it("keeps cropped pixels inside the original for extreme drags", () => {
    for (const aspect of [9/16,1,16/9,32/9]) {
      const c = cropArea(3840,2160,aspect,1.8,{x:-5,y:2});
      expect(c.x).toEqual(0);
      expect(c.y+c.height).toBeCloseTo(2160);
      expect(c.width/c.height).toBeCloseTo(aspect);
      expect(c.width).toBeLessThanOrEqual(3840);
    }
  });
});

describe("clock gallery and localization", () => {
  it("preserves styles and reconstructs old widgets without graphic fields", () => {
    expect(new Set(CLOCK_PRESETS.map(p=>p.style.layout)).size).toBe(9);
    for (const { style } of CLOCK_PRESETS) {
      expect(normalizeClockStyle(JSON.parse(JSON.stringify(style)))).toEqual(style);
    }
    expect(normalizeClockStyle({opacity:44})).toMatchObject({opacity:44,layout:"classic",mode:"digital"});
  });
  it("has filter labels, feature help and release notes in each language", () => {
    for (const {code} of LANGUAGES) {
      for (const p of LOOKS) expect(translate(code,p.id)).toBeTruthy();
      for (const p of PRESET_FILTERS) expect(translate(code,p.name)).toBeTruthy();
      expect(getHelp(code).some(s=>s.title===translate(code,"studio.open") && s.body===translate(code,"help.photoDesign"))).toBe(true);
    }
    expect(new Set(LANGUAGES.map(l=>getChangelog("1.4.0",l.code)?.[0])).size).toBe(6);
  });
});
