import { describe, expect, it, vi } from "vitest";
import { authRateLimit, isUntrustedCookieMutation } from "../server/_core/auth-rate-limit";

describe("sensitive authentication request protection", () => {
  it("limits repeated first-owner bootstrap attempts by client and route", () => {
    const limiter = authRateLimit(() => 1_000);
    const next = vi.fn();
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const setHeader = vi.fn();
    const req = { method: "POST", originalUrl: "/api/trpc/account.bootstrapOwner", ip: "198.51.100.9", socket: {} } as any;
    const res = { status, json, setHeader } as any;

    for (let i = 0; i < 3; i++) limiter(req, res, next);
    expect(next).toHaveBeenCalledTimes(3);
    limiter(req, res, next);
    expect(next).toHaveBeenCalledTimes(3);
    expect(status).toHaveBeenCalledWith(429);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ error: expect.objectContaining({ code: "too_many_attempts" }) }));
    expect(setHeader).toHaveBeenCalledWith("Retry-After", expect.any(String));
  });

  it("allows native Bearer or explicitly marked native mutations, but rejects origin-less cookie mutations", () => {
    const base = { method: "POST", path: "/api/trpc/account.login", origin: undefined };
    expect(isUntrustedCookieMutation({ ...base, authorization: undefined, nativeClient: false })).toBe(true);
    expect(isUntrustedCookieMutation({ ...base, authorization: "Bearer opaque", nativeClient: false })).toBe(false);
    expect(isUntrustedCookieMutation({ ...base, authorization: undefined, nativeClient: true })).toBe(false);
    expect(isUntrustedCookieMutation({ ...base, origin: "https://neet.example", authorization: undefined, nativeClient: false })).toBe(false);
    expect(isUntrustedCookieMutation({ ...base, method: "GET", authorization: undefined, nativeClient: false })).toBe(false);
  });
});
