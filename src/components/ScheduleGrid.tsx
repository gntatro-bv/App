import { useEffect, useState } from "react";
import { ABSENT_COLOR, textOn } from "../lib/colors";
import { fmtTime, layoutBoard } from "../lib/board";

/** The shape the grid needs from a pushed schedule block. */
export interface GridBlock {
  time: string;
  student: string;
  activity: string;
  staff?: string;
  service?: string;
}

/**
 * Today's schedule as students × time — the view-only board, and the
 * "Everyone" tab on the para page.
 *
 * One component rather than two, because the para page is meant to read
 * exactly like the board link: same columns, same staff colours, same
 * absent marking, same live band. Two copies would drift the first time
 * one of them changed.
 *
 * `dense` is the only real difference: the board hangs on a wall and the
 * para page lives on a phone, so the phone gets tighter type and padding
 * while the structure stays identical.
 */
export function ScheduleGrid({
  blocks,
  students,
  colors,
  absentNames,
  dense = false,
}: {
  blocks: GridBlock[];
  /** Column order — the roster, so a child with nothing today still gets
   * a column and their empty day is visible rather than absent. */
  students: { name: string; teacher?: string }[];
  /** Staff name → hex, as pushed with the schedule. */
  colors: Record<string, string>;
  absentNames: Set<string>;
  dense?: boolean;
}) {
  // Ticks so the "now" band follows the day. Half-hourly is what the band
  // marks, but a 30s tick keeps it honest near the boundary.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const cols = students.map((s) => s.name);
  const teacherOf: Record<string, string | undefined> = Object.fromEntries(
    students.map((s) => [s.name, s.teacher]),
  );
  const { rows, cells } = layoutBoard(blocks, cols, (b) => b.student);

  const halfStart =
    Math.floor((now.getHours() * 60 + now.getMinutes()) / 30) * 30;
  const live = (row: { from: number; to: number }) =>
    row.from < halfStart + 30 && row.to > halfStart;

  const pad = dense ? "p-1" : "p-1.5";
  const timeCell = `whitespace-nowrap border border-slate-200 ${pad} text-center tabular-nums`;

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
      <table
        className={`w-full border-collapse ${dense ? "text-[10px]" : "text-xs"}`}
      >
        <thead>
          <tr className="bg-slate-800 text-white">
            <th className={`sticky left-0 z-10 border border-slate-700 bg-slate-800 ${pad}`}>
              Time
            </th>
            {cols.map((c) => (
              <th
                key={c}
                className={`border border-slate-700 ${pad} ${
                  absentNames.has(c) ? "text-slate-400 line-through" : ""
                }`}
              >
                {c}
                {absentNames.has(c) ? " · abs" : ""}
                {teacherOf[c] && (
                  <div
                    className={`font-normal text-slate-300 ${
                      dense ? "text-[9px]" : "text-[10px]"
                    }`}
                  >
                    {teacherOf[c]}
                  </div>
                )}
              </th>
            ))}
            {/* Times again on the right: on a wide board the left column
                is a long way from the last student, and on a phone it has
                scrolled off the screen entirely. */}
            <th className={`border border-slate-700 ${pad}`}>Time</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => {
            const lit = live(row);
            const timeClass = `${timeCell} ${
              lit
                ? "bg-slate-300 font-bold text-slate-900"
                : "bg-slate-50 font-medium"
            }`;
            return (
              <tr key={row.from} className={lit ? "bg-slate-300" : ""}>
                <td className={`sticky left-0 z-10 ${timeClass}`}>
                  {fmtTime(row.from)}–{fmtTime(row.to)}
                </td>
                {cols.map((c) => {
                  const cell = cells.get(c)?.get(ri);
                  // null = a block from an earlier row is still covering
                  // this column, so this row contributes no <td>.
                  if (cell === null) return null;
                  const out = absentNames.has(c);
                  if (!cell)
                    return (
                      <td
                        key={c}
                        style={out ? { background: ABSENT_COLOR } : undefined}
                        className={`border border-slate-200 ${pad} text-center align-middle leading-tight`}
                      />
                    );
                  return (
                    <td
                      key={c}
                      rowSpan={cell.span}
                      style={out ? { background: ABSENT_COLOR } : undefined}
                      // h-px lets the inner h-full resolve: the row layout
                      // gives the cell its real height, and the block then
                      // stretches to fill it rather than floating as a
                      // chip with dead space around it.
                      className={`h-px border border-slate-200 ${dense ? "p-0.5" : "p-1"} text-center align-middle leading-tight`}
                    >
                      <div className="flex h-full flex-col gap-1">
                        {cell.blocks.map((b, i) => {
                          // A child who is out is blacked out across the
                          // day: what they were down for is not what is
                          // happening, and the square should say so.
                          const bg = out
                            ? undefined
                            : b.staff
                              ? colors[b.staff]
                              : undefined;
                          return (
                            <div
                              key={i}
                              className={`flex flex-1 flex-col justify-center rounded px-1 py-0.5 ${
                                out ? "text-slate-500 line-through" : ""
                              }`}
                              style={
                                bg
                                  ? { background: bg, color: textOn(bg) }
                                  : undefined
                              }
                            >
                              <div className="font-semibold">{b.activity}</div>
                              {(b.staff || b.service) && !out && (
                                <div
                                  className={`opacity-80 ${
                                    dense ? "text-[9px]" : "text-[10px]"
                                  }`}
                                >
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
                <td className={timeClass}>
                  {fmtTime(row.from)}–{fmtTime(row.to)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
