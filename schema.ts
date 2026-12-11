import {
  boolean,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import type { Choice, QuestionInput } from "../shared/neet";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }).unique(),
  passwordHash: varchar("passwordHash", { length: 256 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["student", "admin"]).default("student").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const appSessions = mysqlTable("appSessions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
  expiresAt: datetime("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("app_session_user_idx").on(table.userId)]);

export const adminBootstrap = mysqlTable("adminBootstrap", {
  id: int("id").primaryKey(),
  consumedBy: int("consumedBy").notNull().unique(),
  consumedAt: datetime("consumedAt").notNull(),
});

export const tests = mysqlTable("tests", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 240 }).notNull(),
  description: text("description"),
  category: varchar("category", { length: 80 }).notNull().default("NEET Mock Test"),
  durationMinutes: int("durationMinutes").notNull(),
  correctMarks: int("correctMarks").notNull().default(4),
  incorrectMarks: int("incorrectMarks").notNull().default(-1),
  unansweredMarks: int("unansweredMarks").notNull().default(0),
  status: mysqlEnum("status", ["draft", "published", "archived"]).notNull().default("draft"),
  currentVersionId: int("currentVersionId"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [index("tests_status_idx").on(table.status)]);

export const testVersions = mysqlTable("testVersions", {
  id: int("id").autoincrement().primaryKey(),
  testId: int("testId").notNull(),
  versionNumber: int("versionNumber").notNull(),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("test_version_unique").on(table.testId, table.versionNumber),
  index("test_version_test_idx").on(table.testId),
]);

export const questions = mysqlTable("questions", {
  id: int("id").autoincrement().primaryKey(),
  versionId: int("versionId").notNull(),
  externalId: varchar("externalId", { length: 100 }).notNull(),
  sortOrder: int("sortOrder").notNull(),
  question: text("question").notNull(),
  options: json("options").$type<Record<Choice, string>>().notNull(),
  correctAnswer: mysqlEnum("correctAnswer", ["A", "B", "C", "D"]).notNull(),
  subject: varchar("subject", { length: 100 }).notNull(),
  topic: varchar("topic", { length: 160 }),
  explanation: text("explanation"),
  imageUrl: varchar("imageUrl", { length: 2048 }),
}, (table) => [
  uniqueIndex("version_question_external_id").on(table.versionId, table.externalId),
  index("questions_version_order_idx").on(table.versionId, table.sortOrder),
]);

export const guestSessions = mysqlTable("guestSessions", {
  id: int("id").autoincrement().primaryKey(),
  tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  expiresAt: datetime("expiresAt").notNull(),
});

export const attempts = mysqlTable("attempts", {
  id: varchar("id", { length: 36 }).primaryKey(),
  testId: int("testId").notNull(),
  versionId: int("versionId").notNull(),
  userId: int("userId"),
  guestSessionId: int("guestSessionId"),
  startedAt: datetime("startedAt").notNull(),
  deadlineAt: datetime("deadlineAt").notNull(),
  submittedAt: datetime("submittedAt"),
  status: mysqlEnum("status", ["in_progress", "submitted", "auto_submitted"]).notNull().default("in_progress"),
  score: int("score"),
  correctCount: int("correctCount"),
  incorrectCount: int("incorrectCount"),
  unansweredCount: int("unansweredCount"),
  maxScore: int("maxScore"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  index("attempts_user_created_idx").on(table.userId, table.createdAt),
  index("attempts_test_idx").on(table.testId, table.createdAt),
  index("attempts_guest_idx").on(table.guestSessionId),
]);

export const responses = mysqlTable("responses", {
  id: int("id").autoincrement().primaryKey(),
  attemptId: varchar("attemptId", { length: 36 }).notNull(),
  questionId: int("questionId").notNull(),
  selectedAnswer: mysqlEnum("selectedAnswer", ["A", "B", "C", "D"]),
  markedForReview: boolean("markedForReview").notNull().default(false),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("response_attempt_question_unique").on(table.attemptId, table.questionId),
  index("response_attempt_idx").on(table.attemptId),
]);

export const passwordResetTokens = mysqlTable("passwordResetTokens", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
  expiresAt: datetime("expiresAt").notNull(),
  usedAt: datetime("usedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [index("password_reset_user_idx").on(table.userId)]);

export type QuestionRow = typeof questions.$inferSelect;
export type QuestionInsert = typeof questions.$inferInsert;
export type QuestionSnapshot = QuestionInput;
