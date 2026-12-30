/** Buzzes where the browser can. No iPhone browser supports this, so there it does nothing. */
export function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Some browsers throw instead of declining.
  }
}
