import { describe, expect, it } from "vitest";
import { addDays, dayName, weekdaysBetween } from "./date";

describe("date helpers", () => {
  it("adds days across a month boundary", () => {
    expect(addDays("2026-01-30", 3)).toBe("2026-02-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("counts weekdays inclusively and skips weekends", () => {
    // 2026-09-07 is a Monday.
    expect(dayName("2026-09-07")).toBe("Monday");
    expect(weekdaysBetween("2026-09-07", "2026-09-07")).toBe(1);
    expect(weekdaysBetween("2026-09-07", "2026-09-11")).toBe(5);
    expect(weekdaysBetween("2026-09-07", "2026-09-13")).toBe(5); // weekend adds nothing
    expect(weekdaysBetween("2026-09-07", "2026-09-14")).toBe(6);
  });

  it("returns zero when the range runs backwards", () => {
    expect(weekdaysBetween("2026-09-14", "2026-09-07")).toBe(0);
  });
});
