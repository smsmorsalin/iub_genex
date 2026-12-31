import { describe, expect, it } from "vitest";
import {
  hasVerifiedIubIdentity,
  IUB_EMAIL_DOMAIN,
  isIubEmail,
  sanitizeNextPath,
} from "./auth";

describe("IUB email verification", () => {
  it("accepts exact IUB domain addresses", () => {
    expect(IUB_EMAIL_DOMAIN).toBe("iub.edu.bd");
    expect(isIubEmail("student@iub.edu.bd")).toBe(true);
    expect(isIubEmail("  Student.Name@IUB.EDU.BD  ")).toBe(true);
  });

  it("rejects lookalike, subdomain, missing, and malformed addresses", () => {
    expect(isIubEmail(null)).toBe(false);
    expect(isIubEmail(undefined)).toBe(false);
    expect(isIubEmail("")).toBe(false);
    expect(isIubEmail("student@iub.edu.bd.evil.com")).toBe(false);
    expect(isIubEmail("student@fakeiub.edu.bd")).toBe(false);
    expect(isIubEmail("student@mail.iub.edu.bd")).toBe(false);
    expect(isIubEmail("student@iub.edu.bd.com")).toBe(false);
    expect(isIubEmail("student@iub-edu.bd")).toBe(false);
    expect(isIubEmail("@iub.edu.bd")).toBe(false);
    expect(isIubEmail("a@@iub.edu.bd")).toBe(false);
    expect(isIubEmail("student @iub.edu.bd")).toBe(false);
  });

  it("requires both an IUB email and a confirmed email timestamp", () => {
    expect(
      hasVerifiedIubIdentity({
        email: "student@iub.edu.bd",
        email_confirmed_at: "2026-12-31T00:00:00.000Z",
      }),
    ).toBe(true);
    expect(
      hasVerifiedIubIdentity({
        email: "student@iub.edu.bd",
        confirmed_at: "2026-12-31T00:00:00.000Z",
      }),
    ).toBe(true);
    expect(
      hasVerifiedIubIdentity({ email: "student@iub.edu.bd" }),
    ).toBe(false);
    expect(
      hasVerifiedIubIdentity({
        email: "other@example.com",
        email_confirmed_at: "2026-12-31T00:00:00.000Z",
      }),
    ).toBe(false);
    expect(hasVerifiedIubIdentity(null)).toBe(false);
  });
});

describe("sanitizeNextPath", () => {
  it("keeps safe relative app paths", () => {
    expect(sanitizeNextPath("/")).toBe("/");
    expect(sanitizeNextPath("/ideas")).toBe("/ideas");
    expect(sanitizeNextPath("/faculty?tab=mine")).toBe("/faculty?tab=mine");
  });

  it("falls back to home for external or malformed redirects", () => {
    expect(sanitizeNextPath(null)).toBe("/");
    expect(sanitizeNextPath("")).toBe("/");
    expect(sanitizeNextPath("https://evil.example/phish")).toBe("/");
    expect(sanitizeNextPath("//evil.example")).toBe("/");
    expect(sanitizeNextPath("/\\evil.example")).toBe("/");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeNextPath("ideas")).toBe("/");
  });
});
