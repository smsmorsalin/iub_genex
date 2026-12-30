import { createDecipheriv } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  IRAS_API_BASE,
  buildIrasEndpoints,
  encryptIrasPassword,
  extractAccessToken,
  extractStudentId,
  irasLoginFailureMessage,
  normalizeUsername,
} from "./sync.mjs";

describe("local direct-sync helpers", () => {
  it("encrypts a password in the AES-128-CBC base64 shape IRAS expects", async () => {
    const encrypted = await encryptIrasPassword("demo-password");
    expect(encrypted).toMatch(/^[A-Za-z0-9+/]+=*$/);

    const decipher = createDecipheriv(
      "aes-128-cbc",
      Buffer.from("rW7aT6RZoP3hjtz0"),
      Buffer.from("V3k6oMP7C8Jt3E4z"),
    );
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encrypted, "base64")),
      decipher.final(),
    ]).toString("utf8");
    expect(decrypted).toBe("demo-password");
  });

  it("extracts only a valid access token and drops other fields", () => {
    expect(
      extractAccessToken({
        data: [{ access_token: "demo-token", refresh_token: "do-not-keep" }],
        message: "Success",
      }),
    ).toBe("demo-token");
    expect(extractAccessToken({ data: [{ access_token: "" }] })).toBeNull();
    expect(extractAccessToken({ message: "EPF" })).toBeNull();
    expect(extractAccessToken({ data: [{ access_token: "x".repeat(5000) }] })).toBeNull();
  });

  it("extracts only a safe student ID from a profile response", () => {
    expect(extractStudentId({ data: [{ userId: 2211234, fullName: "Demo" }] })).toBe("2211234");
    expect(extractStudentId({ data: { userId: "2211234" } })).toBe("2211234");
    expect(extractStudentId({ data: [{ userId: "../other/student" }] })).toBeNull();
    expect(extractStudentId({ data: [{ fullName: "No ID" }] })).toBeNull();
  });

  it("builds fixed IRAS endpoints with an encoded student ID", () => {
    const endpoints = buildIrasEndpoints("2211234");
    expect(endpoints).toEqual({
      offeredCourses: `${IRAS_API_BASE}/api/v1/registration/2211234/all-offer-courses`,
      registeredCourses: `${IRAS_API_BASE}/api/v1/registration/student-registered-courses/2211234/all`,
      catalogue: `${IRAS_API_BASE}/api/v1/registration/student-catelogue-requirment/2211234`,
      courseGroupCredits: `${IRAS_API_BASE}/api/v1/administration/student-course-group-credit/2211234`,
      prerequisites: `${IRAS_API_BASE}/api/v1/registration/2211234/pre-requisite-courses`,
      catalogFoundation: `${IRAS_API_BASE}/api/v1/common/catalouge-details/2211234/Foundation`,
      catalogMajor: `${IRAS_API_BASE}/api/v1/common/catalouge-details/2211234/Major`,
    });
    expect(() => buildIrasEndpoints("../2211234")).toThrow();
  });

  it("normalizes usernames without keeping surrounding whitespace", () => {
    expect(normalizeUsername(" 2211234 ")).toBe("2211234");
    expect(normalizeUsername(null)).toBe("");
  });

  it("reports IRAS sign-in failures without exposing secrets", () => {
    expect(irasLoginFailureMessage(200, { message: "EPF" })).toContain(
      "Student ID and password combination is incorrect",
    );
    expect(irasLoginFailureMessage(400, { message: "Invalid Request" })).toContain(
      "reload it in chrome://extensions",
    );
    expect(irasLoginFailureMessage(500, { message: "Server error" })).toBe(
      "IRAS sign-in failed (HTTP 500: Server error).",
    );
    expect(irasLoginFailureMessage(200, { data: [] })).toContain(
      "did not return a session token",
    );
  });
});
