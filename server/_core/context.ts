import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../../drizzle/schema";
import { sdk } from "../sdk";
import { resolveAppSession } from "../app-session";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  let user: User | null = null;

  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    // Application email/password sessions are independent from platform OAuth sessions.
    try {
      user = await resolveAppSession(opts.req);
    } catch {
      user = null;
    }
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
