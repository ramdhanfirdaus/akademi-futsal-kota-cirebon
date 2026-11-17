'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatDate, maskDateTyping, parseDateInput, parseMonthInput } from '@/lib/date';

type Props = {
  /** `YYYY-MM-DD` (mode date) or `YYYY-MM` (mode month); '' = empty. */
  value: string;
  onChange: (value: string) => void;
  mode?: 'date' | 'month';
  id?: string;
  required?: boolean;
  disabled?: boolean;
  onBlur?: () => void;
  className?: string;
  'aria-label'?: string;
};

const display = (value: string, mode: 'date' | 'month') => {
  if (!value) return '';
  return mode === 'date' ? formatDate(value) : formatDate(`${value.slice(0, 7)}-01`).slice(3);
};

/**
 * Date typed as DD/MM/YYYY (or MM/YYYY) whatever the browser's language, with a calendar
 * button that opens the browser's own picker. Emits ISO values.
 */
export default function DateText({ value, onChange, mode = 'date', id, required, disabled, onBlur, className = '', ...rest }: Props) {
  const [text, setText] = useState(() => display(value, mode));
  const picker = useRef<HTMLInputElement>(null);
  const parse = mode === 'date' ? parseDateInput : parseMonthInput;
  const invalid = text !== '' && parse(text) === null && text.length === (mode === 'date' ? 10 : 7);

  // Follow value changes from outside (e.g. form reset), but don't fight the user mid-typing.
  useEffect(() => {
    if ((parse(text) ?? '') !== value) setText(display(value, mode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, mode]);

  const type = (raw: string) => {
    const masked = maskDateTyping(raw, mode);
    setText(masked);
    const parsed = parse(masked);
    if (parsed === undefined) onChange('');
    else if (parsed) onChange(parsed);
  };

  return (
    <div className={`relative ${className}`}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={mode === 'date' ? 'DD/MM/YYYY' : 'MM/YYYY'}
        value={text}
        required={required}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-label={rest['aria-label']}
        onChange={(e) => type(e.target.value)}
        onBlur={onBlur}
        className={`w-full rounded-xl border bg-slate-50 py-3 pl-4 pr-11 text-sm font-bold outline-none transition-all focus:bg-white ${
          invalid ? 'border-rose-400 focus:border-rose-500' : 'border-slate-300 focus:border-laut'
        } disabled:text-slate-400`}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => picker.current?.showPicker?.()}
        className="absolute inset-y-0 right-1 my-1 rounded-lg px-2.5 text-slate-500 hover:bg-laut-muda hover:text-laut-dalam"
        aria-label="Pilih dari kalender"
        title="Pilih dari kalender"
      >
        <CalendarDays size={18} aria-hidden />
      </button>
      <input
        ref={picker}
        type={mode}
        tabIndex={-1}
        aria-hidden
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setText(display(e.target.value, mode));
        }}
        className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0"
      />
      {invalid && <p className="mt-1 px-2 text-xs text-rose-600">Tanggal tidak valid</p>}
    </div>
  );
}
