import { describe, expect, it } from "vitest";
import { getIrasSetupCompletedStepCount } from "./iras-setup";

describe("getIrasSetupCompletedStepCount", () => {
  it("marks the first five steps complete when the extension is detected", () => {
    expect(getIrasSetupCompletedStepCount(true, false)).toBe(5);
  });

  it("marks every step complete only when the extension is detected and a snapshot is saved", () => {
    expect(getIrasSetupCompletedStepCount(true, true)).toBe(6);
  });

  it("resets the checklist when the extension is removed even if an old snapshot is saved", () => {
    expect(getIrasSetupCompletedStepCount(false, true)).toBe(0);
  });

  it("leaves all steps pending before setup", () => {
    expect(getIrasSetupCompletedStepCount(false, false)).toBe(0);
  });
});
