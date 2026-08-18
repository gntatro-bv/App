import { useCallback } from "react";
import { usePlanStore } from "./usePlanStore";
import {
  pushRoomState,
  type RoomScheduleBlock,
  type RoomState,
} from "../lib/sync";
import { absentIdsOn } from "../lib/absences";
import { todayISO } from "../lib/days";
import { effectiveDaySchedule, mergeStudentDay } from "../lib/scheduling";
import { serviceLabel } from "../lib/colors";
import { MORSE_SEED } from "../lib/morseSeed";
import { entriesFor, specialsLabels } from "../lib/specials";

/**
 * Building and sending what paras see. This lives outside the Sync panel
 * because the Program Schedule pushes too: the schedule is the thing that
 * changes most often, and walking back to Settings to send it was the
 * step that got forgotten.
 *
 * `ready` is false until the room is configured — there is nowhere to
 * push to, and the caller should say so rather than fail silently.
 */
export function usePushRoom() {
  const syncConfig = usePlanStore((s) => s.syncConfig);
  const students = usePlanStore((s) => s.students);
  const staff = usePlanStore((s) => s.staff);
  const plans = usePlanStore((s) => s.plans);
  const paraHideScored = usePlanStore((s) => s.paraHideScored);
  const masterSchedule = usePlanStore((s) => s.masterSchedule);
  const scheduleOverrides = usePlanStore((s) => s.scheduleOverrides);
  const specialsGrid = usePlanStore((s) => s.specialsGrid);
  const specialsDayByDate = usePlanStore((s) => s.specialsDayByDate);

  /** Today's schedule (its per-date override if one exists, else the
   * default weekday), names resolved, tagged with today's date. */
  const buildSchedule = useCallback((): RoomState["schedule"] => {
    const date = todayISO();
    const nameOfStaff = (id?: string) =>
      id ? staff.find((s) => s.id === id)?.name : undefined;
    const day = effectiveDaySchedule(masterSchedule, scheduleOverrides, date);
    const roster = students.filter((st) => !st.archived);
    const rotation = specialsDayByDate[date];
    const blocks: (RoomScheduleBlock & { startSlot: number })[] = [];
    for (const st of roster) {
      const slots = day?.[st.id];
      if (!slots) continue;
      // Paras get what the child actually has, not the word "Specials".
      const swap =
        rotation === undefined
          ? {}
          : specialsLabels(
              slots,
              entriesFor(specialsGrid, rotation, st.id),
              rotation === "",
            );
      for (const b of mergeStudentDay(slots, st.id, MORSE_SEED.slotTimes)) {
        blocks.push({
          time: b.time,
          startSlot: b.startSlot,
          student: st.name,
          activity: swap[b.startSlot] ?? b.activity,
          staff: nameOfStaff(b.staffId),
          service: b.service ? serviceLabel[b.service] : undefined,
        });
      }
    }
    blocks.sort((a, b) => a.startSlot - b.startSlot);
    const staffColors = Object.fromEntries(staff.map((s) => [s.name, s.color]));
    return {
      date,
      blocks: blocks.map(({ startSlot: _s, ...rest }) => rest),
      staffColors,
    };
  }, [masterSchedule, scheduleOverrides, specialsDayByDate, specialsGrid, staff, students]);

  const buildRoomState = useCallback(
    (pinFallback = ""): RoomState => {
      // The teacher is on the list too: scoring from the para page is
      // quicker than the Data Tracker, and their own name is how those
      // entries come back tagged. Teacher first, then the paras in order.
      const people = staff
        .filter((s) => s.active)
        .sort((a, b) => Number(!!b.isTeacher) - Number(!!a.isTeacher));
      return {
        pin: syncConfig?.pin ?? pinFallback,
        // Travels with the room so the para page can name who to go ask.
        teacherName: staff.find((s) => s.isTeacher)?.name,
        sessionEpoch: syncConfig?.sessionEpoch ?? 0,
        paras: people.map((s) => s.name),
        paraPins: Object.fromEntries(
          people
            .filter((s) => s.pin?.trim())
            .map((s) => [s.name, s.pin!.trim()]),
        ),
        students: students
          .filter((st) => !st.archived)
          .map((st) => ({
            id: st.id,
            name: st.name,
            teacher: st.teacher,
            // Drop teacher-only goals; tag each with when it was last
            // assessed so the para page can float the least-recently-scored
            // goal to the top.
            goals: st.goals
              // Timed counts are teacher-run with the in-app timer; they
              // never go to the para page even without the "me only" box.
              .filter((g) => !g.teacherOnly && g.type !== "count")
              .map((g) => {
                const dates = Object.keys(st.data?.[g.id] ?? {}).sort();
                const lastAssessed =
                  dates.length > 0 ? dates[dates.length - 1] : undefined;
                return { ...g, lastAssessed };
              }),
            pt: st.ptEnabled && st.ptItems?.length ? st.ptItems : undefined,
            ot: st.otEnabled && st.otItems?.length ? st.otItems : undefined,
            slp: st.slpEnabled && st.slpItems?.length ? st.slpItems : undefined,
          })),
        pushedAt: new Date().toISOString(),
        hideScored: paraHideScored,
        absentToday: absentIdsOn(todayISO(), plans),
        schedule: buildSchedule(),
      };
    },
    [buildSchedule, paraHideScored, plans, staff, students, syncConfig],
  );

  const push = useCallback(async () => {
    if (!syncConfig) throw new Error("no room configured");
    await pushRoomState(syncConfig, buildRoomState());
  }, [buildRoomState, syncConfig]);

  return { ready: !!syncConfig, push, buildRoomState, buildSchedule };
}
