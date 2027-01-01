import { describe, expect, it } from "vitest";
import { showAccountControlsOnPath } from "./routes";

describe("account control route visibility", () => {
  it("shows the Gmail account control on community pages and settings", () => {
    expect(showAccountControlsOnPath("/faculty")).toBe(true);
    expect(showAccountControlsOnPath("/advisor")).toBe(true);
    expect(showAccountControlsOnPath("/ideas")).toBe(true);
    expect(showAccountControlsOnPath("/feedback")).toBe(true);
    expect(showAccountControlsOnPath("/settings")).toBe(true);
    expect(showAccountControlsOnPath("/faculty/")).toBe(true);
    expect(showAccountControlsOnPath("/ideas/some-thread")).toBe(true);
    expect(showAccountControlsOnPath("/settings/")).toBe(true);
  });

  it("hides the Gmail account control elsewhere", () => {
    expect(showAccountControlsOnPath("/")).toBe(false);
    expect(showAccountControlsOnPath("")).toBe(false);
    expect(showAccountControlsOnPath(null)).toBe(false);
    expect(showAccountControlsOnPath("/grades")).toBe(false);
    expect(showAccountControlsOnPath("/routine")).toBe(false);
    expect(showAccountControlsOnPath("/import")).toBe(false);
    expect(showAccountControlsOnPath("/privacy")).toBe(false);
    expect(showAccountControlsOnPath("/admin")).toBe(false);
    expect(showAccountControlsOnPath("/moderator")).toBe(false);
    expect(showAccountControlsOnPath("/faculty-extra")).toBe(false);
    expect(showAccountControlsOnPath("/idea")).toBe(false);
    expect(showAccountControlsOnPath("/settings-extra")).toBe(false);
  });
});
