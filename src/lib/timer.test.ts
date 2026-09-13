import { describe, expect, it } from "vitest";
import {
  addMs,
  formatClock,
  idleTimer,
  isFinished,
  pause,
  remaining,
  start,
  toggle,
} from "./timer";

describe("timer", () => {
  const minute = 60_000;

  it("counts down from an absolute end time, so a throttled tab cannot drift", () => {
    const t0 = 1_000_000;
    const running = start(idleTimer(15 * minute), t0);
    // Nothing ticked the timer in between; it still knows where it is.
    expect(remaining(running, t0 + 10 * minute)).toBe(5 * minute);
  });

  it("freezes on pause and picks up where it left off", () => {
    const t0 = 0;
    const running = start(idleTimer(10 * minute), t0);
    const paused = pause(running, t0 + 4 * minute);
    expect(paused.status).toBe("paused");
    expect(remaining(paused, t0 + 30 * minute)).toBe(6 * minute);

    const resumed = start(paused, t0 + 30 * minute);
    expect(remaining(resumed, t0 + 31 * minute)).toBe(5 * minute);
  });

  it("toggles between running and paused", () => {
    const t = start(idleTimer(minute), 0);
    expect(toggle(t, 0).status).toBe("paused");
    expect(toggle(toggle(t, 0), 0).status).toBe("running");
  });

  it("adds time while running and while paused", () => {
    const running = start(idleTimer(minute), 0);
    expect(remaining(addMs(running, minute, 0), 0)).toBe(2 * minute);

    const idle = idleTimer(minute);
    expect(remaining(addMs(idle, minute, 0), 0)).toBe(2 * minute);
  });

  it("never goes below zero", () => {
    const running = start(idleTimer(minute), 0);
    expect(remaining(running, 10 * minute)).toBe(0);
    expect(isFinished(running, 10 * minute)).toBe(true);
    expect(isFinished(idleTimer(0), 0)).toBe(false);
  });

  it("formats the clock the way a room reads it", () => {
    expect(formatClock(15 * minute)).toBe("15:00");
    expect(formatClock(61_000)).toBe("1:01");
    expect(formatClock(999)).toBe("0:01");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(-5)).toBe("0:00");
  });
});
