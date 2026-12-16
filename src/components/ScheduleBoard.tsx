import { rememberDeviceHome } from "../lib/deviceHome";
import { useCallback, useEffect, useState } from "react";
import { decodeParaConfig, fetchRoomState, type LinkConfig, type RoomState } from "../lib/sync";
import { fmtWhen, todayISO } from "../lib/days";
import { formatDate } from "../lib/scheduling";
import { ScheduleGrid } from "./ScheduleGrid";
import { DEMO } from "../lib/demo";

type Cfg = LinkConfig;

/**
 * A no-login, view-only board of today's schedule — students as columns,
 * time down the side, cells tinted by covering staff. Open the link and
 * leave it up; it re-fetches every minute (and on focus), so pushes from
 * the teacher land automatically through the day.
 */
export function ScheduleBoard() {
  const [cfg] = useState<Cfg | null>(() => {
    // The demo has no room to encode a link for; fetchRoomState serves it
    // from local storage, so any config will do to get past this gate.
    if (DEMO) return { url: "demo", anonKey: "demo", roomId: "demo" };
    const m = window.location.hash.match(/[?&]c=([^&]+)/);
    // These screens open the wall copy of the room, so the link has to
    // carry the view key; one from before encryption carries nothing.
    const parsed = m ? decodeParaConfig(m[1]) : null;
    const decoded = parsed?.viewKey ? parsed : null;
    // Remember the link, so an installed icon comes back here rather
    // than to the teacher's app with the config stripped off the hash.
    if (decoded) rememberDeviceHome(window.location.hash);
    return decoded;
  });
  const [room, setRoom] = useState<RoomState | null>(null);
  const [error, setError] = useState("");
  const [fetchedAt, setFetchedAt] = useState<string>("");
  const load = useCallback(async () => {
    if (!cfg) return;
    try {
      const state = await fetchRoomState(cfg);
      if (state) {
        setRoom(state);
        setFetchedAt(new Date().toISOString());
        setError("");
      } else {
        setError("This room isn't live yet — ask the teacher to push.");
      }
    } catch {
      setError("Couldn't reach the server. Retrying…");
    }
  }, [cfg]);

  useEffect(() => {
    load();
    // Five minutes, not one. A wall schedule changes when the teacher
    // pushes it — a handful of times a day — and this board is the thing
    // most likely to be left open from 8:40 to 3:45, so its poll rate is
    // multiplied by every hour it hangs there. Focus still refetches, so
    // walking up to the screen gets you the current version anyway.
    const timer = setInterval(load, 5 * 60_000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  if (!cfg) {
    return (
      <Shell>
        <p className="text-center text-slate-600">
          This board needs the link from the teacher — open it exactly as
          it was sent.
        </p>
      </Shell>
    );
  }
  if (!room) {
    return (
      <Shell>
        <p className="text-center text-slate-500">{error || "Loading…"}</p>
      </Shell>
    );
  }

  const today = todayISO();
  const sched = room.schedule;
  const fresh = sched?.date === today;
  const blocks = fresh ? sched!.blocks : [];
  const notes = fresh ? (sched!.notes ?? []) : [];
  const colors = sched?.staffColors ?? {};

  const absentIds =
    room.pushedAt?.slice(0, 10) === today ? room.absentToday ?? [] : [];
  const absentNames = new Set(
    room.students.filter((s) => absentIds.includes(s.id)).map((s) => s.name),
  );

  return (
    // No max width: this is a wall, and a board centred inside 1152px
    // left a third of a SMART board empty while the class scrolled off
    // the side of it.
    // The chrome above the grid is kept deliberately small: every pixel
    // it takes is a pixel of height the schedule cannot use, and the
    // schedule is the thing being read from the back of the room.
    <div className="w-full px-2 pt-1.5">
      <header className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-base font-bold">
          🗓 Today's Schedule{" "}
          <span className="text-sm font-normal text-slate-500">
            · {formatDate(today)}
          </span>
        </h1>
        <span className="text-xs text-slate-400">
          View only · auto-updates
          {fetchedAt ? ` · refreshed ${fmtWhen(fetchedAt)}` : ""}
        </span>
      </header>

      {absentNames.size > 0 && (
        <p className="mb-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-sm font-medium text-amber-800">
          🚌 Absent today: {[...absentNames].join(", ")}
        </p>
      )}

      {!fresh || blocks.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-500">
          {fresh
            ? "No schedule for today."
            : room.teacherName
              ? `Tell ${room.teacherName} to push the button.`
              : "Today's schedule hasn't been pushed yet — ask the teacher to push it."}
        </p>
      ) : (
        <ScheduleGrid
          blocks={blocks}
          students={room.students}
          colors={colors}
          absentNames={absentNames}
          notes={notes}
          fit
        />
      )}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md p-6">
      <h1 className="mb-6 text-center text-2xl font-bold">🗓 Today's Schedule</h1>
      {children}
    </div>
  );
}
