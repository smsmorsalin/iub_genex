import { describe, expect, it } from "vitest";
import { getIrasSetupCompletedStepCount } from "./iras-setup";

describe("getIrasSetupCompletedStepCount", () => {
  it("marks the first five steps complete when the extension is detected", () => {
    expect(getIrasSetupCompletedStepCount(true, false)).toBe(5);
  });

  it("marks every step complete when a snapshot is saved", () => {
    expect(getIrasSetupCompletedStepCount(false, true)).toBe(6);
  });

  it("leaves all steps pending before setup", () => {
    expect(getIrasSetupCompletedStepCount(false, false)).toBe(0);
  });
});
