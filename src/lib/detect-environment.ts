export type EnvironmentOS =
  | "windows"
  | "macos"
  | "linux"
  | "android"
  | "ios"
  | "other";

export type EnvironmentBrowser =
  | "chrome"
  | "edge"
  | "brave"
  | "opera"
  | "firefox"
  | "safari"
  | "kiwi"
  | "mises"
  | "other";

export type DeviceFamily = "desktop" | "android" | "ios";

export type DetectedEnvironment = {
  os: EnvironmentOS;
  browser: EnvironmentBrowser;
  isSupported: boolean;
  isRecommended: boolean;
};

type NavigatorEnvironment = {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  userAgentData?: {
    platform?: string;
    brands?: Array<{ brand: string; version: string }>;
  };
  brave?: unknown;
};

export function detectDeviceFamily(os: EnvironmentOS): DeviceFamily {
  if (os === "android") return "android";
  if (os === "ios") return "ios";
  return "desktop";
}

export function detectEnvironment(
  browserNavigator: NavigatorEnvironment | undefined =
    typeof navigator === "undefined" ? undefined : navigator,
): DetectedEnvironment {
  const userAgent = browserNavigator?.userAgent ?? "";
  const platform = browserNavigator?.userAgentData?.platform ??
    browserNavigator?.platform ??
    "";
  const brands = browserNavigator?.userAgentData?.brands
    ?.map(({ brand }) => brand.toLowerCase())
    .join(" ") ?? "";
  const platformLower = platform.toLowerCase();
  const ua = userAgent.toLowerCase();

  let os: EnvironmentOS = "other";
  if (/android/.test(ua) || platformLower === "android") {
    os = "android";
  } else if (
    /iphone|ipad|ipod/.test(ua) ||
    (platformLower === "macintel" && (browserNavigator?.maxTouchPoints ?? 0) > 1)
  ) {
    os = "ios";
  } else if (platformLower.includes("win") || /windows/.test(ua)) {
    os = "windows";
  } else if (
    platformLower.includes("mac") ||
    /macintosh|mac os/.test(ua)
  ) {
    os = "macos";
  } else if (platformLower.includes("linux") || /linux/.test(ua)) {
    os = "linux";
  }

  let browser: EnvironmentBrowser = "other";
  if (browserNavigator?.brave || /\bbrave\b/.test(ua)) {
    browser = "brave";
  } else if (/mises/.test(ua)) {
    browser = "mises";
  } else if (/kiwi/.test(ua)) {
    browser = "kiwi";
  } else if (/edg(?:e|a|ios)?\//.test(ua) || brands.includes("microsoft edge")) {
    browser = "edge";
  } else if (/opr\/|opera/.test(ua)) {
    browser = "opera";
  } else if (/firefox|fxios/.test(ua)) {
    browser = "firefox";
  } else if (
    /safari/.test(ua) &&
    !/chrome|chromium|crios|android/.test(ua)
  ) {
    browser = "safari";
  } else if (
    /chrome|chromium|crios/.test(ua) ||
    brands.includes("google chrome") ||
    brands.includes("chromium")
  ) {
    browser = "chrome";
  }

  const isSupported =
    (os === "windows" || os === "macos" || os === "linux") &&
    ["chrome", "edge", "brave", "opera"].includes(browser)
      ? true
      : os === "android" && (browser === "kiwi" || browser === "mises");
  const isRecommended =
    (os === "windows" || os === "macos" || os === "linux")
      ? ["chrome", "edge", "brave"].includes(browser)
      : os === "android"
        ? browser === "kiwi" || browser === "mises"
        : os === "ios" && browser === "safari";

  return { os, browser, isSupported, isRecommended };
}
