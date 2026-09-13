export type TimerStatus = "idle" | "running" | "paused";

export type TimerState = {
  status: TimerStatus;
  /** Wall-clock ms at which the round ends. Only meaningful while running. */
  endsAt: number | null;
  /** Frozen remainder while idle or paused. */
  remainingMs: number;
};

/*
 * The timer is an absolute end time rather than a decrementing counter. A board
 * left on a background tab gets its interval throttled to once a minute; anything
 * that counts down by subtraction drifts badly under that. Reading the clock
 * cannot drift.
 */

export function idleTimer(durationMs: number): TimerState {
  return { status: "idle", endsAt: null, remainingMs: durationMs };
}

export function remaining(timer: TimerState, now: number): number {
  if (timer.status === "running" && timer.endsAt !== null) {
    return Math.max(0, timer.endsAt - now);
  }
  return Math.max(0, timer.remainingMs);
}

export function start(timer: TimerState, now: number): TimerState {
  const ms = remaining(timer, now);
  if (ms <= 0) return timer;
  return { status: "running", endsAt: now + ms, remainingMs: ms };
}

export function pause(timer: TimerState, now: number): TimerState {
  if (timer.status !== "running") return timer;
  return { status: "paused", endsAt: null, remainingMs: remaining(timer, now) };
}

export function toggle(timer: TimerState, now: number): TimerState {
  return timer.status === "running" ? pause(timer, now) : start(timer, now);
}

export function addMs(
  timer: TimerState,
  extraMs: number,
  now: number,
): TimerState {
  const ms = remaining(timer, now) + extraMs;
  if (timer.status === "running") {
    return { status: "running", endsAt: now + ms, remainingMs: ms };
  }
  return { ...timer, remainingMs: Math.max(0, ms) };
}

export function reset(durationMs: number): TimerState {
  return idleTimer(durationMs);
}

export function isFinished(timer: TimerState, now: number): boolean {
  return timer.status === "running" && remaining(timer, now) <= 0;
}

export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Two rising notes from an oscillator, so there is no audio file to ship. */
export function chime(): void {
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const now = ctx.currentTime;
    [
      [880, 0],
      [1320, 0.18],
    ].forEach(([freq, offset]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.3, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.55);
    });
    window.setTimeout(() => void ctx.close(), 1500);
  } catch {
    /* A board with audio blocked still shows the countdown. */
  }
}

type WakeLockSentinelLike = { release: () => Promise<void> };

/** Keeps the board awake through a round. No-op where unsupported. */
export async function requestWakeLock(): Promise<() => void> {
  const nav = navigator as Navigator & {
    wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
  };
  if (!nav.wakeLock) return () => {};
  try {
    const sentinel = await nav.wakeLock.request("screen");
    return () => void sentinel.release().catch(() => {});
  } catch {
    return () => {};
  }
}
