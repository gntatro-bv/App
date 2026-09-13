import { describe, expect, it } from "vitest";
import {
  DEFAULT_SECTIONS,
  checkInSteps,
  stepAfter,
  withSectionDefaults,
} from "./meeting";

describe("withSectionDefaults", () => {
  it("fills in sections missing from an older save", () => {
    expect(withSectionDefaults({ weather: false })).toEqual({
      ...DEFAULT_SECTIONS,
      weather: false,
    });
  });

  it("copes with no stored sections at all", () => {
    expect(withSectionDefaults(undefined)).toEqual(DEFAULT_SECTIONS);
  });
});

describe("checkInSteps", () => {
  it("walks all three steps when everything is on", () => {
    expect(checkInSteps(DEFAULT_SECTIONS, true)).toEqual([
      "attendance",
      "feeling",
      "question",
    ]);
  });

  it("drops the feeling step when the feelings panel is off", () => {
    const sections = { ...DEFAULT_SECTIONS, feelings: false };
    expect(checkInSteps(sections, true)).toEqual(["attendance", "question"]);
  });

  it("drops the question step when the question panel is off", () => {
    const sections = { ...DEFAULT_SECTIONS, question: false };
    expect(checkInSteps(sections, true)).toEqual(["attendance", "feeling"]);
  });

  it("drops the question step when there is no question written", () => {
    expect(checkInSteps(DEFAULT_SECTIONS, false)).toEqual([
      "attendance",
      "feeling",
    ]);
  });

  it("is just here-or-not-here when both are off", () => {
    const sections = { ...DEFAULT_SECTIONS, feelings: false, question: false };
    expect(checkInSteps(sections, true)).toEqual(["attendance"]);
  });

  it("never drops attendance — that is the whole point of the board", () => {
    const allOff = {
      calendar: false,
      weather: false,
      feelings: false,
      question: false,
      staff: false,
    };
    expect(checkInSteps(allOff, false)).toEqual(["attendance"]);
  });
});

describe("stepAfter", () => {
  it("walks forward through the steps and then stops", () => {
    const steps = checkInSteps(DEFAULT_SECTIONS, true);
    expect(stepAfter(steps, "attendance")).toBe("feeling");
    expect(stepAfter(steps, "feeling")).toBe("question");
    expect(stepAfter(steps, "question")).toBeNull();
  });

  it("skips straight past a disabled middle step", () => {
    const steps = checkInSteps({ ...DEFAULT_SECTIONS, feelings: false }, true);
    expect(stepAfter(steps, "attendance")).toBe("question");
  });

  it("closes immediately when attendance is the only step", () => {
    const steps = checkInSteps(
      { ...DEFAULT_SECTIONS, feelings: false, question: false },
      false,
    );
    expect(stepAfter(steps, "attendance")).toBeNull();
  });
});
