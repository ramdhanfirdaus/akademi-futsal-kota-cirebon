/**
 * Hapus permanen data siswa (akun, profil, kelas, absensi, iuran, dan nilai).
 *
 *   npm run db:delete-students                      → pratinjau saja, tidak ada yang dihapus
 *   npm run db:delete-students -- --inactive-only   → pratinjau, hanya siswa yang sudah dinonaktifkan
 *   npm run db:delete-students -- --yes             → benar-benar menghapus (bisa digabung --inactive-only)
 *
 * Memakai DATABASE_URL dari environment, atau dari .env bila tidak di-set.
 * Admin, pelatih, kelas, jadwal, bulan libur, galeri, dan semester penilaian tidak disentuh.
 * Standalone on purpose: it must not import `server/*` (those modules are `server-only`).
 */
import { and, count, eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../server/db/schema';

try {
  process.loadEnvFile();
} catch {}

const { users, students, attendances, payments, assessments } = schema;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL belum diisi');
  const execute = process.argv.includes('--yes');
  const inactiveOnly = process.argv.includes('--inactive-only');

  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema });
  try {
    const host = new URL(url).hostname;
    console.log(`Database : ${host}`);
    console.log(`Cakupan  : ${inactiveOnly ? 'hanya siswa nonaktif' : 'SEMUA siswa'}`);

    const who = and(eq(users.role, 'STUDENT'), inactiveOnly ? eq(users.status, 'INACTIVE') : undefined);
    const targets = await db.select({ userId: users.id, studentId: students.id }).from(users).leftJoin(students, eq(students.userId, users.id)).where(who);
    const studentIds = targets.flatMap((t) => (t.studentId ? [t.studentId] : []));
    const countOf = async (table: typeof attendances | typeof payments | typeof assessments) =>
      studentIds.length ? (await db.select({ n: count() }).from(table).where(inArray(table.studentId, studentIds)))[0].n : 0;

    console.log('');
    console.log(`Akun siswa      : ${targets.length}`);
    console.log(`Catatan absensi : ${await countOf(attendances)}`);
    console.log(`Catatan iuran   : ${await countOf(payments)}`);
    console.log(`Penilaian/nilai : ${await countOf(assessments)}`);
    console.log('');

    if (!targets.length) {
      console.log('Tidak ada siswa yang perlu dihapus.');
      return;
    }
    if (!execute) {
      console.log('Ini hanya PRATINJAU. Tidak ada data yang dihapus.');
      console.log('Untuk benar-benar menghapus, jalankan lagi dengan tambahan:  -- --yes');
      return;
    }

    // Deleting the user removes the student and, through ON DELETE CASCADE, their class row,
    // attendance, payments and assessments. One transaction: all or nothing.
    const deleted = await db.transaction(async (tx) => {
      let n = 0;
      const ids = targets.map((t) => t.userId);
      for (let i = 0; i < ids.length; i += 1000) {
        n += (await tx.delete(users).where(and(eq(users.role, 'STUDENT'), inArray(users.id, ids.slice(i, i + 1000)))).returning({ id: users.id })).length;
      }
      return n;
    });
    console.log(`Selesai: ${deleted} siswa beserta datanya dihapus permanen.`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
