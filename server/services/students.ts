import 'server-only';
import { and, asc, count, desc, eq, getTableColumns, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { academyStudents, classes, students, users } from '../db/schema';
import type { Db } from '../db';
import type { Actor } from '../auth';
import { forbidden, invalid, notFound } from '../errors';
import { monthKey, todayWIB } from '@/lib/date';
import { chunks, id, nowIso, requiredDate, optDate, optMonth, optEnum, optLongText, optStr, optText, pageMeta, pageQuery, optPassword, password, reqText, usernameInput } from '../validation';
import { hashPassword } from '../auth';
import { deactivateUser, generateUsernames, slugBase, updateUser, withUsernameRetry, type Tx } from './users';

const GENDERS = ['MALE', 'FEMALE'] as const;
const BLOOD = ['A', 'B', 'AB', 'O'] as const;
const POSITIONS = ['ANCHOR', 'FLANK', 'PIVOT', 'KIPER'] as const;

const bio = {
  birth_place: optText,
  birth_date: optDate,
  gender: optEnum(GENDERS),
  address: optLongText,
  parent_name: optText,
  parent_phone: optStr(64),
  blood_type: optEnum(BLOOD),
  disease_history: optLongText,
  school: optText,
};

export const DEFAULT_STUDENT_PASSWORD = 'afkc2026';

const academy = {
  class_id: id,
  position: optEnum(POSITIONS), // optional: "not decided yet"
  registered_on: optDate, // waktu registrasi; default today (create) / unchanged (update)
  is_goalkeeper: z.boolean().optional(),
  fee_start: optMonth,
};

export const createSchema = z.object({
  username: usernameInput,
  password: z.preprocess((v) => (v === '' || v === null ? undefined : v), password.optional()), // default afkc2026
  name: reqText,
  nickname: reqText,
  ...bio,
  ...academy,
});

const staffUpdateSchema = z.object({
  username: usernameInput,
  password: optPassword,
  name: reqText,
  nickname: optText,
  ...bio,
  ...academy,
});

/** Fields a student may change on their own record. */
const selfUpdateSchema = z.object({
  birth_place: bio.birth_place,
  birth_date: bio.birth_date,
  address: bio.address,
  parent_name: bio.parent_name,
  parent_phone: bio.parent_phone,
  blood_type: bio.blood_type,
  disease_history: bio.disease_history,
  school: bio.school,
});

export type StudentDTO = Awaited<ReturnType<typeof loadStudents>>[number];

const activeUser = eq(users.status, 'ACTIVE');

// Every student column except the photo bytes, which only getStudentPhoto reads.
const { photo: _photo, photoThumb: _photoThumb, ...studentColumns } = getTableColumns(students);

export const studentPhotoUrl = (studentId: number, version: string, size: 'full' | 'thumb' = 'full') =>
  `/api/students/${studentId}/photo?${size === 'thumb' ? 'size=thumb&' : ''}v=${encodeURIComponent(version)}`;

async function loadStudents(db: Tx, where: SQL | undefined, page?: { limit: number; offset: number }) {
  let q = db
    .select({ s: studentColumns, hasPhoto: sql<boolean>`${students.photo} is not null`, u: users, a: academyStudents, c: { id: classes.id, name: classes.name } })
    .from(students)
    .innerJoin(users, eq(users.id, students.userId))
    .leftJoin(academyStudents, eq(academyStudents.studentId, students.id))
    .leftJoin(classes, eq(classes.id, academyStudents.classId))
    .where(where)
    .orderBy(asc(students.name), asc(students.id))
    .$dynamic();
  if (page) q = q.limit(page.limit).offset(page.offset);
  const rows = await q;
  const keeper = await goalkeeperClass(db);
  return rows.map(({ s, hasPhoto, u, a, c }) => ({
    id: s.id,
    user_id: s.userId,
    name: s.name,
    nickname: s.nickname,
    birth_place: s.birthPlace,
    birth_date: s.birthDate,
    gender: s.gender,
    address: s.address,
    parent_name: s.parentName,
    parent_phone: s.parentPhone,
    blood_type: s.bloodType,
    disease_history: s.diseaseHistory,
    school: s.school,
    /** Cache-busted photo URLs, or null when there is no photo. */
    photo_url: hasPhoto ? studentPhotoUrl(s.id, s.updatedAt) : null,
    photo_thumb_url: hasPhoto ? studentPhotoUrl(s.id, s.updatedAt, 'thumb') : null,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
    username: u.username,
    status: u.status,
    class_id: a?.classId ?? null,
    position: a?.position ?? null,
    /** Waktu registrasi, `YYYY-MM-DD`. */
    registered_on: a?.registeredOn ?? null,
    is_goalkeeper: a?.isGoalkeeper ?? false,
    /** Second class of a student who "ikut latihan kiper"; null when the main class already is the goalkeeper class. */
    goalkeeper_class: a ? secondClass(a, keeper) : null,
    /** First month the fee is owed, `YYYY-MM`. */
    fee_start: a ? a.feeStart.slice(0, 7) : null,
    academy_students: a
      ? {
          id: a.id,
          student_id: a.studentId,
          class_id: a.classId,
          position: a.position,
          registered_on: a.registeredOn,
          is_goalkeeper: a.isGoalkeeper,
          fee_start: a.feeStart.slice(0, 7),
          photo: a.photo,
          created_at: a.createdAt,
          updated_at: a.updatedAt,
          class: c && c.id !== null ? { id: c.id, name: c.name } : null,
        }
      : null,
  }));
}

async function findStudent(db: Tx, studentId: number): Promise<StudentDTO> {
  const [s] = await loadStudents(db, eq(students.id, studentId));
  if (!s) throw notFound();
  return s;
}

async function assertClassExists(db: Tx, classId: number) {
  const [c] = await db.select({ id: classes.id }).from(classes).where(and(eq(classes.id, classId), isNull(classes.deletedAt)));
  if (!c) throw invalid({ class_id: ['Kelas tidak ditemukan'] });
}

function bioColumns(d: Partial<z.infer<typeof selfUpdateSchema> & { gender: string | null; school: string | null }>) {
  const out: Partial<typeof students.$inferInsert> = {};
  if (d.birth_place !== undefined) out.birthPlace = d.birth_place;
  if (d.birth_date !== undefined) out.birthDate = d.birth_date;
  if (d.gender !== undefined) out.gender = d.gender as 'MALE' | 'FEMALE' | null;
  if (d.address !== undefined) out.address = d.address;
  if (d.parent_name !== undefined) out.parentName = d.parent_name;
  if (d.parent_phone !== undefined) out.parentPhone = d.parent_phone;
  if (d.blood_type !== undefined) out.bloodType = d.blood_type;
  if (d.disease_history !== undefined) out.diseaseHistory = d.disease_history;
  if (d.school !== undefined) out.school = d.school;
  return out;
}

export async function listStudents(db: Db, q: Record<string, string | undefined>) {
  const page = pageQuery.parse(q);
  const filters: SQL[] = [activeUser];
  if (q.name) filters.push(ilike(students.name, `%${q.name}%`));
  if (q.nickname) filters.push(ilike(students.nickname, `%${q.nickname}%`));
  if (q.class && Number(q.class)) filters.push(await classMembers(db, Number(q.class)));
  const where = and(...filters);

  const [{ total }] = await db
    .select({ total: count() })
    .from(students)
    .innerJoin(users, eq(users.id, students.userId))
    .leftJoin(academyStudents, eq(academyStudents.studentId, students.id))
    .where(where);
  const items = await loadStudents(db, where, { limit: page.limit, offset: (page.page - 1) * page.limit });
  return { items, meta: pageMeta(page, total) };
}

export async function getStudent(db: Db, actor: Actor, studentId: number): Promise<StudentDTO> {
  const s = await findStudent(db, studentId);
  if (actor.role === 'STUDENT' && s.user_id !== actor.userId) throw forbidden();
  return s;
}

export type NewStudent = z.infer<typeof createSchema>;

/** Inserts one already-validated student (user + profile + enrolment) inside an open transaction. */
export async function insertStudent(tx: Tx, d: NewStudent): Promise<{ studentId: number; username: string }> {
  const [created] = await insertStudents(tx, [d]);
  return created;
}

/**
 * Inserts many already-validated students in a few batched statements (results in input order).
 * Each distinct password is hashed once, so a class-sized import fits a serverless time limit.
 */
export async function insertStudents(tx: Tx, list: NewStudent[]): Promise<{ studentId: number; username: string }[]> {
  if (!list.length) return [];
  const passwords = [...new Set(list.map((d) => d.password ?? DEFAULT_STUDENT_PASSWORD))];
  const hashes = new Map(await Promise.all(passwords.map(async (p) => [p, await hashPassword(p)] as const)));
  const chosen = list.flatMap((d) => (d.username ? [d.username] : []));
  const generated = await generateUsernames(
    tx,
    list.map((d) => slugBase(d.nickname, 'siswa')),
    chosen,
  );
  const usernames = list.map((d, i) => d.username ?? generated[i]);
  const today = todayWIB();
  const month = `${monthKey(today)}-01`;

  const out: { studentId: number; username: string }[] = [];
  for (const part of chunks(list.map((d, i) => ({ d, username: usernames[i] })), 300)) {
    const userRows = await tx
      .insert(users)
      .values(part.map((p) => ({ username: p.username, password: hashes.get(p.d.password ?? DEFAULT_STUDENT_PASSWORD)!, role: 'STUDENT' as const })))
      .returning({ id: users.id, username: users.username });
    const userId = new Map(userRows.map((u) => [u.username, u.id]));
    const studentRows = await tx
      .insert(students)
      .values(part.map((p) => ({ userId: userId.get(p.username)!, name: p.d.name, nickname: p.d.nickname, ...bioColumns(p.d) })))
      .returning({ id: students.id, userId: students.userId });
    const studentId = new Map(studentRows.map((s) => [s.userId, s.id]));
    await tx.insert(academyStudents).values(
      part.map((p) => ({
        studentId: studentId.get(userId.get(p.username)!)!,
        classId: p.d.class_id,
        position: p.d.position ?? null,
        registeredOn: p.d.registered_on ?? today,
        yearJoin: Number((p.d.registered_on ?? today).slice(0, 4)),
        isGoalkeeper: p.d.is_goalkeeper ?? false,
        feeStart: p.d.fee_start ?? month,
      })),
    );
    for (const p of part) out.push({ studentId: studentId.get(userId.get(p.username)!)!, username: p.username });
  }
  return out;
}

export async function createStudent(db: Db, input: unknown): Promise<StudentDTO> {
  const d = createSchema.parse(input);
  return withUsernameRetry(() =>
    db.transaction(async (tx) => {
      await assertClassExists(tx, d.class_id);
      const { studentId } = await insertStudent(tx, d);
      return findStudent(tx, studentId);
    }),
  );
}

export async function updateStudent(db: Db, actor: Actor, studentId: number, input: unknown): Promise<StudentDTO> {
  const current = await getStudent(db, actor, studentId);

  if (actor.role === 'STUDENT') {
    const d = selfUpdateSchema.parse(input);
    await db.update(students).set({ ...bioColumns(d), updatedAt: nowIso() }).where(eq(students.id, studentId));
    return findStudent(db, studentId);
  }

  const d = staffUpdateSchema.parse(input);
  return db.transaction(async (tx) => {
    await assertClassExists(tx, d.class_id);
    await updateUser(tx, current.user_id, { username: d.username, password: d.password });
    await tx
      .update(students)
      .set({ name: d.name, nickname: d.nickname ?? null, ...bioColumns(d), updatedAt: nowIso() })
      .where(eq(students.id, studentId));
    const academyValues = {
      classId: d.class_id,
      ...(d.position !== undefined ? { position: d.position } : {}),
      ...(d.registered_on ? { registeredOn: d.registered_on, yearJoin: Number(d.registered_on.slice(0, 4)) } : {}),
      ...(d.is_goalkeeper !== undefined ? { isGoalkeeper: d.is_goalkeeper } : {}),
      ...(d.fee_start ? { feeStart: d.fee_start } : {}),
    };
    if (current.academy_students) {
      await tx.update(academyStudents).set({ ...academyValues, updatedAt: nowIso() }).where(eq(academyStudents.studentId, studentId));
    } else {
      await tx.insert(academyStudents).values({ studentId, ...academyValues });
    }
    return findStudent(tx, studentId);
  });
}

export async function deleteStudent(db: Db, studentId: number): Promise<void> {
  const [s] = await db.select({ userId: students.userId }).from(students).where(eq(students.id, studentId));
  if (!s) throw notFound();
  await db.transaction(async (tx) => {
    await deactivateUser(tx, s.userId);
    // The photo goes with the student; the rest of the record stays for attendance/fee history.
    await tx.update(students).set({ photo: null, photoThumb: null, photoType: null, updatedAt: nowIso() }).where(eq(students.id, studentId));
  });
}

export const MAX_STUDENT_PHOTO_BYTES = 120 * 1024; // the browser sends ~400 px JPEG, usually 30–60 KB
export const MAX_STUDENT_THUMB_BYTES = 20 * 1024; // ~96 px

const PHOTO_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

/** A resized image data URL, checked by its real file signature as well as its declared type. */
function photoFile(maxBytes: number) {
  return z.unknown().transform((v, ctx) => {
    const m = typeof v === 'string' ? PHOTO_URL.exec(v) : null;
    const bytes = m ? Buffer.from(m[2], 'base64') : null;
    const sig = bytes?.subarray(0, 12).toString('latin1') ?? '';
    const real = bytes && (bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : sig.startsWith('\x89PNG') ? 'image/png' : sig.startsWith('RIFF') && sig.slice(8, 12) === 'WEBP' ? 'image/webp' : null);
    if (!m || !bytes || real !== m[1] || bytes.length > maxBytes) {
      ctx.addIssue({ code: 'custom', message: `Foto harus JPG, PNG, atau WebP yang sudah diperkecil (maksimal ${Math.round(maxBytes / 1024)} KB)` });
      return z.NEVER;
    }
    return { type: m[1], bytes };
  });
}
const photoSchema = z
  .object({ photo: photoFile(MAX_STUDENT_PHOTO_BYTES), thumb: photoFile(MAX_STUDENT_THUMB_BYTES) })
  .refine((d) => d.photo.type === d.thumb.type, { message: 'Foto dan foto kecil harus berformat sama', path: ['thumb'] });

/** Staff may touch any student's photo; a student only their own (anything else looks like it does not exist). */
async function photoOwner(db: Db, actor: Actor, studentId: number) {
  const [s] = await db.select({ userId: students.userId }).from(students).where(eq(students.id, studentId));
  if (!s || (actor.role === 'STUDENT' && s.userId !== actor.userId)) throw notFound();
}

/** Replaces the photo: the old bytes are overwritten, so nothing is left behind. */
export async function setStudentPhoto(db: Db, actor: Actor, studentId: number, input: unknown): Promise<StudentDTO> {
  const d = photoSchema.parse(input);
  await photoOwner(db, actor, studentId);
  await db
    .update(students)
    .set({ photo: d.photo.bytes, photoThumb: d.thumb.bytes, photoType: d.photo.type, updatedAt: nowIso() })
    .where(eq(students.id, studentId));
  return findStudent(db, studentId);
}

export async function removeStudentPhoto(db: Db, actor: Actor, studentId: number): Promise<StudentDTO> {
  await photoOwner(db, actor, studentId);
  await db.update(students).set({ photo: null, photoThumb: null, photoType: null, updatedAt: nowIso() }).where(eq(students.id, studentId));
  return findStudent(db, studentId);
}

export async function getStudentPhoto(db: Db, actor: Actor, studentId: number, size: 'full' | 'thumb'): Promise<{ type: string; bytes: Uint8Array }> {
  await photoOwner(db, actor, studentId);
  const [row] = await db
    .select({ photo: size === 'thumb' ? students.photoThumb : students.photo, type: students.photoType })
    .from(students)
    .where(eq(students.id, studentId));
  if (!row?.photo || !row.type) throw notFound();
  return { type: row.type, bytes: row.photo };
}

/**
 * Who trains in a class: its own students, plus — for the goalkeeper class — every student who
 * "ikut latihan kiper". Their main class (fees, class board) does not change.
 */
export async function classMembers(db: Tx, classId: number): Promise<SQL> {
  const own = eq(academyStudents.classId, classId);
  return (await goalkeeperClassId(db)) === classId ? or(own, eq(academyStudents.isGoalkeeper, true))! : own;
}

type ClassRef = { id: number; name: string };

/** The goalkeeper class: the one ticked "Kelas kiper", otherwise a class simply named "Kiper". */
export async function goalkeeperClass(db: Tx): Promise<ClassRef | null> {
  const [c] = await db
    .select({ id: classes.id, name: classes.name })
    .from(classes)
    .where(and(isNull(classes.deletedAt), or(eq(classes.isGoalkeeperClass, true), sql`${classes.name} ~* '^[[:space:]]*(kelas[[:space:]]+)?kiper[[:space:]]*$'`)))
    .orderBy(desc(classes.isGoalkeeperClass), asc(classes.id))
    .limit(1);
  return c ?? null;
}

export async function goalkeeperClassId(db: Tx): Promise<number | null> {
  return (await goalkeeperClass(db))?.id ?? null;
}

/** The goalkeeper class as a student's second class, if they train there besides their own class. */
export function secondClass(a: { classId: number; isGoalkeeper: boolean }, keeper: ClassRef | null): ClassRef | null {
  return keeper && a.isGoalkeeper && a.classId !== keeper.id ? keeper : null;
}

/**
 * Active students of a class, ordered by name. `withGoalkeepers` adds the goalkeeper-class
 * trainees (attendance); without it only the class's own students (fees).
 */
export async function activeStudentsInClass(db: Tx, classId: number, opts: { withGoalkeepers?: boolean } = {}): Promise<{ id: number; name: string }[]> {
  const members = opts.withGoalkeepers ? await classMembers(db, classId) : eq(academyStudents.classId, classId);
  return db
    .select({ id: students.id, name: students.name })
    .from(students)
    .innerJoin(users, eq(users.id, students.userId))
    .innerJoin(academyStudents, eq(academyStudents.studentId, students.id))
    .where(and(activeUser, members))
    .orderBy(asc(students.name), asc(students.id));
}

const registrationSchema = z.object({
  student_ids: z.array(id).min(1, 'Pilih minimal satu siswa').max(1000),
  registered_on: requiredDate,
});

/** "Ubah Waktu Registrasi": one date for many students. All or nothing. */
export async function setRegistrationDate(db: Db, input: unknown): Promise<{ updated: number }> {
  const d = registrationSchema.parse(input);
  const ids = [...new Set(d.student_ids)];
  const found = await db.select({ id: academyStudents.studentId }).from(academyStudents).where(inArray(academyStudents.studentId, ids));
  if (found.length !== ids.length) throw invalid({ student_ids: ['Ada siswa yang tidak ditemukan'] });
  await db
    .update(academyStudents)
    .set({ registeredOn: d.registered_on, yearJoin: Number(d.registered_on.slice(0, 4)), updatedAt: nowIso() })
    .where(inArray(academyStudents.studentId, ids));
  return { updated: ids.length };
}
