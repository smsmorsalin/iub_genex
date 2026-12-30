import { describe, expect, it } from "vitest";
import { detectDeviceFamily, detectEnvironment } from "./detect-environment";

describe("detectEnvironment", () => {
  it("recognizes desktop Chromium browsers as extension-compatible", () => {
    const environment = detectEnvironment({
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0",
      platform: "Win32",
      userAgentData: {
        platform: "Windows",
        brands: [{ brand: "Microsoft Edge", version: "131" }],
      },
    });

    expect(environment).toMatchObject({
      os: "windows",
      browser: "edge",
      isSupported: true,
      isRecommended: true,
    });
  });

  it("recognizes iPadOS desktop-mode Safari as iOS, not a desktop extension browser", () => {
    const environment = detectEnvironment({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Version/17.0 Safari/605.1.15",
      platform: "MacIntel",
      maxTouchPoints: 5,
    });

    expect(environment).toMatchObject({
      os: "ios",
      browser: "safari",
      isSupported: false,
      isRecommended: true,
    });
  });

  it("recommends Kiwi on Android but does not claim regular Chrome supports extensions", () => {
    const kiwi = detectEnvironment({
      userAgent: "Mozilla/5.0 (Linux; Android 14) Kiwi/132.0.0.0",
      platform: "Linux armv8l",
    });
    const chrome = detectEnvironment({
      userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/132.0.0.0",
      platform: "Linux armv8l",
    });

    expect(kiwi).toMatchObject({
      os: "android",
      browser: "kiwi",
      isSupported: true,
      isRecommended: true,
    });
    expect(chrome).toMatchObject({
      os: "android",
      browser: "chrome",
      isSupported: false,
      isRecommended: false,
    });
  });
});

describe("detectDeviceFamily", () => {
  it("groups desktop operating systems together and preserves mobile families", () => {
    expect(detectDeviceFamily("linux")).toBe("desktop");
    expect(detectDeviceFamily("other")).toBe("desktop");
    expect(detectDeviceFamily("android")).toBe("android");
    expect(detectDeviceFamily("ios")).toBe("ios");
  });
});
