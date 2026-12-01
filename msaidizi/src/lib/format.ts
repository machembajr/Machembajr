export const TZ = "Africa/Dar_es_Salaam";

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII"];
export function roman(n: number | null | undefined): string {
  return n && n >= 1 && n <= 7 ? ROMAN[n] : "–";
}

export function tzs(n: number | string | null | undefined): string | null {
  if (n === null || n === undefined || n === "") return null;
  const v = typeof n === "string" ? Number(n) : n;
  if (!Number.isFinite(v)) return null;
  return "TZS " + Math.round(v).toLocaleString("en-US");
}

export function tzsShort(n: number | string | null | undefined): string | null {
  if (n === null || n === undefined || n === "") return null;
  const v = typeof n === "string" ? Number(n) : n;
  if (!Number.isFinite(v)) return null;
  if (v >= 1e9) return `TZS ${(v / 1e9).toFixed(v % 1e9 === 0 ? 0 : 1)}B`;
  if (v >= 1e6) return `TZS ${(v / 1e6).toFixed(v % 1e6 === 0 ? 0 : 1)}M`;
  return tzs(v);
}

export function fmtDate(d: string | Date | null | undefined, locale: string, withTime = false): string {
  if (!d) return "–";
  const date = typeof d === "string" ? new Date(d.length === 10 ? d + "T00:00:00" : d) : d;
  return new Intl.DateTimeFormat(locale === "sw" ? "sw-TZ" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", timeZone: TZ } : {}),
  }).format(date);
}

/** Today's date (YYYY-MM-DD) in Dar es Salaam. */
export function todayDar(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
}

/** ISO timestamp `days` from now (server-side helper). */
export function isoInDays(days: number, now = new Date()): string {
  return new Date(now.getTime() + days * 86400000).toISOString();
}

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86400000);
}

export function daysUntil(ts: string | null | undefined, now = new Date()): number | null {
  if (!ts) return null;
  return Math.ceil((new Date(ts).getTime() - now.getTime()) / 86400000);
}

/** Parse a TZS amount typed by a person: "350,000,000", "350m", "1.2b". */
export function parseTzs(input: FormDataEntryValue | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const s = String(input).trim().toLowerCase().replace(/tzs|tsh|\s|,/g, "");
  if (!s) return null;
  const m = s.match(/^(\d+(?:\.\d+)?)([kmb])?$/);
  if (!m) return NaN;
  const mult = m[2] === "b" ? 1e9 : m[2] === "m" ? 1e6 : m[2] === "k" ? 1e3 : 1;
  return Math.round(parseFloat(m[1]) * mult);
}
