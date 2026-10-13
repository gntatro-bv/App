import type { DayKey, MasterSchedule, MissedService, Student } from "../types";
import { DAYS } from "../types";
import { seedCalendar } from "./calendarSeed";
import { seedMasterSchedule, seedStudents } from "./morseSeed";
import type {
  AttendanceRow,
  ClassKeyRow,
  ParaEntry,
  RoomState,
  RubricRow,
} from "./sync";
import type { RubricResponse, RubricRound } from "../types";
import { recentSamples } from "./goalOrder";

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
  avery: "Miles",
  blake: "Noah",
  casey: "Ethan",
  devon: "Owen",
  emery: "Ava",
  finley: "Leo",
  harper: "Caleb",
  jordan: "Nate",
  quinn: "Ellis",
};

/** Invented general-ed teachers, one per demo student. */
const GEN_ED: Record<string, string> = {
  avery: "Ms. Bell — B2",
  blake: "Mr. Ortiz",
  casey: "Mr. Ortiz",
  devon: "Ms. Chen",
  emery: "Ms. Chen",
  finley: "Ms. Hargrove",
  harper: "Ms. Hargrove",
  jordan: "Mr. Delacroix",
  quinn: "Ms. Bell — B2",
};

/** Invented staff. The teacher is first; Robin is half-time (no lunch). */
const DEMO_STAFF = [
  { id: "teacher", name: "Mr. Rivera", color: "#faca9c", isTeacher: true, active: true },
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

/**
 * Score-history shapes. A demo where every line marches up and to the
 * right isn't convincing — real caseloads have kids who plateau, kids
 * who bounce around, and kids who slide. Each goal gets one of these.
 */
type Shape =
  | "growth"      // steady climb — the textbook case
  | "slow"        // creeping up from a low baseline
  | "plateau"     // climbs, then levels off partway through
  | "flat"        // holds at baseline, no real movement
  | "erratic"     // all over the place, no trend
  | "dip"         // climbing, loses ground mid-quarter, recovers
  | "regress"     // sliding backwards — the one to catch early
  | "spiky";      // mostly high with occasional bad days

const SHAPES: Shape[] = [
  "growth", "flat", "erratic", "plateau", "slow", "dip", "regress", "spiky",
];

/** Value at progress `t` (0→1) for a percent/numeric goal. */
function shapeValue(shape: Shape, t: number, base: number, max: number): number {
  const noise = (amt: number) => (rnd() * 2 - 1) * amt;
  switch (shape) {
    case "growth":
      return base + (max * 0.45) * t + noise(max * 0.06);
    case "slow":
      return base * 0.7 + (max * 0.2) * t + noise(max * 0.05);
    case "plateau":
      return base + (max * 0.35) * Math.min(1, t * 2.2) + noise(max * 0.05);
    case "flat":
      return base + noise(max * 0.07);
    case "erratic":
      return base + (max * 0.1) * t + noise(max * 0.28);
    case "dip":
      return (
        base + (max * 0.4) * t - (max * 0.3) * Math.exp(-(((t - 0.5) / 0.16) ** 2)) +
        noise(max * 0.05)
      );
    case "regress":
      return base + max * 0.15 - (max * 0.28) * t + noise(max * 0.06);
    case "spiky":
      return base + max * 0.3 + (rnd() < 0.22 ? -max * 0.35 : 0) + noise(max * 0.05);
  }
}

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
              { id: `${seeded.id}-d1`, label: "Follows 2-step directions", type: "percent", max: 100, target: 80 },
              { id: `${seeded.id}-d2`, label: "Independent work minutes", type: "numeric", max: 20, target: 15 },
            ],
          };
    const name = NAMES[st.id] ?? st.name;
    const out: Student = {
      ...st,
      // Every demo goal gets a criterion AND a starting point, or the
      // parent report's two reference lines would only ever show on
      // the two invented ones. A count goal's baseline is ABOVE its
      // goal, because fewer prompts is better and the child started
      // needing more of them — the graph reading downwards is the case
      // most likely to be drawn upside down by mistake.
      goals: st.goals.map((g) => ({
        ...g,
        target:
          g.target ??
          (g.type === "count"
            ? Math.max(1, Math.round(g.max * 0.25))
            : Math.round(g.max * 0.8)),
        baseline:
          g.baseline ??
          (g.type === "count"
            ? Math.max(2, Math.round(g.max * 0.7))
            : Math.round(g.max * 0.25)),
      })),
      name,
      fullName: name,
      teacher: GEN_ED[st.id],
      iepDate: iso(addDays(today, -120 - idx * 9)),
      data: {},
      dataTrials: {},
      dataNotes: {},
    };

    // Every goal gets its own shape and its own scoring rhythm, so the
    // demo reads like a real caseload instead of one trend repeated.
    st.goals.forEach((goal, gi) => {
      const shape = SHAPES[(idx * 3 + gi) % SHAPES.length];
      // Scored anywhere from most days to about once a week; one goal per
      // student is deliberately thin, the way a hard-to-catch goal is.
      const everyNth = 1 + ((idx + gi * 2) % 4);
      const thin = gi > 0 && (idx + gi) % 5 === 0;
      // A thin goal is scored about every other week — sparse, but still
      // enough points to draw a trend from.
      const dates = days.filter((_, i) =>
        thin ? i % 9 === 0 : i % everyNth === 0,
      );
      const series: Record<string, number> = {};
      const base = goal.max * (0.3 + ((idx + gi) % 4) * 0.06);
      dates.forEach((d, i) => {
        const t = i / Math.max(1, dates.length - 1);
        if (goal.type === "count") {
          // Count goals improve by going DOWN (fewer prompts), so the
          // same shapes are read upside-down.
          const up = shapeValue(shape, t, goal.max * 0.35, goal.max);
          series[d] = Math.max(0, Math.round(goal.max - up * 0.9));
        } else {
          const v = shapeValue(shape, t, base, goal.max);
          series[d] = Math.max(0, Math.min(goal.max, Math.round(v)));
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
    // Times and reasons are filled in because a log of bare minutes
    // demonstrates none of what the notes are for; one date carries two
    // INT-R misses, which is the case the old one-per-day shape couldn't
    // hold at all.
    if (idx % 3 === 0) {
      const REASONS = [
        ["small-group phonics", "para out, no coverage"],
        ["inclusion math", "assembly ran long"],
        ["1:1 reading", "left early — appointment"],
        ["social skills group", "behaviour support elsewhere"],
      ];
      const missed: MissedService[] = [];
      days
        .filter((_, i) => i % 7 === idx % 7)
        .forEach((d, i) => {
          const [what, why] = REASONS[(idx + i) % REASONS.length];
          if (i % 2 === 0) {
            missed.push({ id: `${out.id}-ms${i}a`, date: d, time: "09:15",
              service: "intr", minutes: 30, what, why });
            if (i % 4 === 0)
              missed.push({ id: `${out.id}-ms${i}b`, date: d, time: "13:30",
                service: "intr", minutes: 15,
                what: "afternoon check-in", why: "sub unfamiliar with schedule" });
          } else {
            missed.push({ id: `${out.id}-ms${i}c`, date: d, time: "10:45",
              service: "genEd", minutes: 45, what, why });
            missed.push({ id: `${out.id}-ms${i}d`, date: d, time: "14:00",
              service: "para", minutes: 30, what: "afternoon para support",
              why: "pulled to cover another room" });
          }
        });
      out.missedLog = missed;
    }

    return out;
  });
}

/** Therapy routines across several kids so the PT / OT / Speech-Language
 * sections have something to show on the student cards and the para page.
 * Each entry is [studentId, therapy, items]. */
/**
 * Two invented "example photos" for the ⓘ sheet. Drawn as SVG rather
 * than shipped as JPEGs: the demo needs to show that photos load on the
 * tap that opens directions, and a fixture with no photos in it would
 * demonstrate exactly nothing. No real classroom, no real child.
 */
const svgPhoto = (title: string, body: string): string =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300">` +
      `<rect width="480" height="300" fill="#eef2ff"/>` +
      `<rect x="12" y="12" width="456" height="276" rx="10" fill="#fff" stroke="#c7d2fe" stroke-width="3"/>` +
      `<text x="240" y="64" text-anchor="middle" font-family="system-ui,sans-serif" font-size="26" font-weight="700" fill="#3730a3">${title}</text>` +
      body +
      `</svg>`,
  );

/** ownerId → the photos that owner's ⓘ sheet loads on demand. */
const DEMO_PHOTOS: Record<string, string[]> = {
  "pt-stand": [
    svgPhoto(
      "Stander — straps",
      `<rect x="150" y="100" width="180" height="120" rx="8" fill="#e0e7ff" stroke="#6366f1" stroke-width="3"/>` +
        `<rect x="168" y="128" width="144" height="16" rx="8" fill="#6366f1"/>` +
        `<rect x="168" y="176" width="144" height="16" rx="8" fill="#6366f1"/>` +
        `<text x="240" y="252" text-anchor="middle" font-family="system-ui,sans-serif" font-size="17" fill="#4338ca">chest strap, then hips</text>`,
    ),
    svgPhoto(
      "Tray height",
      `<rect x="120" y="150" width="240" height="14" rx="7" fill="#6366f1"/>` +
        `<path d="M175 150 v-42 M325 150 v-42" stroke="#818cf8" stroke-width="7" stroke-linecap="round"/>` +
        `<text x="240" y="212" text-anchor="middle" font-family="system-ui,sans-serif" font-size="17" fill="#4338ca">level with the elbows</text>`,
    ),
  ],
};

/** The demo has no backend; photos come straight from the fixture. */
export const demoGoalPhotos = (ownerId: string): string[] =>
  DEMO_PHOTOS[ownerId] ?? [];

/** Swap a photo array for its count — what actually gets "pushed". */
export function stripPhotos<T extends { photos?: string[] }>(
  o: T,
): Omit<T, "photos"> & { photoCount?: number } {
  const { photos, ...rest } = o;
  return photos?.length ? { ...rest, photoCount: photos.length } : rest;
}

/** Directions to hang the ⓘ button off, for the owners that have photos. */
const DEMO_DIRECTIONS: Record<string, string> = {
  "pt-stand": "Chest strap first, then hips — never the other way round.\nPhoto 1: straps in order\nStop at 20 minutes even if it is going well.\nPhoto 2: tray at elbow height",
};

const ROUTINES: [
  string,
  "pt" | "ot" | "slp",
  { id: string; label: string; weeklyTarget?: number }[],
][] = [
  ["finley", "pt", [
    { id: "pt-stand", label: "Stander — 20 min", weeklyTarget: 5 },
    { id: "pt-floor", label: "Floor time / side-lying — 15 min", weeklyTarget: 3 },
  ]],
  ["finley", "ot", [
    { id: "ot-grip", label: "Pencil grip warm-up", weeklyTarget: 5 },
    { id: "ot-brush", label: "Brushing protocol", weeklyTarget: 5 },
  ]],
  ["finley", "slp", [
    { id: "slp-core", label: "Core board — model 10 words", weeklyTarget: 5 },
  ]],
  ["quinn", "pt", [
    { id: "pt-gait", label: "Gait trainer — one lap", weeklyTarget: 4 },
  ]],
  ["quinn", "slp", [
    { id: "slp-aac", label: "AAC device — 5 requests", weeklyTarget: 5 },
    { id: "slp-s", label: "/s/ sound practice — 10 trials", weeklyTarget: 3 },
  ]],
  ["devon", "ot", [
    { id: "ot-sensory", label: "Sensory bin — 10 min", weeklyTarget: 3 },
    { id: "ot-cut", label: "Scissor skills strip", weeklyTarget: 2 },
  ]],
  ["blake", "slp", [
    { id: "slp-artic", label: "Artic cards — 20 trials", weeklyTarget: 4 },
  ]],
  ["emery", "ot", [
    { id: "ot-write", label: "Handwriting warm-up", weeklyTarget: 5 },
  ]],
  ["harper", "pt", [
    { id: "pt-walk", label: "Hallway walk with walker", weeklyTarget: 5 },
  ]],
];

function withRoutines(students: Student[]): Student[] {
  const today = iso(new Date());
  const yesterday = iso(addDays(new Date(), -1));
  const by = ["Dana", "Priya", "Marco", "Jess"];
  let n = 0;
  for (const [id, therapy, items] of ROUTINES) {
    const st = students.find((s) => s.id === id);
    if (!st) continue;
    // Some tasks are already checked off today and some only yesterday,
    // so the para page shows both a done state and one still open.
    const log: Record<string, Record<string, { by: string }>> = {};
    items.forEach((item, i) => {
      const who = by[n++ % by.length];
      log[item.id] =
        (n + i) % 3 === 0
          ? { [yesterday]: { by: who } }
          : { [today]: { by: who } };
    });
    const withHelp = items.map((it) =>
      DEMO_PHOTOS[it.id]
        ? { ...it, directions: DEMO_DIRECTIONS[it.id], photos: DEMO_PHOTOS[it.id] }
        : it,
    );
    if (therapy === "pt") {
      st.ptEnabled = true;
      st.ptItems = withHelp;
      st.ptLog = log;
    } else if (therapy === "ot") {
      st.otEnabled = true;
      st.otItems = withHelp;
      st.otLog = log;
    } else {
      st.slpEnabled = true;
      st.slpItems = withHelp;
      st.slpLog = log;
    }
  }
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
  put("mon", "finley", 3, 4, "speech", "Speech pull-out");
  put("wed", "finley", 3, 3, "speech", "Speech pull-out");
  put("tue", "quinn", 9, 10, "speech", "Speech pull-out");
  put("thu", "blake", 6, 6, "ot", "OT");
  put("mon", "devon", 12, 13, "ot", "OT");
  put("fri", "finley", 8, 9, "pt", "PT — stander");
  // One kid out for the morning, so the blacked-out absent look is visible.
  const out = grid.thu?.["harper"];
  if (out) for (let i = 0; i <= 9; i++)
    out[i] = { activity: "Absent", service: "", absent: true };

  // Put adults on it. The seeded grid paints services but nobody to
  // deliver them, which left the Schedule check drowning in a hundred
  // identical "nobody assigned" findings — the feature demonstrating
  // only the fixture's own gap. Each activity running at a given moment
  // gets its own para, so nobody is in two places; when a moment has
  // more activities than paras the overflow is left uncovered, which is
  // what the check is for.
  const paras = DEMO_STAFF.filter((p) => !p.isTeacher);
  for (const d of DAYS) {
    const day = grid[d.key];
    if (!day) continue;
    for (let slot = 0; slot < 28; slot++) {
      const groups = new Map<string, string[]>();
      for (const id of Object.keys(day)) {
        const cell = day[id]?.[slot];
        if (!cell || cell.absent || !cell.service) continue;
        // Related services are pull-outs by outside providers.
        if (["speech", "ot", "pt"].includes(cell.service)) continue;
        const key = cell.activity ?? "";
        groups.set(key, [...(groups.get(key) ?? []), id]);
      }
      [...groups.entries()].forEach(([, ids], g) => {
        const who = g < paras.length ? paras[g] : undefined;
        if (!who) return; // deliberately short-handed
        for (const id of ids) {
          const cell = day[id]?.[slot];
          if (cell) cell.staffId = who.id;
        }
      });
    }
  }

  // A couple of settled blocks, locked. The lock is an authoring aid —
  // nothing downstream reads it — but a demo with none in it shows an
  // empty feature, so the whole class's Monday morning meeting and
  // Finley's speech pull-out carry one, which is what a teacher locks
  // first: the parts of the week that are not up for discussion.
  for (const id of Object.keys(grid.mon ?? {})) {
    const cell = grid.mon?.[id]?.[0];
    if (cell) cell.locked = true;
  }
  for (let i = 3; i <= 4; i++) {
    const cell = grid.mon?.["finley"]?.[i];
    if (cell) cell.locked = true;
  }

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
/**
 * Invented faces for the classroom screens — drawn, not photographed.
 *
 * The morning meeting is built around children's pictures, so a demo
 * with none of them shows the fallback and not the feature. These are
 * simple SVG portraits: no real child, and small enough to sit in the
 * fixture. Only some students get one, so the initials fallback is
 * visible in the same screenshot.
 */
const svgFace = (skin: string, hair: string, shirt: string): string =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">` +
      `<rect width="120" height="120" fill="#e2e8f0"/>` +
      `<path d="M20 120c0-22 18-34 40-34s40 12 40 34z" fill="${shirt}"/>` +
      `<circle cx="60" cy="54" r="28" fill="${skin}"/>` +
      `<path d="M32 48a28 28 0 0 1 56 0c0-18-12-26-28-26S32 30 32 48z" fill="${hair}"/>` +
      `<circle cx="50" cy="54" r="3.5" fill="#1e293b"/>` +
      `<circle cx="70" cy="54" r="3.5" fill="#1e293b"/>` +
      `<path d="M50 66q10 8 20 0" stroke="#1e293b" stroke-width="3" fill="none" stroke-linecap="round"/>` +
      `</svg>`,
  );

/** A face for some of the demo class, so both paths are on screen. */
/** Two of the adults, so the rotation card shows both a photographed
 *  group leader and one falling back to initials. */
export const demoStaffPhotos = (): Record<string, string> => ({
  teacher: svgFace("#e8b98a", "#4a2c17", "#818cf8"),
  "para-dana": svgFace("#6b4423", "#141414", "#f59e0b"),
  "para-marco": svgFace("#ffdbac", "#7c2d12", "#22d3ee"),
});

export const demoPhotos = (): Record<string, string> => ({
  avery: svgFace("#f2d3b3", "#3b2417", "#60a5fa"),
  blake: svgFace("#8d5524", "#1c1917", "#34d399"),
  casey: svgFace("#ffdbac", "#b45309", "#f472b6"),
  devon: svgFace("#c68642", "#292524", "#a78bfa"),
  emery: svgFace("#f1c27d", "#78350f", "#fbbf24"),
  finley: svgFace("#e0ac69", "#0f172a", "#fb7185"),
});

export function demoState() {
  const today = new Date();
  seedN = 20260817; // same numbers on every load
  const rubrics = demoRubricRounds(withRoutines(demoStudents()));
  const students = rubrics.students;
  return {
    students,
    rubricRounds: rubrics.rubricRounds,
    rubricResponses: rubrics.rubricResponses,
    studentPhotos: demoPhotos(),
    staffPhotos: demoStaffPhotos(),
    masterSchedule: demoSchedule(),
    scheduleOverrides: {},
    // Today's exceptions. Notes are per date, so a demo with none on
    // TODAY shows an empty column on the board and an empty one in the
    // editor — the feature demonstrating nothing.
    scheduleNotes: {
      [iso(new Date())]: [
        {
          id: "demo-note-1",
          from: 4,
          to: 7,
          text: "IEP meeting — Rm 12",
          staffIds: [DEMO_STAFF[0].id, DEMO_STAFF[2].id],
        },
        {
          id: "demo-note-2",
          from: 16,
          to: 17,
          text: "Fire drill",
          staffIds: [],
        },
      ],
    },
    staff: DEMO_STAFF,
    staffTime: demoStaffTime(),
    breakLog: demoBreakLog(),
    // Without these the demo would inherit the seeded bus list, which
    // carries real rider names.
    buses: [
      { id: "demo-bus-1", label: "Bus 12", riders: "Owen, Leo" },
      { id: "demo-bus-2", label: "Bus 40", riders: "Ava, Ethan" },
      { id: "demo-bus-3", label: "Bus 07", riders: "Noah (AM)" },
      { id: "demo-bus-4", label: "Bus 55", riders: "Caleb, Nate, Noah (PM)" },
      { id: "demo-bus-5", label: "Walkers", riders: "Ellis, Miles" },
    ],
    specialsGrid: {
      days: ["A Day", "B Day", "C Day", "D Day"],
      cells: {
        "A Day": {
          avery: ["PE", "Music"], blake: ["Art"], casey: ["Spanish", "PE"],
          devon: ["Music"], emery: ["Music"], finley: ["PE"],
          harper: ["PE"], jordan: ["PE"], quinn: ["Spanish"],
        },
        "B Day": {
          avery: ["Art"], blake: ["PE", "Spanish"], casey: ["Art"],
          devon: ["PE", "Spanish"], emery: ["PE", "Spanish"], finley: ["Music"],
          harper: ["Music"], jordan: ["Music"], quinn: ["Art"],
        },
        "C Day": {
          avery: ["Spanish", "PE"], blake: ["Music"], casey: ["PE", "Spanish"],
          devon: ["Art"], emery: ["Art"], finley: ["Spanish"],
          harper: ["Spanish"], jordan: ["Spanish"], quinn: ["PE"],
        },
        "D Day": {
          avery: ["Music", "Spanish"], blake: ["Spanish", "PE"], casey: ["Music"],
          devon: ["Spanish", "PE"], emery: ["Spanish", "PE"], finley: ["Art"],
          harper: ["Art"], jordan: ["Art"], quinn: ["Music"],
        },
      },
    },
    specialsDayByDate: { [iso(new Date())]: "A Day" },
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
      teacher: st.teacher,
      // Photos are stripped here exactly as the real push strips them,
      // so the demo exercises the same fetch-on-open path paras get.
      goals: st.goals
        .filter((g) => !g.teacherOnly)
        .map((g) => {
          // The para page sorts on these, so the demo has to carry them
          // or every goal looks equally overdue and equally unsampled.
          const dates = Object.keys(st.data?.[g.id] ?? {}).sort();
          return {
            ...stripPhotos(g),
            lastAssessed: dates[dates.length - 1],
            recentSamples: recentSamples(st.data?.[g.id], iso(new Date())),
          };
        }),
      pt: st.ptEnabled ? st.ptItems?.map(stripPhotos) : undefined,
      ot: st.otEnabled ? st.otItems?.map(stripPhotos) : undefined,
      slp: st.slpEnabled ? st.slpItems?.map(stripPhotos) : undefined,
    })),
    pushedAt: new Date().toISOString(),
    goalOrder: "leastRecent",
    schedule: {
      date: iso(new Date()),
      // Deliberately ragged: a long Specials block against neighbours who
      // switch every 15 minutes, which is what the board's shared time
      // axis exists to handle. A tidy set here would demo nothing.
      blocks: [
        { time: "9:00–9:30", student: "Leo", activity: "Speech pull-out", staff: "Priya", service: "Speech/Language" },
        { time: "9:30–10:00", student: "Leo", activity: "Phonics group", staff: "Dana", service: "INT-R" },
        { time: "9:00–10:00", student: "Noah", activity: "Specials", staff: "Jess", service: "Gen Ed" },
        { time: "9:00–9:15", student: "Owen", activity: "Recess", staff: "Marco", service: "Gen Ed" },
        { time: "9:15–9:45", student: "Owen", activity: "iReady", staff: "Marco", service: "INT-R" },
        { time: "9:45–10:00", student: "Owen", activity: "Break", staff: "Marco", service: "INT-R" },
        { time: "9:00–9:45", student: "Ava", activity: "Inclusion — math", staff: "Jess", service: "Gen Ed" },
        { time: "9:45–10:00", student: "Ava", activity: "Stander", staff: "Dana", service: "INT-R" },
        { time: "9:15–9:45", student: "Miles", activity: "Shared reading", staff: "Robin", service: "INT-R" },
        { time: "9:00–10:00", student: "Ethan", activity: "Science/SS", service: "Gen Ed (No Support)" },
        { time: "10:00–10:30", student: "Caleb", activity: "Writing", staff: "Dana", service: "INT-R" },
        { time: "10:00–10:30", student: "Nate", activity: "OT", staff: "Priya", service: "OT" },
        { time: "12:00–12:30", student: "Ellis", activity: "Lunch bunch", staff: "Robin", service: "Extracurricular" },
      ],
      staffColors: Object.fromEntries(
        DEMO_STAFF.filter((s) => !s.isTeacher).map((s) => [s.name, s.color]),
      ),
      // The day's exceptions, so the board's Notes column has something
      // in it. One with adults in it and one without, because a note is
      // allowed to be just words.
      notes: [
        { time: "9:30–10:15", text: "IEP meeting — Rm 12", who: ["Dana", "Priya"] },
        { time: "12:00–12:30", text: "Fire drill" },
      ],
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

/** Mirrors the real query, `since` filter included, so the demo exercises
 * the same incremental path the para phones use. */
export const demoEntriesForDate = (date: string, since = ""): ParaEntry[] =>
  readJSON<ParaEntry[]>(DEMO_ENTRIES_KEY, []).filter(
    (e) => e.date === date && (!since || (e.created_at ?? "") > since),
  );

const DEMO_ATTEND_KEY = "sped-demo-attendance";

/**
 * The classroom link, with no server behind it.
 *
 * The demo has no room and no passcode, so the key row is served with a
 * check the gate is told to skip; the faces come back unsealed straight
 * from the demo roster, and attendance round-trips through local storage
 * so tapping a face on the demo classroom screen behaves exactly as it
 * does against Supabase.
 */
export const demoClassKey = (): ClassKeyRow => ({
  kind: "classroom",
  check: "demo",
  count: Object.keys(demoPhotos()).length,
  sentAt: new Date().toISOString(),
});

export const demoClassPhoto = (studentId: string): string | null =>
  demoPhotos()[studentId] ?? null;

export const demoGetAttendance = (date: string): AttendanceRow | null => {
  const row = readJSON<AttendanceRow | null>(DEMO_ATTEND_KEY, null);
  return row && row.date === date ? row : null;
};

export function demoPutAttendance(row: AttendanceRow): void {
  localStorage.setItem(DEMO_ATTEND_KEY, JSON.stringify(row));
}

const DEMO_RUBRIC_KEY = "sped-demo-rubrics";

/** Rounds round-trip through local storage, so the demo rubric link
 *  behaves exactly as it does against Supabase — including a colleague
 *  answering it and the answers showing up on the teacher's side. */
export const demoGetRubric = (roundId: string): RubricRow | null =>
  readJSON<Record<string, RubricRow>>(DEMO_RUBRIC_KEY, {})[roundId] ?? null;

export function demoPutRubric(row: RubricRow): void {
  const all = readJSON<Record<string, RubricRow>>(DEMO_RUBRIC_KEY, {});
  all[row.id] = row;
  localStorage.setItem(DEMO_RUBRIC_KEY, JSON.stringify(all));
}

/**
 * One rubric the demo already has: a closed round with three colleagues'
 * answers in it, so the results table and the mark on the goal's graph
 * have something to show. An empty rubrics page would demo nothing.
 */
const DEMO_RATERS = ["Ms. Kowalski (Gen Ed)", "Mr. Idris (PE)", "Ms. Fontaine (Art)"];
const DEMO_CATS = [
  { id: "demo-cat-1", label: "Follows a 2-step direction" },
  { id: "demo-cat-2", label: "Starts work without a prompt" },
  { id: "demo-cat-3", label: "Asks for help when stuck", help: "Words, sign or device — any way of asking counts." },
];

/**
 * The written-out shape, which is the one executive functioning needs:
 * "usually" means something different for starting a task than it does
 * for packing a bag, so every box gets its own words.
 */
const DEMO_EF_CATS = [
  {
    id: "demo-ef-1",
    label: "Getting started",
    cells: [
      "Does not begin until an adult sits down with them.",
      "Begins after a verbal prompt or two.",
      "Begins after a glance or a gesture.",
      "Takes out materials and begins on their own.",
    ],
  },
  {
    id: "demo-ef-2",
    label: "Keeping track of materials",
    cells: [
      "Materials are lost or left behind most days.",
      "Finds them with an adult searching alongside.",
      "Finds them with a reminder of where to look.",
      "Knows where their things are and packs them up.",
    ],
  },
  {
    id: "demo-ef-3",
    label: "Changing activities",
    cells: [
      "A change ends the work session.",
      "Moves on after several minutes and support.",
      "Moves on with a warning beforehand.",
      "Moves on with the rest of the group.",
    ],
  },
];

export function demoRubricRounds(students: Student[]): {
  rubricRounds: RubricRound[];
  rubricResponses: RubricResponse[];
  students: Student[];
} {
  const today = new Date();
  const picked = students.slice(0, 3);
  const withRubric = students.map((st) => {
    if (!picked.some((p) => p.id === st.id) || !st.goals.length) return st;
    return {
      ...st,
      goals: st.goals.map((g, i) =>
        i === 0
          ? {
              ...g,
              rubric: {
                levels: ["Not yet", "With prompting", "Usually", "Independent"],
                categories: DEMO_CATS,
              },
            }
          : // A second goal carries the written-out shape, so the demo
            // shows both kinds rather than only the quick one.
            i === 1 && st.id === picked[0].id
            ? {
                ...g,
                rubric: {
                  style: "cells" as const,
                  levels: ["Not yet", "Prompted", "Reminded", "On their own"],
                  categories: DEMO_EF_CATS,
                },
              }
            : g,
      ),
    };
  });

  const closed: RubricRound = {
    id: "demo-round-fall",
    name: "Fall check-in",
    opened: iso(addDays(today, -35)),
    due: iso(addDays(today, -21)),
    closedAt: `${iso(addDays(today, -21))}T15:00:00.000Z`,
    raters: DEMO_RATERS,
    items: picked
      .filter((st) => st.goals.length)
      .map((st) => ({ studentId: st.id, goalId: st.goals[0].id })),
    code: "4182",
    note: "Thinking of a typical week, not their best day.",
  };
  const open: RubricRound = {
    id: "demo-round-winter",
    name: "Winter check-in",
    opened: iso(addDays(today, -2)),
    due: iso(addDays(today, 5)),
    raters: DEMO_RATERS,
    items: picked
      .filter((st) => st.goals.length)
      .map((st) => ({ studentId: st.id, goalId: st.goals[0].id })),
    code: "7310",
  };

  // Ratings that differ between raters on purpose: a rubric whose three
  // colleagues all say the same thing hides the one column the screen
  // exists to show.
  const spread = [
    [2, 3, 2],
    [3, 3, 1],
    [4, 2, 3],
  ];
  const rubricResponses: RubricResponse[] = [];
  closed.items.forEach((item, si) => {
    DEMO_RATERS.forEach((rater, ri) => {
      // The art teacher answered only the first round's first child, so
      // "still to answer" is not always empty.
      if (ri === 2 && si > 0) return;
      DEMO_CATS.forEach((cat, ci) => {
        rubricResponses.push({
          roundId: closed.id,
          studentId: item.studentId,
          goalId: item.goalId,
          categoryId: cat.id,
          rater,
          value: Math.max(1, Math.min(4, spread[ci][ri] + (si === 2 ? 1 : 0))),
          at: `${iso(addDays(today, -24 + ri))}T12:0${ci}:00.000Z`,
          ...(ri === 0 && ci === 0
            ? { comment: "Much steadier since we moved her seat." }
            : {}),
        });
      });
    });
  });
  // One answer already in on the open round, so its progress is partial.
  if (open.items.length)
    DEMO_CATS.forEach((cat, ci) =>
      rubricResponses.push({
        roundId: open.id,
        studentId: open.items[0].studentId,
        goalId: open.items[0].goalId,
        categoryId: cat.id,
        rater: DEMO_RATERS[0],
        value: 3,
        at: `${iso(addDays(today, -1))}T09:0${ci}:00.000Z`,
      }),
    );

  return {
    students: withRubric,
    rubricRounds: [closed, open],
    rubricResponses,
  };
}

/** Wipe the demo back to its opening state. */
export function resetDemo(): void {
  localStorage.removeItem(DEMO_STORE_KEY);
  localStorage.removeItem(DEMO_ENTRIES_KEY);
  localStorage.removeItem(DEMO_ATTEND_KEY);
  localStorage.removeItem(DEMO_RUBRIC_KEY);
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
    // Keys too: a para config without one is refused as a pre-encryption
    // link. The demo never reaches a network, so these open nothing.
    JSON.stringify({ url: "demo", anonKey: "demo", roomId: "demo", roomKey: "demo", viewKey: "demo" }),
  );
  localStorage.setItem("para-entry-pin", DEMO_PIN);
}
