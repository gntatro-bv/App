import { useCallback } from "react";
import { usePlanStore } from "./usePlanStore";
import type { SyncConfig } from "../lib/sync";
import {
  deleteGoalPhotos,
  pushGoalPhotos,
  isSealed,
  pushRoomState,
  type RoomScheduleBlock,
  type RoomState,
} from "../lib/sync";
import { absentIdsOn } from "../lib/absences";
import { todayISO } from "../lib/days";
import { dayKeyOf, effectiveDaySchedule, mergeStudentDay } from "../lib/scheduling";
import { serviceLabel } from "../lib/colors";
import { recentSamples } from "../lib/goalOrder";
import { MORSE_SEED } from "../lib/morseSeed";
import { entriesFor, specialsLabels } from "../lib/specials";
import { fmtTime } from "../lib/board";
import { slotRange } from "../lib/slots";

/**
 * A cheap fingerprint of one owner's photos. Only used to notice a
 * change, so speed matters and collision resistance does not.
 */
function photoHash(photos: string[]): string {
  let h = 0x811c9dc5;
  const joined = photos.join("\u0000");
  for (let i = 0; i < joined.length; i++) {
    h ^= joined.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${joined.length.toString(36)}.${(h >>> 0).toString(36)}`;
}

/** Photos out, a count in — what the para page gets in the room state. */
function stripPhotos<T extends { photos?: string[] }>(
  o: T,
): Omit<T, "photos"> & { photoCount?: number } {
  const { photos, ...rest } = o;
  return photos?.length ? { ...rest, photoCount: photos.length } : rest;
}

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
  const storedConfig = usePlanStore((s) => s.syncConfig);
  // A test schedule must never reach a para phone or the board. Blocking
  // it here covers every push path at once rather than trusting each
  // button to remember.
  const testing = !!usePlanStore((s) => s.activeScenarioId);
  // The teacher's off switch: nothing is sent while it is on.
  const paused = usePlanStore((s) => s.syncPaused);
  const students = usePlanStore((s) => s.students);
  const staff = usePlanStore((s) => s.staff);
  const plans = usePlanStore((s) => s.plans);
  const absentByDate = usePlanStore((s) => s.absentByDate);
  const paraHideScored = usePlanStore((s) => s.paraHideScored);
  const paraGoalOrder = usePlanStore((s) => s.paraGoalOrder);
  const masterSchedule = usePlanStore((s) => s.masterSchedule);
  const scheduleOverrides = usePlanStore((s) => s.scheduleOverrides);
  const specialsGrid = usePlanStore((s) => s.specialsGrid);
  const specialsDayByDate = usePlanStore((s) => s.specialsDayByDate);
  const scheduleNotes = usePlanStore((s) => s.scheduleNotes);
  const weekNotes = usePlanStore((s) => s.weekNotes);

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
      for (const b of mergeStudentDay(slots, st.id, MORSE_SEED.slotTimes, {
        keepAbsent: true,
      })) {
        blocks.push({
          time: b.time,
          startSlot: b.startSlot,
          student: st.name,
          activity: b.absent ? b.activity : (swap[b.startSlot] ?? b.activity),
          staff: nameOfStaff(b.staffId),
          service: b.service ? serviceLabel[b.service] : undefined,
          ...(b.absent ? { absent: true } : {}),
        });
      }
    }
    blocks.sort((a, b) => a.startSlot - b.startSlot);
    const staffColors = Object.fromEntries(staff.map((s) => [s.name, s.color]));
    // Only today's, from both lists: the standing note for today's
    // weekday and whatever was written on today's date. A board showing
    // next Thursday's meeting all week is worse than showing none.
    //
    // Where the two overlap the DATE wins, the way the grid draws it —
    // a note on one Wednesday is the teacher saying what happens
    // instead this week.
    const weekday = dayKeyOf(date);
    const standing = weekday ? (weekNotes[weekday] ?? []) : [];
    const dated = scheduleNotes[date] ?? [];
    const taken = new Set<number>();
    for (const n of dated)
      for (let i = n.from; i <= n.to; i++) taken.add(i);
    const notes = [
      ...standing.filter((n) => {
        for (let i = n.from; i <= n.to; i++) if (taken.has(i)) return false;
        return true;
      }),
      ...dated,
    ]
      .sort((a, b) => a.from - b.from)
      .map((n) => ({
        time: `${fmtTime(slotRange(n.from)[0])}-${fmtTime(slotRange(n.to)[1])}`,
        text: n.text,
        who: (n.staffIds ?? []).map(nameOfStaff).filter(Boolean) as string[],
      }));
    return {
      date,
      blocks: blocks.map(({ startSlot: _s, ...rest }) => rest),
      staffColors,
      ...(notes.length ? { notes } : {}),
    };
  }, [masterSchedule, scheduleNotes, scheduleOverrides, specialsDayByDate, specialsGrid, staff, students, weekNotes]);

  const buildRoomState = useCallback(
    (pinFallback = ""): RoomState => {
      // The teacher is on the list too: scoring from the para page is
      // quicker than the Data Tracker, and their own name is how those
      // entries come back tagged. Teacher first, then the paras in order.
      const people = staff
        .filter((s) => s.active)
        .sort((a, b) => Number(!!b.isTeacher) - Number(!!a.isTeacher));
      return {
        pin: storedConfig?.pin ?? pinFallback,
        // Travels with the room so the para page can name who to go ask.
        teacherName: staff.find((s) => s.isTeacher)?.name,
        sessionEpoch: storedConfig?.sessionEpoch ?? 0,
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
                // Counted here rather than on the phone: the para page
                // is never sent a child's score history, only the goal.
                const samples = recentSamples(st.data?.[g.id], todayISO());
                // Photos are the one thing that does NOT travel here —
                // they are 99% of the bytes and the board never reads
                // them. They come down per goal when a ⓘ sheet opens.
                return { ...stripPhotos(g), lastAssessed, recentSamples: samples };
              }),
            pt:
              st.ptEnabled && st.ptItems?.length
                ? st.ptItems.map(stripPhotos)
                : undefined,
            ot:
              st.otEnabled && st.otItems?.length
                ? st.otItems.map(stripPhotos)
                : undefined,
            slp:
              st.slpEnabled && st.slpItems?.length
                ? st.slpItems.map(stripPhotos)
                : undefined,
          })),
        pushedAt: new Date().toISOString(),
        hideScored: paraHideScored,
        goalOrder: paraGoalOrder,
        absentToday: absentIdsOn(todayISO(), plans, absentByDate),
        schedule: buildSchedule(),
      };
    },
    [
      absentByDate,
      buildSchedule,
      paraGoalOrder,
      paraHideScored,
      plans,
      staff,
      students,
      storedConfig,
    ],
  );

  /**
   * A fingerprint of what the board shows that can change during the
   * day: today's schedule and who is absent today. The automatic sender
   * pushes whenever it differs from what was last sent, so ticking a child
   * absent reaches the board without anyone pressing Push.
   */
  const syncLine = useCallback(
    () =>
      JSON.stringify({
        schedule: buildSchedule(),
        absent: absentIdsOn(todayISO(), plans, absentByDate).sort(),
      }),
    [absentByDate, buildSchedule, plans],
  );

  /**
   * Send any photo whose row is missing or out of date, and clear the
   * row of anything whose photos were all deleted. Fingerprints of what
   * is already up there are kept in the store, so pushing twice in a row
   * uploads nothing — otherwise every push would re-send megabytes over
   * school wifi just to redraw the same board.
   */
  const pushPhotos = useCallback(async (override?: SyncConfig) => {
    // `override` is for the moment a new room is minted: the config is
    // not in the store yet, but its photos still have to go up.
    const syncConfig = override ?? storedConfig;
    if (!isSealed(syncConfig)) return;
    const seen = usePlanStore.getState().photoSync;
    const next = { ...seen };
    const owners: { id: string; photos: string[] }[] = [];
    for (const st of students.filter((x) => !x.archived)) {
      for (const g of st.goals) owners.push({ id: g.id, photos: g.photos ?? [] });
      for (const it of [
        ...(st.ptItems ?? []),
        ...(st.otItems ?? []),
        ...(st.slpItems ?? []),
      ])
        owners.push({ id: it.id, photos: it.photos ?? [] });
    }
    for (const { id, photos } of owners) {
      const key = `${syncConfig.roomId}:${id}`;
      const hash = photos.length ? photoHash(photos) : "";
      if ((seen[key] ?? "") === hash) continue;
      // One owner failing (a huge photo, a flaky moment) must not stop
      // the rest: the room state itself is already up, and the next push
      // retries whatever is still unrecorded.
      try {
        if (photos.length) await pushGoalPhotos(syncConfig, id, photos);
        else await deleteGoalPhotos(syncConfig, id);
        if (hash) next[key] = hash;
        else delete next[key];
      } catch {
        delete next[key];
      }
    }
    usePlanStore.getState().setPhotoSync(next);
  }, [students, storedConfig]);

  /**
   * Delete every photo row belonging to a room being abandoned. Without
   * this the pictures outlive the link that was revoked: the row ids are
   * derived from the old room id, so whoever kept the old link could
   * still read them long after the room itself was deleted.
   */
  const dropPhotos = useCallback(
    async (cfg: SyncConfig, oldRoomId: string) => {
      const seen = usePlanStore.getState().photoSync;
      const next = { ...seen };
      const prefix = `${oldRoomId}:`;
      for (const key of Object.keys(seen)) {
        if (!key.startsWith(prefix)) continue;
        try {
          await deleteGoalPhotos({ ...cfg, roomId: oldRoomId }, key.slice(prefix.length));
        } catch {
          /* the room row is going anyway; a stray photo row is not worth
             failing the re-issue over */
        }
        delete next[key];
      }
      usePlanStore.getState().setPhotoSync(next);
    },
    [],
  );

  const push = useCallback(async () => {
    if (testing)
      throw new Error(
        "You're in a test schedule — switch back to the real one before pushing.",
      );
    if (!storedConfig) throw new Error("no room configured");
    if (paused) throw new Error("Cloud sync is turned off — turn it back on in Para sync first.");
    if (!isSealed(storedConfig))
      throw new Error(
        "Sync needs its security update first — open Settings → Para sync.",
      );
    await pushRoomState(storedConfig, buildRoomState());
    // Record what went up, so the automatic sender knows the room is
    // current and does not re-send it on the next page load.
    usePlanStore.getState().setScheduleSync(syncLine());
    // After the room state, never before: paras get a working page even
    // if the pictures are still going up.
    await pushPhotos();
  }, [buildRoomState, paused, pushPhotos, storedConfig, syncLine, testing]);

  return {
    ready: isSealed(storedConfig) && !testing && !paused,
    /** Why pushing is unavailable, when it is. */
    blocked: testing
      ? ("test-schedule" as const)
      : paused
        ? ("paused" as const)
        : storedConfig && !isSealed(storedConfig)
        ? ("needs-upgrade" as const)
        : null,
    push,
    pushPhotos,
    dropPhotos,
    buildRoomState,
    buildSchedule,
    syncLine,
  };
}
