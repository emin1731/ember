import { useEffect, useState } from 'react';

/** `value`, but only after it has stopped changing for `delayMs` (spec §8.3: search waits 200 ms). */
export function useDebouncedValue<T>(value: T, delayMs = 200): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}
