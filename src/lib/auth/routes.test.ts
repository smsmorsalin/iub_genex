import { describe, expect, it } from "vitest";
import { showAccountControlsOnPath } from "./routes";

describe("account control visibility", () => {
  it("shows account controls on all app routes", () => {
    expect(showAccountControlsOnPath("/faculty")).toBe(true);
    expect(showAccountControlsOnPath("/advisor")).toBe(true);
    expect(showAccountControlsOnPath("/ideas")).toBe(true);
    expect(showAccountControlsOnPath("/feedback")).toBe(true);
    expect(showAccountControlsOnPath("/settings")).toBe(true);
    expect(showAccountControlsOnPath("/faculty/")).toBe(true);
    expect(showAccountControlsOnPath("/ideas/some-thread")).toBe(true);
    expect(showAccountControlsOnPath("/settings/")).toBe(true);
    expect(showAccountControlsOnPath("/")).toBe(true);
    expect(showAccountControlsOnPath("")).toBe(true);
    expect(showAccountControlsOnPath(null)).toBe(false);
    expect(showAccountControlsOnPath("/grades")).toBe(true);
    expect(showAccountControlsOnPath("/routine")).toBe(true);
    expect(showAccountControlsOnPath("/import")).toBe(true);
    expect(showAccountControlsOnPath("/privacy")).toBe(true);
    expect(showAccountControlsOnPath("/admin")).toBe(true);
    expect(showAccountControlsOnPath("/moderator")).toBe(true);
    expect(showAccountControlsOnPath("/faculty-extra")).toBe(true);
    expect(showAccountControlsOnPath("/idea")).toBe(true);
    expect(showAccountControlsOnPath("/settings-extra")).toBe(true);
  });
});
