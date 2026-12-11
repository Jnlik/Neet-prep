import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { setSessionToken } from "@/lib/_core/auth";

export default function OwnerSetupScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const setup = trpc.account.bootstrapOwner.useMutation();

  async function submit() {
    setMessage("");
    try {
      const client = Platform.OS === "web" ? "web" : "native";
      const result = await setup.mutateAsync({ name: name.trim(), email: email.trim(), password, token, client });
      if (result.sessionToken) await setSessionToken(result.sessionToken);
      setToken("");
      router.replace("/admin");
    } catch (error) {
      setToken("");
      setMessage(error instanceof Error ? error.message : "Owner setup failed. Verify the details and try again.");
    }
  }

  return <ScreenContainer className="bg-background"><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}><ScrollView contentContainerStyle={{ padding: 22, flexGrow: 1, justifyContent: "center" }}><View className="mx-auto w-full max-w-xl rounded-3xl border border-border bg-surface p-6">
    <Text className="text-sm font-bold tracking-widest text-primary">ONE-TIME OWNER SETUP</Text><Text className="mt-3 text-3xl font-bold text-foreground">Create the first Owner/Admin account</Text><Text className="mt-2 text-base leading-6 text-muted">This protected setup is available only while no owner has been established. The server checks the one-time token and permanently closes setup after a successful transaction. Keep the token in a password manager.</Text>
    <TextInput accessibilityLabel="Owner name" placeholder="Name" autoCapitalize="words" value={name} onChangeText={setName} className="mt-5 rounded-xl border border-border p-4 text-foreground" />
    <TextInput accessibilityLabel="Owner email" placeholder="Email address" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} className="mt-3 rounded-xl border border-border p-4 text-foreground" />
    <TextInput accessibilityLabel="Owner password" placeholder="Password (10+ characters, letter + number)" secureTextEntry value={password} onChangeText={setPassword} className="mt-3 rounded-xl border border-border p-4 text-foreground" />
    <TextInput accessibilityLabel="One-time setup token" placeholder="One-time setup token" secureTextEntry autoCapitalize="none" autoCorrect={false} value={token} onChangeText={setToken} className="mt-3 rounded-xl border border-border p-4 text-foreground" />
    {message ? <Text accessibilityRole="alert" className="mt-4 rounded-lg bg-[#fbe8e5] p-3 text-foreground">{message}</Text> : null}
    <Pressable accessibilityRole="button" disabled={setup.isPending || !name.trim() || !email.trim() || !password || !token} onPress={submit} className="mt-5 rounded-xl bg-primary p-4">{setup.isPending ? <ActivityIndicator color="#fff" /> : <Text className="text-center font-bold text-background">Create Owner/Admin account</Text>}</Pressable>
    <Text className="mt-4 text-xs leading-5 text-muted">Public student registration cannot create an admin account. No token is stored in the app or returned by the API.</Text><Pressable onPress={() => router.replace("/")} className="mt-4 p-3"><Text className="text-center font-semibold text-primary">Cancel and return to tests</Text></Pressable>
  </View></ScrollView></KeyboardAvoidingView></ScreenContainer>;
}
