/** "A" → "Kelas A", but "Kelas A" stays "Kelas A" (admins often type the word themselves). */
export function classLabel(name: string | null | undefined): string {
  const n = (name ?? '').trim();
  if (!n) return '-';
  return /^kelas\b/i.test(n) ? n : `Kelas ${n}`;
}

/** Main class plus the goalkeeper class, e.g. "Kelas D2 & Kelas Kiper". */
export function classLabels(main: string | null | undefined, goalkeeper: string | null | undefined): string {
  return goalkeeper ? `${classLabel(main)} & ${classLabel(goalkeeper)}` : classLabel(main);
}
