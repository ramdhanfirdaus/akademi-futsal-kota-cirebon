/**
 * Date helpers shared by server and browser.
 * Business dates are plain `YYYY-MM-DD` strings interpreted as calendar days in WIB (Asia/Jakarta).
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

function toUtcMs(date: string): number {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Invalid date: ${date}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Today's date in Asia/Jakarta as YYYY-MM-DD. */
export function todayWIB(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isValidDate(s: string): boolean {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  return fromUtcMs(toUtcMs(s)) === s;
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(date: string): number {
  return new Date(toUtcMs(date)).getUTCDay();
}

export function addDays(date: string, days: number): string {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Inclusive number of calendar days from start to end. */
export function daysBetween(start: string, end: string): number {
  return Math.round((toUtcMs(end) - toUtcMs(start)) / DAY_MS) + 1;
}

export function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  for (let ms = toUtcMs(start), last = toUtcMs(end); ms <= last; ms += DAY_MS) out.push(fromUtcMs(ms));
  return out;
}

/** `YYYY-MM` of a date (or of a `YYYY-MM` string). */
export function monthKey(input: string): string {
  return input.slice(0, 7);
}

/** Accepts `YYYY-MM` or `YYYY-MM-DD`; returns the first day of that month. */
export function monthStart(input: string): string {
  const key = monthKey(input);
  if (!/^\d{4}-\d{2}$/.test(key) || !isValidDate(`${key}-01`)) throw new Error(`Invalid month: ${input}`);
  return `${key}-01`;
}

function monthEnd(year: number, month: number): string {
  return fromUtcMs(Date.UTC(year, month, 0));
}

/** Whole month when `month` (1-12) is given, otherwise the whole year. */
export function resolveRange(year: number, month?: number | null): { start: string; end: string } {
  const y = String(year).padStart(4, '0');
  if (month) {
    const m = String(month).padStart(2, '0');
    return { start: `${y}-${m}-01`, end: monthEnd(year, month) };
  }
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

export function monthKeysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  let y = Number(start.slice(0, 4));
  let m = Number(start.slice(5, 7));
  const last = monthKey(end);
  for (;;) {
    const key = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
    if (key > last) break;
    out.push(key);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** `DD/MM/YYYY`, e.g. "01/05/2010" (accepts `YYYY-MM-DD` or a timestamp). */
export function formatDate(date?: string | null): string {
  if (!date) return '-';
  const safe = date.slice(0, 10);
  if (!isValidDate(safe)) return '-';
  return `${safe.slice(8, 10)}/${safe.slice(5, 7)}/${safe.slice(0, 4)}`;
}

/** A month (`YYYY-MM` or its first day) as its first day in `DD/MM/YYYY`, e.g. "01/05/2026". */
export function formatMonth(month?: string | null): string {
  if (!month) return '-';
  return formatDate(`${month.slice(0, 7)}-01`);
}

const pad2 = (v: string) => v.padStart(2, '0');

/**
 * Typed or spreadsheet date → `YYYY-MM-DD`. Accepts `DD/MM/YYYY` (also `-` or `.`, one-digit
 * day/month) and `YYYY-MM-DD`. `undefined` = empty, `null` = not a valid date.
 */
export function parseDateInput(input: unknown): string | null | undefined {
  const text = input === null || input === undefined ? '' : String(input).trim();
  if (!text) return undefined;
  let iso: string | null = null;
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (dmy) iso = `${dmy[3]}-${pad2(dmy[2])}-${pad2(dmy[1])}`;
  else if (/^\d{4}-\d{2}-\d{2}$/.test(text)) iso = text;
  return iso && isValidDate(iso) ? iso : null;
}

/** Typed or spreadsheet month → `YYYY-MM`. Accepts `MM/YYYY`, `DD/MM/YYYY` and `YYYY-MM`. */
export function parseMonthInput(input: unknown): string | null | undefined {
  const text = input === null || input === undefined ? '' : String(input).trim();
  if (!text) return undefined;
  const my = /^(\d{1,2})[/.-](\d{4})$/.exec(text);
  if (my) {
    const key = `${my[2]}-${pad2(my[1])}`;
    return isValidDate(`${key}-01`) ? key : null;
  }
  const ym = /^(\d{4})-(\d{2})$/.exec(text);
  if (ym) return isValidDate(`${text}-01`) ? text : null;
  const d = parseDateInput(text);
  return d ? d.slice(0, 7) : null;
}

/** Age in whole years on `today` (defaults to today in WIB). */
export function getAge(birthDate?: string | null, today: string = todayWIB()): number {
  if (!birthDate) return 0;
  const b = birthDate.slice(0, 10);
  if (!isValidDate(b)) return 0;
  let age = Number(today.slice(0, 4)) - Number(b.slice(0, 4));
  if (today.slice(5) < b.slice(5)) age -= 1;
  return age;
}

/** While typing digits into a DD/MM/YYYY (or MM/YYYY) field, inserts the slashes. */
export function maskDateTyping(text: string, mode: 'date' | 'month'): string {
  const digits = text.replace(/\D/g, '').slice(0, mode === 'date' ? 8 : 6);
  const cuts = mode === 'date' ? [2, 4] : [2];
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (cuts.includes(i)) out += '/';
    out += digits[i];
  }
  return out;
}
