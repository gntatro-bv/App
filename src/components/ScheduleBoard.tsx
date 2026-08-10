import { useCallback, useEffect, useState } from "react";
import {
  decodeParaConfig,
  fetchRoomState,
  type RoomScheduleBlock,
  type RoomState,
} from "../lib/sync";
import { fmtWhen, todayISO } from "../lib/days";
import { boardLayout, formatDate } from "../lib/scheduling";
import { textOn } from "../lib/colors";

type Cfg = { url: string; anonKey: string; roomId: string };

/**
 * A no-login, view-only board of today's schedule — students as columns,
 * time down the side, cells tinted by covering staff. Open the link and
 * leave it up; it re-fetches every minute (and on focus), so pushes from
 * the teacher land automatically through the day.
 *
 * The board owns the whole window: the name row and the time column stay
 * pinned while the day scrolls under them, so you can always tell whose
 * column you're reading.
 */
export function ScheduleBoard() {
  const [cfg] = useState<Cfg | null>(() => {
    const m = window.location.hash.match(/[?&]c=([^&]+)/);
    return m ? decodeParaConfig(m[1]) : null;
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
    const timer = setInterval(load, 60_000);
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

  // Columns = students (roster order). Rows come from the block
  // boundaries, so a 9:00–10:00 block spans the quarter-hour rows other
  // students are busy in rather than claiming a row of its own.
  const cols = room.students.map((s) => s.name);
  const layout = boardLayout(blocks, cols, (b) => b.student);
  // Per column: row index → the cell that starts there. Rows in between
  // are covered by an earlier cell's rowSpan and emit no <td>.
  const cellStartingAt = layout.columns.map((cells) => {
    const byRow = new Map<number, (typeof cells)[number]>();
    let r = 0;
    for (const cell of cells) {
      byRow.set(r, cell);
      r += cell.span;
    }
    return byRow;
  });

  const absentIds =
    room.pushedAt?.slice(0, 10) === today ? room.absentToday ?? [] : [];
  const absentNames = new Set(
    room.students.filter((s) => absentIds.includes(s.id)).map((s) => s.name),
  );

  /** Rows for blocks whose time couldn't be read — listed under the grid
   * so nothing pushed for today goes missing. */
  const leftoverTimes = [...new Set(layout.unplaced.map((b) => b.time))];

  const headCell =
    "sticky top-0 z-20 border-b border-r border-slate-600 bg-slate-800 p-1.5";
  const timeCell =
    "sticky left-0 z-10 whitespace-nowrap border-b border-r border-slate-200 " +
    "bg-slate-50 p-1.5 text-center font-medium tabular-nums";

  return (
    <div className="mx-auto flex h-full max-w-[110rem] flex-col p-3">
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

      {!fresh || layout.rows.length + leftoverTimes.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-500">
          {fresh
            ? "No schedule for today."
            : "Today's schedule hasn't been pushed yet — ask the teacher to push it."}
        </p>
      ) : (
        // The table scrolls inside this box rather than the page, which is
        // what lets the header row and the time column stay put.
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-300 bg-white">
          <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
            <thead>
              <tr className="bg-slate-800 text-white">
                <th scope="col" className={`${headCell} left-0 z-30 w-20`}>
                  Time
                </th>
                {cols.map((c) => (
                  <th
                    key={c}
                    scope="col"
                    className={`${headCell} min-w-[7rem] ${
                      absentNames.has(c) ? "text-slate-400 line-through" : ""
                    }`}
                  >
                    {c}
                    {absentNames.has(c) ? " · abs" : ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {layout.rows.map((row, r) => (
                <tr key={row.start}>
                  <th scope="row" className={timeCell}>
                    {row.label}
                  </th>
                  {cols.map((c, col) => {
                    const cell = cellStartingAt[col].get(r);
                    if (!cell) return null; // covered by a rowSpan above
                    return (
                      <Cell
                        key={c}
                        cell={cell}
                        colors={colors}
                        absent={absentNames.has(c)}
                      />
                    );
                  })}
                </tr>
              ))}
              {leftoverTimes.map((t) => (
                <tr key={`x-${t}`}>
                  <th scope="row" className={timeCell}>
                    {t}
                  </th>
                  {cols.map((c) => (
                    <Cell
                      key={c}
                      cell={{
                        span: 1,
                        blocks: layout.unplaced.filter(
                          (b) => b.time === t && b.student === c,
                        ),
                      }}
                      colors={colors}
                      absent={absentNames.has(c)}
                    />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** One block cell. A single block colors the whole cell so a long one
 * reads as one unbroken bar down the column. */
function Cell({
  cell,
  colors,
  absent,
}: {
  cell: { span: number; blocks: RoomScheduleBlock[] };
  colors: Record<string, string>;
  absent: boolean;
}) {
  const solo = cell.blocks.length === 1 ? cell.blocks[0] : null;
  const soloBg = solo?.staff ? colors[solo.staff] : undefined;
  return (
    <td
      rowSpan={cell.span}
      className={`border-b border-r border-slate-200 p-1 text-center align-middle leading-tight ${
        absent ? "opacity-40" : ""
      }`}
      style={soloBg ? { background: soloBg, color: textOn(soloBg) } : undefined}
    >
      {cell.blocks.map((b, i) => {
        const bg = solo ? undefined : b.staff ? colors[b.staff] : undefined;
        return (
          <div
            key={i}
            className={solo ? "" : "mb-0.5 rounded px-1 py-0.5 last:mb-0"}
            style={bg ? { background: bg, color: textOn(bg) } : undefined}
          >
            <div className="font-semibold">{b.activity}</div>
            {(b.staff || b.service) && (
              <div className="text-[10px] opacity-80">
                {[b.service, b.staff].filter(Boolean).join(" · ")}
              </div>
            )}
          </div>
        );
      })}
    </td>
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
