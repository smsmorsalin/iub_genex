import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const appBridgeSource = readFileSync(
  new URL("./app-bridge.js", import.meta.url),
  "utf8",
);

describe("app bridge extension detection", () => {
  it("reports installation on the dashboard without returning IRAS data", () => {
    const listeners = new Map();
    const responses = [];
    const windowMock = {
      location: {
        origin: "https://iub-genex.vercel.app",
        pathname: "/",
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
        storage: {
          onChanged: {
            addListener() {},
          },
        },
      },
    });

    listeners.get("message")({
      source: windowMock,
      origin: windowMock.location.origin,
      data: {
        source: "iub-genex-app",
        type: "iras-bridge-detect",
        requestId: "detect-1",
      },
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
});
