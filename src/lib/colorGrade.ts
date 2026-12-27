import { isNeutral, type Adjustments } from "./photoFilters";
import type { CropRect } from "./tauri";

const clamp = (x: number) => Math.max(0, Math.min(255, x));
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) || 0);

// Legacy hue, sepia and monochrome adjustments. Compose their linear
// transforms once per frame instead of evaluating trigonometry per pixel.
function matrix(a: Adjustments) {
  const rad = a.hue * Math.PI / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  function column(r: number, g: number, b: number) {
    const y = r * .213 + g * .715 + b * .072;
    const x = y + c * (r - y) + s * (b - y);
    const v = y + c * (g - y) + s * (.143 * r + .14 * g - .283 * b);
    const z = y + c * (b - y) + s * (y - r);
    const f = a.sepia / 100;
    const R = x + f * (-.607 * x + .769 * v + .189 * z);
    const G = v + f * (.349 * x - .314 * v + .168 * z);
    const B = z + f * (.272 * x + .534 * v - .869 * z);
    const gray = .2126 * R + .7152 * G + .0722 * B;
    return [R, G, B].map(k => k + (gray - k) * a.grayscale / 100);
  }
  return [...column(1,0,0), ...column(0,1,0), ...column(0,0,1)];
}

/** Shared by thumbnails, comparison preview and native export. Edits the
 * RGBA buffer in place. Grain is tied to image pixels, never to frame time. */
export function grade(pixels: Uint8ClampedArray, width: number, height: number, a: Adjustments) {
  if (isNeutral(a)) return;
  const [rr, rg, rb, gr, gg, gb, br, bg, bb] = matrix(a);
  const low = rgb(a.shadowColor), high = rgb(a.lightColor);
  const amount = a.strength / 100;
  const brightness = a.brightness / 100, contrast = a.contrast / 100;
  const saturation = a.saturation / 100, vibrance = a.vibrance / 100;
  const invert = a.invert * 2.55, polarity = 1 - a.invert / 50;
  // A 256-entry luminance curve separates tonal range from chroma. Split
  // toning adds chroma in shadows/highlights without flattening midtones.
  const table = new Float32Array(256 * 3);
  const balance = [.46 * a.temperature + .13 * a.tint, -.29 * a.tint, -.52 * a.temperature + .14 * a.tint];
  const chromatic = (c: number[]) => c.map(v => v - (.213 * c[0] + .715 * c[1] + .072 * c[2]));
  const dark = chromatic(low), light = chromatic(high);
  const mix = a.toning / 100;
  const base = a.duotone ? 1 - mix : 1;
  for (let l = 0; l < 256; l++) {
    const t = l / 255, mid = 4 * t * (1 - t);
    const lift = mid * (a.shadows * (1 - t) ** 2 + a.highlights * t ** 2);
    const fade = a.fade * (.58 - .83 * t);
    const y = clamp(l + lift + fade) / 255;
    const weight = .33 + .67 * mid;
    for (let ch = 0; ch < 3; ch++) {
      const color = a.duotone
        ? low[ch] * (1 - y) + high[ch] * y
        : ((1 - y) ** 2 * dark[ch] + y ** 2 * light[ch]) * (.46 + .74 * mid);
      table[3*l+ch] = (lift + fade + balance[ch] * weight) * base + color * mix;
    }
  }
  let seed = 19349663;
  for (let row = 0, i = 0; row < height; row++) {
    const dy = (row + .5) / height - .5;
    for (let x = 0; x < width; x++, i += 4) {
      const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
      const R = clamp((r * brightness - 127.5) * contrast + 127.5);
      const G = clamp((g * brightness - 127.5) * contrast + 127.5);
      const B = clamp((b * brightness - 127.5) * contrast + 127.5);
      const l = R * .2126 + G * .7152 + B * .0722;
      const chroma = (Math.max(R,G,B) - Math.min(R,G,B)) / 255;
      const sat = saturation * (1 + vibrance * (1 - chroma));
      const u = l + (R - l) * sat, v = l + (G - l) * sat, w = l + (B - l) * sat;
      const red = invert + polarity * (u * rr + v * gr + w * br);
      const green = invert + polarity * (u * rg + v * gg + w * bg);
      const blue = invert + polarity * (u * rb + v * gb + w * bb);
      const j = Math.round(clamp(red * .2126 + green * .7152 + blue * .0722)) * 3;
      const dx = (x + .5) / width - .5;
      const d = 2 * (dx * dx + dy * dy);
      const shade = 1 - a.vignette * .009 * d * d * (2 - d);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = ((seed >>> 16) / 65535 - .5) * a.grain * .78;
      pixels[i] = r + (clamp((red * base + table[j]) * shade + noise) - r) * amount;
      pixels[i+1] = g + (clamp((green * base + table[j+1]) * shade + noise) - g) * amount;
      pixels[i+2] = b + (clamp((blue * base + table[j+2]) * shade + noise) - b) * amount;
    }
  }
}

export function cropArea(w: number, h: number, aspect: number, zoom: number, center: {x:number; y:number}): CropRect {
  const width = Math.min(w, h * aspect) / zoom;
  const height = width / aspect;
  return { width, height,
    x: Math.max(0, Math.min(w - width, center.x * w - width / 2)),
    y: Math.max(0, Math.min(h - height, center.y * h - height / 2)),
  };
}
