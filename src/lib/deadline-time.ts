// Every deadline (ticket sale ends, promo and student code expiry) is set
// and shown in GMT+1, West Africa Time (Lagos, no daylight saving), whatever
// time zone the admin or the registrant is in. A deadline is stored as an
// exact moment (UTC ISO string); only reading and writing it uses GMT+1.
//
// Safe to import from the browser. Text is built by hand rather than with
// Intl, so the server and the browser always print exactly the same thing.

/** IANA name of GMT+1, for Intl where it's still used. */
export const DEADLINE_TIME_ZONE = "Africa/Lagos";
export const DEADLINE_ZONE_LABEL = "GMT+1";

const OFFSET = "+01:00";
const OFFSET_MS = 60 * 60_000;

const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  fr: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
};
const MONTHS_LONG = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
};

type Lang = "en" | "fr";

/** The moment as a GMT+1 wall clock, read with the UTC getters. */
function wallClock(iso: string): Date | null {
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? null : new Date(ms + OFFSET_MS);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** ISO → "2026-12-31T23:59" as a GMT+1 clock shows it (a datetime-local input's value). */
export function toDeadlineInput(iso: string | null): string {
  const d = iso ? wallClock(iso) : null;
  return d ? d.toISOString().slice(0, 16) : "";
}

/** A datetime-local value ("2026-12-31T23:59") read as GMT+1 → ISO. Null if it isn't one. */
export function fromDeadlineInput(value: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2}(?:\.\d{1,3})?)?$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(`${m[1]}${m[2] ?? ":00"}${OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** "2026-12-31" → the last second of that day in GMT+1, as ISO. Null if it isn't a date. */
export function endOfDeadlineDay(date: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) ? fromDeadlineInput(`${date.trim()}T23:59:59`) : null;
}

/** ISO → "2026-12-31", the day in GMT+1 (a date input's value). */
export function toDeadlineDay(iso: string | null): string {
  return toDeadlineInput(iso).slice(0, 10);
}

/** "30 Nov 2026, 23:59 GMT+1" / "30 nov. 2026, 23:59 GMT+1". */
export function formatDeadline(iso: string, lang: Lang = "en"): string {
  const d = wallClock(iso);
  if (!d) return "";
  const day = `${d.getUTCDate()} ${MONTHS[lang][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return `${day}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} ${DEADLINE_ZONE_LABEL}`;
}

/** "30 November 2026" / "30 novembre 2026": the day in GMT+1. */
export function formatDeadlineDay(iso: string, lang: Lang = "en"): string {
  const d = wallClock(iso);
  return d ? `${d.getUTCDate()} ${MONTHS_LONG[lang][d.getUTCMonth()]} ${d.getUTCFullYear()}` : "";
}

/**
 * The same moment on this browser's clock, e.g. "30 Nov, 17:59", or null
 * when this browser is already on GMT+1 at that moment. Browser only: call
 * it after the page has loaded, never while rendering on the server.
 */
export function deadlineInVisitorTime(iso: string, lang: Lang = "en"): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || -d.getTimezoneOffset() === OFFSET_MS / 60_000) return null;
  return d.toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
