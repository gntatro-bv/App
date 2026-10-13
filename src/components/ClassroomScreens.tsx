import { useCallback, useEffect, useMemo, useRef } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { absentIdsOn } from "../lib/absences";
import { todayDayKey, todayISO } from "../lib/days";
import { effectiveDaySchedule } from "../lib/scheduling";
import type { ClassData } from "../lib/classData";
import { fetchAttendance, isSealed, pushAttendance } from "../lib/sync";
import { PhotoContext } from "./Face";
import { MorningMeeting } from "./MorningMeeting";
import { RotationBoard } from "./RotationBoard";

/**
 * The classroom screens as the teacher's own laptop runs them: straight
 * off the store, with attendance mirrored through the room so a tap on
 * the classroom device and a tap here are the same tap.
 */
function useLocalClassData(): ClassData {
  const students = usePlanStore((s) => s.students);
  const staff = usePlanStore((s) => s.staff);
  const master = usePlanStore((s) => s.masterSchedule);
  const overrides = usePlanStore((s) => s.scheduleOverrides);
  const plans = usePlanStore((s) => s.plans);
  const absentByDate = usePlanStore((s) => s.absentByDate);
  const presentByDate = usePlanStore((s) => s.presentByDate);
  const panels = usePlanStore((s) => s.meetingPanels);
  const rules = usePlanStore((s) => s.awayRules);
  const specialsDayByDate = usePlanStore((s) => s.specialsDayByDate);
  const studentPhotos = usePlanStore((s) => s.studentPhotos);
  const staffPhotos = usePlanStore((s) => s.staffPhotos);
  const signIn = usePlanStore((s) => s.signIn);
  const setAttendance = usePlanStore((s) => s.setAttendance);

  const today = todayISO();
  const day = todayDayKey();
  const schedule = useMemo(() => {
    const grid = effectiveDaySchedule(master, overrides, today) ?? master[day];
    return { [day]: grid } as typeof master;
  }, [master, overrides, today, day]);

  // Ids are unique across the two rosters, so one map serves every Face
  // on the screen — a child's and the adult running their group alike.
  const photos = useMemo(
    () => ({ ...studentPhotos, ...staffPhotos }),
    [studentPhotos, staffPhotos],
  );
  const absentIds = absentIdsOn(today, plans, absentByDate);
  const presentIds = presentByDate[today] ?? [];
  useAttendanceMirror(today, presentIds, absentByDate[today] ?? []);

  return {
    date: today,
    day,
    students,
    staff,
    schedule,
    absentIds,
    presentIds,
    specialsDay: specialsDayByDate[today] || undefined,
    panels,
    rules,
    photos,
    signIn: (id) => signIn(today, id),
    setAway: (id, away) => setAttendance(today, id, away),
  };
}

/**
 * Keep this device's attendance and the room's in step.
 *
 * The row is tiny and it is the only thing on these screens that has to
 * travel both ways, so it is polled on its own rather than folded into
 * the room state — which is pushed by hand a few times a day and would
 * make a sign-in wait for the teacher to press Push.
 *
 * Conflicts are settled by the clock: a remote row written after our own
 * last tap wins outright. With one classroom screen and one laptop that
 * is the honest answer, and it avoids a merge that could resurrect a
 * child the teacher has just sent home.
 */
function useAttendanceMirror(
  date: string,
  present: string[],
  away: string[],
): void {
  // Attendance only goes up from an encrypted room.
  const stored = usePlanStore((s) => s.syncConfig);
  const paused = usePlanStore((s) => s.syncPaused);
  const cfg = isSealed(stored) && !paused ? stored : null;
  const apply = usePlanStore((s) => s.applyAttendance);
  const lastLocal = useRef(0);
  const lastSent = useRef("");
  const first = useRef(true);

  const line = `${present.slice().sort().join(",")}|${away.slice().sort().join(",")}`;

  // Push whatever changed here, but never on the first render — that
  // would upload an empty day over a classroom screen that has been
  // taking attendance since 8:40.
  useEffect(() => {
    if (!cfg) return;
    if (first.current) {
      first.current = false;
      lastSent.current = line;
      return;
    }
    if (line === lastSent.current) return;
    lastSent.current = line;
    lastLocal.current = Date.now();
    void pushAttendance(cfg, {
      kind: "attendance",
      date,
      present,
      away,
      updatedAt: new Date().toISOString(),
    }).catch(() => {});
  }, [cfg, date, line, present, away]);

  const pull = useCallback(async () => {
    if (!cfg) return;
    try {
      const row = await fetchAttendance(cfg, date);
      if (!row) return;
      if (Date.parse(row.updatedAt) <= lastLocal.current) return;
      const remote = `${row.present.slice().sort().join(",")}|${row.away.slice().sort().join(",")}`;
      if (remote === lastSent.current) return;
      lastSent.current = remote;
      apply(date, { present: row.present, away: row.away });
    } catch {
      /* offline is fine — the laptop's own record still stands */
    }
  }, [cfg, date, apply]);

  useEffect(() => {
    if (!cfg) return;
    void pull();
    const t = setInterval(pull, 60_000);
    const onFocus = () => void pull();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [cfg, pull]);
}

function Shell({
  title,
  children,
  links,
}: {
  title: string;
  children: React.ReactNode;
  links: [string, string][];
}) {
  return (
    <div className="min-h-screen bg-slate-900 p-4 text-white">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">{title}</h1>
        <div className="flex items-center gap-2">
          {links.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="rounded bg-slate-700 px-3 py-1.5 text-sm font-semibold hover:bg-slate-600"
            >
              {label}
            </a>
          ))}
        </div>
      </header>
      {children}
    </div>
  );
}

export function ClassroomPage() {
  const data = useLocalClassData();
  return (
    <PhotoContext.Provider value={data.photos}>
      <Shell
        title="Good morning!"
        links={[
          ["#/rotations", "Rotations"],
          ["#/settings", "Settings"],
          ["#/", "Home"],
        ]}
      >
        <MorningMeeting data={data} />
      </Shell>
    </PhotoContext.Provider>
  );
}

export function RotationsPage() {
  const data = useLocalClassData();
  return (
    <PhotoContext.Provider value={data.photos}>
      {/* The rotation screen is laid out to the viewport, not to its
          contents — it is the whole of a wall. */}
      <div className="flex h-screen flex-col overflow-hidden bg-slate-900 p-3 text-white">
        <div className="mb-2 flex shrink-0 justify-end gap-2">
          <a
            href="#/classroom"
            className="rounded bg-slate-700 px-3 py-1.5 text-sm font-semibold hover:bg-slate-600"
          >
            Morning meeting
          </a>
          <a
            href="#/"
            className="rounded bg-slate-700 px-3 py-1.5 text-sm font-semibold hover:bg-slate-600"
          >
            Home
          </a>
        </div>
        <RotationBoard data={data} />
      </div>
    </PhotoContext.Provider>
  );
}

/** Exported for the linked classroom screen, which supplies its own data. */
export { Shell as ClassShell };
