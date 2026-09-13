import { describe, expect, it } from "vitest";
import {
  blockProgress,
  blocksForStudent,
  blocksOnDay,
  defaultInRoom,
  durationOf,
  formatTime,
  liveBlocks,
  minutesLeft,
  nextBlockFor,
  parseTime,
  splitByRoom,
  toHHMM,
  unscheduledStudents,
  validateSchedule,
  weekdayOf,
} from "./schedule";
import type { Block, Schedule, SettingKind, Station, Weekday } from "../types";

const ALL: Weekday[] = [1, 2, 3, 4, 5];

function block(p: Partial<Block> & Pick<Block, "id" | "start" | "end">): Block {
  return {
    studentIds: ["s1"],
    stationId: "reading",
    leaderIds: [],
    providerId: null,
    label: "",
    weekdays: ALL,
    ...p,
  } as Block;
}

function station(id: string, kind: SettingKind, inRoom = defaultInRoom(kind)): Station {
  return {
    id,
    name: id,
    emoji: "📚",
    activity: "",
    colorKey: "sky",
    kind,
    inRoom,
    defaultLeaderId: null,
    photoId: null,
    photoUpdatedAt: null,
  };
}

describe("parseTime / formatTime / toHHMM", () => {
  it("reads a 24-hour time into minutes", () => {
    expect(parseTime("00:00")).toBe(0);
    expect(parseTime("09:15")).toBe(555);
    expect(parseTime("9:15")).toBe(555);
    expect(parseTime("23:59")).toBe(1439);
  });

  it("rejects nonsense rather than guessing", () => {
    for (const bad of ["", "9", "9:5", "abc", "25:00", "10:75", "10-30"]) {
      expect(parseTime(bad)).toBeNaN();
    }
  });

  it("prints the way a school day is spoken", () => {
    expect(formatTime(0)).toBe("12:00am");
    expect(formatTime(555)).toBe("9:15am");
    expect(formatTime(720)).toBe("12:00pm");
    expect(formatTime(825)).toBe("1:45pm");
  });

  it("round-trips through the storage format", () => {
    expect(toHHMM(555)).toBe("09:15");
    expect(parseTime(toHHMM(742))).toBe(742);
  });
});

describe("defaultInRoom", () => {
  it("puts only time with you in your room", () => {
    expect(defaultInRoom("sped")).toBe(true);
    for (const kind of ["gen-ed", "ot", "speech", "lunch", "specials"] as SettingKind[]) {
      expect(defaultInRoom(kind)).toBe(false);
    }
  });
});

describe("weekdayOf", () => {
  it("gives Monday to Friday and nothing at the weekend", () => {
    expect(weekdayOf(new Date(2026, 8, 14))).toBe(1); // a Monday
    expect(weekdayOf(new Date(2026, 8, 18))).toBe(5);
    expect(weekdayOf(new Date(2026, 8, 19))).toBeNull();
    expect(weekdayOf(new Date(2026, 8, 20))).toBeNull();
  });
});

describe("liveBlocks", () => {
  const schedule: Schedule = {
    providers: [],
    blocks: [
      block({ id: "b1", start: "09:00", end: "09:30" }),
      block({ id: "b2", start: "09:30", end: "10:00" }),
      block({ id: "b3", start: "09:00", end: "09:40", weekdays: [2] }),
    ],
  };

  it("finds what is running right now", () => {
    expect(liveBlocks(schedule, 1, parseTime("09:10")).map((b) => b.id)).toEqual(["b1"]);
  });

  it("treats the start as inclusive and the end as exclusive", () => {
    expect(liveBlocks(schedule, 1, parseTime("09:00")).map((b) => b.id)).toEqual(["b1"]);
    expect(liveBlocks(schedule, 1, parseTime("09:30")).map((b) => b.id)).toEqual(["b2"]);
    expect(liveBlocks(schedule, 1, parseTime("10:00"))).toEqual([]);
  });

  it("returns several at once, which is the whole point", () => {
    expect(liveBlocks(schedule, 2, parseTime("09:10")).map((b) => b.id)).toEqual([
      "b1",
      "b3",
    ]);
  });

  it("respects which days a block runs", () => {
    expect(liveBlocks(schedule, 1, parseTime("09:35")).map((b) => b.id)).toEqual(["b2"]);
  });
});

describe("blocksOnDay, blocksForStudent and nextBlockFor", () => {
  const schedule: Schedule = {
    providers: [],
    blocks: [
      block({ id: "late", start: "13:00", end: "13:30", studentIds: ["a"] }),
      block({ id: "early", start: "09:00", end: "09:30", studentIds: ["a", "b"] }),
      block({ id: "mid", start: "11:00", end: "11:30", studentIds: ["b"] }),
    ],
  };

  it("lists a day in time order regardless of entry order", () => {
    expect(blocksOnDay(schedule, 1).map((b) => b.id)).toEqual(["early", "mid", "late"]);
  });

  it("filters to one child", () => {
    expect(blocksForStudent(schedule, "a", 1).map((b) => b.id)).toEqual(["early", "late"]);
  });

  it("gives the soonest block still to come for a set of children", () => {
    expect(nextBlockFor(schedule, ["a"], 1, parseTime("09:45"))?.id).toBe("late");
    expect(nextBlockFor(schedule, ["b"], 1, parseTime("09:45"))?.id).toBe("mid");
    expect(nextBlockFor(schedule, ["a"], 1, parseTime("14:00"))).toBeNull();
  });
});

describe("minutesLeft, durationOf and blockProgress", () => {
  const b = block({ id: "b", start: "09:00", end: "09:30" });

  it("counts down and stops at zero", () => {
    expect(minutesLeft(b, parseTime("09:00"))).toBe(30);
    expect(minutesLeft(b, parseTime("09:25"))).toBe(5);
    expect(minutesLeft(b, parseTime("10:00"))).toBe(0);
  });

  it("measures a block", () => {
    expect(durationOf(b)).toBe(30);
    expect(durationOf(block({ id: "x", start: "10:00", end: "09:00" }))).toBe(0);
    expect(durationOf(block({ id: "y", start: "nope", end: "09:00" }))).toBe(0);
  });

  it("runs the progress bar from nothing to full and clamps", () => {
    expect(blockProgress(b, parseTime("09:00"))).toBe(0);
    expect(blockProgress(b, parseTime("09:15"))).toBe(0.5);
    expect(blockProgress(b, parseTime("09:30"))).toBe(1);
    expect(blockProgress(b, parseTime("08:00"))).toBe(0);
  });

  it("does not divide by zero on a malformed block", () => {
    expect(blockProgress(block({ id: "x", start: "09:00", end: "09:00" }), 540)).toBe(0);
  });
});

describe("splitByRoom", () => {
  const stations = [
    station("intr", "sped"),
    station("lunch", "lunch"),
    station("speech", "speech"),
  ];
  const withMe = block({ id: "a", start: "09:00", end: "09:30", stationId: "intr" });
  const atLunch = block({ id: "b", start: "09:00", end: "09:30", stationId: "lunch" });
  const atSpeech = block({ id: "c", start: "09:00", end: "09:30", stationId: "speech" });

  it("keeps INT-R with you and sends the rest out", () => {
    const { inRoom, away } = splitByRoom([withMe, atLunch, atSpeech], stations);
    expect(inRoom.map((b) => b.id)).toEqual(["a"]);
    expect(away.map((b) => b.id)).toEqual(["b", "c"]);
  });

  it("honours an override on the place", () => {
    const overridden = [station("intr", "sped"), station("lunch", "lunch", true)];
    const { inRoom } = splitByRoom([withMe, atLunch], overridden);
    expect(inRoom.map((b) => b.id)).toEqual(["a", "b"]);
  });

  it("keeps a block with no place set with you rather than losing it", () => {
    const orphan = block({ id: "d", start: "09:00", end: "09:30", stationId: null });
    const { inRoom, away } = splitByRoom([orphan], stations);
    expect(inRoom.map((b) => b.id)).toEqual(["d"]);
    expect(away).toEqual([]);
  });
});

describe("unscheduledStudents", () => {
  it("names the children who are not in any live block", () => {
    const live = [
      block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1", "s2"] }),
    ];
    expect(unscheduledStudents(["s1", "s2", "s3"], live)).toEqual(["s3"]);
  });

  it("is empty when everyone is placed", () => {
    const live = [block({ id: "a", start: "09:00", end: "09:30", studentIds: ["s1"] })];
    expect(unscheduledStudents(["s1"], live)).toEqual([]);
  });
});

describe("validateSchedule", () => {
  it("passes a well-formed block", () => {
    const schedule: Schedule = {
      providers: [],
      blocks: [block({ id: "a", start: "09:00", end: "09:30" })],
    };
    expect(validateSchedule(schedule)).toEqual([]);
  });

  it("catches a backwards or malformed time", () => {
    const schedule: Schedule = {
      providers: [],
      blocks: [
        block({ id: "a", start: "10:00", end: "09:00" }),
        block({ id: "b", start: "nope", end: "09:00" }),
      ],
    };
    expect(validateSchedule(schedule).filter((i) => i.kind === "bad-time")).toHaveLength(2);
  });

  it("catches a block with no place and one with nobody in it", () => {
    const schedule: Schedule = {
      providers: [],
      blocks: [
        block({ id: "a", start: "09:00", end: "09:30", stationId: null, studentIds: [] }),
      ],
    };
    const kinds = validateSchedule(schedule).map((i) => i.kind);
    expect(kinds).toContain("no-station");
    expect(kinds).toContain("no-students");
  });

  it("leaves roster-level checks to the warnings engine", () => {
    // Two overlapping blocks for the same child is a warning, not a schedule issue.
    const schedule: Schedule = {
      providers: [],
      blocks: [
        block({ id: "a", start: "09:00", end: "09:40" }),
        block({ id: "b", start: "09:30", end: "10:00" }),
      ],
    };
    expect(validateSchedule(schedule)).toEqual([]);
  });
});
