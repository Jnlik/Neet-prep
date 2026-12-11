export const CHOICES = ["A", "B", "C", "D"] as const;
export type Choice = (typeof CHOICES)[number];

export type QuestionInput = {
  id: string;
  question: string;
  options: Record<Choice, string>;
  correctAnswer: Choice;
  subject: string;
  topic?: string | null;
  explanation?: string | null;
  imageUrl?: string | null;
};

export type TestMarking = {
  correct: number;
  incorrect: number;
  unanswered: number;
};

export type QuestionState =
  | "not_visited"
  | "not_answered"
  | "answered"
  | "marked_for_review"
  | "answered_and_marked";

export type QuestionForStudent = Omit<QuestionInput, "correctAnswer" | "explanation">;

export function validateQuestionImport(value: unknown): { title: string; durationMinutes: number; marking: TestMarking; questions: QuestionInput[] } {
  if (!isRecord(value) || !isRecord(value.test) || !Array.isArray(value.questions)) {
    throw new Error("Expected an object with test settings and a questions array.");
  }
  const title = requiredText(value.test.title, "test.title");
  const durationMinutes = Number(value.test.duration_minutes);
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) {
    throw new Error("test.duration_minutes must be an integer from 1 to 1440.");
  }
  const rawMarking = isRecord(value.test.marking) ? value.test.marking : {};
  const marking: TestMarking = {
    correct: finiteNumber(rawMarking.correct, 4, "test.marking.correct"),
    incorrect: finiteNumber(rawMarking.incorrect, -1, "test.marking.incorrect"),
    unanswered: finiteNumber(rawMarking.unanswered, 0, "test.marking.unanswered"),
  };
  if (marking.correct <= 0 || marking.incorrect > 0) {
    throw new Error("Marking must award positive marks for correct answers and use zero or negative marks for incorrect answers.");
  }
  if (value.questions.length < 1 || value.questions.length > 500) {
    throw new Error("A test must contain between 1 and 500 questions.");
  }
  const ids = new Set<string>();
  const questions = value.questions.map((raw: unknown, index: number): QuestionInput => {
    const at = `questions[${index + 1}]`;
    if (!isRecord(raw)) throw new Error(`${at} must be an object.`);
    const id = requiredText(raw.id, `${at}.id`);
    if (ids.has(id)) throw new Error(`${at}.id duplicates question ID '${id}'.`);
    ids.add(id);
    if (!isRecord(raw.options)) throw new Error(`${at}.options must contain A, B, C and D.`);
    const options = {} as Record<Choice, string>;
    for (const choice of CHOICES) options[choice] = requiredText(raw.options[choice], `${at}.options.${choice}`);
    const answer = String(raw.correct_answer ?? "").toUpperCase();
    if (!CHOICES.includes(answer as Choice)) throw new Error(`${at}.correct_answer must be A, B, C or D.`);
    return {
      id,
      question: requiredText(raw.question, `${at}.question`),
      options,
      correctAnswer: answer as Choice,
      subject: requiredText(raw.subject, `${at}.subject`),
      topic: nullableText(raw.topic, `${at}.topic`),
      explanation: nullableText(raw.explanation, `${at}.explanation`),
      imageUrl: nullableText(raw.question_image, `${at}.question_image`),
    };
  });
  return { title, durationMinutes, marking, questions };
}

export function toStudentQuestion(question: QuestionInput): QuestionForStudent {
  const { correctAnswer: _answer, explanation: _explanation, ...safe } = question;
  return safe;
}

export function scoreAnswers(
  questions: QuestionInput[],
  answers: Record<string, Choice | null | undefined>,
  marking: TestMarking,
) {
  let score = 0;
  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;
  const bySubject: Record<string, { correct: number; incorrect: number; unanswered: number; score: number; total: number }> = {};
  const review = questions.map((question) => {
    const selected = answers[question.id] ?? null;
    let outcome: "correct" | "incorrect" | "unanswered";
    let awarded: number;
    if (!selected) {
      outcome = "unanswered";
      awarded = marking.unanswered;
      unanswered += 1;
    } else if (selected === question.correctAnswer) {
      outcome = "correct";
      awarded = marking.correct;
      correct += 1;
    } else {
      outcome = "incorrect";
      awarded = marking.incorrect;
      incorrect += 1;
    }
    score += awarded;
    const subject = (bySubject[question.subject] ??= { correct: 0, incorrect: 0, unanswered: 0, score: 0, total: 0 });
    subject[outcome] += 1;
    subject.score += awarded;
    subject.total += 1;
    return {
      ...question,
      selectedAnswer: selected,
      outcome,
      marksAwarded: awarded,
      explanation: question.explanation || "Explanation not provided for this question.",
    };
  });
  const attempted = correct + incorrect;
  return {
    score,
    maximumMarks: questions.length * marking.correct,
    correct,
    incorrect,
    unanswered,
    accuracy: attempted ? Math.round((correct / attempted) * 10000) / 100 : 0,
    bySubject,
    review,
  };
}

export function secondsRemaining(deadlineIso: string, serverNowMs = Date.now()): number {
  const deadline = Date.parse(deadlineIso);
  if (!Number.isFinite(deadline)) return 0;
  return Math.max(0, Math.ceil((deadline - serverNowMs) / 1000));
}

export function questionState(visited: boolean, answer: Choice | null, marked: boolean): QuestionState {
  if (answer && marked) return "answered_and_marked";
  if (answer) return "answered";
  if (marked) return "marked_for_review";
  return visited ? "not_answered" : "not_visited";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} is required.`);
  return value.trim();
}

function nullableText(value: unknown, field: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") throw new Error(`${field} must be text or null.`);
  return value.trim();
}

function finiteNumber(value: unknown, fallback: number, field: string): number {
  if (value === undefined || value === null) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`${field} must be a finite number.`);
  return parsed;
}
