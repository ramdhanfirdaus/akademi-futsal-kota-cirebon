import { STAFF, ok, readJson, route } from '@/server/http';
import { setRegistrationDate } from '@/server/services/students';

/** "Ubah Waktu Registrasi": one date for many students. */
export const PUT = route({ roles: STAFF }, async ({ req, db }) => {
  const res = await setRegistrationDate(db, await readJson(req));
  return ok(res, `Waktu registrasi ${res.updated} siswa diubah`);
});
