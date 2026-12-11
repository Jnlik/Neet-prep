import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { attempts, guestSessions, questions, responses, testVersions, tests, users } from "../drizzle/schema";
import { CHOICES, scoreAnswers, toStudentQuestion, validateQuestionImport, type Choice, type QuestionInput } from "../shared/neet";
import { adminProcedure, publicProcedure, router, studentProcedure } from "./_core/trpc";
import { getDb } from "./db";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const choice = z.enum(["A", "B", "C", "D"]);
const attemptId = z.string().uuid();

async function checkedAttempt(id: string, userId: number | null, guestToken: string | undefined) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const [attempt] = await db.select().from(attempts).where(eq(attempts.id, id)).limit(1);
  if (!attempt) throw new Error("Attempt not found.");
  if (userId && attempt.userId === userId) return attempt;
  if (!userId && guestToken && attempt.guestSessionId) {
    const [session] = await db.select().from(guestSessions).where(and(eq(guestSessions.id, attempt.guestSessionId), eq(guestSessions.tokenHash, hash(guestToken)))).limit(1);
    if (session && session.expiresAt > new Date()) return attempt;
  }
  throw new Error("You do not have access to this attempt.");
}

async function finishAttempt(id: string, status: "submitted" | "auto_submitted") {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const [attempt] = await db.select().from(attempts).where(eq(attempts.id, id)).limit(1);
  if (!attempt) throw new Error("Attempt not found.");
  if (attempt.status !== "in_progress") return { alreadySubmitted: true, score: attempt.score, maxScore: attempt.maxScore };
  const [test] = await db.select().from(tests).where(eq(tests.id, attempt.testId)).limit(1);
  const rows = await db.select().from(questions).where(eq(questions.versionId, attempt.versionId)).orderBy(asc(questions.sortOrder));
  const saved = await db.select().from(responses).where(eq(responses.attemptId, id));
  const answerMap: Record<string, Choice | null> = {};
  for (const response of saved) answerMap[String(response.questionId)] = response.selectedAnswer;
  const snapshot: QuestionInput[] = rows.map((row) => ({
    id: String(row.id), question: row.question, options: row.options, correctAnswer: row.correctAnswer,
    subject: row.subject, topic: row.topic, explanation: row.explanation, imageUrl: row.imageUrl,
  }));
  const marking = { correct: test?.correctMarks ?? 4, incorrect: test?.incorrectMarks ?? -1, unanswered: test?.unansweredMarks ?? 0 };
  const result = scoreAnswers(snapshot, answerMap, marking);
  const submittedAt = new Date();
  await db.update(attempts).set({ status, submittedAt, score: result.score, maxScore: result.maximumMarks, correctCount: result.correct, incorrectCount: result.incorrect, unansweredCount: result.unanswered }).where(and(eq(attempts.id, id), eq(attempts.status, "in_progress")));
  return { alreadySubmitted: false, ...result, submittedAt: submittedAt.toISOString() };
}

export const examRouter = router({
  guest: router({
    create: publicProcedure.mutation(async () => {
      const db = await getDb();
      if (!db) throw new Error("Database is not available.");
      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const inserted = await db.insert(guestSessions).values({ tokenHash: hash(token), expiresAt });
      return { token, expiresAt: expiresAt.toISOString(), sessionId: Number(inserted[0].insertId) };
    }),
  }),
  tests: router({
    list: publicProcedure.query(async () => {
      const db = await getDb();
      if (!db) return [];
      const published = await db.select().from(tests).where(eq(tests.status, "published")).orderBy(asc(tests.id));
      return Promise.all(published.map(async (test) => {
        const [version] = test.currentVersionId ? await db.select().from(testVersions).where(eq(testVersions.id, test.currentVersionId)).limit(1) : [];
        const qs = version ? await db.select({ id: questions.id }).from(questions).where(eq(questions.versionId, version.id)) : [];
        return { id: test.id, title: test.title, description: test.description, category: test.category, durationMinutes: test.durationMinutes, questionCount: qs.length, maxMarks: qs.length * test.correctMarks, version: version?.versionNumber ?? 0 };
      }));
    }),
  }),
  attempt: router({
    start: publicProcedure.input(z.object({ testId: z.number().int().positive(), guestToken: z.string().min(20).optional() })).mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database is not available.");
      const [test] = await db.select().from(tests).where(and(eq(tests.id, input.testId), eq(tests.status, "published"))).limit(1);
      if (!test?.currentVersionId) throw new Error("This test is not available.");
      let guestSessionId: number | null = null;
      if (!ctx.user) {
        if (input.guestToken) {
          const [existing] = await db.select().from(guestSessions).where(eq(guestSessions.tokenHash, hash(input.guestToken))).limit(1);
          if (existing && existing.expiresAt > new Date()) guestSessionId = existing.id;
        }
        if (!guestSessionId) throw new Error("Start a guest session before beginning the test.");
      }
      const startedAt = new Date();
      const deadlineAt = new Date(startedAt.getTime() + test.durationMinutes * 60_000);
      const id = randomUUID();
      await db.insert(attempts).values({ id, testId: test.id, versionId: test.currentVersionId, userId: ctx.user?.id ?? null, guestSessionId, startedAt, deadlineAt, status: "in_progress" });
      return { id, startedAt: startedAt.toISOString(), deadlineAt: deadlineAt.toISOString(), serverNow: new Date().toISOString() };
    }),
    state: publicProcedure.input(z.object({ id: attemptId, guestToken: z.string().optional() })).query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database is not available.");
      const attempt = await checkedAttempt(input.id, ctx.user?.id ?? null, input.guestToken);
      if (attempt.status === "in_progress" && attempt.deadlineAt <= new Date()) {
        await finishAttempt(input.id, "auto_submitted");
        const [done] = await db.select().from(attempts).where(eq(attempts.id, input.id)).limit(1);
        return { status: done.status, deadlineAt: done.deadlineAt.toISOString(), serverNow: new Date().toISOString(), questions: [], answers: [], result: await thisResult(db, input.id) };
      }
      const rows = await db.select().from(questions).where(eq(questions.versionId, attempt.versionId)).orderBy(asc(questions.sortOrder));
      const saved = await db.select().from(responses).where(eq(responses.attemptId, input.id));
      return { status: attempt.status, deadlineAt: attempt.deadlineAt.toISOString(), serverNow: new Date().toISOString(), questions: rows.map(toStudentQuestionRow), answers: saved.map((a) => ({ questionId: a.questionId, selectedAnswer: a.selectedAnswer, markedForReview: a.markedForReview })), result: attempt.status === "in_progress" ? null : await thisResult(db, input.id) };
    }),
    save: publicProcedure.input(z.object({ id: attemptId, guestToken: z.string().optional(), questionId: z.number().int().positive(), selectedAnswer: choice.nullable(), markedForReview: z.boolean() })).mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database is not available.");
      const attempt = await checkedAttempt(input.id, ctx.user?.id ?? null, input.guestToken);
      if (attempt.status !== "in_progress") throw new Error("This attempt is already submitted.");
      if (attempt.deadlineAt <= new Date()) { await finishAttempt(input.id, "auto_submitted"); throw new Error("Time expired; your answers have been submitted."); }
      const [question] = await db.select({ id: questions.id }).from(questions).where(and(eq(questions.id, input.questionId), eq(questions.versionId, attempt.versionId))).limit(1);
      if (!question) throw new Error("Question does not belong to this test version.");
      await db.insert(responses).values({ attemptId: input.id, questionId: input.questionId, selectedAnswer: input.selectedAnswer, markedForReview: input.markedForReview }).onDuplicateKeyUpdate({ set: { selectedAnswer: input.selectedAnswer, markedForReview: input.markedForReview, updatedAt: new Date() } });
      return { saved: true, serverNow: new Date().toISOString() };
    }),
    submit: publicProcedure.input(z.object({ id: attemptId, guestToken: z.string().optional() })).mutation(async ({ ctx, input }) => {
      await checkedAttempt(input.id, ctx.user?.id ?? null, input.guestToken);
      const [attempt] = await (await getDb())!.select().from(attempts).where(eq(attempts.id, input.id)).limit(1);
      if (attempt.status === "in_progress" && attempt.deadlineAt <= new Date()) return finishAttempt(input.id, "auto_submitted");
      return finishAttempt(input.id, "submitted");
    }),
    result: publicProcedure.input(z.object({ id: attemptId, guestToken: z.string().optional() })).query(async ({ ctx, input }) => {
      await checkedAttempt(input.id, ctx.user?.id ?? null, input.guestToken);
      return thisResult(await getDb(), input.id);
    }),
  }),
  student: router({
    dashboard: studentProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) throw new Error("Database is not available.");
      const rows = await db.select({ id: attempts.id, testTitle: tests.title, status: attempts.status, score: attempts.score, maxScore: attempts.maxScore, correctCount: attempts.correctCount, incorrectCount: attempts.incorrectCount, unansweredCount: attempts.unansweredCount, startedAt: attempts.startedAt, submittedAt: attempts.submittedAt }).from(attempts).leftJoin(tests, eq(attempts.testId, tests.id)).where(eq(attempts.userId, ctx.user.id)).orderBy(desc(attempts.startedAt));
      const completed = rows.filter((row) => row.score !== null && row.maxScore !== null && row.maxScore > 0);
      const bestPercent = completed.length ? Math.max(...completed.map((row) => Math.round(((row.score ?? 0) / (row.maxScore ?? 1)) * 100))) : null;
      const averagePercent = completed.length ? Math.round(completed.reduce((sum, row) => sum + ((row.score ?? 0) / (row.maxScore ?? 1)) * 100, 0) / completed.length) : null;
      return { totalAttempts: rows.length, completedAttempts: completed.length, bestPercent, averagePercent, recent: rows.slice(0, 50) };
    }),
  }),
  admin: router({
    dashboard: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) throw new Error("Database is not available.");
      const [students, allTests, allAttempts, recentAttempts] = await Promise.all([
        db.select({ id: users.id }).from(users).where(eq(users.role, "student")),
        db.select().from(tests).orderBy(desc(tests.updatedAt)),
        db.select({ id: attempts.id }).from(attempts),
        db.select({ id: attempts.id, testTitle: tests.title, status: attempts.status, score: attempts.score, startedAt: attempts.startedAt }).from(attempts).leftJoin(tests, eq(attempts.testId, tests.id)).orderBy(desc(attempts.startedAt)).limit(10),
      ]);
      return { studentCount: students.length, testCount: allTests.length, publishedCount: allTests.filter((test) => test.status === "published").length, attemptCount: allAttempts.length, tests: allTests, recentAttempts };
    }),
    import: adminProcedure.input(z.object({ payload: z.unknown() })).mutation(async ({ ctx, input }) => {
      const validated = validateQuestionImport(input.payload);
      const db = await getDb();
      if (!db) throw new Error("Database is not available.");
      return db.transaction(async (tx) => {
        const [testInsert] = await tx.insert(tests).values({ title: validated.title, category: "NEET Mock Test", durationMinutes: validated.durationMinutes, correctMarks: validated.marking.correct, incorrectMarks: validated.marking.incorrect, unansweredMarks: validated.marking.unanswered, createdBy: ctx.user.id });
        const testId = Number(testInsert.insertId);
        const [versionInsert] = await tx.insert(testVersions).values({ testId, versionNumber: 1, createdBy: ctx.user.id });
        const versionId = Number(versionInsert.insertId);
        await tx.insert(questions).values(validated.questions.map((q, i) => ({ versionId, externalId: q.id, sortOrder: i, question: q.question, options: q.options, correctAnswer: q.correctAnswer, subject: q.subject, topic: q.topic ?? null, explanation: q.explanation ?? null, imageUrl: q.imageUrl ?? null })));
        await tx.update(tests).set({ currentVersionId: versionId }).where(eq(tests.id, testId));
        return { testId, versionId, questionCount: validated.questions.length, message: "Imported as a draft. Publish only after preview." };
      });
    }),
    publish: adminProcedure.input(z.object({ testId: z.number().int().positive(), published: z.boolean() })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database is not available.");
      const [test] = await db.select().from(tests).where(eq(tests.id, input.testId)).limit(1);
      if (!test?.currentVersionId) throw new Error("A test needs a validated version before publishing.");
      const count = await db.select({ id: questions.id }).from(questions).where(eq(questions.versionId, test.currentVersionId));
      if (!count.length) throw new Error("A test needs at least one question before publishing.");
      await db.update(tests).set({ status: input.published ? "published" : "draft" }).where(eq(tests.id, input.testId));
      return { success: true };
    }),
  }),
});

function toStudentQuestionRow(row: typeof questions.$inferSelect) {
  return { id: row.id, externalId: row.externalId, sortOrder: row.sortOrder, question: row.question, options: row.options, subject: row.subject, topic: row.topic, imageUrl: row.imageUrl };
}

async function thisResult(db: Awaited<ReturnType<typeof getDb>>, id: string) {
  if (!db) throw new Error("Database is not available.");
  const [attempt] = await db.select().from(attempts).where(eq(attempts.id, id)).limit(1);
  if (!attempt || attempt.status === "in_progress") return null;
  const qs = await db.select().from(questions).where(eq(questions.versionId, attempt.versionId)).orderBy(asc(questions.sortOrder));
  const saved = await db.select().from(responses).where(eq(responses.attemptId, id));
  const answerMap: Record<string, Choice | null> = {};
  for (const response of saved) answerMap[String(response.questionId)] = response.selectedAnswer;
  const [test] = await db.select().from(tests).where(eq(tests.id, attempt.testId)).limit(1);
  const questionsSnapshot: QuestionInput[] = qs.map((q) => ({ id: String(q.id), question: q.question, options: q.options, correctAnswer: q.correctAnswer, subject: q.subject, topic: q.topic, explanation: q.explanation, imageUrl: q.imageUrl }));
  const result = scoreAnswers(questionsSnapshot, answerMap, { correct: test?.correctMarks ?? 4, incorrect: test?.incorrectMarks ?? -1, unanswered: test?.unansweredMarks ?? 0 });
  return { ...result, status: attempt.status, timeTakenSeconds: Math.max(0, Math.round(((attempt.submittedAt ?? new Date()).getTime() - attempt.startedAt.getTime()) / 1000)) };
}
