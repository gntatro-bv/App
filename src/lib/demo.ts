import type { DayKey, MasterSchedule, Student } from "../types";
import { DAYS } from "../types";
import { seedCalendar } from "./calendarSeed";
import { seedMasterSchedule, seedStudents } from "./morseSeed";
import type { ParaEntry, RoomState } from "./sync";

/**
 * Demo mode. A `?demo=1` query param puts the whole app on a throwaway
 * classroom of invented kids so it can be shown to other people without
 * exposing anything real. The param sits in the query string, not the
 * hash, so it survives every in-app navigation and reload.
 */
export const DEMO =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("demo") === "1";

/** Demo data lives under its own keys — the real ones are never touched. */
export const DEMO_STORE_KEY = "lesson-plan-app-demo";
const DEMO_ROOM_KEY = "demo-room";
const DEMO_ENTRIES_KEY = "demo-entries";
const DEMO_PIN = "1234";

/** Invented first names, one per seeded student id. */
const NAMES: Record<string, string> = {
  ahmed: "Miles",
  aarush: "Noah",
  aiden: "Ethan",
  dylan: "Owen",
  maggie: "Ava",
  jabali: "Leo",
  wyatt: "Caleb",
  will: "Nate",
  muhammad: "Ellis",
};

/** Invented staff. The teacher is first; Robin is half-time (no lunch). */
const DEMO_STAFF = [
  { id: "tatro", name: "Mr. Rivera", color: "#faca9c", isTeacher: true, active: true },
  { id: "para-dana", name: "Dana", color: "#bfdbfe", active: true },
  { id: "para-priya", name: "Priya", color: "#bbf7d0", active: true },
  { id: "para-marco", name: "Marco", color: "#e9d5ff", active: true },
  { id: "para-jess", name: "Jess", color: "#fecdd3", active: true },
  { id: "para-robin", name: "Robin", color: "#fef08a", active: true, noLunch: true },
];

const PARA_NAMES = DEMO_STAFF.filter((s) => !s.isTeacher).map((s) => s.name);

// ---------------------------------------------------------------- dates
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

/** Every weekday between two dates, oldest first. */
function weekdaysBetween(start: Date, end: Date): string[] {
  const out: string[] = [];
  for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
    const wd = d.getDay();
    if (wd >= 1 && wd <= 5) out.push(iso(d));
  }
  return out;
}

/** Deterministic noise so the demo looks the same every time it loads. */
let seedN = 20260817;
const rnd = () => (seedN = (seedN * 9301 + 49297) % 233280) / 233280;

// ------------------------------------------------------------- the data
function demoStudents(): Student[] {
  const today = new Date();
  const termStart = addDays(today, -70);
  const days = weekdaysBetween(termStart, today);

  return seedStudents().map((seeded, idx) => {
    // A seeded kid with no goals would open as an empty card on the para
    // page, so the demo gives those two of their own.
    const st: Student =
      seeded.goals.length > 0
        ? seeded
        : {
            ...seeded,
            goals: [
              { id: `${seeded.id}-d1`, label: "Follows 2-step directions", type: "percent", max: 100 },
              { id: `${seeded.id}-d2`, label: "Independent work minutes", type: "numeric", max: 20 },
            ],
          };
    const name = NAMES[st.id] ?? st.name;
    const out: Student = {
      ...st,
      name,
      fullName: name,
      iepDate: iso(addDays(today, -120 - idx * 9)),
      data: {},
      dataTrials: {},
      dataNotes: {},
    };

    // A rising score history on every goal the student already has.
    st.goals.forEach((goal, gi) => {
      // Each goal is scored on its own two or three days a week.
      const cadence = 2 + (gi % 2);
      const dates = days.filter((_, i) => i % Math.round(5 / cadence) === 0);
      const series: Record<string, number> = {};
      const climbing = goal.type !== "count";
      dates.forEach((d, i) => {
        const t = i / Math.max(1, dates.length - 1);
        if (climbing) {
          const from = 35 + ((idx + gi) % 4) * 5;
          const to = from + 38;
          const v = from + (to - from) * t + (rnd() * 12 - 6);
          series[d] = Math.max(0, Math.min(goal.max, Math.round(v)));
        } else {
          // count goals improve by going down (fewer prompts)
          const v = goal.max * 0.8 - goal.max * 0.55 * t + (rnd() * 2 - 1);
          series[d] = Math.max(0, Math.round(v));
        }
      });
      out.data[goal.id] = series;

      // A couple of goals also carry raw trial tallies and a note.
      if (gi === 0 && dates.length > 2) {
        const last = dates.slice(-3);
        out.dataTrials![goal.id] = {};
        last.forEach((d, i) => {
          out.dataTrials![goal.id][d] = { c: 6 + i, a: 8 + (i > 1 ? 1 : 0) };
        });
        out.dataNotes![goal.id] = {
          [last[last.length - 1]]: "Needed one repeat, then got the rest.",
        };
      }
    });

    // Missed services on a few students so the reports have something.
    if (idx % 3 === 0) {
      const missed: NonNullable<Student["missedServices"]> = {};
      days
        .filter((_, i) => i % 7 === idx % 7)
        .forEach((d, i) => {
          missed[d] = i % 2 === 0 ? { intr: 30 } : { genEd: 45, para: 30 };
        });
      out.missedServices = missed;
    }

    return out;
  });
}

/** One student shows off the PT / OT / Speech-Language routine sections. */
function withRoutines(students: Student[]): Student[] {
  const target = students.find((s) => s.id === "jabali") ?? students[0];
  if (!target) return students;
  const today = iso(new Date());
  target.ptEnabled = true;
  target.ptItems = [
    { id: "pt1", label: "Stander — 20 min", weeklyTarget: 5 },
    { id: "pt2", label: "Floor time / side-lying", weeklyTarget: 3 },
  ];
  target.ptLog = { pt1: { [today]: { by: "Dana" } } };
  target.otEnabled = true;
  target.otItems = [{ id: "ot1", label: "Pencil grip warm-up", weeklyTarget: 5 }];
  target.otLog = {};
  target.slpEnabled = true;
  target.slpItems = [{ id: "slp1", label: "Core board — 10 models", weeklyTarget: 5 }];
  target.slpLog = { slp1: { [today]: { by: "Priya" } } };
  return students;
}

/** The seeded grid, plus a few pull-out blocks so related services show. */
function demoSchedule(): MasterSchedule {
  const grid = seedMasterSchedule();
  const put = (
    day: DayKey,
    studentId: string,
    from: number,
    to: number,
    service: "speech" | "ot" | "pt",
    activity: string,
  ) => {
    const col = grid[day]?.[studentId];
    if (!col) return;
    for (let i = from; i <= to; i++)
      col[i] = { activity, service, staffId: undefined };
  };
  put("mon", "jabali", 3, 4, "speech", "Speech pull-out");
  put("wed", "jabali", 3, 3, "speech", "Speech pull-out");
  put("tue", "muhammad", 9, 10, "speech", "Speech pull-out");
  put("thu", "aarush", 6, 6, "ot", "OT");
  put("mon", "dylan", 12, 13, "ot", "OT");
  put("fri", "jabali", 8, 9, "pt", "PT — stander");
  return grid;
}

/** Lunches and plan time painted on every weekday. */
function demoStaffTime() {
  const out = {} as Record<DayKey, Record<string, (string | null)[]>>;
  for (const d of DAYS) {
    const day: Record<string, (string | null)[]> = {};
    DEMO_STAFF.forEach((s, i) => {
      if (s.noLunch) return; // half-time: nothing scheduled
      const col: (string | null)[] = Array(28).fill(null);
      const start = 12 + (i % 3) * 2;
      col[start] = "lunch";
      col[start + 1] = "lunch";
      if (s.isTeacher) for (let k = 20; k < 24; k++) col[k] = "plan";
      day[s.id] = col;
    });
    out[d.key] = day;
  }
  return out;
}

/** A believable scatter of missed and partial duty-free time. */
function demoBreakLog() {
  const today = new Date();
  const log: Record<string, unknown> = {};
  for (const d of weekdaysBetween(addDays(today, -70), today)) {
    const r = rnd();
    if (r < 0.12) log[d] = { lunch: "missed", plan: "got", note: "no coverage" };
    else if (r < 0.2) log[d] = { lunch: "got", plan: "missed", note: "covering a group" };
    else if (r < 0.27)
      log[d] = { lunch: "partial", lunchMin: 15, plan: "partial", planMin: 30, note: "IEP meeting" };
    else if (r < 0.5) log[d] = { lunch: "got", plan: "got", note: "" };
  }
  return log;
}

/** Everything the store should start from in demo mode. */
export function demoState() {
  const today = new Date();
  seedN = 20260817; // same numbers on every load
  const students = withRoutines(demoStudents());
  return {
    students,
    masterSchedule: demoSchedule(),
    scheduleOverrides: {},
    staff: DEMO_STAFF,
    staffTime: demoStaffTime(),
    breakLog: demoBreakLog(),
    serviceProviders: {
      speech: "Ms. Alvarez, SLP",
      ot: "Mr. Boone, OTR",
      pt: "Ms. Whitfield, PT",
    },
    classInfo:
      "DEMO CLASSROOM — everyone here is invented.\n\n" +
      "STAFF: Rivera, Dana, Priya, Marco, Jess, Robin (half time)\n" +
      "Bus 12: Owen, Leo\nBus 40: Ava, Ethan\nWalkers: Ellis",
    calendar: {
      ...seedCalendar(),
      termStart: iso(addDays(today, -70)),
      termEnd: iso(addDays(today, 110)),
      quarterEnds: [iso(addDays(today, 5)), iso(addDays(today, 70))],
    },
  } as Record<string, unknown>;
}

// ------------------------------------------------------ the demo "room"
/** What the para page sees. Built once per demo boot from the same data. */
function buildDemoRoom(): RoomState {
  const students = withRoutines(demoStudents());
  return {
    pin: DEMO_PIN,
    paras: PARA_NAMES,
    students: students.map((st) => ({
      id: st.id,
      name: st.name,
      goals: st.goals.filter((g) => !g.teacherOnly),
      pt: st.ptEnabled ? st.ptItems : undefined,
      ot: st.otEnabled ? st.otItems : undefined,
      slp: st.slpEnabled ? st.slpItems : undefined,
    })),
    pushedAt: new Date().toISOString(),
    schedule: {
      date: iso(new Date()),
      blocks: [
        { time: "9:00–9:30", student: "Leo", activity: "Speech pull-out", staff: "Priya", service: "Speech/Language" },
        { time: "9:30–10:00", student: "Noah", activity: "Phonics group", staff: "Dana", service: "INT-R" },
        { time: "10:00–10:30", student: "Owen", activity: "iReady", staff: "Marco", service: "INT-R" },
        { time: "10:30–11:00", student: "Ava", activity: "Inclusion — math", staff: "Jess", service: "Gen Ed" },
        { time: "12:00–12:30", student: "Ellis", activity: "Lunch bunch", staff: "Robin", service: "Extracurricular" },
        { time: "1:00–1:30", student: "Caleb", activity: "Writing", staff: "Dana", service: "INT-R" },
      ],
      staffColors: Object.fromEntries(
        DEMO_STAFF.filter((s) => !s.isTeacher).map((s) => [s.name, s.color]),
      ),
    },
  };
}

const readJSON = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

export const demoRoomState = (): RoomState =>
  readJSON<RoomState | null>(DEMO_ROOM_KEY, null) ?? buildDemoRoom();

export function demoInsertEntries(entries: ParaEntry[]): void {
  const all = readJSON<ParaEntry[]>(DEMO_ENTRIES_KEY, []);
  localStorage.setItem(
    DEMO_ENTRIES_KEY,
    JSON.stringify([...all, ...entries.map((e) => ({ ...e, created_at: new Date().toISOString() }))]),
  );
}

export const demoEntriesForDate = (date: string): ParaEntry[] =>
  readJSON<ParaEntry[]>(DEMO_ENTRIES_KEY, []).filter((e) => e.date === date);

/** Wipe the demo back to its opening state. */
export function resetDemo(): void {
  localStorage.removeItem(DEMO_STORE_KEY);
  localStorage.removeItem(DEMO_ENTRIES_KEY);
  localStorage.setItem(DEMO_ROOM_KEY, JSON.stringify(buildDemoRoom()));
}

/**
 * Runs before the store is built. Opening a teacher demo link starts
 * from a clean classroom; opening the para link only makes sure a room
 * exists, so an audience on a phone can't wipe what's on the projector.
 */
if (DEMO) {
  const onParaPage = window.location.hash.startsWith("#/para-entry");
  if (!onParaPage) {
    resetDemo();
  } else if (!localStorage.getItem(DEMO_ROOM_KEY)) {
    localStorage.setItem(DEMO_ROOM_KEY, JSON.stringify(buildDemoRoom()));
  }
  // The para page expects a room config and a passed PIN gate; in the
  // demo both are handed to it so there's nothing to log into.
  localStorage.setItem(
    "para-entry-config",
    JSON.stringify({ url: "demo", anonKey: "demo", roomId: "demo" }),
  );
  localStorage.setItem("para-entry-pin", DEMO_PIN);
}
