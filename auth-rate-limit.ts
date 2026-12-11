import type { RequestHandler } from "express";

type WindowEntry = { count: number; resetAt: number };

const LIMITS = {
  "account.login": { max: 8, windowMs: 10 * 60_000 },
  "account.register": { max: 5, windowMs: 60 * 60_000 },
  "account.bootstrapOwner": { max: 3, windowMs: 60 * 60_000 },
} as const;

type SensitiveRoute = keyof typeof LIMITS;

function routeFromUrl(url: string): SensitiveRoute | null {
  for (const route of Object.keys(LIMITS) as SensitiveRoute[]) {
    if (url.includes(route)) return route;
  }
  return null;
}

export function authRateLimit(now: () => number = Date.now): RequestHandler {
  const windows = new Map<string, WindowEntry>();
  return (req, res, next) => {
    const route = routeFromUrl(req.originalUrl);
    if (req.method !== "POST" || !route) return next();

    const policy = LIMITS[route];
    const timestamp = now();
    const key = `${req.ip || req.socket.remoteAddress || "unknown"}:${route}`;
    let entry = windows.get(key);
    if (!entry || entry.resetAt <= timestamp) {
      entry = { count: 0, resetAt: timestamp + policy.windowMs };
      windows.set(key, entry);
    }
    if (entry.count >= policy.max) {
      res.setHeader("Retry-After", String(Math.ceil((entry.resetAt - timestamp) / 1000)));
      res.status(429).json({ error: { code: "too_many_attempts", message: "Too many authentication attempts. Wait and try again." } });
      return;
    }
    entry.count += 1;

    if (windows.size > 2000) {
      for (const [entryKey, value] of windows) if (value.resetAt <= timestamp) windows.delete(entryKey);
    }
    next();
  };
}

export function isUntrustedCookieMutation(input: { method: string; path: string; origin: string | undefined; authorization: string | undefined; nativeClient: boolean }) {
  const trpcMutation = input.method.toUpperCase() === "POST" && input.path.startsWith("/api/trpc/");
  const bearerAuthenticated = input.authorization?.startsWith("Bearer ") ?? false;
  return trpcMutation && !input.origin && !bearerAuthenticated && !input.nativeClient;
}
