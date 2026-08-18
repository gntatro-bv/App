import { useCallback, useEffect, useState } from "react";
import { decodeParaConfig, fetchRoomState, type RoomState } from "../lib/sync";
import { fmtWhen, todayISO } from "../lib/days";
import { formatDate } from "../lib/scheduling";
import { textOn } from "../lib/colors";
import { fmtTime, layoutBoard } from "../lib/board";
import { DEMO } from "../lib/demo";

type Cfg = { url: string; anonKey: string; roomId: string };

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
    return m ? decodeParaConfig(m[1]) : null;
  });
  const [room, setRoom] = useState<RoomState | null>(null);
  const [error, setError] = useState("");
  const [fetchedAt, setFetchedAt] = useState<string>("");
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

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
  const colors = sched?.staffColors ?? {};

  // Columns = students (roster order); rows = one shared time axis, with
  // long blocks spanning the rows they cover.
  const cols = room.students.map((s) => s.name);
  const teacherOf: Record<string, string | undefined> = Object.fromEntries(
    room.students.map((s) => [s.name, s.teacher]),
  );
  const { rows, cells } = layoutBoard(blocks, cols, (b) => b.student);

  const halfStart = Math.floor((now.getHours() * 60 + now.getMinutes()) / 30) * 30;
  const liveRow = (row: { from: number; to: number }) =>
    row.from < halfStart + 30 && row.to > halfStart;

  const absentIds =
    room.pushedAt?.slice(0, 10) === today ? room.absentToday ?? [] : [];
  const absentNames = new Set(
    room.students.filter((s) => absentIds.includes(s.id)).map((s) => s.name),
  );

  return (
    <div className="mx-auto max-w-6xl p-3">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold">
          🗓 Today's Schedule{" "}
          <span className="text-base font-normal text-slate-500">
            · {formatDate(today)}
          </span>
        </h1>
        <span className="text-xs text-slate-400">
          View only · auto-updates
          {fetchedAt ? ` · refreshed ${fmtWhen(fetchedAt)}` : ""}
        </span>
      </header>

      {absentNames.size > 0 && (
        <p className="mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800">
          🚌 Absent today: {[...absentNames].join(", ")}
        </p>
      )}

      {!fresh || rows.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-500">
          {fresh
            ? "No schedule for today."
            : room.teacherName
              ? `Tell ${room.teacherName} to push the button.`
              : "Today's schedule hasn't been pushed yet — ask the teacher to push it."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-800 text-white">
                <th className="sticky left-0 z-10 border border-slate-700 bg-slate-800 p-1.5">
                  Time
                </th>
                {cols.map((c) => (
                  <th
                    key={c}
                    className={`border border-slate-700 p-1.5 ${
                      absentNames.has(c) ? "text-slate-400 line-through" : ""
                    }`}
                  >
                    {c}
                    {absentNames.has(c) ? " · abs" : ""}
                    {teacherOf[c] && (
                      <div className="text-[10px] font-normal text-slate-300">
                        {teacherOf[c]}
                      </div>
                    )}
                  </th>
                ))}
                {/* Times again on the right: on a wide board the left
                    column is a long way from the last student. */}
                <th className="border border-slate-700 p-1.5">Time</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => {
                const live = liveRow(row);
                return (
                <tr key={row.from} className={live ? "bg-slate-300" : ""}>
                  <td
                    className={`sticky left-0 z-10 whitespace-nowrap border border-slate-200 p-1.5 text-center tabular-nums ${
                      live
                        ? "bg-slate-300 font-bold text-slate-900"
                        : "bg-slate-50 font-medium"
                    }`}
                  >
                    {fmtTime(row.from)}–{fmtTime(row.to)}
                  </td>
                  {cols.map((c) => {
                    const cell = cells.get(c)?.get(ri);
                    // null = a block from an earlier row is still covering
                    // this column, so this row contributes no <td>.
                    if (cell === null) return null;
                    if (!cell)
                      return (
                        <td
                          key={c}
                          className="border border-slate-200 p-1 text-center align-middle leading-tight"
                        />
                      );
                    return (
                      <td
                        key={c}
                        rowSpan={cell.span}
                        // h-px lets the inner h-full resolve: the row
                        // layout gives the cell its real height, and the
                        // block then stretches to fill it rather than
                        // floating as a chip with dead space around it.
                        className="h-px border border-slate-200 p-1 text-center align-middle leading-tight"
                      >
                        <div className="flex h-full flex-col gap-1">
                        {cell.blocks.map((b, i) => {
                          const bg = b.staff ? colors[b.staff] : undefined;
                          return (
                            <div
                              key={i}
                              className="flex flex-1 flex-col justify-center rounded px-1 py-0.5"
                              style={
                                bg
                                  ? { background: bg, color: textOn(bg) }
                                  : undefined
                              }
                            >
                              <div className="font-semibold">{b.activity}</div>
                              {(b.staff || b.service) && (
                                <div className="text-[10px] opacity-80">
                                  {b.service ? `${b.service} · ` : ""}
                                  {b.staff}
                                </div>
                              )}
                            </div>
                          );
                        })}
                        </div>
                      </td>
                    );
                  })}
                  <td
                    className={`whitespace-nowrap border border-slate-200 p-1.5 text-center tabular-nums ${
                      live
                        ? "bg-slate-300 font-bold text-slate-900"
                        : "bg-slate-50 font-medium"
                    }`}
                  >
                    {fmtTime(row.from)}–{fmtTime(row.to)}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
