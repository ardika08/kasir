import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/** Dialog bertumpuk (mis. lembar Pesanan lalu dialog Diskon): hanya yang teratas mengunci fokus. */
const trapStack: HTMLElement[] = [];

/**
 * Kunci fokus di dalam sebuah dialog (focus trap) dan kembalikan fokus ke
 * elemen pembuka saat dialog ditutup. Komponen tetap memfokus elemen awalnya
 * sendiri; hook ini hanya menjaga Tab/Shift+Tab agar tidak keluar.
 */
export function useFocusTrap<T extends HTMLElement>(options?: {
  /** Kembalikan fokus ke elemen pembuka saat ditutup (default true). */
  restoreFocus?: boolean;
}): RefObject<T | null> {
  const restoreFocus = options?.restoreFocus ?? true;
  const containerRef = useRef<T>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    trapStack.push(container);

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      if (trapStack[trapStack.length - 1] !== container) return;

      const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.offsetParent !== null || element === document.activeElement,
      );

      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      // Fokus di luar dialog (mis. baru saja dialog dibuka): bawa ke dalam.
      if (!container.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    // Listener di document: menangkap Tab juga saat fokus masih berada di
    // tombol pembuka (belum masuk dialog) dan menariknya kembali ke dalam.
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const index = trapStack.lastIndexOf(container);
      if (index !== -1) trapStack.splice(index, 1);
      if (restoreFocus && previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, []);

  return containerRef;
}
