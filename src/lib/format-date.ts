/**
 * Date formatting pinned to one locale and time zone.
 *
 * Formatting with the runtime's default zone renders UTC on the server (container) and
 * the visitor's zone in the browser, so client components hydrated with a different
 * string (React error #418) and server-only pages showed UTC times to Indonesian users.
 * Every user-facing date goes through these helpers instead of `toLocale*String`.
 */
export const APP_LOCALE = "id-ID";
export const APP_TIME_ZONE = process.env.NEXT_PUBLIC_APP_TIME_ZONE || "Asia/Jakarta";

type DateInput = Date | string | number;

function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value);
}

/** "27/12/2026" (numeric) or "27 Des 2026" (medium). */
export function formatDate(value: DateInput, style: "numeric" | "medium" = "numeric"): string {
  const options: Intl.DateTimeFormatOptions =
    style === "medium"
      ? { day: "numeric", month: "short", year: "numeric" }
      : { day: "numeric", month: "numeric", year: "numeric" };
  return toDate(value).toLocaleDateString(APP_LOCALE, { ...options, timeZone: APP_TIME_ZONE });
}

/** "27/12/2026, 19.06.31" */
export function formatDateTime(value: DateInput): string {
  return toDate(value).toLocaleString(APP_LOCALE, { timeZone: APP_TIME_ZONE });
}

/** "19.06" */
export function formatTime(value: DateInput): string {
  return toDate(value).toLocaleTimeString(APP_LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: APP_TIME_ZONE,
  });
}
