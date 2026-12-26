'use client';

import React, { useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { studentPhotoPair } from '@/lib/image';
import StudentAvatar from './StudentAvatar';

export type PhotoChange = { photo: string; thumb: string } | 'remove' | null;

/**
 * Pick, preview or remove a student photo. The photo is shrunk in the browser right away;
 * the caller decides when to save `change` (null = unchanged, 'remove', or the new pair).
 */
export default function StudentPhotoPicker({
  name,
  currentUrl,
  change,
  onChange,
  disabled,
  stacked,
}: {
  name: string;
  currentUrl?: string | null;
  change: PhotoChange;
  onChange: (change: PhotoChange) => void;
  disabled?: boolean;
  /** Photo above the buttons, centred (narrow cards). */
  stacked?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const shown = change === 'remove' ? null : change ? change.photo : currentUrl;

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onChange(await studentPhotoPair(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Foto gagal diproses');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={stacked ? 'flex flex-col items-center gap-3 text-center' : 'flex items-center gap-4'}>
      <StudentAvatar name={name || '?'} src={shown} size={stacked ? 112 : 80} className="border-4 border-white shadow-md" />
      <div className="space-y-1.5">
        <div className={`flex flex-wrap gap-2 ${stacked ? 'justify-center' : ''}`}>
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => input.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-slate-200 bg-white px-3 py-1.5 text-sm font-bold text-laut-dalam hover:border-laut disabled:opacity-50"
          >
            <Camera size={16} aria-hidden /> {busy ? 'Memproses…' : shown ? 'Ganti foto' : 'Pilih foto'}
          </button>
          {shown && (
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => onChange(currentUrl ? 'remove' : null)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
            >
              <Trash2 size={16} aria-hidden /> Hapus foto
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500">JPG atau PNG. Foto otomatis dipotong persegi dan diperkecil sebelum diunggah.</p>
        {error && <p className="text-xs text-rose-600">{error}</p>}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}
