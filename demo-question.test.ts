import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { scoreAnswers, toStudentQuestion, validateQuestionImport } from "../shared/neet";

const payload: unknown = JSON.parse(readFileSync("content/demo-question.json", "utf8"));
const demo = validateQuestionImport(payload);

const metadata = payload as {
  test: { title: string; description: string; category: string };
};

describe("supplied PDF demo question", () => {
  it("is a one-question Physics demo with the source clearly identified", () => {
    expect(demo.questions).toHaveLength(1);
    expect(demo.questions[0].subject).toBe("Physics");
    expect(metadata.test.title).toContain("Eklavya JEE Main");
    expect(metadata.test.description).toContain("not an official NEET question");
    expect(metadata.test.category).toBe("Physics demo");
  });

  it("uses answer B and keeps the answer and explanation out of the in-progress question projection", () => {
    const question = demo.questions[0];
    expect(question.correctAnswer).toBe("B");
    expect(question.options.B).toBe("[T⁻¹]");
    const inProgress = toStudentQuestion(question);
    expect(inProgress).not.toHaveProperty("correctAnswer");
    expect(inProgress).not.toHaveProperty("explanation");
    expect(inProgress.options.B).toBe("[T⁻¹]");
  });

  it("scores +4 for the answer-key choice and −1 for a wrong choice", () => {
    const [question] = demo.questions;
    expect(scoreAnswers([question], { [question.id]: "B" }, demo.marking).score).toBe(4);
    expect(scoreAnswers([question], { [question.id]: "A" }, demo.marking).score).toBe(-1);
  });
});
