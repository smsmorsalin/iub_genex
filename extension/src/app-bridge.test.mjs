import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const appBridgeSource = readFileSync(
  new URL("./app-bridge.js", import.meta.url),
  "utf8",
);

const validBundle = {
  source: "iub-genex-bridge",
  version: 2,
  capturedAt: "2027-01-01T03:13:00.000Z",
  offeredSections: [],
  registeredCourses: [],
  catalogue: [],
  courseGroupCredits: [],
  prerequisites: [],
  catalogCourses: [
    {
      courseId: "BBA 101",
      courseName: "Principles of Management",
      credits: 3,
      groupName: "Core Courses",
    },
  ],
};

function createBridgeRuntime({
  pathname = "/",
  state = {
    offeredSections: [],
    registeredCourses: [],
    catalogue: [],
    courseGroupCredits: [],
    prerequisites: [],
    catalogFoundation: [],
    catalogMajor: [],
  },
  bundle = validBundle,
  extensionAlive = true,
} = {}) {
  const listeners = new Map();
  const responses = [];
  const windowMock = {
    location: {
      origin: "https://iub-genex.smsmorsalin.workers.dev",
      pathname,
    },
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    postMessage(message, targetOrigin) {
      responses.push({ message, targetOrigin });
    },
  };

  runInNewContext(appBridgeSource, {
    window: windowMock,
    chrome: {
      runtime: {
        id: extensionAlive ? "iub-genex-bridge-test" : undefined,
        sendMessage(message) {
          if (message?.type === "buildBundle") {
            return Promise.resolve({ ok: true, bundle });
          }
          if (message?.type === "getState") {
            return Promise.resolve({ ok: true, state });
          }
          return Promise.resolve({ ok: false });
        },
      },
      storage: {
        onChanged: {
          addListener() {},
        },
      },
    },
  });

  return { windowMock, listeners, responses };
}

function dispatchPageMessage(windowMock, listeners, data) {
  listeners.get("message")({
    source: windowMock,
    origin: windowMock.location.origin,
    data,
  });
}

describe("app bridge extension detection", () => {
  it("reports installation on the dashboard without returning IRAS data", () => {
    const { windowMock, listeners, responses } = createBridgeRuntime();

    dispatchPageMessage(windowMock, listeners, {
      source: "iub-genex-app",
      type: "iras-bridge-detect",
      requestId: "detect-1",
    });

    expect(responses).toEqual([
      {
        message: {
          source: "iub-genex-bridge",
          type: "iras-bridge-detected",
          requestId: "detect-1",
          installed: true,
        },
        targetOrigin: windowMock.location.origin,
      },
    ]);
  });

  it("does not answer when the extension context was removed or invalidated", () => {
    const { windowMock, listeners, responses } = createBridgeRuntime({
      extensionAlive: false,
    });

    dispatchPageMessage(windowMock, listeners, {
      source: "iub-genex-app",
      type: "iras-bridge-detect",
      requestId: "detect-1",
    });

    expect(responses).toEqual([]);
  });
});

describe("app bridge manual data request", () => {
  it("returns the sanitized bundle on the dashboard, not only on /import", async () => {
    const { windowMock, listeners, responses } = createBridgeRuntime({
      state: {
        offeredSections: [],
        registeredCourses: [],
        catalogue: [],
        courseGroupCredits: [],
        prerequisites: [],
        catalogFoundation: validBundle.catalogCourses,
        catalogMajor: [],
      },
    });

    dispatchPageMessage(windowMock, listeners, {
      source: "iub-genex-app",
      type: "iras-bridge-request",
      requestId: "sync-1",
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(responses).toEqual([
      {
        message: {
          source: "iub-genex-bridge",
          type: "iras-bridge-response",
          requestId: "sync-1",
          ok: true,
          bundle: validBundle,
        },
        targetOrigin: windowMock.location.origin,
      },
    ]);
  });

  it("reports empty data when the extension has nothing synced yet", async () => {
    const { windowMock, listeners, responses } = createBridgeRuntime();

    dispatchPageMessage(windowMock, listeners, {
      source: "iub-genex-app",
      type: "iras-bridge-request",
      requestId: "sync-empty",
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(responses).toHaveLength(1);
    expect(responses[0].message).toMatchObject({
      source: "iub-genex-bridge",
      type: "iras-bridge-response",
      requestId: "sync-empty",
      ok: false,
      empty: true,
    });
  });
});
