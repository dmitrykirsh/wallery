import { useLayoutEffect, useRef } from "react";

// Keep keyboard navigation in the topmost dialog, including nested help
// and widget editors. Remember the opener so Escape returns to the gallery.
export function useDialog(onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const dialog = panel.current;
    if (!dialog) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.focus({ preventScroll: true });

    function onKey(event: KeyboardEvent) {
      if (!dialog || event.defaultPrevented) return;
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== dialog) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
      }
      if (event.key !== "Tab") return;
      const area = document.querySelector<HTMLElement>("[data-action-menu]") ?? dialog;
      const available = Array.from(area.querySelectorAll<HTMLElement>(
        'button:enabled,input:enabled,select:enabled,a[href],summary,[tabindex="0"]'
      )).filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden");
      const first = available[0];
      const last = available[available.length - 1];
      if (!first) return;
      if (!area.contains(document.activeElement) || document.activeElement === area ||
          document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, []);
  return panel;
}
