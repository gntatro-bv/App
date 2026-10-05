import type {
  DayKey,
  MasterSchedule,
  ScheduleCell,
  Service,
  StaffMember,
  StaffTime,
  Student,
} from "../types";
import { DAYS, SERVICES, slotMinutes, SLOT_COUNT } from "../types";
import { serviceLabel } from "./colors";
import { minutesDashboard } from "./minutes";
import { MORSE_SEED } from "./morseSeed";
import { isLockOnly } from "./scheduling";

/**
 * Everything that can be checked about a week by arithmetic alone.
 *
 * These are the passes that were being run by hand against exported JSON
 * — worked lunches, an adult in two rooms at once, blocks with nobody on
 * them, minutes that count toward nothing. None of it needs judgement,
 * so none of it needs a person (or a language model) in the loop: it can
 * run on the live grid, instantly, without anything leaving the device.
 *
 * It reads whichever week is live, so it checks a test schedule exactly
 * as it checks the real one.
 */

export type Severity = "problem" | "warning" | "note";

export interface Finding {
  id: string;
  severity: Severity;
  /** Grouping for the page. */
  kind: string;
  title: string;
  detail: string;
  /** Where to look: days and times, already formatted. */
  where?: string;
}

/** Contractual minimums per day. Paras marked noLunch are exempt. */
export const TEACHER_LUNCH = 30;
export const TEACHER_PLAN = 60;
export const PARA_LUNCH = 30;

/** Minutes in one school week — 425 a day. */
export const WEEK_MINUTES = 2125;

/** Related services are delivered by outside providers who are not on the
 * staff list, so an empty staff box there is expected, not a hole. */
const PROVIDER_SERVICES = new Set(["speech", "ot", "pt"]);

const dayLabel: Record<DayKey, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
};

const timeOf = (slot: number) => MORSE_SEED.slotTimes[slot] ?? `slot ${slot}`;

/** "RR/Lunch" and "Lunch 12:30-1:00" are the same place as "Lunch". */
function baseActivity(a?: string): string {
  return String(a ?? "")
    .replace(/^RR\s*\/\s*/i, "")
    .replace(/\s*\d{1,2}:\d{2}.*$/, "")
    .trim()
    .toLowerCase();
}

const cellsOf = (
  schedule: MasterSchedule,
  day: DayKey,
  studentId: string,
): (ScheduleCell | null)[] => schedule[day]?.[studentId] ?? [];

/** Consecutive slots read as one span: "9:30-10:00", not two labels. */
function spanLabel(slots: number[]): string {
  if (!slots.length) return "";
  const parts: string[] = [];
  let start = slots[0];
  let prev = slots[0];
  const flush = () => {
    const from = timeOf(start).split("-")[0];
    const to = timeOf(prev).split("-")[1] ?? timeOf(prev);
    parts.push(from === to ? from : `${from}-${to}`);
  };
  for (const s of slots.slice(1)) {
    if (s === prev + 1) { prev = s; continue; }
    flush();
    start = s;
    prev = s;
  }
  flush();
  return parts.join(", ");
}

/** Condense ["Mon","Tue","Wed","Thu","Fri"] to "every day". */
function whenLabel(days: DayKey[]): string {
  const uniq = [...new Set(days)];
  if (uniq.length === 5) return "every day";
  return uniq.map((d) => dayLabel[d]).join(", ");
}

export interface CheckInput {
  students: Student[];
  staff: StaffMember[];
  schedule: MasterSchedule;
  staffTime: StaffTime;
}

/**
 * Who each adult is holding at one moment, grouped by what they are
 * doing. One group = a group session; more than one = two places at once.
 */
/**
 * Who each adult is with at one moment, grouped by WHERE that is.
 *
 * The service tag is the only thing on a block that says which room it
 * happens in: INT-R is this classroom, Gen Ed is somebody else's,
 * Extracurricular is elsewhere again, and speech, OT and PT are with an
 * outside provider. An adult on two of those at once cannot be in both.
 *
 * Two children under the same tag are a GROUP, however differently their
 * blocks are named — running Math with one and Reading with another at
 * the same table is an ordinary morning, and flagging it buried the real
 * clashes. Activities are still listed, so a clash says what the two
 * things were; they just do not decide it.
 *
 * Untagged blocks are left out. Nothing says where they are, so a guess
 * would only be a guess — and "Counts toward nothing" already names them.
 */
function assignmentsAt(
  { students, schedule }: Pick<CheckInput, "students" | "schedule">,
  day: DayKey,
  slot: number,
): Map<string, Map<string, { label: string; kids: string[] }>> {
  const byStaff = new Map<
    string,
    Map<string, { label: string; kids: string[] }>
  >();
  for (const st of students) {
    const cell = cellsOf(schedule, day, st.id)[slot];
    if (!cell || cell.absent || !cell.staffId) continue;
    if (!cell.service) continue;
    const groups =
      byStaff.get(cell.staffId) ??
      new Map<string, { label: string; kids: string[] }>();
    const seen = groups.get(cell.service);
    const activity = cell.activity?.trim() || "(blank)";
    const activities = new Set(seen ? seen.label.split(" / ") : []);
    activities.add(activity);
    groups.set(cell.service, {
      label: [...activities].join(" / "),
      kids: [...(seen?.kids ?? []), st.name],
    });
    byStaff.set(cell.staffId, groups);
  }
  return byStaff;
}

export function runChecks(input: CheckInput): Finding[] {
  const { students: all, staff, schedule, staffTime } = input;
  const students = all.filter((s) => !s.archived);
  const out: Finding[] = [];
  const staffById = new Map(staff.map((p) => [p.id, p]));
  const nameOf = (id: string) => staffById.get(id)?.name ?? "someone removed";

  // --- an adult marked on a break while still holding children ---------
  for (const p of staff) {
    const hits: DayKey[] = [];
    const times = new Set<string>();
    let kids = new Set<string>();
    for (const d of DAYS) {
      const strip = staffTime[d.key]?.[p.id] ?? [];
      strip.forEach((brk, slot) => {
        if (!brk) return;
        const held = students.filter((st) => {
          const c = cellsOf(schedule, d.key, st.id)[slot];
          return c && !c.absent && c.staffId === p.id;
        });
        if (!held.length) return;
        hits.push(d.key);
        times.add(timeOf(slot));
        held.forEach((st) => kids.add(st.name));
      });
    }
    if (hits.length)
      out.push({
        id: `worked-break:${p.id}`,
        severity: "problem",
        kind: "Breaks",
        title: `${p.name} is working through a break`,
        detail: `Marked as on a break while covering ${[...kids].join(", ")}.`,
        where: `${[...times].join(", ")} · ${whenLabel(hits)}`,
      });
  }

  // --- short of the contractual lunch / plan ---------------------------
  for (const p of staff) {
    if (!p.active) continue;
    const shortLunch: string[] = [];
    const shortPlan: string[] = [];
    for (const d of DAYS) {
      const strip = staffTime[d.key]?.[p.id] ?? [];
      let lunch = 0;
      let plan = 0;
      strip.forEach((brk, slot) => {
        if (brk === "lunch") lunch += slotMinutes(slot);
        if (brk === "plan") plan += slotMinutes(slot);
      });
      const needLunch = p.isTeacher ? TEACHER_LUNCH : PARA_LUNCH;
      if (!p.noLunch && lunch < needLunch)
        shortLunch.push(`${dayLabel[d.key]} ${lunch}/${needLunch}`);
      if (p.isTeacher && plan < TEACHER_PLAN)
        shortPlan.push(`${dayLabel[d.key]} ${plan}/${TEACHER_PLAN}`);
    }
    if (shortLunch.length)
      out.push({
        id: `short-lunch:${p.id}`,
        severity: "problem",
        kind: "Breaks",
        title: `${p.name} is short of lunch`,
        detail: shortLunch.join(" · "),
      });
    if (shortPlan.length)
      out.push({
        id: `short-plan:${p.id}`,
        severity: "problem",
        kind: "Breaks",
        title: `${p.name} is short of plan time`,
        detail: shortPlan.join(" · "),
      });
  }

  // --- one adult, two places at the same moment ------------------------
  const clashes = new Map<string, { days: DayKey[]; detail: string }>();
  for (const d of DAYS)
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      for (const [staffId, groups] of assignmentsAt(input, d.key, slot)) {
        if (groups.size < 2) continue;
        const key = `${staffId}@${slot}`;
        const detail = [...groups.entries()]
          .map(
            ([service, g]) =>
              `${serviceLabel[service as Service] ?? service} — ${g.label} [${g.kids.join(", ")}]`,
          )
          .join("  vs  ");
        const seen = clashes.get(key);
        if (seen) seen.days.push(d.key);
        else clashes.set(key, { days: [d.key], detail });
      }
    }
  for (const [key, { days, detail }] of clashes) {
    const [staffId, slot] = key.split("@");
    out.push({
      id: `clash:${key}`,
      severity: "problem",
      kind: "Two places at once",
      title: `${nameOf(staffId)} at ${timeOf(Number(slot))}`,
      detail,
      where: whenLabel(days),
    });
  }

  // --- a block with a service but nobody on it -------------------------
  const holes = new Map<string, { days: DayKey[]; slots: Set<number> }>();
  for (const d of DAYS)
    for (const st of students) {
      const row = cellsOf(schedule, d.key, st.id);
      row.forEach((cell, slot) => {
        if (!cell || cell.absent || !cell.service || cell.staffId) return;
        if (cell.service === "genEdNS") return; // no support, by design
        if (PROVIDER_SERVICES.has(cell.service)) return;
        // Key on the block, not the slot: a 30-minute hole is one hole,
        // not two next to each other.
        const key = `${st.name}|${cell.activity ?? ""}`;
        const seen = holes.get(key) ?? { days: [], slots: new Set<number>() };
        seen.days.push(d.key);
        seen.slots.add(slot);
        holes.set(key, seen);
      });
    }
  for (const [key, { days, slots }] of holes) {
    const [student, activity] = key.split("|");
    const ordered = [...slots].sort((a, b) => a - b);
    const mins = ordered.reduce((a, i) => a + slotMinutes(i), 0);
    out.push({
      id: `unstaffed:${key}`,
      severity: "problem",
      kind: "Nobody assigned",
      title: `${student} — ${activity || "(blank)"}`,
      detail: `${spanLabel(ordered)} (${mins} min a day) with no adult on it.`,
      where: whenLabel(days),
    });
  }

  // --- an adult booked past the length of the week ---------------------
  for (const p of staff) {
    let busy = 0;
    for (const d of DAYS)
      for (let slot = 0; slot < SLOT_COUNT; slot++) {
        const on = students.some((st) => {
          const c = cellsOf(schedule, d.key, st.id)[slot];
          return c && !c.absent && c.staffId === p.id;
        });
        if (on) busy += slotMinutes(slot);
      }
    let brk = 0;
    for (const d of DAYS)
      (staffTime[d.key]?.[p.id] ?? []).forEach((v, slot) => {
        if (v) brk += slotMinutes(slot);
      });
    if (busy + brk > WEEK_MINUTES)
      out.push({
        id: `overbooked:${p.id}`,
        severity: "problem",
        kind: "Over-committed",
        title: `${p.name} is booked past the week`,
        detail: `${busy} min with children plus ${brk} min of break is ${
          busy + brk - WEEK_MINUTES
        } more than the ${WEEK_MINUTES}-minute week.`,
      });
    // Assigned work while switched off is the "5th Para" case: the
    // schedule leans on somebody who is not in the room.
    if (!p.active && busy > 0)
      out.push({
        id: `inactive-used:${p.id}`,
        severity: "problem",
        kind: "Over-committed",
        title: `${p.name} is switched off but still scheduled`,
        detail: `${busy} min a week is assigned to them. Either turn them back on or move the work.`,
      });
  }

  // --- painted time that counts toward nothing -------------------------
  for (const st of students) {
    let untagged = 0;
    const acts = new Map<string, number>();
    for (const d of DAYS)
      cellsOf(schedule, d.key, st.id).forEach((cell, slot) => {
        if (!cell || cell.absent || cell.service) return;
        // A lock on an empty slot is not painted time.
        if (isLockOnly(cell)) return;
        untagged += slotMinutes(slot);
        acts.set(
          cell.activity || "(blank)",
          (acts.get(cell.activity || "(blank)") ?? 0) + slotMinutes(slot),
        );
      });
    if (!untagged) continue;
    out.push({
      id: `untagged:${st.id}`,
      severity: "warning",
      kind: "Counts toward nothing",
      title: `${st.name} has ${untagged} min a week with no service`,
      detail: [...acts.entries()]
        .map(([a, m]) => `${a} ${m} min`)
        .join(" · "),
    });
  }

  // --- the same block tagged differently on different days -------------
  for (const st of students) {
    // Keyed on the SLOT as well as the activity. A child can legitimately
    // have Math as INT-R in the morning and Gen Ed after lunch; what is
    // suspicious is the same block on the same clock tagged one way on
    // Tuesday and another on Wednesday.
    const bySlot = new Map<
      string,
      { label: string; svc: Map<string, DayKey[]> }
    >();
    for (const d of DAYS)
      cellsOf(schedule, d.key, st.id).forEach((cell, slot) => {
        if (!cell || cell.absent || !cell.service) return;
        const act = baseActivity(cell.activity);
        if (!act) return;
        const key = `${slot}|${act}`;
        const seen = bySlot.get(key) ?? {
          label: cell.activity || "(blank)",
          svc: new Map<string, DayKey[]>(),
        };
        seen.svc.set(cell.service, [
          ...(seen.svc.get(cell.service) ?? []),
          d.key,
        ]);
        bySlot.set(key, seen);
      });
    for (const [key, { label, svc }] of bySlot) {
      if (svc.size < 2) continue;
      const slot = Number(key.split("|")[0]);
      out.push({
        id: `mixed-service:${st.id}:${key}`,
        severity: "warning",
        kind: "Tagged inconsistently",
        title: `${st.name} — "${label}" at ${timeOf(slot)}`,
        detail: [...svc.entries()]
          .map(
            ([s, days]) =>
              `${SERVICES.find((x) => x.key === s)?.label ?? s} on ${whenLabel(days)}`,
          )
          .join(" · "),
      });
    }
  }

  // --- minutes against the IEP targets ---------------------------------
  for (const row of minutesDashboard(students, schedule)) {
    const gaps = SERVICES.filter(
      (s) => (row.student.targets[s.key] ?? 0) > 0 && row.delta[s.key] < 0,
    );
    if (!gaps.length) continue;
    out.push({
      id: `minutes:${row.student.id}`,
      severity: row.worst === "short" ? "problem" : "warning",
      kind: "Minutes under target",
      title: `${row.student.name} is short`,
      detail: gaps
        .map((s) => `${s.label} ${row.delta[s.key]} min`)
        .join(" · "),
    });
  }

  const order: Severity[] = ["problem", "warning", "note"];
  return out.sort(
    (a, b) =>
      order.indexOf(a.severity) - order.indexOf(b.severity) ||
      a.kind.localeCompare(b.kind) ||
      a.title.localeCompare(b.title),
  );
}
