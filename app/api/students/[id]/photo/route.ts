import { EVERYONE, idParam, ok, query, readJson, route } from '@/server/http';
import { getStudentPhoto, removeStudentPhoto, setStudentPhoto } from '@/server/services/students';

type P = { id: string };

/** Staff see any student's photo, a student only their own. URLs carry ?v=, so the browser may cache long. */
export const GET = route<P>({ roles: EVERYONE }, async ({ req, db, actor, params }) => {
  const { type, bytes } = await getStudentPhoto(db, actor!, idParam(params.id), query(req).size === 'thumb' ? 'thumb' : 'full');
  return new Response(Buffer.from(bytes), {
    headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
  });
});

/** Body: { photo, thumb } as data URLs, already resized in the browser. Replaces the old photo. */
export const PUT = route<P>({ roles: EVERYONE }, async ({ req, db, actor, params }) =>
  ok(await setStudentPhoto(db, actor!, idParam(params.id), await readJson(req)), 'Foto disimpan'),
);

export const DELETE = route<P>({ roles: EVERYONE }, async ({ db, actor, params }) => ok(await removeStudentPhoto(db, actor!, idParam(params.id)), 'Foto dihapus'));
