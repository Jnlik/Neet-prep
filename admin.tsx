import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { validateQuestionImport } from "@/shared/neet";

export default function OwnerDashboard() {
  const router = useRouter();
  const dashboard = trpc.exam.admin.dashboard.useQuery(undefined, { retry: false });
  const importTest = trpc.exam.admin.import.useMutation();
  const publishTest = trpc.exam.admin.publish.useMutation();
  const [jsonText, setJsonText] = useState("");
  const [preview, setPreview] = useState<any>(null);
  const [message, setMessage] = useState("");

  function previewImport() {
    setMessage("");
    try {
      const parsed = JSON.parse(jsonText);
      const validated = validateQuestionImport(parsed);
      setPreview(validated);
      setMessage(`Preview is valid: ${validated.title} · ${validated.questions.length} questions. Nothing is saved until you import.`);
    } catch (error) {
      setPreview(null);
      setMessage(error instanceof Error ? error.message : "JSON could not be validated.");
    }
  }

  async function saveImport() {
    if (!preview) return;
    setMessage("");
    try {
      const result = await importTest.mutateAsync({ payload: preview });
      setMessage(`${result.message} Test #${result.testId} is ready for review.`);
      setJsonText("");
      setPreview(null);
      await dashboard.refetch();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Import failed. Check the JSON and try again.");
    }
  }

  if (dashboard.isLoading) return <ScreenContainer className="items-center justify-center bg-background"><ActivityIndicator size="large" /><Text className="mt-3 text-muted">Checking Owner/Admin access…</Text></ScreenContainer>;
  if (dashboard.error) return <ScreenContainer className="bg-background"><View className="mx-auto my-12 w-full max-w-xl rounded-2xl border border-border bg-surface p-6"><Text className="text-2xl font-bold text-foreground">Owner/Admin access only</Text><Text className="mt-2 text-base text-muted">The server did not authorize this account for owner controls. Student accounts cannot read or operate this dashboard.</Text><Pressable onPress={() => router.replace("/")} className="mt-5 rounded-xl bg-primary p-4"><Text className="text-center font-bold text-background">Return to tests</Text></Pressable></View></ScreenContainer>;
  if (!dashboard.data) return <ScreenContainer className="bg-background"><Text className="m-8 text-foreground">Owner dashboard data could not be loaded.</Text></ScreenContainer>;
  const data = dashboard.data;
  return <ScreenContainer className="bg-background"><ScrollView contentContainerStyle={{ padding: 22, gap: 16, maxWidth: 1100, width: "100%", alignSelf: "center" }}>
    <View className="flex-row flex-wrap items-start justify-between gap-4"><View><Text className="text-sm font-bold tracking-widest text-primary">PRIVATE OWNER AREA</Text><Text className="mt-2 text-3xl font-bold text-foreground">Owner/Admin dashboard</Text><Text className="mt-1 text-base text-muted">Content and tools load only after server-side admin authorization.</Text></View><Pressable onPress={() => router.replace("/")} className="rounded-lg border border-border px-4 py-3"><Text className="font-semibold text-foreground">Student test library</Text></Pressable></View>
    <View className="flex-row flex-wrap gap-3">{[["Students", String(data.studentCount)], ["Tests", String(data.testCount)], ["Published", String(data.publishedCount)], ["Attempts", String(data.attemptCount)]].map(([label, value]) => <View key={label} className="min-w-[140px] flex-1 rounded-2xl border border-border bg-surface p-5"><Text className="text-sm text-muted">{label}</Text><Text className="mt-2 text-2xl font-bold text-foreground">{value}</Text></View>)}</View>
    <View className="rounded-2xl border border-border bg-surface p-5"><Text className="text-xl font-bold text-foreground">Import question JSON</Text><Text className="mt-2 text-sm leading-6 text-muted">Paste JSON with a title, durationMinutes, and questions containing id, question, options A–D, correctAnswer, and subject. Validate a preview first; only validated imports are saved as drafts.</Text><TextInput accessibilityLabel="Question JSON" multiline autoCapitalize="none" value={jsonText} onChangeText={(text) => { setJsonText(text); setPreview(null); }} placeholder={'{\n  "title": "Biology mock",\n  "durationMinutes": 60,\n  "questions": [...]\n}'} className="mt-4 rounded-xl border border-border p-4 font-mono text-foreground" style={{ minHeight: 160, textAlignVertical: "top" }} />{message ? <Text accessibilityRole="alert" className="mt-3 rounded-lg bg-[#e8f2ef] p-3 text-foreground">{message}</Text> : null}<View className="mt-3 flex-row flex-wrap gap-3"><Pressable onPress={previewImport} disabled={!jsonText.trim()} className="rounded-xl border border-border px-5 py-3"><Text className="font-semibold text-foreground">Validate preview</Text></Pressable><Pressable onPress={saveImport} disabled={!preview || importTest.isPending} className="rounded-xl bg-primary px-5 py-3"><Text className="font-bold text-background">{importTest.isPending ? "Saving…" : "Import draft"}</Text></Pressable></View></View>
    <View className="rounded-2xl border border-border bg-surface p-5"><Text className="text-xl font-bold text-foreground">Test catalogue</Text>{data.tests.length ? data.tests.map((test) => <View key={test.id} className="mt-4 flex-row flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><View className="min-w-[200px] flex-1"><Text className="font-semibold text-foreground">{test.title}</Text><Text className="mt-1 text-sm text-muted">{test.status} · {test.durationMinutes} minutes · ID {test.id}</Text></View><Pressable disabled={publishTest.isPending} onPress={async () => { await publishTest.mutateAsync({ testId: test.id, published: test.status !== "published" }); await dashboard.refetch(); }} className="rounded-lg border border-border px-4 py-3"><Text className="font-semibold text-foreground">{test.status === "published" ? "Unpublish" : "Publish"}</Text></Pressable></View>) : <Text className="mt-3 text-base text-muted">No tests have been imported yet.</Text>}</View>
    <View className="rounded-2xl border border-border bg-surface p-5"><Text className="text-xl font-bold text-foreground">Recent attempts</Text>{data.recentAttempts.length ? data.recentAttempts.map((attempt) => <View key={attempt.id} className="mt-3 border-t border-border pt-3"><Text className="font-semibold text-foreground">{attempt.testTitle ?? "NEET mock examination"}</Text><Text className="mt-1 text-sm text-muted">{attempt.status.replaceAll("_", " ")} · {attempt.score === null ? "No score yet" : `${attempt.score} marks`} · {new Date(attempt.startedAt).toLocaleString()}</Text></View>) : <Text className="mt-3 text-base text-muted">No attempts have been recorded.</Text>}</View>
    <Text className="text-xs text-muted">This initial dashboard includes overview, draft import and publish controls. Editing immutable versions, user management, announcements, and exports remain in progress.</Text>
  </ScrollView></ScreenContainer>;
}
