import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createTestDb } from './helpers/db';
import { makeAdmin, makeClass, makeCoach, makeStudent } from './helpers/fixtures';
import { academyStudents } from '@/server/db/schema';
import type { Db } from '@/server/db';
import type { Actor } from '@/server/auth';
import { fail } from '@/server/http';
import { activeStudentsInClass, createStudent, getStudent, listStudents, setRegistrationDate, updateStudent } from '@/server/services/students';
import { createClass, updateClass } from '@/server/services/classes';
import { getAttendanceMatrix, saveAttendance } from '@/server/services/attendance';
import { todayWIB } from '@/lib/date';
import { classLabels } from '@/lib/format';
import { studentDashboard } from '@/server/services/dashboard';

let db: Db;
let admin: Actor;
let coachId: number;
let classId: number;

const status = async (p: Promise<unknown>) => fail(await p.then(() => null, (e) => e)).status;

beforeEach(async () => {
  db = await createTestDb();
  ({ coachId } = await makeCoach(db));
  ({ classId } = await makeClass(db, { coachId, name: 'D2' }));
  const { userId } = await makeAdmin(db);
  admin = { userId, role: 'ADMIN', username: 'admin' };
});

describe('school and registration date', () => {
  it('stores asal sekolah and waktu registrasi; registration defaults to today', async () => {
    const a = await createStudent(db, { name: 'Andi', nickname: 'Andi', class_id: classId, school: 'SDN 1 Cirebon', registered_on: '2026-03-15' });
    expect(a).toMatchObject({ school: 'SDN 1 Cirebon', registered_on: '2026-03-15' });
    const b = await createStudent(db, { name: 'Budi', nickname: 'Budi', class_id: classId });
    expect(b).toMatchObject({ school: null, registered_on: todayWIB() });
    const c = await updateStudent(db, admin, b.id, { name: 'Budi', class_id: classId, school: 'SMP 2', registered_on: '2025-07-01' });
    expect(c).toMatchObject({ school: 'SMP 2', registered_on: '2025-07-01' });
    // Leaving registration out on update keeps it.
    expect(await updateStudent(db, admin, b.id, { name: 'Budi', class_id: classId })).toMatchObject({ registered_on: '2025-07-01' });
  });

  it('rejects an invalid registration date', async () => {
    expect(await status(createStudent(db, { name: 'A', nickname: 'A', class_id: classId, registered_on: '2026-02-30' }))).toBe(422);
  });

  it('sets the registration date of many students at once', async () => {
    const ids = [];
    for (const name of ['A', 'B', 'C']) ids.push((await makeStudent(db, { classId, name })).studentId);
    const res = await setRegistrationDate(db, { student_ids: ids.slice(0, 2), registered_on: '2024-08-17' });
    expect(res).toEqual({ updated: 2 });
    expect((await getStudent(db, admin, ids[0])).registered_on).toBe('2024-08-17');
    expect((await getStudent(db, admin, ids[2])).registered_on).not.toBe('2024-08-17');
    expect(await status(setRegistrationDate(db, { student_ids: [ids[0], 999999], registered_on: '2024-08-17' }))).toBe(422);
    expect(await status(setRegistrationDate(db, { student_ids: [], registered_on: '2024-08-17' }))).toBe(422);
    expect(await status(setRegistrationDate(db, { student_ids: ids, registered_on: '17/08/2024' }))).toBe(422);
    expect((await getStudent(db, admin, ids[2])).registered_on).not.toBe('2024-08-17');
  });
});

describe('goalkeeper class', () => {
  let keeperClass: number;
  let andi: number; // D2, trains as goalkeeper
  let budi: number; // D2 only

  beforeEach(async () => {
    keeperClass = (await createClass(db, { name: 'Kiper', coach_id: coachId, is_goalkeeper_class: true, schedules: [{ day_of_week: 3, start_time: '16:00', end_time: '17:00' }] })).id;
    ({ studentId: andi } = await makeStudent(db, { classId, name: 'Andi' }));
    ({ studentId: budi } = await makeStudent(db, { classId, name: 'Budi' }));
    await db.update(academyStudents).set({ isGoalkeeper: true }).where(eq(academyStudents.studentId, andi));
  });

  it('only one class can be the goalkeeper class', async () => {
    expect(await status(createClass(db, { name: 'Kiper 2', coach_id: coachId, is_goalkeeper_class: true }))).toBe(409);
    const other = await createClass(db, { name: 'E1', coach_id: coachId });
    expect(other.is_goalkeeper_class).toBe(false);
    expect(await status(updateClass(db, other.id, { name: 'E1', coach_id: coachId, is_goalkeeper_class: true }))).toBe(409);
  });

  it('students who train as goalkeeper also appear in the goalkeeper class', async () => {
    expect((await activeStudentsInClass(db, keeperClass, { withGoalkeepers: true })).map((s) => s.name)).toEqual(['Andi']);
    // Fees stay with the main class.
    expect(await activeStudentsInClass(db, keeperClass)).toEqual([]);
    const list = await listStudents(db, { class: String(keeperClass) });
    expect(list.items.map((s) => s.name)).toEqual(['Andi']);
    expect((await listStudents(db, { class: String(classId) })).items.map((s) => s.name)).toEqual(['Andi', 'Budi']);
  });

  it('attendance of the goalkeeper class includes them and can be saved', async () => {
    const m = await getAttendanceMatrix(db, { class_id: String(keeperClass), start: '2026-11-09', end: '2026-11-15' });
    expect(m.students.map((s) => s.name)).toEqual(['Andi']);
    const scheduleId = m.dates[0].class_schedule_id;
    await saveAttendance(db, { list: [{ student_id: andi, class_schedule_id: scheduleId, date: '2026-11-11', is_present: true }] });
    expect(await status(saveAttendance(db, { list: [{ student_id: budi, class_schedule_id: scheduleId, date: '2026-11-11', is_present: true }] }))).toBe(422);
  });
});

describe('double class (main + goalkeeper)', () => {
  const trainAsKeeper = (studentId: number) => db.update(academyStudents).set({ isGoalkeeper: true }).where(eq(academyStudents.studentId, studentId));

  it('a class named KIPER is the goalkeeper class without being ticked; a ticked class wins', async () => {
    const { classId: named } = await makeClass(db, { coachId, name: 'KIPER' });
    const { studentId } = await makeStudent(db, { classId, name: 'Andi' });
    await trainAsKeeper(studentId);
    expect((await listStudents(db, { class: String(named) })).items.map((s) => s.name)).toEqual(['Andi']);
    const ticked = await createClass(db, { name: 'Penjaga Gawang', coach_id: coachId, is_goalkeeper_class: true });
    expect((await listStudents(db, { class: String(named) })).items).toEqual([]);
    expect((await listStudents(db, { class: String(ticked.id) })).items.map((s) => s.name)).toEqual(['Andi']);
  });

  it('students carry both classes; others only their own', async () => {
    const { classId: keeper } = await makeClass(db, { coachId, name: 'Kelas Kiper' });
    const andi = await makeStudent(db, { classId, name: 'Andi' });
    const budi = await makeStudent(db, { classId, name: 'Budi' });
    const caca = await makeStudent(db, { classId: keeper, name: 'Caca' });
    await trainAsKeeper(andi.studentId);
    await trainAsKeeper(caca.studentId); // already in the goalkeeper class: not listed twice
    const items = (await listStudents(db, {})).items;
    expect(items.map((s) => [s.name, s.academy_students?.class?.name, s.goalkeeper_class?.name ?? null])).toEqual([
      ['Andi', 'D2', 'Kelas Kiper'],
      ['Budi', 'D2', null],
      ['Caca', 'Kelas Kiper', null],
    ]);
    const dash = async (userId: number) => (await studentDashboard(db, { userId, role: 'STUDENT', username: 'x' }, '2026-11-18')).goalkeeper_class;
    expect(await dash(andi.userId)).toEqual({ id: keeper, name: 'Kelas Kiper' });
    expect(await dash(budi.userId)).toBeNull();
  });

  it('classLabels joins both names', () => {
    expect(classLabels('D2', 'KIPER')).toBe('Kelas D2 & Kelas KIPER');
    expect(classLabels('D2', null)).toBe('Kelas D2');
  });
});
