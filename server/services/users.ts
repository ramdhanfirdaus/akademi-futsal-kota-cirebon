import 'server-only';
import { eq, like, or, sql } from 'drizzle-orm';
import type { PgUpdateSetSource } from 'drizzle-orm/pg-core';
import { users } from '../db/schema';
import type { Db } from '../db';
import { hashPassword, type Role } from '../auth';
import { nowIso } from '../validation';
import { pgCode, pgConstraint } from '../http';

/** A database handle or an open transaction. */
export type Tx = Pick<Db, 'select' | 'insert' | 'update' | 'delete' | 'execute'>;

/** Lower-case ASCII slug of the first usable word(s) of a nickname, or the fallback. */
export function slugBase(nickname: string | null | undefined, fallback: 'siswa' | 'pelatih' | 'admin'): string {
  const ascii = (nickname ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
  const slug = ascii.replace(/[^a-z0-9]/g, '');
  return (slug || fallback).slice(0, 20);
}

/** First free `<base>01`, `<base>02`, … username. */
/**
 * Usernames for many new accounts at once (`budi01`, `budi02`, …), with one lookup per 100 distinct
 * bases instead of one per account. Returned in the same order as `bases`.
 */
export async function generateUsernames(tx: Tx, bases: string[], reserved: string[] = []): Promise<string[]> {
  const distinct = [...new Set(bases)];
  // `reserved`: usernames chosen by hand in the same batch, so generated ones never collide with them.
  const taken = new Set<string>(reserved);
  for (let i = 0; i < distinct.length; i += 100) {
    const part = distinct.slice(i, i + 100);
    const rows = await tx
      .select({ username: users.username })
      .from(users)
      .where(or(...part.map((b) => like(users.username, `${b}%`))));
    for (const r of rows) taken.add(r.username);
  }
  return bases.map((base) => {
    for (let n = 1; ; n++) {
      const candidate = `${base}${String(n).padStart(2, '0')}`;
      if (!taken.has(candidate)) {
        taken.add(candidate);
        return candidate;
      }
    }
  });
}

export async function generateUsername(tx: Tx, base: string): Promise<string> {
  const rows = await tx.select({ username: users.username }).from(users).where(like(users.username, `${base}%`));
  const taken = new Set(rows.map((r) => r.username));
  for (let n = 1; ; n++) {
    const candidate = `${base}${String(n).padStart(2, '0')}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * Runs `fn` (a whole transaction that generates a username) again when a concurrent request
 * took the same username between our SELECT and INSERT.
 */
export async function withUsernameRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const lostRace = pgCode(err) === '23505' && pgConstraint(err) === 'users_username_unique';
      if (!lostRace || i >= attempts) throw err;
    }
  }
}

export async function createUser(tx: Tx, data: { username: string; password: string; role: Role }) {
  const [u] = await tx
    .insert(users)
    .values({ username: data.username, password: await hashPassword(data.password), role: data.role })
    .returning();
  return u;
}

/** Empty / missing password leaves the current one unchanged. */
export async function updateUser(tx: Tx, userId: number, data: { username?: string | null; password?: string | null }) {
  const set: PgUpdateSetSource<typeof users> = { updatedAt: nowIso() };
  if (data.username) set.username = data.username;
  if (data.password) {
    set.password = await hashPassword(data.password);
    set.sessionVersion = sql`${users.sessionVersion} + 1`; // sign out every existing session
  }
  await tx.update(users).set(set).where(eq(users.id, userId));
}

export async function deactivateUser(tx: Tx, userId: number) {
  await tx.update(users).set({ status: 'INACTIVE', updatedAt: nowIso() }).where(eq(users.id, userId));
}
