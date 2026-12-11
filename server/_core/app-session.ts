import { createHash } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { parse as parseCookie } from "cookie";
import type { Request } from "express";
import { appSessions, users } from "../../../drizzle/schema";
import { getDb } from "../db";

export const APP_SESSION_COOKIE = "neet_session";
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function resolveAppSession(req: Request) {
  const authorization = req.headers.authorization;
  const bearer = authorization?.startsWith("Bearer ") ? authorization.slice(7).trim() : undefined;
  const cookie = req.headers.cookie ? parseCookie(req.headers.cookie)[APP_SESSION_COOKIE] : undefined;
  const token = bearer || cookie;
  if (!token) return null;
  const db = await getDb();
  if (!db) return null;
  const now = new Date();
  const [row] = await db.select({ user: users }).from(appSessions).innerJoin(users, eq(appSessions.userId, users.id)).where(and(eq(appSessions.tokenHash, tokenHash(token)), gt(appSessions.expiresAt, now))).limit(1);
  return row?.user ?? null;
}
