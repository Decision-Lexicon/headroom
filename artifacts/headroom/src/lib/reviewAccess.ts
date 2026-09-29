/** Adds the browser's local timezone to data requests. */
export function withTimezone<T extends Record<string, unknown>>(body: T): T & { timeZone: string } {
  let timeZone = "UTC";
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    // UTC is the safe default when timezone lookup is unavailable.
  }
  return { ...body, timeZone };
}