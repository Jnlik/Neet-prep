import { readFileSync } from "node:fs";
import { createConnection } from "mysql2/promise";
import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { questions, testVersions, tests } from "../drizzle/schema";
import { toStudentQuestion, validateQuestionImport } from "../shared/neet";

type DemoContent = {
  test: {
    title: string;
    description: string;
    category: string;
    duration_minutes: number;
  };
  questions: unknown[];
};

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--apply" && arg !== "--dry-run")) {
    throw new Error("Use no flag (dry run), --dry-run, or --apply.");
  }
  const apply = args.includes("--apply");
  if (apply && args.includes("--dry-run")) {
    throw new Error("Choose either --dry-run or --apply, not both.");
  }

  const payload = JSON.parse(readFileSync("content/demo-question.json", "utf8")) as DemoContent;
  const validated = validateQuestionImport(payload);
  if (!payload.test.description.trim() || !payload.test.category.trim()) {
    throw new Error("Demo description and category are required.");
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not available in this project environment.");

  const connection = await createConnection(databaseUrl);
  try {
    const db = drizzle(connection);
    const matchingTests = await db.select().from(tests).where(eq(tests.title, validated.title)).limit(2);
    if (matchingTests.length > 1) {
      throw new Error("Multiple tests use the demo title; refusing to change anything.");
    }
    if (matchingTests.length === 1) {
      const existing = matchingTests[0];
      if (!existing.currentVersionId) {
        throw new Error("A test already uses the demo title but has no current version; refusing to change it.");
      }
      const [version] = await db.select().from(testVersions).where(eq(testVersions.id, existing.currentVersionId)).limit(1);
      const existingQuestions = version
        ? await db.select().from(questions).where(eq(questions.versionId, version.id)).orderBy(asc(questions.sortOrder))
        : [];
      const expected = validated.questions[0];
      const questionMatches = existingQuestions.length === 1
        && existingQuestions[0].externalId === expected.id
        && existingQuestions[0].question === expected.question
        && existingQuestions[0].correctAnswer === expected.correctAnswer
        && existingQuestions[0].subject === expected.subject
        && existingQuestions[0].topic === expected.topic
        && existingQuestions[0].explanation === expected.explanation
        && ["A", "B", "C", "D"].every((key) => existingQuestions[0].options[key as keyof typeof existingQuestions[0]["options"]] === expected.options[key as keyof typeof expected.options]);
      const metadataMatches = existing.title === validated.title
        && existing.description === payload.test.description
        && existing.category === payload.test.category
        && existing.durationMinutes === validated.durationMinutes
        && existing.correctMarks === validated.marking.correct
        && existing.incorrectMarks === validated.marking.incorrect
        && existing.unansweredMarks === validated.marking.unanswered
        && existing.status === "published";
      if (questionMatches && metadataMatches) {
        console.log("The matching demo is already published; no changes made.");
        return;
      }
      throw new Error("A different or unpublished test already uses the demo title; refusing to overwrite or publish it.");
    }

    if (!apply) {
      console.log(`Dry run only: validated ${validated.questions.length} question for “${validated.title}”. No database rows changed. Re-run with --apply to add and publish it.`);
      return;
    }

    await db.transaction(async (tx) => {
      const [testInsert] = await tx.insert(tests).values({
        title: validated.title,
        description: payload.test.description,
        category: payload.test.category,
        durationMinutes: validated.durationMinutes,
        correctMarks: validated.marking.correct,
        incorrectMarks: validated.marking.incorrect,
        unansweredMarks: validated.marking.unanswered,
        status: "published",
        createdBy: null,
      });
      const testId = Number(testInsert.insertId);
      const [versionInsert] = await tx.insert(testVersions).values({ testId, versionNumber: 1, createdBy: null });
      const versionId = Number(versionInsert.insertId);
      await tx.insert(questions).values(validated.questions.map((question, index) => ({
        versionId,
        externalId: question.id,
        sortOrder: index,
        question: question.question,
        options: question.options,
        correctAnswer: question.correctAnswer,
        subject: question.subject,
        topic: question.topic ?? null,
        explanation: question.explanation ?? null,
        imageUrl: question.imageUrl ?? null,
      })));
      await tx.update(tests).set({ currentVersionId: versionId }).where(and(eq(tests.id, testId), eq(tests.status, "published")));
    });
    console.log("Published the one-question demo atomically. No user, owner, attempt, or result rows were created.");
  } finally {
    await connection.end();
  }
}

main().catch((error: unknown) => {
  if (error instanceof SyntaxError || (error instanceof Error && /^(Expected |test\.|questions\[|Use no flag|Choose either|Demo description|DATABASE_URL)/.test(error.message))) {
    console.error(error.message);
  } else {
    const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? ` (${error.code})` : "";
    console.error(`Demo seed failed${code}. No database credentials or raw driver details were printed.`);
  }
  process.exitCode = 1;
});
