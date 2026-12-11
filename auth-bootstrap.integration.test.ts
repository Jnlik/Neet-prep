import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { authRouter } from "../server/auth";
import { examRouter } from "../server/exams";
import { getDb } from "../server/db";
import { users } from "../drizzle/schema";

const dbSuite = process.env.RUN_DB_INTEGRATION === "1" ? describe : describe.skip;
const testToken = `test-only-${randomBytes(32).toString("hex")}`;
const testContext = { req: { headers: {} }, res: { cookie() {}, clearCookie() {} }, user: null } as any;

dbSuite("one-time owner setup (isolated MySQL required)", () => {
  it("creates one admin, permanently consumes the token, and never lets public registration grant admin", async () => {
    process.env.ADMIN_BOOTSTRAP_TOKEN = testToken;
    const auth = authRouter.createCaller(testContext);
    const wrongToken = await auth.bootstrapOwner({ token: `${testToken}wrong`, name: "First Owner", email: "owner@integration.test", password: "OwnerPassword2026", client: "native" }).catch((error) => error);
    expect(String(wrongToken)).toMatch(/invalid|completed/i);

    const created = await auth.bootstrapOwner({ token: testToken, name: "First Owner", email: "owner@integration.test", password: "OwnerPassword2026", client: "native" });
    expect(created.user?.role).toBe("admin");
    expect(created.sessionToken).toBeTruthy();
    expect(JSON.stringify(created)).not.toContain(testToken);

    await expect(auth.bootstrapOwner({ token: testToken, name: "Second Owner", email: "second@integration.test", password: "SecondPassword2026", client: "native" })).rejects.toThrow(/completed|invalid/i);

    const student = await auth.register({ name: "Student", email: "student@integration.test", password: "StudentPassword2026", client: "native", role: "admin" } as any);
    expect(student.user?.role).toBe("student");

    const persisted = await getDb();
    const rows = await persisted!.select({ id: users.id, role: users.role }).from(users);
    expect(rows.filter((row) => row.role === "admin")).toHaveLength(1);
    expect(rows.filter((row) => row.role === "student")).toHaveLength(1);

    const exams = examRouter.createCaller({ ...testContext, user: { id: student.user!.id, role: "student" } as any });
    await expect(exams.admin.dashboard()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
