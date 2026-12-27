import { grade } from "./colorGrade";
import { isNeutral, type Adjustments } from "./photoFilters";
import type { CropRect } from "./tauri";

export function drawCrop(canvas: HTMLCanvasElement, img: HTMLImageElement, crop: CropRect, width: number, height: number) {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
  return ctx;
}

// One in-flight frame per renderer. The caller coalesces slider events while
// the worker processes it. Export uses a separate renderer at target size.
export class PhotoRenderer {
  private worker?: Worker;
  private fallback = false;

  async render(source: CanvasRenderingContext2D, a: Adjustments): Promise<ImageData> {
    const read = () => source.getImageData(0, 0, source.canvas.width, source.canvas.height);
    if (isNeutral(a)) return read();
    if (!this.fallback) {
      try {
        const worker = this.worker ??= new Worker(new URL("./grade.worker.ts", import.meta.url), { type: "module" });
        const image = read();
        return await new Promise<ImageData>((resolve, reject) => {
          worker.onmessage = e => resolve(e.data);
          worker.onerror = worker.onmessageerror = reject;
          worker.postMessage({ image, adjust: a }, [image.data.buffer]);
        });
      } catch {
        this.dispose();
        this.fallback = true;
      }
    }
    const image = read();
    grade(image.data, image.width, image.height, a);
    return image;
  }

  dispose() {
    this.worker?.terminate();
    this.worker = undefined;
  }
}

export async function renderJpeg(img: HTMLImageElement, crop: CropRect, width: number, height: number, a: Adjustments) {
  const renderer = new PhotoRenderer();
  const canvas = document.createElement("canvas");
  try {
    const ctx = drawCrop(canvas, img, crop, width, height);
    if (!isNeutral(a)) ctx.putImageData(await renderer.render(ctx, a), 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(b => b ? resolve(b) : reject(new Error("Canvas export failed")), "image/jpeg", .95),
    );
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(",")[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } finally {
    canvas.width = 0;
    renderer.dispose();
  }
}
