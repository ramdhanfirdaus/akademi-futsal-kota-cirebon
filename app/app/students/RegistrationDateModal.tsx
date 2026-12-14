'use client';

import React, { useEffect, useMemo, useState } from 'react';

import { BaseModal, DateText, useNotification } from '@/components';
import { StudentService } from '@/services';
import { apiErrorMessage } from '@/services/errors';
import type { Class, Student } from '@/types.ts';
import { classLabel, classLabels } from '@/lib/format';
import { formatDate } from '@/lib/date';

/** All active students of a class (or every class), page by page. */
async function loadAll(classId: string): Promise<Student[]> {
  const out: Student[] = [];
  for (let page = 1; ; page++) {
    const res = await StudentService.getStudents({ class: classId, limit: 100, page });
    out.push(...res.data);
    const last = (res as { meta?: { last_page?: number } }).meta?.last_page ?? 1;
    if (page >= last) return out;
  }
}

/** "Ubah Waktu Registrasi": pick many students, pick one date, save. */
export default function RegistrationDateModal({
  open,
  onClose,
  onSaved,
  classes,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  classes: Class[];
}) {
  const { showNotification } = useNotification();
  const [classId, setClassId] = useState('');
  const [search, setSearch] = useState('');
  const [list, setList] = useState<Student[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setList(null);
    loadAll(classId)
      .then(setList)
      .catch((e) => {
        setList([]);
        showNotification({ type: 'error', message: apiErrorMessage(e) });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, classId]);

  useEffect(() => {
    if (!open) {
      setSelected(new Set());
      setDate('');
      setSearch('');
    }
  }, [open]);

  const shown = useMemo(() => (list ?? []).filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase())), [list, search]);
  const allShownSelected = shown.length > 0 && shown.every((s) => selected.has(s.id));

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleShown = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const s of shown) {
        if (allShownSelected) next.delete(s.id);
        else next.add(s.id);
      }
      return next;
    });

  const save = async () => {
    setSaving(true);
    try {
      const res = await StudentService.setRegistrationDate([...selected], date);
      showNotification({ type: 'success', message: `Waktu registrasi ${res.updated} siswa diubah ke ${formatDate(date)}` });
      onSaved();
      onClose();
    } catch (e) {
      showNotification({ type: 'error', message: apiErrorMessage(e) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <BaseModal open={open} onClose={onClose} title="Ubah Waktu Registrasi" subtitle="Untuk banyak siswa sekaligus" maxWidth="max-w-2xl">
      <div className="max-h-[80vh] space-y-4 overflow-y-auto p-6 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="block px-1 text-xs font-black uppercase text-laut-dalam">Kelas</span>
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 font-bold outline-none focus:border-laut"
            >
              <option value="">Semua kelas</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {classLabel(c.name)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block px-1 text-xs font-black uppercase text-laut-dalam">Cari nama</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ketik nama siswa"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 font-bold outline-none focus:border-laut"
            />
          </label>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200">
          <label className="flex cursor-pointer items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 font-bold text-laut-dalam">
            <input type="checkbox" className="h-4 w-4 accent-laut" checked={allShownSelected} onChange={toggleShown} disabled={!shown.length} />
            Pilih semua yang tampil ({shown.length})
            <span className="ml-auto text-xs font-normal text-slate-500">{selected.size} dipilih</span>
          </label>
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
            {list === null ? (
              <li className="px-4 py-6 text-center text-slate-500">Memuat siswa…</li>
            ) : !shown.length ? (
              <li className="px-4 py-6 text-center text-slate-500">Tidak ada siswa.</li>
            ) : (
              shown.map((s) => (
                <li key={s.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-laut-muda/40">
                    <input type="checkbox" className="h-4 w-4 accent-laut" checked={selected.has(s.id)} onChange={() => toggle(s.id)} />
                    <span className="flex-1 font-bold text-laut-dalam">{s.name}</span>
                    <span className="text-xs text-slate-500">{classLabels(s.academy_students?.class?.name, s.goalkeeper_class?.name)}</span>
                    <span className="w-24 text-right font-mono text-xs text-slate-500">{formatDate(s.registered_on)}</span>
                  </label>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <span className="block px-1 text-xs font-black uppercase text-laut-dalam">Waktu registrasi baru</span>
            <DateText value={date} onChange={setDate} aria-label="Waktu registrasi baru" className="mt-1" />
          </div>
          <button
            type="button"
            disabled={saving || !selected.size || !date}
            onClick={save}
            className="rounded-xl bg-laut-dalam px-5 py-3 font-bold text-white hover:bg-laut disabled:bg-slate-300"
          >
            {saving ? 'Menyimpan…' : `Simpan untuk ${selected.size} siswa`}
          </button>
        </div>
      </div>
    </BaseModal>
  );
}
