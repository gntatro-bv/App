import { describe, expect, it } from "vitest";
import { adultDayTotals, computeWarnings, studentMinuteTotals } from "./warnings";
import type { Block, Person, Schedule, SettingKind, Station, Weekday } from "../types";

const ALL: Weekday[] = [1, 2, 3, 4, 5];

function station(id: string, kind: SettingKind): Station {
  return {
    id,
    name: id,
    emoji: "📚",
    activity: "",
    colorKey: "sky",
    kind,
    inRoom: kind === "sped",
    defaultLeaderId: null,
    photoId: null,
    photoUpdatedAt: null,
  };
}

const STATIONS = [
  station("intr", "sped"),
  station("gened", "gen-ed"),
  station("speech", "speech"),
  station("ot", "ot"),
  station("lunch", "lunch"),
];

function block(p: Partial<Block> & Pick<Block, "id" | "start" | "end">): Block {
  return {
    studentIds: [],
    stationId: "intr",
    leaderIds: [],
    providerId: null,
    label: "",
    weekdays: ALL,
    ...p,
  } as Block;
}

function student(id: string, plan?: Partial<Person["plan"]>): Person {
  return {
    id,
    name: id,
    kind: "student",
    photoId: null,
    photoUpdatedAt: null,
    plan: plan
      ? {
          grade: "1",
          supportLevel: "small-group",
          transitionThreshold: 4,
          iep: {
            genEdMinutesWeek: 0,
            spedMinutesWeek: 0,
            otMinutesWeek: 0,
            speechMinutesWeek: 0,
          },
          ...plan,
        }
      : undefined,
  } as Person;
}

function adult(id: string, rules?: Partial<NonNullable<Person["rules"]>>): Person {
  return {
    id,
    name: id,
    kind: "adult",
    photoId: null,
    photoUpdatedAt: null,
    rules: rules
      ? {
          shiftStart: "08:00",
          shiftEnd: "15:30",
          lunchLengthMin: 30,
          lunchWindowStart: "11:00",
          lunchWindowEnd: "13:30",
          maxConsecutiveMin: 180,
          maxDailyMin: 420,
          transitionThreshold: 6,
          ...rules,
        }
      : undefined,
  } as Person;
}

const sched = (blocks: Block[], providers: string[] = []): Schedule => ({
  blocks,
  providers,
});

describe("opting out", () => {
  /*
   * Two classes of check. Structural ones — someone in two places at once — are
   * always on, because they are wrong regardless of paperwork. Everything that
   * needs a target or a limit stays quiet until you enter one.
   */
  it("still reports clashes for a student with no plan and an adult with no rules", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"], leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "b", start: "09:15", end: "09:45", studentIds: ["s1"], leaderIds: ["a1"], weekdays: [1] }),
    ]);
    const kinds = computeWarnings(
      schedule,
      { students: [student("s1")], adults: [adult("a1")] },
      STATIONS,
    ).map((w) => w.kind);
    expect(kinds.sort()).toEqual(["adult-double-booked", "student-double-booked"]);
  });

  it("reports nothing rule-based without a plan or rules", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "15:00", studentIds: ["s1"], leaderIds: ["a1"], weekdays: [1] }),
    ]);
    const kinds = computeWarnings(
      schedule,
      { students: [student("s1")], adults: [adult("a1")] },
      STATIONS,
    ).map((w) => w.kind);
    // No minutes, transitions, lunch, consecutive or daily-max warnings.
    expect(kinds).toEqual([]);
  });

  it("starts reporting the moment a plan is entered", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"], weekdays: [1] }),
    ]);
    const kinds = computeWarnings(
      schedule,
      {
        students: [
          student("s1", {
            iep: {
              genEdMinutesWeek: 100,
              spedMinutesWeek: 0,
              otMinutesWeek: 0,
              speechMinutesWeek: 0,
            },
          }),
        ],
        adults: [],
      },
      STATIONS,
    ).map((w) => w.kind);
    expect(kinds).toContain("student-minutes");
  });
});

describe("student service minutes", () => {
  it("counts a block once per weekday it runs", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"] }), // 30 x 5
      block({ id: "b", start: "10:00", end: "10:30", studentIds: ["s1"], weekdays: [2, 4] }),
    ]);
    const totals = studentMinuteTotals(schedule, "s1", STATIONS);
    expect(totals.sped).toBe(30 * 5 + 30 * 2);
  });

  it("keeps each bucket separate and ignores lunch", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"], weekdays: [1] }),
      block({ id: "b", start: "10:00", end: "10:30", studentIds: ["s1"], stationId: "gened", weekdays: [1] }),
      block({ id: "c", start: "11:00", end: "11:20", studentIds: ["s1"], stationId: "speech", weekdays: [1] }),
      block({ id: "d", start: "12:00", end: "12:30", studentIds: ["s1"], stationId: "lunch", weekdays: [1] }),
    ]);
    expect(studentMinuteTotals(schedule, "s1", STATIONS)).toEqual({
      sped: 30,
      "gen-ed": 30,
      speech: 20,
      ot: 0,
    });
  });

  it("flags a shortfall as an error and a surplus as a caution", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"], weekdays: [1] }),
    ]);
    const warnings = computeWarnings(
      schedule,
      {
        students: [
          student("s1", {
            iep: {
              genEdMinutesWeek: 0,
              spedMinutesWeek: 60,
              otMinutesWeek: 0,
              speechMinutesWeek: 0,
            },
          }),
        ],
        adults: [],
      },
      STATIONS,
    );
    const minutes = warnings.filter((w) => w.kind === "student-minutes");
    expect(minutes).toHaveLength(1);
    expect(minutes[0].severity).toBe("error");
    expect(minutes[0].message).toContain("short by 30");
  });

  it("says nothing when a bucket is on target, or is zero and unused", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"], weekdays: [1] }),
    ]);
    const warnings = computeWarnings(
      schedule,
      {
        students: [
          student("s1", {
            iep: {
              genEdMinutesWeek: 0,
              spedMinutesWeek: 30,
              otMinutesWeek: 0,
              speechMinutesWeek: 0,
            },
          }),
        ],
        adults: [],
      },
      STATIONS,
    );
    expect(warnings.filter((w) => w.kind === "student-minutes")).toEqual([]);
  });
});

describe("double booking", () => {
  it("flags a child in two overlapping blocks, once per shared day", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:40", studentIds: ["s1"], weekdays: [1, 2] }),
      block({ id: "b", start: "09:30", end: "10:00", studentIds: ["s1"], weekdays: [2, 3] }),
    ]);
    const warnings = computeWarnings(schedule, { students: [student("s1")], adults: [] }, STATIONS);
    const clashes = warnings.filter((w) => w.kind === "student-double-booked");
    expect(clashes).toHaveLength(1);
    expect(clashes[0].weekday).toBe(2);
  });

  it("treats back-to-back blocks as fine", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"] }),
      block({ id: "b", start: "09:30", end: "10:00", studentIds: ["s1"] }),
    ]);
    expect(
      computeWarnings(schedule, { students: [student("s1")], adults: [] }, STATIONS),
    ).toEqual([]);
  });

  it("flags an adult leading two blocks at once", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:40", leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "b", start: "09:30", end: "10:00", leaderIds: ["a1"], weekdays: [1] }),
    ]);
    const warnings = computeWarnings(schedule, { students: [], adults: [adult("a1")] }, STATIONS);
    expect(warnings.filter((w) => w.kind === "adult-double-booked")).toHaveLength(1);
  });

  it("flags a provider booked twice, but only across therapy blocks", () => {
    const schedule = sched(
      [
        block({ id: "a", start: "09:00", end: "09:40", stationId: "speech", providerId: "SLP", weekdays: [1] }),
        block({ id: "b", start: "09:30", end: "10:00", stationId: "ot", providerId: "SLP", weekdays: [1] }),
        block({ id: "c", start: "09:30", end: "10:00", stationId: "intr", providerId: "SLP", weekdays: [1] }),
      ],
      ["SLP"],
    );
    const clashes = computeWarnings(schedule, { students: [], adults: [] }, STATIONS).filter(
      (w) => w.kind === "provider-conflict",
    );
    expect(clashes).toHaveLength(1);
  });
});

describe("1:1 support cover", () => {
  it("flags a 1:1 child in a block with no adult", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"] }),
    ]);
    const warnings = computeWarnings(
      schedule,
      { students: [student("s1", { supportLevel: "1:1" })], adults: [] },
      STATIONS,
    );
    expect(warnings.filter((w) => w.kind === "student-support")).toHaveLength(1);
  });

  it("does not expect you to staff speech, OT or lunch", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"], stationId: "speech" }),
      block({ id: "b", start: "10:00", end: "10:30", studentIds: ["s1"], stationId: "lunch" }),
      block({ id: "c", start: "11:00", end: "11:30", studentIds: ["s1"], stationId: "ot" }),
    ]);
    const warnings = computeWarnings(
      schedule,
      { students: [student("s1", { supportLevel: "1:1" })], adults: [] },
      STATIONS,
    );
    expect(warnings.filter((w) => w.kind === "student-support")).toEqual([]);
  });
});

describe("transitions", () => {
  it("counts room changes and flags above the threshold", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"], stationId: "intr", weekdays: [1] }),
      block({ id: "b", start: "09:30", end: "10:00", studentIds: ["s1"], stationId: "gened", weekdays: [1] }),
      block({ id: "c", start: "10:00", end: "10:30", studentIds: ["s1"], stationId: "intr", weekdays: [1] }),
    ]);
    const warnings = computeWarnings(
      schedule,
      { students: [student("s1", { transitionThreshold: 1 })], adults: [] },
      STATIONS,
    );
    const t = warnings.filter((w) => w.kind === "student-transitions");
    expect(t).toHaveLength(1);
    expect(t[0].message).toContain("2 room changes");
  });

  it("does not count staying put as a transition", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"], weekdays: [1] }),
      block({ id: "b", start: "09:30", end: "10:00", studentIds: ["s1"], weekdays: [1] }),
    ]);
    const warnings = computeWarnings(
      schedule,
      { students: [student("s1", { transitionThreshold: 0 })], adults: [] },
      STATIONS,
    );
    expect(warnings.filter((w) => w.kind === "student-transitions")).toEqual([]);
  });
});

describe("adult working rules", () => {
  it("wants a qualifying lunch on a day they are working", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", leaderIds: ["a1"], weekdays: [1] }),
    ]);
    const warnings = computeWarnings(schedule, { students: [], adults: [adult("a1", {})] }, STATIONS);
    expect(warnings.filter((w) => w.kind === "adult-lunch")).toHaveLength(1);
  });

  it("is satisfied by a long enough lunch inside the window", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "l", start: "11:30", end: "12:00", leaderIds: ["a1"], stationId: "lunch", weekdays: [1] }),
    ]);
    const warnings = computeWarnings(schedule, { students: [], adults: [adult("a1", {})] }, STATIONS);
    expect(warnings.filter((w) => w.kind === "adult-lunch")).toEqual([]);
  });

  it("rejects a lunch that is too short or outside the window", () => {
    const short = sched([
      block({ id: "a", start: "09:00", end: "09:30", leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "l", start: "11:30", end: "11:45", leaderIds: ["a1"], stationId: "lunch", weekdays: [1] }),
    ]);
    expect(
      computeWarnings(short, { students: [], adults: [adult("a1", {})] }, STATIONS).filter(
        (w) => w.kind === "adult-lunch",
      ),
    ).toHaveLength(1);

    const late = sched([
      block({ id: "a", start: "09:00", end: "09:30", leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "l", start: "14:00", end: "14:30", leaderIds: ["a1"], stationId: "lunch", weekdays: [1] }),
    ]);
    expect(
      computeWarnings(late, { students: [], adults: [adult("a1", {})] }, STATIONS).filter(
        (w) => w.kind === "adult-lunch",
      ),
    ).toHaveLength(1);
  });

  it("says nothing about a day the adult is not working", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "09:30", leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "l", start: "11:30", end: "12:00", leaderIds: ["a1"], stationId: "lunch", weekdays: [1] }),
    ]);
    const lunchWarnings = computeWarnings(
      schedule,
      { students: [], adults: [adult("a1", {})] },
      STATIONS,
    ).filter((w) => w.kind === "adult-lunch");
    expect(lunchWarnings).toEqual([]);
  });

  it("merges touching blocks into one run when checking consecutive time", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "10:00", leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "b", start: "10:00", end: "11:00", leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "l", start: "11:30", end: "12:00", leaderIds: ["a1"], stationId: "lunch", weekdays: [1] }),
    ]);
    const strict = adult("a1", { maxConsecutiveMin: 90 });
    const warnings = computeWarnings(schedule, { students: [], adults: [strict] }, STATIONS);
    const runs = warnings.filter((w) => w.kind === "adult-consecutive");
    expect(runs).toHaveLength(1);
    expect(runs[0].message).toContain("120 min");
  });

  it("resets the run after a gap", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "10:00", leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "b", start: "10:30", end: "11:30", leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "l", start: "11:30", end: "12:00", leaderIds: ["a1"], stationId: "lunch", weekdays: [1] }),
    ]);
    const strict = adult("a1", { maxConsecutiveMin: 90 });
    expect(
      computeWarnings(schedule, { students: [], adults: [strict] }, STATIONS).filter(
        (w) => w.kind === "adult-consecutive",
      ),
    ).toEqual([]);
  });

  it("counts the day against the daily maximum, lunch excluded", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "12:00", leaderIds: ["a1"], weekdays: [1] }),
      block({ id: "l", start: "12:00", end: "12:30", leaderIds: ["a1"], stationId: "lunch", weekdays: [1] }),
    ]);
    const strict = adult("a1", { maxDailyMin: 120, maxConsecutiveMin: 999 });
    const daily = computeWarnings(schedule, { students: [], adults: [strict] }, STATIONS).filter(
      (w) => w.kind === "adult-daily-max",
    );
    expect(daily).toHaveLength(1);
    expect(daily[0].message).toContain("180 min");
  });
});

describe("adultDayTotals", () => {
  it("splits worked from lunch and counts transitions", () => {
    const schedule = sched([
      block({ id: "a", start: "09:00", end: "10:00", leaderIds: ["a1"], stationId: "intr", weekdays: [1] }),
      block({ id: "b", start: "10:00", end: "10:30", leaderIds: ["a1"], stationId: "gened", weekdays: [1] }),
      block({ id: "l", start: "12:00", end: "12:30", leaderIds: ["a1"], stationId: "lunch", weekdays: [1] }),
    ]);
    expect(adultDayTotals(schedule, "a1", 1, STATIONS)).toEqual({
      workedMin: 90,
      lunchMin: 30,
      transitions: 2,
    });
  });
});
