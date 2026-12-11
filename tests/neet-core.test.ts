import { describe, expect, it } from "vitest";
import { questionState, scoreAnswers, secondsRemaining, toStudentQuestion, validateQuestionImport } from "../shared/neet";

const validPayload = {
  test: { title: "Biology practice", duration_minutes: 30, marking: { correct: 4, incorrect: -1, unanswered: 0 } },
  questions: [
    { id: "q1", subject: "Biology", question: "Cell unit?", options: { A: "Cell", B: "Atom", C: "Tissue", D: "Organ" }, correct_answer: "A", explanation: null },
    { id: "q2", subject: "Chemistry", question: "Water formula?", options: { A: "CO2", B: "H2O", C: "O2", D: "NaCl" }, correct_answer: "B", explanation: "Two hydrogen atoms." },
  ],
};

describe("NEET exam domain rules", () => {
  it("validates options, correct keys, unique IDs and nullable explanations", () => {
    const result = validateQuestionImport(validPayload);
    expect(result.questions).toHaveLength(2);
    expect(result.questions[0].explanation).toBeNull();
    expect(() => validateQuestionImport({ ...validPayload, questions: [...validPayload.questions, validPayload.questions[0]] })).toThrow(/duplicates/);
    expect(() => validateQuestionImport({ ...validPayload, questions: [{ ...validPayload.questions[0], correct_answer: "E" }] })).toThrow(/A, B, C or D/);
    expect(() => validateQuestionImport({ ...validPayload, questions: [{ ...validPayload.questions[0], options: { A: "x" } }] })).toThrow(/options\.B/);
  });

  it("scores correct, incorrect and unattempted answers using server-owned marking", () => {
    const questions = validateQuestionImport(validPayload).questions;
    const result = scoreAnswers(questions, { q1: "A", q2: "A" }, { correct: 4, incorrect: -1, unanswered: 0 });
    expect(result.score).toBe(3);
    expect(result.maximumMarks).toBe(8);
    expect([result.correct, result.incorrect, result.unanswered]).toEqual([1, 1, 0]);
    expect(result.bySubject.Biology.score).toBe(4);
    expect(result.review[0].explanation).toBe("Explanation not provided for this question.");
  });

  it("never includes keys or explanations in the in-progress question projection", () => {
    const question = validateQuestionImport(validPayload).questions[0];
    const safe = toStudentQuestion(question);
    expect(safe).not.toHaveProperty("correctAnswer");
    expect(safe).not.toHaveProperty("explanation");
    expect(safe.options.A).toBe("Cell");
  });

  it("represents all palette states and calculates remaining time from a server timestamp", () => {
    expect(questionState(false, null, false)).toBe("not_visited");
    expect(questionState(true, null, false)).toBe("not_answered");
    expect(questionState(true, "B", false)).toBe("answered");
    expect(questionState(true, null, true)).toBe("marked_for_review");
    expect(questionState(true, "B", true)).toBe("answered_and_marked");
    expect(secondsRemaining("2026-12-11T21:00:00.000Z", Date.parse("2026-12-11T20:59:00.000Z"))).toBe(60);
    expect(secondsRemaining("2026-12-11T20:59:00.000Z", Date.parse("2026-12-11T21:00:00.000Z"))).toBe(0);
  });
});
