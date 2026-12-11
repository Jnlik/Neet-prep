import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";

export default function StudentDashboard() {
  const router = useRouter();
  const dashboard = trpc.exam.student.dashboard.useQuery(undefined, { retry: false });

  if (dashboard.isLoading) return <ScreenContainer className="items-center justify-center bg-background"><ActivityIndicator size="large" /><Text className="mt-3 text-muted">Loading your student dashboard…</Text></ScreenContainer>;
  if (dashboard.error) return <ScreenContainer className="bg-background"><View className="mx-auto my-12 w-full max-w-xl rounded-2xl border border-border bg-surface p-6"><Text className="text-2xl font-bold text-foreground">Student sign-in required</Text><Text className="mt-2 text-base text-muted">Your dashboard contains only the attempt history linked to your account.</Text><Pressable onPress={() => router.push("/account")} className="mt-5 rounded-xl bg-primary p-4"><Text className="text-center font-bold text-background">Sign in or create a free account</Text></Pressable><Pressable onPress={() => router.replace("/")} className="mt-3 p-3"><Text className="text-center text-primary">Back to tests</Text></Pressable></View></ScreenContainer>;
  if (!dashboard.data) return <ScreenContainer className="bg-background"><Text className="m-8 text-foreground">Your student dashboard is not available right now.</Text></ScreenContainer>;
  const data = dashboard.data;
  return <ScreenContainer className="bg-background"><ScrollView contentContainerStyle={{ padding: 22, gap: 16, maxWidth: 1000, width: "100%", alignSelf: "center" }}>
    <View className="flex-row flex-wrap items-start justify-between gap-4"><View><Text className="text-sm font-bold tracking-widest text-primary">STUDENT DASHBOARD</Text><Text className="mt-2 text-3xl font-bold text-foreground">Your preparation record</Text><Text className="mt-1 text-base text-muted">Synced across the website and Android app.</Text></View><Pressable onPress={() => router.replace("/")} className="rounded-lg border border-border px-4 py-3"><Text className="font-semibold text-foreground">Browse tests</Text></Pressable></View>
    <View className="flex-row flex-wrap gap-3">{[["Attempts", String(data.totalAttempts)], ["Completed", String(data.completedAttempts)], ["Best score", data.bestPercent === null ? "—" : `${data.bestPercent}%`], ["Average", data.averagePercent === null ? "—" : `${data.averagePercent}%`]].map(([label, value]) => <View key={label} className="min-w-[140px] flex-1 rounded-2xl border border-border bg-surface p-5"><Text className="text-sm text-muted">{label}</Text><Text className="mt-2 text-2xl font-bold text-foreground">{value}</Text></View>)}</View>
    <View className="rounded-2xl border border-border bg-surface p-5"><Text className="text-xl font-bold text-foreground">Recent attempts</Text>{data.recent.length ? data.recent.map((attempt) => <View key={attempt.id} className="mt-4 border-t border-border pt-4"><Text className="font-semibold text-foreground">{attempt.testTitle ?? "NEET mock examination"}</Text><Text className="mt-1 text-sm text-muted">{new Date(attempt.startedAt).toLocaleString()} · {attempt.status.replaceAll("_", " ")}</Text><Text className="mt-1 text-sm text-muted">{attempt.score === null ? "Result pending" : `${attempt.score} / ${attempt.maxScore ?? "—"} marks · ${attempt.correctCount ?? 0} correct · ${attempt.incorrectCount ?? 0} incorrect · ${attempt.unansweredCount ?? 0} unanswered`}</Text></View>) : <Text className="mt-3 text-base text-muted">No registered-account attempts yet. Guest attempts are not attached to a permanent profile.</Text>}</View>
    <Text className="text-xs text-muted">No estimated ranks or predicted outcomes are shown. Subject-wise progress will appear when subject analytics are implemented.</Text>
  </ScrollView></ScreenContainer>;
}
