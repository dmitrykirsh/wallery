import { useEffect, useState } from "react";
import { useLang } from "../lib/LangContext";

interface Props extends React.ImgHTMLAttributes<HTMLImageElement> {
  sources: string[];
  allowManualReload?: boolean;
  priority?: boolean;
}

// Only thumbnails use the queue. The editor gets the already resolved file.
const MAX_CONCURRENT_LOADS = 8;
let activeLoads = 0;
const loadQueue: (() => void)[] = [];

function drainLoadQueue() {
  while (activeLoads < MAX_CONCURRENT_LOADS && loadQueue.length > 0) {
    const next = loadQueue.shift();
    if (!next) continue;
    activeLoads++;
    next();
  }
}

/** Requests a load slot, calling `onGranted` once one is free (immediately,
 * if one already is). Returns an idempotent release function — call it once
 * the load has finished (success or error) to free the slot for the next
 * queued image, and again on cleanup/abandonment; the second call is a
 * harmless no-op either way. */
function requestLoadSlot(onGranted: () => void): () => void {
  let state: "pending" | "granted" | "released" = "pending";
  const tryGrant = () => {
    state = "granted";
    onGranted();
  };
  if (activeLoads < MAX_CONCURRENT_LOADS) {
    activeLoads++;
    tryGrant();
  } else {
    loadQueue.push(tryGrant);
  }
  return () => {
    if (state === "released") return;
    if (state === "granted") {
      activeLoads--;
      drainLoadQueue();
    } else {
      const idx = loadQueue.indexOf(tryGrant);
      if (idx >= 0) loadQueue.splice(idx, 1);
    }
    state = "released";
  };
}

export default function FallbackImage(props: Props) {
  return <ImageAttempts key={props.sources.join("|")} {...props} />;
}

function ImageAttempts({ sources, onLoad, allowManualReload, priority, style, ...rest }: Props) {
  const { t } = useLang();
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [granted, setGranted] = useState(-1);
  const index = attempt % (sources.length + 1);
  const src = sources[index];

  useEffect(() => {
    if (!src || ready) return;
    let timer: ReturnType<typeof setTimeout>;
    function start() {
      setGranted(attempt);
      timer = setTimeout(() => setAttempt(attempt + 1), 12000);
    }
    const release = priority ? start() : requestLoadSlot(start);
    return () => {
      clearTimeout(timer);
      release?.();
    };
  }, [src, priority, attempt, ready]);

  return (
    <>
      {!src ? (
        <div className="flex h-full w-full items-center justify-center text-xs text-ink-faint">{t("lightbox.notLoaded")}</div>
      ) : granted === attempt && (
        <img
          {...rest}
          key={attempt}
          src={src}
          crossOrigin={priority ? "anonymous" : undefined}
          style={{ ...style, opacity: ready ? 1 : 0 }}
          onLoad={(e) => {
            setReady(true);
            onLoad?.(e);
          }}
          onError={() => setAttempt(attempt + 1)}
        />
      )}
      {allowManualReload && (
        <button type="button" className="photo-tool absolute right-2 top-2 z-10"
          onClick={(event) => {
            event.stopPropagation();
            setReady(false);
            setAttempt(attempt - index + sources.length + 1);
          }}
          aria-label={t("crop.forceReload")} title={t("crop.forceReload")}>↻</button>
      )}
    </>
  );
}
