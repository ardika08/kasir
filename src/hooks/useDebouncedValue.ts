import { useEffect, useState } from "react";

/**
 * Nilai yang baru berubah setelah `delay` ms tanpa perubahan. Dipakai untuk
 * region aria-live supaya screen reader tidak membacakan setiap ketikan.
 */
export function useDebouncedValue<T>(value: T, delay = 700): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
