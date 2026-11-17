import { describe, expect, it } from 'vitest';
import { sheetToRows } from '@/lib/studentSheet';

describe('sheetToRows', () => {
  it('maps headers (any order, with * and hints) and keeps the spreadsheet line number', () => {
    const { rows, missing } = sheetToRows([
      ['Kelas *', 'Nama Lengkap *', 'Nama Panggilan *', 'Tanggal Lahir', 'Mulai Iuran', 'Telepon Orang Tua', 'Kolom Lain', 'Waktu Registrasi', 'Asal Sekolah'],
      ['A', 'Budi Santoso', 'Budi', new Date(Date.UTC(2014, 4, 2)), new Date(Date.UTC(2026, 6, 1)), 81234, 'x', new Date(Date.UTC(2026, 0, 15)), 'SDN 1'],
      [null, '', '   ', null, null, null, null, null, null],
      ['B1', '  Rizky ', 'Rizky', '09/01/2013', '08/2026', '0812', null, null, null],
    ]);
    expect(missing).toEqual([]);
    expect(rows).toEqual([
      { _row: 2, class: 'A', name: 'Budi Santoso', nickname: 'Budi', birth_date: '02/05/2014', fee_start: '07/2026', parent_phone: 81234, registered_on: '15/01/2026', school: 'SDN 1' },
      { _row: 4, class: 'B1', name: 'Rizky', nickname: 'Rizky', birth_date: '09/01/2013', fee_start: '08/2026', parent_phone: '0812' },
    ]);
  });

  it('reports required columns that are missing from the header', () => {
    expect(sheetToRows([['Nama Lengkap']]).missing).toEqual(['Nama Panggilan', 'Kelas']);
  });
});
