import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  AppSettings,
  Block,
  DayOfWeek,
  Para,
  Roster,
  ScheduleData,
  Setting,
  Student,
} from "../domain/types";
import {
  DAYS,
  DEFAULT_DAY_END,
  DEFAULT_DAY_START,
  DEFAULT_SETTINGS,
  DEFAULT_SLOT_MIN,
  PARA_COLOR_PALETTE,
  nextParaColor,
} from "../domain/constants";
import { uid } from "../domain/timeUtils";

export interface UIState {
  selectedDay: DayOfWeek;
  selectedBlockId: string | null;
  editingStudentId: string | null;
  editingParaId: string | null;
}

export interface StoreState {
  roster: Roster;
  appSettings: AppSettings;
  schedule: ScheduleData;
  ui: UIState;

  // Roster actions
  addStudent: (s: Omit<Student, "id">) => void;
  updateStudent: (id: string, patch: Partial<Student>) => void;
  removeStudent: (id: string) => void;
  addPara: (p: Omit<Para, "id" | "color"> & { color?: string }) => void;
  updatePara: (id: string, patch: Partial<Para>) => void;
  removePara: (id: string) => void;
  addSetting: (s: Omit<Setting, "id">) => void;
  removeSetting: (id: string) => void;
  addProvider: (name: string) => void;
  removeProvider: (name: string) => void;

  // Schedule actions
  createBlock: (args: {
    day: DayOfWeek;
    startSlot: number;
    endSlot: number;
    settingId: string;
    studentId?: string;
    paraId?: string;
  }) => string;
  updateBlock: (id: string, patch: Partial<Block>) => void;
  deleteBlock: (id: string) => void;
  assignStudent: (blockId: string, studentId: string) => void;
  unassignStudent: (blockId: string, studentId: string) => void;
  assignPara: (blockId: string, paraId: string) => void;
  unassignPara: (blockId: string, paraId: string) => void;
  moveBlock: (id: string, dayAndStart: { day: DayOfWeek; startSlot: number }) => void;
  resizeBlock: (id: string, endSlot: number) => void;
  copyDay: (fromDay: DayOfWeek, toDays: DayOfWeek[]) => void;
  duplicateBlockToDays: (blockId: string, days: DayOfWeek[]) => void;

  // UI
  setSelectedDay: (d: DayOfWeek) => void;
  setSelectedBlock: (id: string | null) => void;
  setEditingStudent: (id: string | null) => void;
  setEditingPara: (id: string | null) => void;

  // Day notes
  setDayNote: (day: DayOfWeek, text: string) => void;

  // App settings
  updateAppSettings: (patch: Partial<AppSettings>) => void;

  // Utility
  resetAll: () => void;
  loadSample: () => void;
}

function defaultTeacher(): Para {
  return {
    id: uid("par"),
    name: "Me (Teacher)",
    color: "#c4b5fd", // violet
    shiftStart: 8 * 60,
    shiftEnd: 15 * 60 + 30,
    lunch: { lengthMin: 0, windowStart: 11 * 60, windowEnd: 13 * 60 }, // no required lunch
    maxConsecutiveMin: 600,
    maxDailyMin: 600,
    countsAsSped: true,
    isTeacher: true,
  };
}

const initialRoster: Roster = {
  students: [],
  paras: [defaultTeacher()],
  settings: DEFAULT_SETTINGS,
  providers: ["OT: Ms. Chen", "PT: Ms. Rivera", "SLP: Mr. Ortiz", "SW: Ms. Patel"],
};

const initialAppSettings: AppSettings = {
  dayStart: DEFAULT_DAY_START,
  dayEnd: DEFAULT_DAY_END,
  slotMinutes: DEFAULT_SLOT_MIN,
  activeDays: DAYS,
};

const initialUI: UIState = {
  selectedDay: "Mon",
  selectedBlockId: null,
  editingStudentId: null,
  editingParaId: null,
};

function studentHasOverlap(
  schedule: ScheduleData,
  studentId: string,
  day: string,
  startSlot: number,
  endSlot: number,
  excludeBlockId?: string
): boolean {
  for (const b of Object.values(schedule.blocks)) {
    if (b.id === excludeBlockId) continue;
    if (b.day !== day) continue;
    if (!b.studentIds.includes(studentId)) continue;
    if (startSlot < b.endSlot && endSlot > b.startSlot) return true;
  }
  return false;
}

export const useScheduleStore = create<StoreState>()(
  persist(
    (set, get) => ({
      roster: initialRoster,
      appSettings: initialAppSettings,
      schedule: { blocks: {} },
      ui: initialUI,

      addStudent: (s) =>
        set((st) => ({
          roster: { ...st.roster, students: [...st.roster.students, { ...s, id: uid("stu") }] },
        })),
      updateStudent: (id, patch) =>
        set((st) => ({
          roster: {
            ...st.roster,
            students: st.roster.students.map((x) => (x.id === id ? { ...x, ...patch } : x)),
          },
        })),
      removeStudent: (id) =>
        set((st) => ({
          roster: { ...st.roster, students: st.roster.students.filter((x) => x.id !== id) },
          schedule: {
            blocks: Object.fromEntries(
              Object.entries(st.schedule.blocks).map(([k, b]) => [
                k,
                { ...b, studentIds: b.studentIds.filter((x) => x !== id) },
              ])
            ),
          },
        })),

      addPara: (p) =>
        set((st) => {
          const used = st.roster.paras.map((x) => x.color);
          const color = p.color || nextParaColor(used);
          return {
            roster: { ...st.roster, paras: [...st.roster.paras, { ...p, color, id: uid("par") }] },
          };
        }),
      updatePara: (id, patch) =>
        set((st) => ({
          roster: {
            ...st.roster,
            paras: st.roster.paras.map((x) => (x.id === id ? { ...x, ...patch } : x)),
          },
        })),
      removePara: (id) =>
        set((st) => ({
          roster: { ...st.roster, paras: st.roster.paras.filter((x) => x.id !== id) },
          schedule: {
            blocks: Object.fromEntries(
              Object.entries(st.schedule.blocks).map(([k, b]) => [
                k,
                { ...b, paraIds: b.paraIds.filter((x) => x !== id) },
              ])
            ),
          },
        })),

      addSetting: (s) =>
        set((st) => ({
          roster: { ...st.roster, settings: [...st.roster.settings, { ...s, id: uid("set") }] },
        })),
      removeSetting: (id) =>
        set((st) => ({
          roster: { ...st.roster, settings: st.roster.settings.filter((x) => x.id !== id) },
        })),

      addProvider: (name) =>
        set((st) => ({
          roster: {
            ...st.roster,
            providers: st.roster.providers.includes(name)
              ? st.roster.providers
              : [...st.roster.providers, name],
          },
        })),
      removeProvider: (name) =>
        set((st) => ({
          roster: { ...st.roster, providers: st.roster.providers.filter((x) => x !== name) },
        })),

      createBlock: ({ day, startSlot, endSlot, settingId, studentId, paraId }) => {
        const id = uid("blk");
        const st = get();
        if (studentId && studentHasOverlap(st.schedule, studentId, day, startSlot, endSlot)) {
          return "";
        }
        set(() => ({
          schedule: {
            blocks: {
              ...st.schedule.blocks,
              [id]: {
                id,
                day,
                startSlot,
                endSlot,
                settingId,
                studentIds: studentId ? [studentId] : [],
                paraIds: paraId ? [paraId] : [],
              },
            },
          },
        }));
        return id;
      },
      updateBlock: (id, patch) =>
        set((st) => {
          const b = st.schedule.blocks[id];
          if (!b) return st;
          return {
            schedule: { blocks: { ...st.schedule.blocks, [id]: { ...b, ...patch } } },
          };
        }),
      deleteBlock: (id) =>
        set((st) => {
          const rest = { ...st.schedule.blocks };
          delete rest[id];
          return { schedule: { blocks: rest } };
        }),

      assignStudent: (blockId, studentId) =>
        set((st) => {
          const b = st.schedule.blocks[blockId];
          if (!b || b.studentIds.includes(studentId)) return st;
          if (studentHasOverlap(st.schedule, studentId, b.day, b.startSlot, b.endSlot, blockId)) return st;
          return {
            schedule: {
              blocks: {
                ...st.schedule.blocks,
                [blockId]: { ...b, studentIds: [...b.studentIds, studentId] },
              },
            },
          };
        }),
      unassignStudent: (blockId, studentId) =>
        set((st) => {
          const b = st.schedule.blocks[blockId];
          if (!b) return st;
          return {
            schedule: {
              blocks: {
                ...st.schedule.blocks,
                [blockId]: { ...b, studentIds: b.studentIds.filter((x) => x !== studentId) },
              },
            },
          };
        }),
      assignPara: (blockId, paraId) =>
        set((st) => {
          const b = st.schedule.blocks[blockId];
          if (!b || b.paraIds.includes(paraId)) return st;
          return {
            schedule: {
              blocks: {
                ...st.schedule.blocks,
                [blockId]: { ...b, paraIds: [...b.paraIds, paraId] },
              },
            },
          };
        }),
      unassignPara: (blockId, paraId) =>
        set((st) => {
          const b = st.schedule.blocks[blockId];
          if (!b) return st;
          return {
            schedule: {
              blocks: {
                ...st.schedule.blocks,
                [blockId]: { ...b, paraIds: b.paraIds.filter((x) => x !== paraId) },
              },
            },
          };
        }),
      moveBlock: (id, { day, startSlot }) =>
        set((st) => {
          const b = st.schedule.blocks[id];
          if (!b) return st;
          const len = b.endSlot - b.startSlot;
          return {
            schedule: {
              blocks: {
                ...st.schedule.blocks,
                [id]: { ...b, day, startSlot, endSlot: startSlot + len },
              },
            },
          };
        }),
      resizeBlock: (id, endSlot) =>
        set((st) => {
          const b = st.schedule.blocks[id];
          if (!b) return st;
          if (endSlot <= b.startSlot) return st;
          return {
            schedule: { blocks: { ...st.schedule.blocks, [id]: { ...b, endSlot } } },
          };
        }),

      copyDay: (fromDay, toDays) =>
        set((st) => {
          const src = Object.values(st.schedule.blocks).filter((b) => b.day === fromDay);
          const newBlocks = { ...st.schedule.blocks };
          for (const toDay of toDays) {
            if (toDay === fromDay) continue;
            // Remove existing blocks on the target day first (replace semantics).
            for (const id of Object.keys(newBlocks)) {
              if (newBlocks[id].day === toDay) delete newBlocks[id];
            }
            for (const b of src) {
              const id = uid("blk");
              newBlocks[id] = { ...b, id, day: toDay };
            }
          }
          return { schedule: { ...st.schedule, blocks: newBlocks } };
        }),
      duplicateBlockToDays: (blockId, days) =>
        set((st) => {
          const src = st.schedule.blocks[blockId];
          if (!src) return st;
          const newBlocks = { ...st.schedule.blocks };
          for (const d of days) {
            if (d === src.day) continue;
            const id = uid("blk");
            newBlocks[id] = { ...src, id, day: d };
          }
          return { schedule: { ...st.schedule, blocks: newBlocks } };
        }),

      setDayNote: (day, text) =>
        set((st) => ({
          schedule: {
            ...st.schedule,
            notes: { ...(st.schedule.notes ?? {}), [day]: text },
          },
        })),

      setSelectedDay: (d) => set((st) => ({ ui: { ...st.ui, selectedDay: d } })),
      setSelectedBlock: (id) => set((st) => ({ ui: { ...st.ui, selectedBlockId: id } })),
      setEditingStudent: (id) => set((st) => ({ ui: { ...st.ui, editingStudentId: id } })),
      setEditingPara: (id) => set((st) => ({ ui: { ...st.ui, editingParaId: id } })),

      updateAppSettings: (patch) =>
        set((st) => ({ appSettings: { ...st.appSettings, ...patch } })),

      resetAll: () =>
        set({
          roster: initialRoster,
          appSettings: initialAppSettings,
          schedule: { blocks: {} },
          ui: initialUI,
        }),

      loadSample: () => {
        const sample = buildSample();
        set({ ...sample, ui: initialUI });
        // Give IDs by re-adding — but buildSample already uses uid() so fine.
        void get;
      },
    }),
    {
      name: "sped-scheduler-v1",
      version: 8,
      migrate: (persisted: unknown, version: number) => {
        const p = persisted as any;
        if (!p || typeof p !== "object") return p as StoreState;

        // v1 -> v2: add color to each para; add schedule.notes.
        if (version < 2) {
          const paras = (p.roster?.paras ?? []).map((para: any, i: number) => ({
            ...para,
            color: para.color ?? PARA_COLOR_PALETTE[i % PARA_COLOR_PALETTE.length],
          }));
          p.roster = { ...(p.roster ?? {}), paras };
          p.schedule = { ...(p.schedule ?? {}), notes: p.schedule?.notes ?? {} };
        }

        // v2 -> v3:
        //   - Para: add countsAsSped (false), isTeacher (false).
        //   - Student.iep: add ptMinutesWeek (0).
        //   - Settings: add PT, Recess, Student Lunch if missing; rename
        //     "SpEd Resource" → "INT-R".
        //   - Ensure a Teacher para exists (with countsAsSped=true).
        if (version < 3) {
          const paras = (p.roster?.paras ?? []).map((para: any) => ({
            countsAsSped: false,
            isTeacher: false,
            ...para,
          }));
          if (!paras.some((x: any) => x.isTeacher)) paras.unshift(defaultTeacher());

          const students = (p.roster?.students ?? []).map((s: any) => ({
            ...s,
            iep: { ptMinutesWeek: 0, ...s.iep },
          }));

          const existing: any[] = p.roster?.settings ?? [];
          // Rename SpEd Resource -> INT-R for the default sped setting.
          for (const s of existing) {
            if (s.kind === "sped" && s.name === "SpEd Resource") s.name = "INT-R";
          }
          const kindsPresent = new Set(existing.map((s: any) => s.kind));
          const toAdd: Setting[] = [];
          if (!kindsPresent.has("pt"))
            toAdd.push({ id: "set_pt", name: "PT Room", kind: "pt" });
          if (!kindsPresent.has("recess"))
            toAdd.push({ id: "set_recess", name: "Recess", kind: "recess" });
          if (!kindsPresent.has("student-lunch"))
            toAdd.push({
              id: "set_student_lunch",
              name: "Lunch",
              kind: "student-lunch",
            });

          p.roster = {
            ...(p.roster ?? {}),
            paras,
            students,
            settings: [...existing, ...toAdd],
          };
        }

        // v3 -> v4: convert scalar service minutes (spedMinutesWeek, otMinutesWeek,
        //   speechMinutesWeek, ptMinutesWeek) to ServiceTarget { minutes, frequency }.
        //   Preserve the weekly total with frequency=1 as a safe starting point;
        //   the user can split into a per-session + frequency pair afterwards.
        if (version < 4) {
          const toTarget = (weekly: unknown) => {
            const w = typeof weekly === "number" ? weekly : 0;
            return w > 0 ? { minutes: w, frequency: 1 } : { minutes: 0, frequency: 0 };
          };
          const students = (p.roster?.students ?? []).map((s: any) => {
            const oldIep = s.iep ?? {};
            return {
              ...s,
              iep: {
                genEdMinutesWeek:
                  typeof oldIep.genEdMinutesWeek === "number" ? oldIep.genEdMinutesWeek : 0,
                sped: oldIep.sped ?? toTarget(oldIep.spedMinutesWeek),
                ot: oldIep.ot ?? toTarget(oldIep.otMinutesWeek),
                speech: oldIep.speech ?? toTarget(oldIep.speechMinutesWeek),
                pt: oldIep.pt ?? toTarget(oldIep.ptMinutesWeek),
              },
            };
          });
          p.roster = { ...(p.roster ?? {}), students };
        }

        // v4 -> v5: convert each service's { minutes, frequency } into an array of
        //   per-day { day, minutes } rows, and split the Gen-Ed weekly total evenly
        //   across Mon-Fri. For services, frequency N picks days by a reasonable
        //   convention (freq 5 = all weekdays, 4 = skip Wed, 3 = M/W/F, 2 = M/Th,
        //   1 = Mon). The user can then edit rows to match each student's IEP.
        if (version < 5) {
          const all: DayOfWeek[] = ["Mon", "Tue", "Wed", "Thu", "Fri"];
          const freqToDays = (freq: number): DayOfWeek[] => {
            if (freq >= 5) return all;
            if (freq === 4) return ["Mon", "Tue", "Thu", "Fri"];
            if (freq === 3) return ["Mon", "Wed", "Fri"];
            if (freq === 2) return ["Mon", "Thu"];
            if (freq === 1) return ["Mon"];
            return [];
          };
          const serviceToRows = (t: any): { day: DayOfWeek; minutes: number }[] => {
            if (Array.isArray(t)) return t; // already migrated
            const min = typeof t?.minutes === "number" ? t.minutes : 0;
            const freq = typeof t?.frequency === "number" ? t.frequency : 0;
            if (min <= 0 || freq <= 0) return [];
            return freqToDays(freq).map((day) => ({ day, minutes: min }));
          };
          const genEdToRows = (weekly: unknown): { day: DayOfWeek; minutes: number }[] => {
            const w = typeof weekly === "number" ? weekly : 0;
            if (w <= 0) return [];
            const base = Math.floor(w / 5);
            const extra = w - base * 5;
            return all.map((day, i) => ({
              day,
              minutes: base + (i < extra ? 1 : 0),
            }));
          };
          const students = (p.roster?.students ?? []).map((s: any) => {
            const old = s.iep ?? {};
            return {
              ...s,
              iep: {
                genEd: Array.isArray(old.genEd)
                  ? old.genEd
                  : genEdToRows(old.genEdMinutesWeek),
                sped: serviceToRows(old.sped),
                ot: serviceToRows(old.ot),
                speech: serviceToRows(old.speech),
                pt: serviceToRows(old.pt),
              },
            };
          });
          p.roster = { ...(p.roster ?? {}), students };
        }

        // v5 -> v6: drop `transitionThreshold` from students and paras (feature
        //   removed). Add `lunchSupportRequired: false` to each student so the
        //   new per-student toggle has a defined value.
        if (version < 6) {
          const students = (p.roster?.students ?? []).map((s: any) => {
            const { transitionThreshold: _tt, ...rest } = s;
            return { lunchSupportRequired: false, ...rest };
          });
          const paras = (p.roster?.paras ?? []).map((para: any) => {
            const { transitionThreshold: _tt, ...rest } = para;
            return rest;
          });
          p.roster = { ...(p.roster ?? {}), students, paras };
        }

        // v6 -> v7: collapse per-day rows for ot/speech/pt into a scalar
        //   weekly minutes value (those services are now any-day-in-week).
        //   Add `sw: 0` (social work). Add a default Social Work Room setting
        //   if the roster doesn't have one.
        if (version < 7) {
          const sumRows = (v: any): number => {
            if (typeof v === "number") return v;
            if (Array.isArray(v)) {
              return v.reduce(
                (acc: number, r: any) =>
                  acc + (typeof r?.minutes === "number" ? r.minutes : 0),
                0
              );
            }
            return 0;
          };
          const students = (p.roster?.students ?? []).map((s: any) => {
            const old = s.iep ?? {};
            return {
              ...s,
              iep: {
                genEd: Array.isArray(old.genEd) ? old.genEd : [],
                sped: Array.isArray(old.sped) ? old.sped : [],
                ot: sumRows(old.ot),
                speech: sumRows(old.speech),
                pt: sumRows(old.pt),
                sw: typeof old.sw === "number" ? old.sw : 0,
              },
            };
          });
          const existingSettings: Setting[] = p.roster?.settings ?? [];
          const hasSw = existingSettings.some((s) => s.kind === "sw");
          const settings = hasSw
            ? existingSettings
            : [
                ...existingSettings,
                { id: "set_sw", name: "Social Work Room", kind: "sw" } as Setting,
              ];
          p.roster = { ...(p.roster ?? {}), students, settings };
        }

        // v7 -> v8: drop `supportLevel` from students (feature removed).
        if (version < 8) {
          const students = (p.roster?.students ?? []).map((s: any) => {
            const { supportLevel: _sl, ...rest } = s;
            return rest;
          });
          p.roster = { ...(p.roster ?? {}), students };
        }
        return p as StoreState;
      },
    }
  )
);

// ------------- Sample data for demo / verification -------------
function buildSample(): Pick<StoreState, "roster" | "appSettings" | "schedule"> {
  const appSettings: AppSettings = { ...initialAppSettings };
  const settings = DEFAULT_SETTINGS;
  const students: Student[] = [
    {
      id: uid("stu"),
      name: "Avery",
      grade: "3",
      iep: {
        genEd: [
          { day: "Mon", minutes: 180 },
          { day: "Tue", minutes: 180 },
          { day: "Wed", minutes: 180 },
          { day: "Thu", minutes: 180 },
          { day: "Fri", minutes: 180 },
        ],
        sped: [
          { day: "Mon", minutes: 90 },
          { day: "Tue", minutes: 90 },
          { day: "Wed", minutes: 90 },
          { day: "Thu", minutes: 90 },
          { day: "Fri", minutes: 90 },
        ],
        ot: 60,
        speech: 60,
        pt: 0,
        sw: 0,
      },

      lunchSupportRequired: false,
    },
    {
      id: uid("stu"),
      name: "Blake",
      grade: "4",
      iep: {
        genEd: [
          { day: "Mon", minutes: 120 },
          { day: "Tue", minutes: 120 },
          { day: "Wed", minutes: 120 },
          { day: "Thu", minutes: 120 },
          { day: "Fri", minutes: 120 },
        ],
        sped: [
          { day: "Mon", minutes: 150 },
          { day: "Tue", minutes: 150 },
          { day: "Wed", minutes: 150 },
          { day: "Thu", minutes: 150 },
          { day: "Fri", minutes: 150 },
        ],
        ot: 30,
        speech: 0,
        pt: 30,
        sw: 30,
      },

      lunchSupportRequired: true,
    },
    {
      id: uid("stu"),
      name: "Cory",
      grade: "3",
      iep: {
        genEd: [
          { day: "Mon", minutes: 240 },
          { day: "Tue", minutes: 240 },
          { day: "Wed", minutes: 240 },
          { day: "Thu", minutes: 240 },
          { day: "Fri", minutes: 240 },
        ],
        sped: [
          { day: "Mon", minutes: 30 },
          { day: "Tue", minutes: 30 },
          { day: "Wed", minutes: 30 },
          { day: "Thu", minutes: 30 },
          { day: "Fri", minutes: 30 },
        ],
        ot: 0,
        speech: 60,
        pt: 0,
        sw: 0,
      },

      lunchSupportRequired: false,
    },
  ];
  const sampleParaCommon = {
    countsAsSped: false,
    isTeacher: false,
    shiftStart: 8 * 60,
    shiftEnd: 15 * 60 + 30,
    maxConsecutiveMin: 180,
    maxDailyMin: 390,
  };
  const paras: Para[] = [
    defaultTeacher(),
    {
      id: uid("par"),
      name: "Bell",
      color: PARA_COLOR_PALETTE[0],
      lunch: { lengthMin: 30, windowStart: 11 * 60, windowEnd: 13 * 60 },
      ...sampleParaCommon,
    },
    {
      id: uid("par"),
      name: "Kapple",
      color: PARA_COLOR_PALETTE[1],
      lunch: { lengthMin: 30, windowStart: 11 * 60 + 30, windowEnd: 13 * 60 + 30 },
      ...sampleParaCommon,
    },
    {
      id: uid("par"),
      name: "Lucas",
      color: PARA_COLOR_PALETTE[2],
      lunch: { lengthMin: 30, windowStart: 11 * 60, windowEnd: 13 * 60 },
      ...sampleParaCommon,
    },
  ];
  return {
    roster: { students, paras, settings, providers: initialRoster.providers },
    appSettings,
    schedule: { blocks: {} },
  };
}
