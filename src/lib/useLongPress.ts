import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

const LONG_PRESS_MS = 450;
/** A touch that drifts more than this many px before the timer fires is a
 * scroll/drag, not a long-press — cancel instead of opening the menu. */
const MOVE_CANCEL_PX = 10;

interface PressState {
  timer: ReturnType<typeof setTimeout> | null;
  start: { x: number; y: number } | null;
}

/** Touch/pen equivalent of `onContextMenu` — holds a pointer down for
 * `LONG_PRESS_MS` and calls `onTrigger` with the press position, same as a
 * right-click would. Mouse pointers are ignored here since they already get
 * the native `onContextMenu` event. Shares one mutable ref across handlers
 * built for a list of items (e.g. inside a `.map()`), so it's a plain
 * function rather than a hook — call `useRef<PressState>` once per component
 * and pass it in, don't call this per list item as if it were a hook. */
export function longPressHandlers(state: RefObject<PressState>, onTrigger: (pos: { x: number; y: number }) => void) {
  function clear() {
    if (state.current.timer !== null) clearTimeout(state.current.timer);
    state.current.timer = null;
    state.current.start = null;
  }

  return {
    onPointerDown(e: ReactPointerEvent) {
      if (e.pointerType === "mouse") return;
      state.current.start = { x: e.clientX, y: e.clientY };
      state.current.timer = setTimeout(() => {
        if (state.current.start) onTrigger(state.current.start);
        clear();
      }, LONG_PRESS_MS);
    },
    onPointerMove(e: ReactPointerEvent) {
      if (!state.current.start) return;
      const dx = e.clientX - state.current.start.x;
      const dy = e.clientY - state.current.start.y;
      if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
  };
}

export function usePressState(): RefObject<PressState> {
  return useRef<PressState>({ timer: null, start: null });
}

/** Single-target convenience wrapper around `longPressHandlers` for the
 * common case of one long-pressable element per component instance. */
export function useLongPress(onTrigger: (pos: { x: number; y: number }) => void) {
  const state = usePressState();
  return longPressHandlers(state, onTrigger);
}
