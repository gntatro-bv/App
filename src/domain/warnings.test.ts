import { describe, it, expect } from "vitest";
import { computeWarnings } from "./warnings";
import { blockDurationMin, slotToMinutes, slotCount } from "./timeUtils";
import type {
  AppSettings,
  Block,
  Para,
  Roster,
  ScheduleData,
  Student,
} from "./types";
import { DEFAULT_SETTINGS } from "./constants";

const app: AppSettings = {
  dayStart: 8 * 60,
  dayEnd: 15 * 60 + 30,
  slotMinutes: 15,
  activeDays: ["Mon"],
};

function student(id: string, overrides: Partial<Student> = {}): Student {
  return {
    id,
    name: id,
    grade: "3",
    iep: {
      genEd: [],
      sped: [],
      ot: 0,
      speech: 0,
      pt: 0,
      sw: 0,
    },
    lunchSupportRequired: false,
    ...overrides,
  };
}

function para(id: string, overrides: Partial<Para> = {}): Para {
  return {
    id,
    name: id,
    color: "#fde68a",
    shiftStart: 8 * 60,
    shiftEnd: 15 * 60 + 30,
    lunch: { lengthMin: 30, windowStart: 11 * 60, windowEnd: 13 * 60 },
    maxConsecutiveMin: 180,
    maxDailyMin: 390,
    countsAsSped: false,
    isTeacher: false,
    ...overrides,
  };
}

function roster(overrides: Partial<Roster> = {}): Roster {
  return {
    students: [],
    paras: [],
    settings: DEFAULT_SETTINGS,
    providers: [],
    ...overrides,
  };
}

function block(id: string, patch: Partial<Block> = {}): Block {
  return {
    id,
    day: "Mon",
    startSlot: 0,
    endSlot: 4,
    settingId: "set_gen_ed",
    studentIds: [],
    paraIds: [],
    ...patch,
  };
}

function schedule(blocks: Block[]): ScheduleData {
  return { blocks: Object.fromEntries(blocks.map((b) => [b.id, b])) };
}

describe("warning engine: student minutes", () => {
  it("flags short sped minutes against per-day target", () => {
    // Target: 120 min sped on Mon; schedule only 60 min → short by 60 on Mon.
    const stu = student("s1", {
      iep: {
        genEd: [],
        sped: [{ day: "Mon", minutes: 120 }],
        ot: 0,
        speech: 0,
        pt: 0,
        sw: 0,
      },
    });
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", {
        settingId: "set_sped",
        startSlot: 0,
        endSlot: 4, // 60 min
        studentIds: ["s1"],
      }),
    ]);
    const warnings = computeWarnings(s, r, app);
    const w = warnings.find((x) => x.kind === "student-minutes");
    expect(w).toBeDefined();
    expect(w!.severity).toBe("error");
    if (w!.kind === "student-minutes") {
      expect(w!.day).toBe("Mon");
      expect(w!.deltaMin).toBe(-60);
      expect(w!.actualMin).toBe(60);
      expect(w!.targetMin).toBe(120);
    }
  });

  it("flags the specific day that is short, not days that are met", () => {
    // Target: 60 min sped Mon + 60 min sped Tue. Schedule only Mon.
    const stu = student("s1", {
      iep: {
        genEd: [],
        sped: [
          { day: "Mon", minutes: 60 },
          { day: "Tue", minutes: 60 },
        ],
        ot: 0,
        speech: 0,
        pt: 0,
        sw: 0,
      },
    });
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", {
        settingId: "set_sped",
        startSlot: 0,
        endSlot: 4,
        studentIds: ["s1"],
        day: "Mon",
      }),
    ]);
    const minutes = computeWarnings(s, r, app).filter((w) => w.kind === "student-minutes");
    // Only Tuesday should warn (Monday met exactly).
    expect(minutes).toHaveLength(1);
    const w = minutes[0];
    if (w.kind === "student-minutes") {
      expect(w.day).toBe("Tue");
      expect(w.targetMin).toBe(60);
      expect(w.actualMin).toBe(0);
    }
  });

  it("does not flag when targets are met exactly", () => {
    const stu = student("s1", {
      iep: {
        genEd: [{ day: "Mon", minutes: 60 }],
        sped: [],
        ot: 0,
        speech: 0,
        pt: 0,
        sw: 0,
      },
    });
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", { settingId: "set_gen_ed", startSlot: 0, endSlot: 4, studentIds: ["s1"] }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.filter((x) => x.kind === "student-minutes")).toHaveLength(0);
  });
});

describe("warning engine: weekly pull-out services", () => {
  it("accepts OT on any day as long as the weekly total is met", () => {
    // Target: 60 min/week OT. Scheduled as 60 min on Friday (not in activeDays of the base test).
    // Use a fixture with Friday active.
    const stu = student("s1", {
      iep: {
        genEd: [],
        sped: [],
        ot: 60,
        speech: 0,
        pt: 0,
        sw: 0,
      },
    });
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", {
        day: "Fri",
        settingId: "set_ot",
        startSlot: 0,
        endSlot: 4, // 60 min
        studentIds: ["s1"],
      }),
    ]);
    const warnings = computeWarnings(s, r, { ...app, activeDays: ["Mon", "Fri"] });
    expect(warnings.filter((w) => w.kind === "student-minutes")).toHaveLength(0);
  });

  it("flags a short weekly OT total regardless of day", () => {
    const stu = student("s1", {
      iep: { genEd: [], sped: [], ot: 90, speech: 0, pt: 0, sw: 0 },
    });
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", {
        day: "Wed",
        settingId: "set_ot",
        startSlot: 0,
        endSlot: 2, // 30 min
        studentIds: ["s1"],
      }),
    ]);
    const warnings = computeWarnings(s, r, { ...app, activeDays: ["Mon", "Wed"] });
    const w = warnings.find((x) => x.kind === "student-minutes");
    expect(w).toBeDefined();
    if (w && w.kind === "student-minutes") {
      expect(w.setting).toBe("ot");
      expect(w.day).toBeUndefined();
      expect(w.targetMin).toBe(90);
      expect(w.actualMin).toBe(30);
      expect(w.deltaMin).toBe(-60);
    }
  });

  it("counts social work minutes against the weekly sw target", () => {
    const stu = student("s1", {
      iep: { genEd: [], sped: [], ot: 0, speech: 0, pt: 0, sw: 30 },
    });
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", { settingId: "set_sw", startSlot: 0, endSlot: 2, studentIds: ["s1"] }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.filter((w) => w.kind === "student-minutes")).toHaveLength(0);
  });
});

describe("warning engine: para lunch", () => {
  it("flags a para with no qualifying lunch", () => {
    const p = para("p1");
    const r = roster({ paras: [p] });
    const s = schedule([
      block("b1", { paraIds: ["p1"], startSlot: 0, endSlot: 4, settingId: "set_gen_ed" }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((x) => x.kind === "para-lunch")).toBeDefined();
  });

  it("passes when a 30-min lunch lands in the window", () => {
    // 11:30-12:00 in slots: dayStart=480, so slot = (690-480)/15 = 14 .. 16
    const p = para("p1");
    const r = roster({ paras: [p] });
    const s = schedule([
      block("b1", { paraIds: ["p1"], startSlot: 0, endSlot: 4, settingId: "set_gen_ed" }),
      block("b2", { paraIds: ["p1"], startSlot: 14, endSlot: 16, settingId: "set_lunch" }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((x) => x.kind === "para-lunch")).toBeUndefined();
  });
});

describe("warning engine: provider conflicts", () => {
  it("flags overlapping OT blocks for the same provider", () => {
    const r = roster({ providers: ["OT: Chen"] });
    const s = schedule([
      block("b1", { settingId: "set_ot", providerId: "OT: Chen", startSlot: 4, endSlot: 8 }),
      block("b2", { settingId: "set_ot", providerId: "OT: Chen", startSlot: 6, endSlot: 10 }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((x) => x.kind === "provider-conflict")).toBeDefined();
  });
});

describe("warning engine: student double-book and support", () => {
  it("flags student double-booked at same time", () => {
    const stu = student("s1");
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", { startSlot: 0, endSlot: 4, studentIds: ["s1"], settingId: "set_gen_ed" }),
      block("b2", { startSlot: 2, endSlot: 6, studentIds: ["s1"], settingId: "set_sped" }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((x) => x.kind === "student-double-booked")).toBeDefined();
  });

  it("two different students sharing a para is para-double-booked, not student-double-booked", () => {
    const s1 = student("s1");
    const s2 = student("s2");
    const p = para("p1");
    const r = roster({ students: [s1, s2], paras: [p] });
    const s = schedule([
      block("b1", {
        startSlot: 0, endSlot: 4, studentIds: ["s1"], paraIds: ["p1"], settingId: "set_gen_ed",
      }),
      block("b2", {
        startSlot: 0, endSlot: 4, studentIds: ["s2"], paraIds: ["p1"], settingId: "set_sped",
      }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((w) => w.kind === "student-double-booked")).toBeUndefined();
    expect(warnings.find((w) => w.kind === "para-double-booked")).toBeDefined();
  });
});

describe("warning engine: staff-lunch column counts as para lunch", () => {
  it("a kind='lunch' block with no students still counts when a para is on it", () => {
    // Mirrors the far-right staff-lunch column: lunch kind, no students, one para.
    const p = para("p1");
    const r = roster({ paras: [p] });
    const s = schedule([
      block("b1", { paraIds: ["p1"], startSlot: 0, endSlot: 4, settingId: "set_gen_ed" }),
      block("far", {
        paraIds: ["p1"],
        studentIds: [],
        startSlot: 14,
        endSlot: 16,
        settingId: "set_lunch",
      }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((w) => w.kind === "para-lunch")).toBeUndefined();
  });
});

describe("warning engine: gen-ed counts specials and recess", () => {
  it("specials and recess count toward gen-ed minutes", () => {
    const stu = student("s1", {
      iep: {
        genEd: [{ day: "Mon", minutes: 90 }],
        sped: [],
        ot: 0,
        speech: 0,
        pt: 0,
        sw: 0,
      },
    });
    const r = roster({ students: [stu] });
    // 30 min gen-ed + 30 min specials + 30 min recess = 90 min gen-ed.
    const s = schedule([
      block("b1", { startSlot: 0, endSlot: 2, settingId: "set_gen_ed", studentIds: ["s1"] }),
      block("b2", { startSlot: 2, endSlot: 4, settingId: "set_specials", studentIds: ["s1"] }),
      block("b3", { startSlot: 4, endSlot: 6, settingId: "set_recess", studentIds: ["s1"] }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.filter((x) => x.kind === "student-minutes")).toHaveLength(0);
  });
});

describe("warning engine: countsAsSped adult reclassifies block", () => {
  it("teacher on a gen-ed block makes it sped for the student", () => {
    const stu = student("s1", {
      iep: {
        genEd: [],
        sped: [{ day: "Mon", minutes: 60 }],
        ot: 0,
        speech: 0,
        pt: 0,
        sw: 0,
      },
    });
    const teacher = para("teacher", { countsAsSped: true, isTeacher: true });
    const r = roster({ students: [stu], paras: [teacher] });
    const s = schedule([
      block("b1", {
        startSlot: 0,
        endSlot: 4,
        settingId: "set_gen_ed",
        studentIds: ["s1"],
        paraIds: ["teacher"],
      }),
    ]);
    const warnings = computeWarnings(s, r, app).filter((w) => w.kind === "student-minutes");
    expect(warnings).toHaveLength(0); // sped target met via the teacher being present
  });
});

describe("warning engine: lunch rule", () => {
  it("does not warn when para.lunch.lengthMin is 0", () => {
    const p = para("p1", { lunch: { lengthMin: 0, windowStart: 0, windowEnd: 0 } });
    const r = roster({ paras: [p] });
    const s = schedule([
      block("b1", { paraIds: ["p1"], startSlot: 0, endSlot: 4, settingId: "set_gen_ed" }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((w) => w.kind === "para-lunch")).toBeUndefined();
  });

  it("does not warn for teacher paras", () => {
    const p = para("p1", { isTeacher: true });
    const r = roster({ paras: [p] });
    const s = schedule([
      block("b1", { paraIds: ["p1"], startSlot: 0, endSlot: 4, settingId: "set_gen_ed" }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((w) => w.kind === "para-lunch")).toBeUndefined();
  });
});

describe("warning engine: para consecutive", () => {
  it("flags consecutive working minutes over limit", () => {
    const p = para("p1", { maxConsecutiveMin: 60 });
    const r = roster({ paras: [p] });
    // Two adjacent 60-min blocks => 120 min consecutive, limit 60.
    const s = schedule([
      block("b1", { paraIds: ["p1"], startSlot: 0, endSlot: 4, settingId: "set_gen_ed" }),
      block("b2", { paraIds: ["p1"], startSlot: 4, endSlot: 8, settingId: "set_sped" }),
      // Qualifying lunch to avoid the lunch warning dominating.
      block("b3", { paraIds: ["p1"], startSlot: 14, endSlot: 16, settingId: "set_lunch" }),
    ]);
    const warnings = computeWarnings(s, r, app);
    const w = warnings.find((x) => x.kind === "para-consecutive");
    expect(w).toBeDefined();
    if (w && w.kind === "para-consecutive") {
      expect(w.consecutiveMin).toBe(120);
    }
  });
});

describe("warning engine: student lunch support", () => {
  it("flags a student who needs lunch support but has none on a scheduled day", () => {
    const stu = student("s1", { lunchSupportRequired: true });
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", { startSlot: 0, endSlot: 4, studentIds: ["s1"], settingId: "set_gen_ed" }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((w) => w.kind === "student-lunch-support")).toBeDefined();
  });

  it("does not flag when a student-lunch block is present on the day", () => {
    const stu = student("s1", { lunchSupportRequired: true });
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", { startSlot: 0, endSlot: 4, studentIds: ["s1"], settingId: "set_gen_ed" }),
      block("b2", {
        startSlot: 14,
        endSlot: 16,
        studentIds: ["s1"],
        settingId: "set_student_lunch",
      }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((w) => w.kind === "student-lunch-support")).toBeUndefined();
  });

  it("does not flag when the toggle is off", () => {
    const stu = student("s1", { lunchSupportRequired: false });
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", { startSlot: 0, endSlot: 4, studentIds: ["s1"], settingId: "set_gen_ed" }),
    ]);
    const warnings = computeWarnings(s, r, app);
    expect(warnings.find((w) => w.kind === "student-lunch-support")).toBeUndefined();
  });
});

describe("partial last slot (day not evenly divisible by slotMinutes)", () => {
  it("slotCount includes the partial slot", () => {
    // 425 min / 15 = 28.33 → 29 slots
    expect(slotCount(480, 905, 15)).toBe(29);
  });

  it("slotToMinutes caps at dayEnd for the last slot", () => {
    // Slot 29 would be 480 + 29*15 = 915, but day ends at 905.
    expect(slotToMinutes(29, 480, 15, 905)).toBe(905);
    // Normal slot not capped.
    expect(slotToMinutes(28, 480, 15, 905)).toBe(900);
  });

  it("blockDurationMin gives partial duration for the last slot", () => {
    // Last slot: 28→29, normal would be 15 but day ends at 905 (= 900 + 5).
    expect(blockDurationMin(28, 29, 15, 480, 905)).toBe(5);
    // A full slot earlier in the day stays 15.
    expect(blockDurationMin(0, 1, 15, 480, 905)).toBe(15);
  });

  it("counts partial-slot minutes correctly in warnings", () => {
    // Target: 5 min sped on Mon. Schedule a 1-slot block on the last partial slot.
    // Day: 480–905, slot 15. Slot 28 → 900-905 = 5 min.
    const partialApp: AppSettings = {
      dayStart: 480,
      dayEnd: 905,
      slotMinutes: 15,
      activeDays: ["Mon"],
    };
    const stu = student("s1", {
      iep: { genEd: [], sped: [{ day: "Mon", minutes: 5 }], ot: 0, speech: 0, pt: 0, sw: 0 },
    });
    const r = roster({ students: [stu] });
    const s = schedule([
      block("b1", { settingId: "set_sped", startSlot: 28, endSlot: 29, studentIds: ["s1"] }),
    ]);
    const warnings = computeWarnings(s, r, partialApp);
    expect(warnings.filter((w) => w.kind === "student-minutes")).toHaveLength(0);
  });
});
