// Client-side session token + cached user storage shared by all app screens.
// Native: Expo SecureStore. Web: localStorage (token is only a cache for the
// Bearer header; the web client also relies on the HttpOnly session cookie).
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const TOKEN_KEY = "neetprep.session.token";
const USER_KEY = "neetprep.user.info";

export type User = {
  id: number | string;
  openId?: string | null;
  name?: string | null;
  email?: string | null;
  role?: string | null;
  loginMethod?: string | null;
  lastSignedIn?: Date | string | null;
};

async function setItem(key: string, value: string) {
  if (Platform.OS === "web") {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Storage may be unavailable (private mode); ignore.
    }
  } else {
    await SecureStore.setItemAsync(key, value);
  }
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function removeItem(key: string) {
  if (Platform.OS === "web") {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  } else {
    await SecureStore.deleteItemAsync(key);
  }
}

export async function setSessionToken(token: string) {
  await setItem(TOKEN_KEY, token);
}

export async function getSessionToken(): Promise<string | null> {
  return getItem(TOKEN_KEY);
}

export async function removeSessionToken() {
  await removeItem(TOKEN_KEY);
}

export async function setUserInfo(user: User) {
  await setItem(USER_KEY, JSON.stringify(user));
}

export async function getUserInfo(): Promise<User | null> {
  const raw = await getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export async function clearUserInfo() {
  await removeItem(USER_KEY);
}
