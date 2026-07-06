import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  DayCell,
  DayKey,
  MasterSchedule,
  MaterialItem,
  ScheduleCell,
  SessionRow,
  Student,
  TimeBlock,
  WeeklyPlan,
} from "../types";
import { DAYS, emptyAbsences } from "../types";
import { buildBlankPlan, buildDefaultPlan, emptySteps, makeRow, uid } from "../lib/defaults";
import { textToMaterials } from "../lib/materials";
import { MORSE_SEED, seedMasterSchedule, seedStudents } from "../lib/morseSeed";

type RowPatch = Partial<
  Pick<
    SessionRow,
    "name" | "type" | "status" | "objective" | "materials" | "steps" | "notes"
  >
>;

/** The shape persisted to localStorage (state minus actions). */
export interface PersistedState {
  plans: WeeklyPlan[];
  students: Student[];
  masterSchedule: MasterSchedule;
  classInfo: string;
}

interface PlanStore extends PersistedState {
  /** Snapshots for schedule undo (transient — not persisted). */
  scheduleHistory: MasterSchedule[];
  createPlan: (weekOf: string, useSample: boolean) => string;
  deletePlan: (id: string) => void;
  duplicatePlan: (id: string) => string | null;
  updateWeekOf: (id: string, weekOf: string) => void;

  addTimeBlock: (planId: string, time: string) => void;
  removeTimeBlock: (planId: string, blockId: string) => void;
  updateTimeLabel: (planId: string, blockId: string, time: string) => void;

  addRow: (planId: string, blockId: string) => void;
  removeRow: (planId: string, blockId: string, rowId: string) => void;
  updateRow: (
    planId: string,
    blockId: string,
    rowId: string,
    patch: RowPatch,
  ) => void;
  updateDayCell: (
    planId: string,
    blockId: string,
    rowId: string,
    day: DayKey,
    patch: Partial<DayCell>,
  ) => void;

  updateScheduleCell: (
    day: DayKey,
    studentId: string,
    slot: number,
    cell: ScheduleCell | null,
  ) => void;
  /** Snapshot the schedule before an edit stroke (click or drag). */
  beginScheduleStroke: () => void;
  undoSchedule: () => void;
  /** Copy one day's plan text/style + steps to other days of the week. */
  copyDayContent: (
    planId: string,
    blockId: string,
    rowId: string,
    fromDay: DayKey,
    toDays: DayKey[],
  ) => void;
  updateStudent: (id: string, patch: Partial<Omit<Student, "id">>) => void;
  addStudent: (name: string) => void;
  removeStudent: (id: string) => void;
  toggleAbsent: (planId: string, day: DayKey, studentId: string) => void;
  setClassInfo: (text: string) => void;
  restoreBackup: (data: PersistedState) => void;
}

function mapPlan(
  state: PlanStore,
  planId: string,
  mutate: (p: WeeklyPlan) => WeeklyPlan,
): WeeklyPlan[] {
  return state.plans.map((p) =>
    p.id === planId ? { ...mutate(p), updatedAt: new Date().toISOString() } : p,
  );
}

function mapBlock(
  plan: WeeklyPlan,
  blockId: string,
  mutate: (b: TimeBlock) => TimeBlock,
): WeeklyPlan {
  return {
    ...plan,
    timeBlocks: plan.timeBlocks.map((b) => (b.id === blockId ? mutate(b) : b)),
  };
}

function mapRow(
  block: TimeBlock,
  rowId: string,
  mutate: (r: SessionRow) => SessionRow,
): TimeBlock {
  return {
    ...block,
    rows: block.rows.map((r) => (r.id === rowId ? mutate(r) : r)),
  };
}

/** Upgrade rows persisted before objective/materials-checklist/steps existed. */
function migrateRow(r: Record<string, unknown>): SessionRow {
  const days = { ...(r.days as SessionRow["days"]) };
  for (const d of DAYS) {
    days[d.key] = { completed: false, ...days[d.key] };
  }
  const materials: MaterialItem[] = Array.isArray(r.materials)
    ? (r.materials as MaterialItem[])
    : textToMaterials(String(r.materials ?? ""), []).filter(
        (m) => m.text.trim() !== "",
      );
  return {
    ...(r as unknown as SessionRow),
    days,
    objective: typeof r.objective === "string" ? r.objective : "",
    materials,
    steps: { ...emptySteps(), ...(r.steps as Record<DayKey, string> | undefined) },
  };
}

export const usePlanStore = create<PlanStore>()(
  persist(
    (set) => ({
      plans: [],
      students: seedStudents(),
      masterSchedule: seedMasterSchedule(),
      classInfo: MORSE_SEED.classInfo,
      scheduleHistory: [],

      createPlan: (weekOf, useSample) => {
        const plan = useSample
          ? buildDefaultPlan(weekOf)
          : buildBlankPlan(weekOf);
        set((state) => ({ plans: [plan, ...state.plans] }));
        return plan.id;
      },

      deletePlan: (id) =>
        set((state) => ({ plans: state.plans.filter((p) => p.id !== id) })),

      duplicatePlan: (id) => {
        let newId: string | null = null;
        set((state) => {
          const original = state.plans.find((p) => p.id === id);
          if (!original) return state;
          newId = uid();
          const copy: WeeklyPlan = {
            ...original,
            id: newId,
            weekOf: original.weekOf,
            absences: emptyAbsences(),
            timeBlocks: original.timeBlocks.map((b) => ({
              ...b,
              id: uid(),
              rows: b.rows.map((r) => ({
                ...r,
                id: uid(),
                days: { ...r.days },
                materials: r.materials.map((m) => ({ ...m, id: uid() })),
                steps: { ...r.steps },
              })),
            })),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          return { plans: [copy, ...state.plans] };
        });
        return newId;
      },

      updateWeekOf: (id, weekOf) =>
        set((state) => ({
          plans: mapPlan(state, id, (p) => ({ ...p, weekOf })),
        })),

      addTimeBlock: (planId, time) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) => ({
            ...p,
            timeBlocks: [
              ...p.timeBlocks,
              { id: uid(), time, rows: [makeRow("", "independent")] },
            ],
          })),
        })),

      removeTimeBlock: (planId, blockId) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) => ({
            ...p,
            timeBlocks: p.timeBlocks.filter((b) => b.id !== blockId),
          })),
        })),

      updateTimeLabel: (planId, blockId, time) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) => ({ ...b, time })),
          ),
        })),

      addRow: (planId, blockId) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) => ({
              ...b,
              rows: [...b.rows, makeRow("", "independent")],
            })),
          ),
        })),

      removeRow: (planId, blockId, rowId) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) => ({
              ...b,
              rows: b.rows.filter((r) => r.id !== rowId),
            })),
          ),
        })),

      updateRow: (planId, blockId, rowId, patch) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) =>
              mapRow(b, rowId, (r) => ({ ...r, ...patch })),
            ),
          ),
        })),

      updateDayCell: (planId, blockId, rowId, day, patch) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) =>
              mapRow(b, rowId, (r) => ({
                ...r,
                days: { ...r.days, [day]: { ...r.days[day], ...patch } },
              })),
            ),
          ),
        })),

      updateScheduleCell: (day, studentId, slot, cell) =>
        set((state) => {
          const daySched = { ...state.masterSchedule[day] };
          const slots = [...(daySched[studentId] ?? Array(30).fill(null))];
          slots[slot] = cell;
          daySched[studentId] = slots;
          return {
            masterSchedule: { ...state.masterSchedule, [day]: daySched },
          };
        }),

      beginScheduleStroke: () =>
        set((state) => ({
          scheduleHistory: [
            ...state.scheduleHistory.slice(-49),
            state.masterSchedule,
          ],
        })),

      undoSchedule: () =>
        set((state) => {
          const prev = state.scheduleHistory[state.scheduleHistory.length - 1];
          if (!prev) return state;
          return {
            masterSchedule: prev,
            scheduleHistory: state.scheduleHistory.slice(0, -1),
          };
        }),

      copyDayContent: (planId, blockId, rowId, fromDay, toDays) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) =>
              mapRow(b, rowId, (r) => {
                const days = { ...r.days };
                const steps = { ...r.steps };
                for (const d of toDays) {
                  if (d === fromDay) continue;
                  days[d] = { ...r.days[fromDay], completed: false };
                  steps[d] = r.steps[fromDay];
                }
                return { ...r, days, steps };
              }),
            ),
          ),
        })),

      updateStudent: (id, patch) =>
        set((state) => ({
          students: state.students.map((s) =>
            s.id === id ? { ...s, ...patch } : s,
          ),
        })),

      addStudent: (name) =>
        set((state) => ({
          students: [
            ...state.students,
            {
              id: uid(),
              name,
              fullName: name,
              targets: { sped: 0, genEd: 0, speech: 0, ot: 0, pt: 0 },
              goals: [],
            },
          ],
        })),

      removeStudent: (id) =>
        set((state) => {
          const masterSchedule = { ...state.masterSchedule };
          for (const d of DAYS) {
            const { [id]: _removed, ...rest } = masterSchedule[d.key];
            masterSchedule[d.key] = rest;
          }
          return {
            students: state.students.filter((s) => s.id !== id),
            masterSchedule,
          };
        }),

      toggleAbsent: (planId, day, studentId) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) => {
            const current = p.absences?.[day] ?? [];
            const absences = {
              ...emptyAbsences(),
              ...p.absences,
              [day]: current.includes(studentId)
                ? current.filter((s) => s !== studentId)
                : [...current, studentId],
            };
            return { ...p, absences };
          }),
        })),

      setClassInfo: (text) => set({ classInfo: text }),

      restoreBackup: (data) =>
        set({
          plans: data.plans,
          students: data.students,
          masterSchedule: data.masterSchedule,
          classInfo: data.classInfo,
          scheduleHistory: [],
        }),
    }),
    {
      name: "lesson-plan-app",
      version: 3,
      partialize: (state) => ({
        plans: state.plans,
        students: state.students,
        masterSchedule: state.masterSchedule,
        classInfo: state.classInfo,
      }),
      migrate: (persisted: unknown) => {
        const state = persisted as Partial<PersistedState>;
        return {
          ...state,
          plans: (state.plans ?? []).map((p) => ({
            ...p,
            absences: { ...emptyAbsences(), ...p.absences },
            timeBlocks: p.timeBlocks.map((b) => ({
              ...b,
              rows: b.rows.map((r) =>
                migrateRow(r as unknown as Record<string, unknown>),
              ),
            })),
          })),
          // v3: students + master schedule + class info, seeded from the
          // Morse INT-R spreadsheet on first upgrade.
          students: state.students?.length ? state.students : seedStudents(),
          masterSchedule: state.masterSchedule ?? seedMasterSchedule(),
          classInfo: state.classInfo ?? MORSE_SEED.classInfo,
        } as PlanStore;
      },
    },
  ),
);
