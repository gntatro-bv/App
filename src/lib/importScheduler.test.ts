import { describe, expect, it } from "vitest";
import { convertSpedScheduler, importFromText, type LegacySave } from "./importScheduler";
import { parseTime } from "./schedule";

/** A save shaped exactly like the SpEd Scheduler's localStorage entry. */
function save(overrides: Partial<NonNullable<LegacySave["state"]>> = {}): LegacySave {
  return {
    state: {
      appSettings: { dayStart: 8 * 60, slotMinutes: 15 },
      roster: {
        students: [
          {
            id: "stu1",
            name: "Wren",
            grade: "1",
            supportLevel: "1:1",
            transitionThreshold: 3,
            iep: {
              genEdMinutesWeek: 600,
              spedMinutesWeek: 300,
              otMinutesWeek: 60,
              speechMinutesWeek: 90,
            },
          },
        ],
        paras: [
          {
            id: "para1",
            name: "Ms. Rivera",
            shiftStart: 8 * 60 + 30,
            shiftEnd: 15 * 60,
            lunch: { lengthMin: 45, windowStart: 11 * 60, windowEnd: 13 * 60 },
            maxConsecutiveMin: 150,
            maxDailyMin: 390,
            transitionThreshold: 5,
          },
        ],
        settings: [
          { id: "set_sped", name: "INT-R", kind: "sped" },
          { id: "set_lunch", name: "Extracurricular", kind: "lunch" },
          { id: "set_gen", name: "Gen-Ed Classroom", kind: "gen-ed" },
        ],
        providers: ["Mrs. Patel"],
      },
      schedule: { blocks: {} },
      ...overrides,
    },
  };
}

describe("convertSpedScheduler", () => {
  it("brings students across with their IEP targets intact", () => {
    const { students } = convertSpedScheduler(save());
    expect(students).toHaveLength(1);
    expect(students[0].name).toBe("Wren");
    expect(students[0].plan?.supportLevel).toBe("1:1");
    expect(students[0].plan?.transitionThreshold).toBe(3);
    expect(students[0].plan?.iep).toEqual({
      genEdMinutesWeek: 600,
      spedMinutesWeek: 300,
      otMinutesWeek: 60,
      speechMinutesWeek: 90,
    });
  });

  it("turns paras into adults, converting their times", () => {
    const { adults } = convertSpedScheduler(save());
    expect(adults[0].name).toBe("Ms. Rivera");
    expect(adults[0].rules).toMatchObject({
      shiftStart: "08:30",
      shiftEnd: "15:00",
      lunchLengthMin: 45,
      lunchWindowStart: "11:00",
      lunchWindowEnd: "13:00",
      maxConsecutiveMin: 150,
      maxDailyMin: 390,
    });
  });

  it("keeps each setting's kind, which is what decides the room", () => {
    const { stations } = convertSpedScheduler(save());
    const intr = stations.find((s) => s.name === "INT-R")!;
    const lunch = stations.find((s) => s.name === "Extracurricular")!;
    const gen = stations.find((s) => s.name === "Gen-Ed Classroom")!;
    expect(intr.kind).toBe("sped");
    expect(intr.inRoom).toBe(true);
    expect(lunch.kind).toBe("lunch");
    expect(lunch.inRoom).toBe(false);
    expect(gen.inRoom).toBe(false);
  });

  it("falls back to gen-ed for a kind it does not recognise", () => {
    const s = save();
    s.state!.roster!.settings = [{ id: "x", name: "Mystery", kind: "wat" }];
    expect(convertSpedScheduler(s).stations[0].kind).toBe("gen-ed");
  });

  it("converts slot indices to wall-clock times", () => {
    const s = save({
      schedule: {
        blocks: {
          b1: {
            id: "b1",
            day: "Mon",
            startSlot: 4, // 8:00 + 4 x 15 = 9:00
            endSlot: 6, // 9:30
            settingId: "set_sped",
            studentIds: ["stu1"],
            paraIds: ["para1"],
          },
        },
      },
    });
    const { schedule } = convertSpedScheduler(s);
    expect(schedule.blocks[0].start).toBe("09:00");
    expect(schedule.blocks[0].end).toBe("09:30");
    expect(parseTime(schedule.blocks[0].start)).toBe(540);
    expect(schedule.blocks[0].studentIds).toEqual(["stu1"]);
    expect(schedule.blocks[0].leaderIds).toEqual(["para1"]);
  });

  it("merges the same block repeated across days into one entry", () => {
    const common = {
      startSlot: 4,
      endSlot: 6,
      settingId: "set_sped",
      studentIds: ["stu1"],
      paraIds: ["para1"],
    };
    const s = save({
      schedule: {
        blocks: {
          m: { id: "m", day: "Mon", ...common },
          w: { id: "w", day: "Wed", ...common },
          f: { id: "f", day: "Fri", ...common },
        },
      },
    });
    const { schedule } = convertSpedScheduler(s);
    expect(schedule.blocks).toHaveLength(1);
    expect(schedule.blocks[0].weekdays).toEqual([1, 3, 5]);
  });

  it("keeps blocks apart when anything about them differs", () => {
    const s = save({
      schedule: {
        blocks: {
          a: { id: "a", day: "Mon", startSlot: 4, endSlot: 6, settingId: "set_sped", studentIds: ["stu1"] },
          b: { id: "b", day: "Tue", startSlot: 4, endSlot: 6, settingId: "set_sped", studentIds: [] },
        },
      },
    });
    expect(convertSpedScheduler(s).schedule.blocks).toHaveLength(2);
  });

  it("carries the provider through on therapy blocks", () => {
    const s = save({
      schedule: {
        blocks: {
          a: {
            id: "a",
            day: "Tue",
            startSlot: 4,
            endSlot: 6,
            settingId: "set_sped",
            studentIds: ["stu1"],
            providerId: "Mrs. Patel",
          },
        },
      },
    });
    const { schedule } = convertSpedScheduler(s);
    expect(schedule.blocks[0].providerId).toBe("Mrs. Patel");
    expect(schedule.providers).toEqual(["Mrs. Patel"]);
  });

  it("drops weekend rows rather than inventing a sixth weekday", () => {
    const s = save({
      schedule: {
        blocks: {
          a: { id: "a", day: "Sat", startSlot: 4, endSlot: 6, settingId: "set_sped" },
        },
      },
    });
    expect(convertSpedScheduler(s).schedule.blocks).toEqual([]);
  });

  it("honours a different day start and slot length", () => {
    const s = save({ appSettings: { dayStart: 7 * 60 + 30, slotMinutes: 20 } });
    s.state!.schedule = {
      blocks: {
        a: { id: "a", day: "Mon", startSlot: 3, endSlot: 6, settingId: "set_sped" },
      },
    };
    const { schedule } = convertSpedScheduler(s);
    expect(schedule.blocks[0].start).toBe("08:30"); // 7:30 + 60
    expect(schedule.blocks[0].end).toBe("09:30");
  });

  it("survives an empty save", () => {
    const result = convertSpedScheduler({});
    expect(result.students).toEqual([]);
    expect(result.adults).toEqual([]);
    expect(result.stations).toEqual([]);
    expect(result.schedule).toEqual({ blocks: [], providers: [] });
  });
});

describe("importFromText", () => {
  it("reads a pasted save", () => {
    expect(importFromText(JSON.stringify(save())).students).toHaveLength(1);
  });

  it("refuses something that is not a scheduler save", () => {
    expect(() => importFromText(JSON.stringify({ hello: "world" }))).toThrow(
      /SpEd Scheduler/,
    );
    expect(() => importFromText("not json")).toThrow();
  });
});
