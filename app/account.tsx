import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { setSessionToken } from "@/lib/_core/auth";

export default function AccountScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const register = trpc.account.register.useMutation();
  const login = trpc.account.login.useMutation();
  const recovery = trpc.account.recoveryStatus.useQuery();

  async function submit() {
    setBusy(true); setMessage("");
    try {
      const client = Platform.OS === "web" ? "web" : "native";
      const result = mode === "register"
        ? await register.mutateAsync({ name: name.trim() || undefined, email: email.trim(), password, client })
        : await login.mutateAsync({ email: email.trim(), password, client });
      if (result.sessionToken) await setSessionToken(result.sessionToken);
      router.replace(result.user?.role === "admin" ? "/admin" : "/student");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not complete account request. Please try again.");
    } finally { setBusy(false); }
  }

  return <ScreenContainer className="bg-background"><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}><ScrollView contentContainerStyle={{ padding: 22, flexGrow: 1, justifyContent: "center" }}><View className="mx-auto w-full max-w-lg rounded-3xl border border-border bg-surface p-6">
    <Text className="text-sm font-bold tracking-widest text-primary">NEET PREP · STUDENT ACCOUNT</Text><Text className="mt-3 text-3xl font-bold text-foreground">{mode === "login" ? "Continue your preparation" : "Create your free account"}</Text><Text className="mt-2 text-base text-muted">Your account syncs attempts and results across the website and Android app. Public registration always creates a student account.</Text>
    {mode === "register" && <TextInput accessibilityLabel="Name" placeholder="Display name (optional)" value={name} onChangeText={setName} className="mt-5 rounded-xl border border-border p-4 text-foreground" />}
    <TextInput accessibilityLabel="Email" placeholder="Email address" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} className="mt-4 rounded-xl border border-border p-4 text-foreground" />
    <TextInput accessibilityLabel="Password" placeholder="Password (10+ characters, letter + number)" secureTextEntry value={password} onChangeText={setPassword} className="mt-3 rounded-xl border border-border p-4 text-foreground" />
    {message ? <Text accessibilityRole="alert" className="mt-4 rounded-lg bg-[#fbe8e5] p-3 text-foreground">{message}</Text> : null}
    <Pressable disabled={busy} onPress={submit} className="mt-5 rounded-xl bg-primary p-4">{busy ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-bold text-background">{mode === "login" ? "Sign in" : "Create student account"}</Text>}</Pressable>
    <Pressable onPress={() => { setMode(mode === "login" ? "register" : "login"); setMessage(""); }} className="mt-4 p-3"><Text className="text-center font-semibold text-primary">{mode === "login" ? "New here? Create a free student account" : "Already registered? Sign in"}</Text></Pressable>
    <View className="mt-4 rounded-xl border border-border p-4"><Text className="font-semibold text-foreground">Password recovery</Text><Text className="mt-1 text-sm text-muted">{recovery.data?.message ?? "Checking recovery setup…"}</Text></View>
    <Pressable onPress={() => router.push("/owner-setup")} className="mt-4 rounded-xl border border-border p-4"><Text className="text-center font-semibold text-foreground">First-time Owner/Admin setup</Text></Pressable>
    <Pressable onPress={() => router.back()} className="mt-4 p-3"><Text className="text-center text-muted">Return to tests</Text></Pressable>
  </View></ScrollView></KeyboardAvoidingView></ScreenContainer>;
}
