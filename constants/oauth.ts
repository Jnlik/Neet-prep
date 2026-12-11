// OAuth / API base URLs available to the client bundle.
// EXPO_PUBLIC_API_BASE_URL is inlined by Expo at build time.
const configured = process.env.EXPO_PUBLIC_API_BASE_URL ?? "";

function normalize(url: string) {
  return url.replace(/\/+$/, "");
}

export function getApiBaseUrl(): string {
  if (configured) return normalize(configured);
  if (typeof window !== "undefined") return ""; // same-origin (web dev proxy)
  return "http://localhost:3000"; // native dev fallback
}

export const OAUTH_PORTAL_URL =
  process.env.EXPO_PUBLIC_OAUTH_PORTAL_URL ?? "";

export const APP_ID = process.env.EXPO_PUBLIC_APP_ID ?? "";
