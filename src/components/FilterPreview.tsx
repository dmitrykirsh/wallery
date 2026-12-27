import { useEffect, useRef, useState } from "react";
import { Columns2, GripVertical } from "lucide-react";
import { useLang } from "../lib/LangContext";
import type { Adjustments } from "../lib/photoFilters";
import { grade } from "../lib/colorGrade";
import { drawCrop, PhotoRenderer } from "../lib/photoRender";
import type { CropRect } from "../lib/tauri";

interface PreviewProps {
  source: HTMLImageElement;
  crop: CropRect;
  adjust: Adjustments;
  compare: boolean;
  canDrag: boolean;
  onPan: (center: { x: number; y: number }) => void;
  onError: () => void;
}

export function Sample({ source, adjust }: Pick<PreviewProps, "source" | "adjust">) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const w = source.naturalWidth, h = source.naturalHeight;
    const ctx = drawCrop(canvas, source, { x: 0, y: 0, width: w, height: h }, 152, Math.max(1, Math.min(290, Math.round(152 * h / w))));
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    grade(image.data, canvas.width, canvas.height, adjust);
    ctx.putImageData(image, 0, 0);
  }, [source, adjust]);
  return <canvas aria-hidden ref={ref} />;
}

export default function FilterPreview({ source, crop, adjust, compare, canDrag, onPan, onError }: PreviewProps) {
  const { t } = useLang();
  const [split, setSplit] = useState(50);
  const old = useRef<HTMLCanvasElement>(null);
  const edited = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{x:number; y:number; cx:number; cy:number} | null>(null);
  const renderer = useRef(new PhotoRenderer());
  const pending = useRef<(() => void) | null>(null);
  const painting = useRef(false);

  useEffect(() => {
    const worker = renderer.current;
    return () => { worker.dispose(); painting.current = false; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function paint() {
      if (cancelled) return;
      if (painting.current) {
        pending.current = paint;
        return;
      }
      painting.current = true;
      try {
        const base = old.current!;
        const canvas = edited.current!;
        const scale = Math.min(1, 1500 / Math.max(crop.width, crop.height));
        const w = Math.max(1, Math.round(crop.width * scale)), h = Math.max(1, Math.round(crop.height * scale));
        const ctx = drawCrop(base, source, crop, w, h);
        const image = await renderer.current.render(ctx, adjust);
        if (!cancelled || (edited.current && canvas.width === w && canvas.height === h)) {
          if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
          canvas.getContext("2d")!.putImageData(image, 0, 0);
        }
      } catch {
        if (!cancelled) onError();
      } finally {
        painting.current = false;
        const next = pending.current;
        pending.current = null;
        next?.();
      }
    }
    const raf = requestAnimationFrame(paint);
    return () => { cancelled = true; cancelAnimationFrame(raf); };
  }, [source, crop, adjust, onError]);

  const aspect = crop.width / crop.height;
  return <div className="proof-space">
    <div className="proof" data-drag={canDrag} style={{ width: "min(100cqw, " + aspect * 100 + "cqh)", aspectRatio: aspect }}
      onPointerDown={e => {
        if (!canDrag || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, cx: crop.x + crop.width / 2, cy: crop.y + crop.height / 2 };
      }}
      onPointerMove={e => {
        const start = drag.current;
        if (!start) return;
        const scale = crop.width / e.currentTarget.getBoundingClientRect().width;
        onPan({
          x: (start.cx - (e.clientX - start.x) * scale) / source.naturalWidth,
          y: (start.cy - (e.clientY - start.y) * scale) / source.naturalHeight,
        });
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      <canvas ref={edited} />
      <canvas ref={old} style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)", visibility: compare ? "visible" : "hidden" }} />
      {compare && <>
        <span className="proof-tag">{t("studio.before")}</span><span className="proof-tag right">{t("studio.after")}</span>
        <div className="proof-line" style={{ left: split + "%" }}>
          <GripVertical size={18} />
          <input type="range" min="0" max="100" aria-label={t("studio.compare")} value={split} onChange={e => setSplit(+e.target.value)}
            onPointerDown={e => { e.stopPropagation(); e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={e => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const bounds = edited.current!.getBoundingClientRect();
              setSplit(Math.max(0, Math.min(100, (e.clientX - bounds.x) / bounds.width * 100)));
            }} />
        </div>
      </>}
    </div>
  </div>;
}

export function CompareButton({ active, toggle }: { active: boolean; toggle: () => void }) {
  const { t } = useLang();
  return <button type="button" className="studio-btn" aria-pressed={active} onClick={toggle}>
    <Columns2 size={16}/>{t("studio.compare")}
  </button>;
}
