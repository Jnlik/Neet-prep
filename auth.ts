import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { parse as parseCookie } from "cookie";
import { z } from "zod";
import { adminBootstrap, appSessions, users } from "../drizzle/schema";
import { getDb } from "./db";
import { APP_SESSION_COOKIE, tokenHash } from "./_core/app-session";
import { getSessionCookieOptions } from "./_core/cookies";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";

const normalizedEmail = (email: string) => email.trim().toLowerCase();
const clientInput = z.enum(["web", "native"]);
const passwordInput = z.string().min(10).max(128).regex(/[A-Za-z]/, "Password must include a letter.").regex(/[0-9]/, "Password must include a number.");

function makePasswordHash(password: string) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

function checkPassword(password: string, encoded: string | null) {
  if (!encoded) return false;
  const [saltHex, keyHex] = encoded.split(":");
  if (!saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function matchesSecret(suppliedText: string, expectedText: string | undefined) {
  if (!expectedText || expectedText.length < 32) return false;
  const supplied = Buffer.from(suppliedText);
  const expected = Buffer.from(expectedText);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function newSession() {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  return { token, expiresAt };
}

function setWebCookie(ctx: { req: any; res: any }, token: string) {
  ctx.res.cookie(APP_SESSION_COOKIE, token, { ...getSessionCookieOptions(ctx.req), maxAge: 30 * 24 * 60 * 60 * 1000 });
}

async function issueSession(userId: number, ctx: { req: any; res: any }, client: "web" | "native") {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const session = newSession();
  await db.insert(appSessions).values({ userId, tokenHash: tokenHash(session.token), expiresAt: session.expiresAt });
  if (client === "web") setWebCookie(ctx, session.token);
  const [user] = await db.select({ id: users.id, name: users.name, email: users.email, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  return { user, sessionToken: client === "native" ? session.token : null, expiresAt: session.expiresAt.toISOString() };
}

const authInput = z.object({ email: z.string().email().max(320), password: passwordInput, client: clientInput, name: z.string().trim().min(2).max(120).optional() });

export const authRouter = router({
  register: publicProcedure.input(authInput).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new Error("Database is not available.");
    const email = normalizedEmail(input.email);
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) throw new Error("An account with this email already exists.");
    const syntheticOpenId = `email:${createHash("sha256").update(email).digest("hex").slice(0, 56)}`;
    const [inserted] = await db.insert(users).values({ openId: syntheticOpenId, email, name: input.name ?? email.split("@")[0], loginMethod: "email_password", passwordHash: makePasswordHash(input.password), role: "student" });
    return issueSession(Number(inserted.insertId), ctx, input.client);
  }),
  login: publicProcedure.input(z.object({ email: z.string().email().max(320), password: z.string().min(1).max(128), client: clientInput })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new Error("Database is not available.");
    const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail(input.email))).limit(1);
    if (!user || !checkPassword(input.password, user.passwordHash)) throw new Error("Email or password is incorrect.");
    return issueSession(user.id, ctx, input.client);
  }),
  logout: publicProcedure.mutation(async ({ ctx }) => {
    const db = await getDb();
    const bearer = typeof ctx.req.headers.authorization === "string" && ctx.req.headers.authorization.startsWith("Bearer ") ? ctx.req.headers.authorization.slice(7).trim() : undefined;
    const cookie = ctx.req.headers.cookie ? parseCookie(ctx.req.headers.cookie)[APP_SESSION_COOKIE] : undefined;
    const token = bearer || cookie;
    if (db && token) await db.delete(appSessions).where(eq(appSessions.tokenHash, tokenHash(token)));
    ctx.res.clearCookie(APP_SESSION_COOKIE, { ...getSessionCookieOptions(ctx.req), maxAge: -1 });
    return { success: true };
  }),
  recoveryStatus: publicProcedure.query(() => ({ enabled: false, message: "Password recovery email is not configured. Contact the platform owner until an email sender is connected." })),
  bootstrapOwner: publicProcedure.input(z.object({ token: z.string().min(32).max(256), name: z.string().trim().min(2).max(120), email: z.string().email().max(320), password: passwordInput, client: clientInput })).mutation(async ({ ctx, input }) => {
    const expected = process.env.ADMIN_BOOTSTRAP_TOKEN;
    if (!matchesSecret(input.token, expected)) throw new Error("Owner setup token is invalid or owner setup has been completed.");
    const db = await getDb();
    if (!db) throw new Error("Database is not available.");

    const email = normalizedEmail(input.email);
    const session = newSession();
    const passwordHash = makePasswordHash(input.password);
    let userId: number;

    try {
      userId = await db.transaction(async (tx) => {
        const [existingAdmin] = await tx.select({ id: users.id }).from(users).where(eq(users.role, "admin")).limit(1);
        const [used] = await tx.select({ id: adminBootstrap.id }).from(adminBootstrap).where(eq(adminBootstrap.id, 1)).limit(1);
        if (existingAdmin || used) throw new Error("Owner setup token is invalid or owner setup has been completed.");

        const [existing] = await tx.select().from(users).where(eq(users.email, email)).limit(1);
        let id: number;
        if (existing) {
          if (!checkPassword(input.password, existing.passwordHash) || existing.role === "admin") {
            throw new Error("Owner setup could not verify this account. Use the matching account password or a new email.");
          }
          id = existing.id;
          await tx.update(users).set({ role: "admin", name: input.name }).where(eq(users.id, id));
        } else {
          const syntheticOpenId = `email:${createHash("sha256").update(email).digest("hex").slice(0, 56)}`;
          const [inserted] = await tx.insert(users).values({ openId: syntheticOpenId, email, name: input.name, loginMethod: "email_password", passwordHash, role: "admin" });
          id = Number(inserted.insertId);
        }

        await tx.insert(adminBootstrap).values({ id: 1, consumedBy: id, consumedAt: new Date() });
        await tx.insert(appSessions).values({ userId: id, tokenHash: tokenHash(session.token), expiresAt: session.expiresAt });
        return id;
      });
    } catch (error) {
      if (error instanceof Error && (error.message.includes("Owner setup") || error.message.includes("Owner setup could not"))) throw error;
      // Duplicate-key races are expected to fail closed; never return database details or inputs.
      const message = error instanceof Error ? error.message : "";
      if (/duplicate|unique/i.test(message)) throw new Error("Owner setup is unavailable or has already been completed.");
      throw error;
    }

    if (input.client === "web") setWebCookie(ctx, session.token);
    const [user] = await db.select({ id: users.id, name: users.name, email: users.email, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
    return { user, sessionToken: input.client === "native" ? session.token : null, expiresAt: session.expiresAt.toISOString(), message: "Owner account created. This one-time setup is now permanently closed." };
  }),
});
