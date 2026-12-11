import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import type { Choice } from "@/shared/neet";

const GUEST_KEY = "neetprep.guest.token";
const paletteColors: Record<string, string> = { not_visited: "#e7e8eb", not_answered: "#fff0c2", answered: "#d5f2e5", marked_for_review: "#e7dfff", answered_and_marked: "#c5e9e8" };

export default function HomeScreen() {
  const router = useRouter();
  const tests = trpc.exam.tests.list.useQuery();
  const createGuest = trpc.exam.guest.create.useMutation();
  const start = trpc.exam.attempt.start.useMutation();
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [guestToken, setGuestToken] = useState<string | undefined>();
  const [questionIndex, setQuestionIndex] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [result, setResult] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const state = trpc.exam.attempt.state.useQuery({ id: attemptId ?? "00000000-0000-4000-8000-000000000000", guestToken }, { enabled: !!attemptId, refetchInterval: attemptId && !result ? 12000 : false, retry: false });
  const save = trpc.exam.attempt.save.useMutation();
  const submit = trpc.exam.attempt.submit.useMutation();
  const submitAttempt = submit.mutate;
  const isSubmitting = submit.isPending;
  const answers = useMemo(() => state.data?.answers ?? [], [state.data?.answers]);
  const questions = state.data?.questions ?? [];
  const current = questions[questionIndex];
  const answerMap = useMemo(() => new Map(answers.map((a: any) => [a.questionId, a])), [answers]);

  useEffect(() => {
    const deadline = state.data?.deadlineAt;
    const serverNow = state.data?.serverNow;
    if (!deadline || !serverNow || result) return;
    const serverOffset = Date.parse(serverNow) - Date.now();
    const tick = () => setRemaining(Math.max(0, Math.ceil((Date.parse(deadline) - (Date.now() + serverOffset)) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [state.data?.deadlineAt, state.data?.serverNow, result]);

  useEffect(() => {
    if (remaining === 0 && attemptId && !result && !isSubmitting) {
      submitAttempt({ id: attemptId, guestToken }, { onSuccess: setResult });
    }
  }, [remaining, attemptId, result, isSubmitting, guestToken, submitAttempt]);

  async function startTest(testId: number) {
    let token = await AsyncStorage.getItem(GUEST_KEY);
    if (!token) {
      const session = await createGuest.mutateAsync();
      token = session.token;
      await AsyncStorage.setItem(GUEST_KEY, token);
    }
    setGuestToken(token);
    const attempt = await start.mutateAsync({ testId, guestToken: token });
    setResult(null);
    setQuestionIndex(0);
    setAttemptId(attempt.id);
  }

  async function saveAnswer(selectedAnswer: Choice | null, markedForReview?: boolean) {
    if (!attemptId || !current) return;
    const prior = answerMap.get(current.id) as any;
    setSaving(true);
    try {
      await save.mutateAsync({ id: attemptId, guestToken, questionId: current.id, selectedAnswer, markedForReview: markedForReview ?? prior?.markedForReview ?? false });
      await state.refetch();
    } finally { setSaving(false); }
  }

  function askSubmit() {
    const answered = answers.filter((a: any) => a.selectedAnswer).length;
    const marked = answers.filter((a: any) => a.markedForReview).length;
    const message = `${answered} answered · ${questions.length - answered} unanswered · ${marked} marked for review. Submit now?`;
    const confirm = () => submit.mutate({ id: attemptId!, guestToken }, { onSuccess: setResult });
    if (Platform.OS === "web") {
      if (window.confirm(message)) confirm();
    } else {
      Alert.alert("Submit examination?", message, [{ text: "Return to test", style: "cancel" }, { text: "Submit", style: "destructive", onPress: confirm }]);
    }
  }

  if (attemptId && result) {
    return <ScreenContainer className="bg-background"><ScrollView contentContainerStyle={{ padding: 20, gap: 16, maxWidth: 850, width: "100%", alignSelf: "center" }}>
      <Text className="text-3xl font-bold text-foreground">Test submitted</Text><Text className="text-base text-muted">Your score is calculated and saved by the examination service.</Text>
      <View className="rounded-2xl border border-border bg-surface p-6"><Text className="text-4xl font-bold text-foreground">{result.score} / {result.maximumMarks}</Text><Text className="mt-2 text-base text-muted">{result.correct} correct · {result.incorrect} incorrect · {result.unanswered} unanswered</Text><Text className="mt-1 text-base text-muted">Accuracy: {result.accuracy}%</Text></View>
      {(result.review ?? []).map((item: any, i: number) => <View key={item.id} className="rounded-xl border border-border bg-surface p-4"><Text className="font-semibold text-foreground">{i + 1}. {item.question}</Text><Text className="mt-2 text-sm text-muted">Your answer: {item.selectedAnswer ?? "Not answered"} · Correct: {item.correctAnswer}</Text><Text className="mt-2 text-sm text-muted">{item.explanation}</Text></View>)}
      <Pressable onPress={() => { setAttemptId(null); setResult(null); tests.refetch(); }} className="rounded-xl bg-primary p-4"><Text className="text-center font-bold text-background">Back to test library</Text></Pressable>
    </ScrollView></ScreenContainer>;
  }

  if (attemptId && current) {
    const response = answerMap.get(current.id) as any;
    const answered = answers.filter((a: any) => a.selectedAnswer).length;
    return <ScreenContainer className="bg-background"><ScrollView contentContainerStyle={{ padding: 16, gap: 14, maxWidth: 960, width: "100%", alignSelf: "center" }}>
      <View className="flex-row items-center justify-between rounded-xl border border-border bg-surface p-4"><View><Text className="font-bold text-foreground">NEET Mock Examination</Text><Text className="text-sm text-muted">{answered}/{questions.length} answered · {saving ? "Saving…" : "Saved"}</Text></View><Text className="text-xl font-bold text-foreground">{remaining === null ? "—" : `${Math.floor(remaining / 60).toString().padStart(2, "0")}:${(remaining % 60).toString().padStart(2, "0")}`}</Text></View>
      <Pressable onPress={() => setPaletteOpen(!paletteOpen)} className="rounded-lg border border-border p-3"><Text className="text-center font-semibold text-foreground">{paletteOpen ? "Hide" : "Open"} question palette</Text></Pressable>
      {paletteOpen && <View className="flex-row flex-wrap gap-2">{questions.map((q: any, i: number) => { const a = answerMap.get(q.id) as any; const status = a?.selectedAnswer ? (a.markedForReview ? "answered_and_marked" : "answered") : a?.markedForReview ? "marked_for_review" : i === questionIndex ? "not_answered" : "not_visited"; return <Pressable key={q.id} onPress={() => setQuestionIndex(i)} style={{ backgroundColor: paletteColors[status] }} className="h-10 w-10 items-center justify-center rounded-lg"><Text className="font-bold text-foreground">{i + 1}</Text></Pressable>; })}</View>}
      <View className="rounded-2xl border border-border bg-surface p-5"><Text className="text-sm font-bold text-primary">QUESTION {questionIndex + 1} · {current.subject}</Text><Text className="mt-4 text-xl leading-8 text-foreground">{current.question}</Text>
        {(["A", "B", "C", "D"] as const).map((option) => { const selected = response?.selectedAnswer === option; return <Pressable key={option} onPress={() => saveAnswer(option)} className={`mt-3 flex-row items-center rounded-xl border p-4 ${selected ? "border-primary bg-primary/10" : "border-border"}`}><View className={`mr-3 h-8 w-8 items-center justify-center rounded-full border ${selected ? "border-primary bg-primary" : "border-border"}`}><Text className={selected ? "font-bold text-background" : "font-bold text-foreground"}>{option}</Text></View><Text className="flex-1 text-base text-foreground">{current.options[option]}</Text></Pressable>; })}
      </View>
      <View className="flex-row flex-wrap justify-between gap-2"><Pressable disabled={questionIndex === 0} onPress={() => setQuestionIndex(Math.max(0, questionIndex - 1))} className="rounded-lg border border-border px-4 py-3"><Text className="font-semibold text-foreground">Previous</Text></Pressable><Pressable onPress={() => saveAnswer(null)} className="rounded-lg border border-border px-4 py-3"><Text className="font-semibold text-foreground">Clear</Text></Pressable><Pressable onPress={() => saveAnswer(response?.selectedAnswer ?? null, !response?.markedForReview)} className="rounded-lg border border-border px-4 py-3"><Text className="font-semibold text-foreground">{response?.markedForReview ? "Unmark" : "Mark review"}</Text></Pressable><Pressable onPress={() => setQuestionIndex(Math.min(questions.length - 1, questionIndex + 1))} className="rounded-lg bg-primary px-5 py-3"><Text className="font-bold text-background">Save & next</Text></Pressable></View>
      <Pressable onPress={askSubmit} className="rounded-xl bg-[#b5473d] p-4"><Text className="text-center font-bold text-white">Submit examination</Text></Pressable>
    </ScrollView></ScreenContainer>;
  }

  return <ScreenContainer className="bg-background"><ScrollView contentContainerStyle={{ padding: 22, gap: 18, maxWidth: 1000, width: "100%", alignSelf: "center" }}>
    <View className="rounded-3xl bg-[#122b39] p-7"><Text className="text-sm font-bold tracking-widest text-[#9bd8cc]">NEET PREP · EXAM ROOM</Text><Text className="mt-4 text-4xl font-bold text-white">Practice with focus.</Text><Text className="mt-3 max-w-2xl text-base leading-7 text-[#d5e0e4]">Timed mock tests, clear results, and answer review. Start as a guest—no registration needed.</Text><Pressable onPress={() => router.push("/account")} className="mt-5 self-start rounded-xl bg-[#2d817c] px-5 py-3"><Text className="font-bold text-white">Sign in or create a free account</Text></Pressable><View className="mt-4 flex-row flex-wrap gap-3"><Pressable onPress={() => router.push("/student")} className="rounded-xl border border-[#92b4ba] px-4 py-3"><Text className="font-semibold text-white">Student dashboard</Text></Pressable><Pressable onPress={() => router.push("/admin")} className="rounded-xl border border-[#92b4ba] px-4 py-3"><Text className="font-semibold text-white">Owner/Admin dashboard</Text></Pressable><Pressable onPress={() => router.push("/owner-setup")} className="rounded-xl px-4 py-3"><Text className="font-semibold text-[#b9d5d7]">First Owner setup</Text></Pressable></View></View>
    <View className="flex-row items-center justify-between"><Text className="text-2xl font-bold text-foreground">Available examinations</Text><Pressable onPress={() => tests.refetch()}><Text className="font-semibold text-primary">Refresh</Text></Pressable></View>
    {tests.isLoading ? <ActivityIndicator size="large" /> : tests.error ? <Text className="rounded-xl border border-border p-4 text-foreground">Could not load tests. Check your connection and retry.</Text> : tests.data?.length ? tests.data.map((test: any) => <View key={test.id} className="rounded-2xl border border-border bg-surface p-5"><Text className="text-xl font-bold text-foreground">{test.title}</Text><Text className="mt-1 text-sm text-muted">{test.category} · {test.questionCount} {test.questionCount === 1 ? "question" : "questions"} · {test.durationMinutes} minutes · {test.maxMarks} marks</Text>{test.description ? <Text className="mt-3 text-base text-foreground">{test.description}</Text> : null}<Pressable onPress={() => startTest(test.id)} disabled={start.isPending} className="mt-4 rounded-xl bg-primary px-5 py-4"><Text className="text-center font-bold text-background">{start.isPending ? "Starting…" : "Start as guest"}</Text></Pressable></View>) : <View className="rounded-2xl border border-border bg-surface p-6"><Text className="text-lg font-semibold text-foreground">No published tests yet</Text><Text className="mt-2 text-base text-muted">The owner can import question JSON and publish the first examination from the admin tools.</Text></View>}
    <Text className="text-xs text-muted">Answer keys are withheld until submission. Your timer and score are controlled by the server.</Text>
  </ScrollView></ScreenContainer>;
}
