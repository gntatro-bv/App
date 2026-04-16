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
    transitionThreshold: 99,
    countsAsSped: true,
    isTeacher: true,
  };
}

const initialRoster: Roster = {
  students: [],
  paras: [defaultTeacher()],
  settings: DEFAULT_SETTINGS,
  providers: ["OT: Ms. Chen", "PT: Ms. Rivera", "SLP: Mr. Ortiz"],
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
        set((st) => ({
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
      version: 4,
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
              name: "Student Lunch Support",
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
        genEdMinutesWeek: 900,
        sped: { minutes: 90, frequency: 5 },
        ot: { minutes: 30, frequency: 2 },
        speech: { minutes: 30, frequency: 2 },
        pt: { minutes: 0, frequency: 0 },
      },
      supportLevel: "small-group",
      transitionThreshold: 4,
    },
    {
      id: uid("stu"),
      name: "Blake",
      grade: "4",
      iep: {
        genEdMinutesWeek: 600,
        sped: { minutes: 150, frequency: 5 },
        ot: { minutes: 30, frequency: 1 },
        speech: { minutes: 0, frequency: 0 },
        pt: { minutes: 30, frequency: 1 },
      },
      supportLevel: "1:1",
      transitionThreshold: 3,
    },
    {
      id: uid("stu"),
      name: "Cory",
      grade: "3",
      iep: {
        genEdMinutesWeek: 1200,
        sped: { minutes: 30, frequency: 5 },
        ot: { minutes: 0, frequency: 0 },
        speech: { minutes: 30, frequency: 2 },
        pt: { minutes: 0, frequency: 0 },
      },
      supportLevel: "independent",
      transitionThreshold: 5,
    },
  ];
  const sampleParaCommon = {
    countsAsSped: false,
    isTeacher: false,
    shiftStart: 8 * 60,
    shiftEnd: 15 * 60 + 30,
    maxConsecutiveMin: 180,
    maxDailyMin: 390,
    transitionThreshold: 5,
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
