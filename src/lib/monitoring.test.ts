import { describe, expect, it } from "vitest";
import { scrubMonitoringEvent, scrubSensitiveText } from "./monitoring";

describe("scrubSensitiveText", () => {
  it("redacts emails, tokens, JWTs, Supabase keys, and secret query values", () => {
    const input =
      "Failed for student@iub.edu.bd with Bearer abc.def.ghi " +
      "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature " +
      "sb_secret_123456 access_token=topsecret";
    const output = scrubSensitiveText(input);
    expect(output).not.toContain("student@iub.edu.bd");
    expect(output).not.toContain("abc.def.ghi");
    expect(output).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(output).not.toContain("sb_secret_123456");
    expect(output).not.toContain("topsecret");
    expect(output).toContain("[redacted-email]");
    expect(output).toContain("[redacted-key]");
  });

  it("leaves harmless text untouched", () => {
    expect(scrubSensitiveText("Something went wrong. Please try again.")).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

describe("scrubMonitoringEvent", () => {
  it("removes request data, user PII, and sensitive form fields", () => {
    const event = {
      message: "Review failed for user@iub.edu.bd",
      request: {
        url: "https://app.example/auth/callback?code=abc&access_token=secret",
        data: { reviewText: "private review body" },
        cookies: { session: "cookie-value" },
        headers: { authorization: "Bearer token" },
        query_string: "code=abc",
      },
      user: {
        id: "user-uuid",
        email: "student@iub.edu.bd",
        username: "student",
        ip_address: "203.0.113.5",
      },
      extra: {
        email: "student@iub.edu.bd",
        reviewBody: "This is a private review body.",
        ideaDraft: "Unpublished idea draft",
        token: "abc",
        safe: "ok",
      },
      breadcrumbs: [
        {
          message: "Submitted to admin@iub.edu.bd",
          data: { form: { title: "draft idea" }, password: "secret" },
        },
      ],
      exception: {
        values: [{ value: "Database error for student@iub.edu.bd" }],
      },
    };
    const scrubbed = scrubMonitoringEvent(event as never) as typeof event;
    const serialized = JSON.stringify(scrubbed);

    expect(scrubbed.request?.data).toBeUndefined();
    expect(scrubbed.request?.cookies).toBeUndefined();
    expect(scrubbed.request?.headers).toBeUndefined();
    expect(scrubbed.request?.query_string).toBeUndefined();
    expect(serialized).not.toContain("student@iub.edu.bd");
    expect(serialized).not.toContain("admin@iub.edu.bd");
    expect(serialized).not.toContain("203.0.113.5");
    expect(serialized).not.toContain("private review body");
    expect(serialized).not.toContain("Unpublished idea draft");
    expect(serialized).not.toContain("secret");
    expect(scrubbed.extra?.safe).toBe("ok");
  });
});
