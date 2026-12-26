import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createTestDb } from './helpers/db';
import { makeAdmin, makeClass, makeCoach } from './helpers/fixtures';
import { PNG_1X1, PNG_1X1_B64 } from './helpers/images';
import { students } from '@/server/db/schema';
import type { Db } from '@/server/db';
import type { Actor } from '@/server/auth';
import { fail } from '@/server/http';
import { createStudent, deleteStudent, getStudent, getStudentPhoto, MAX_STUDENT_PHOTO_BYTES, removeStudentPhoto, setStudentPhoto, updateStudent } from '@/server/services/students';
import { studentDashboard } from '@/server/services/dashboard';

let db: Db;
let classId: number;
let admin: Actor;
let coach: Actor;

const status = async (p: Promise<unknown>) => fail(await p.then(() => null, (e) => e)).status;
const asStudent = (s: { user_id: number; username: string }): Actor => ({ userId: s.user_id, role: 'STUDENT', username: s.username });
const jpeg = (n: number) => `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n - 4)]).toString('base64')}`;

beforeEach(async () => {
  db = await createTestDb();
  const c = await makeCoach(db);
  coach = { userId: c.userId, role: 'COACH', username: 'coach' };
  ({ classId } = await makeClass(db, { coachId: c.coachId }));
  admin = { userId: (await makeAdmin(db)).userId, role: 'ADMIN', username: 'admin' };
});

const newStudent = (name: string, extra: Record<string, unknown> = {}) => createStudent(db, { name, nickname: name, class_id: classId, ...extra });
const photoBytes = async (id: number) => (await db.select({ p: students.photo, t: students.photoThumb }).from(students).where(eq(students.id, id)))[0];

describe('student photo', () => {
  it('stores photo and thumbnail; urls appear on the student and the dashboard', async () => {
    const s = await newStudent('Andi');
    expect(s).toMatchObject({ photo_url: null, photo_thumb_url: null });
    await setStudentPhoto(db, coach, s.id, { photo: PNG_1X1, thumb: PNG_1X1 });
    const got = await getStudent(db, admin, s.id);
    expect(got.photo_url).toMatch(new RegExp(`^/api/students/${s.id}/photo\\?v=`));
    expect(got.photo_thumb_url).toMatch(/size=thumb/);
    const full = await getStudentPhoto(db, admin, s.id, 'full');
    expect(full.type).toBe('image/png');
    expect(Buffer.from(full.bytes).toString('base64')).toBe(PNG_1X1_B64);
    const dash = await studentDashboard(db, asStudent(s), '2026-12-01');
    expect(dash.photo_url).toBe(got.photo_url);
  });

  it('a student can change only their own photo and see only their own', async () => {
    const a = await newStudent('Andi');
    const b = await newStudent('Budi');
    await setStudentPhoto(db, asStudent(a), a.id, { photo: PNG_1X1, thumb: PNG_1X1 });
    expect(await status(setStudentPhoto(db, asStudent(a), b.id, { photo: PNG_1X1, thumb: PNG_1X1 }))).toBe(404);
    expect(await status(getStudentPhoto(db, asStudent(b), a.id, 'full'))).toBe(404);
    expect((await getStudentPhoto(db, asStudent(a), a.id, 'thumb')).type).toBe('image/png');
  });

  it('replacing or removing a photo leaves no old bytes behind', async () => {
    const s = await newStudent('Andi');
    await setStudentPhoto(db, admin, s.id, { photo: PNG_1X1, thumb: PNG_1X1 });
    await setStudentPhoto(db, admin, s.id, { photo: jpeg(200), thumb: jpeg(100) });
    expect((await photoBytes(s.id)).p!.length).toBe(200);
    await removeStudentPhoto(db, admin, s.id);
    expect(await photoBytes(s.id)).toEqual({ p: null, t: null });
    expect((await getStudent(db, admin, s.id)).photo_url).toBeNull();
    expect(await status(getStudentPhoto(db, admin, s.id, 'full'))).toBe(404);
  });

  it('deleting the student deletes the photo', async () => {
    const s = await newStudent('Andi');
    await setStudentPhoto(db, admin, s.id, { photo: PNG_1X1, thumb: PNG_1X1 });
    await deleteStudent(db, s.id);
    expect(await photoBytes(s.id)).toEqual({ p: null, t: null });
  });

  it('rejects oversized, non-image or missing files', async () => {
    const s = await newStudent('Andi');
    expect(await status(setStudentPhoto(db, admin, s.id, { photo: jpeg(MAX_STUDENT_PHOTO_BYTES + 1), thumb: PNG_1X1 }))).toBe(422);
    expect(await status(setStudentPhoto(db, admin, s.id, { photo: PNG_1X1, thumb: jpeg(40_000) }))).toBe(422);
    const fake = `data:image/png;base64,${Buffer.from('not an image at all').toString('base64')}`;
    expect(await status(setStudentPhoto(db, admin, s.id, { photo: fake, thumb: PNG_1X1 }))).toBe(422);
    expect(await status(setStudentPhoto(db, admin, s.id, { photo: PNG_1X1 }))).toBe(422);
    expect(await photoBytes(s.id)).toEqual({ p: null, t: null });
  });
});

describe('username', () => {
  it('can be chosen when adding and changed when editing', async () => {
    const s = await newStudent('Andi', { username: 'Andi.Pratama' });
    expect(s.username).toBe('andi.pratama');
    const e = await updateStudent(db, admin, s.id, { name: 'Andi', class_id: classId, username: 'andi_p' });
    expect(e.username).toBe('andi_p');
    // Empty keeps the current one.
    expect((await updateStudent(db, admin, s.id, { name: 'Andi', class_id: classId, username: '' })).username).toBe('andi_p');
  });

  it('rejects a taken or invalid username', async () => {
    await newStudent('Andi', { username: 'andi01' });
    expect(await status(newStudent('Budi', { username: 'andi01' }))).toBe(409);
    const b = await newStudent('Budi');
    expect(await status(updateStudent(db, admin, b.id, { name: 'Budi', class_id: classId, username: 'andi01' }))).toBe(409);
    for (const bad of ['ab', 'budi santoso', 'budi#1']) expect(await status(newStudent('Cici', { username: bad }))).toBe(422);
  });

  it('a generated username skips names already chosen', async () => {
    await newStudent('Budi', { username: 'budi01' });
    expect((await newStudent('Budi')).username).toBe('budi02');
  });
});
