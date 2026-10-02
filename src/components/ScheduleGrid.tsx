import { useEffect, useRef, useState } from "react";
import { ABSENT_COLOR, textOn } from "../lib/colors";
import { fmtTime, layoutBoard } from "../lib/board";

/**
 * How big the type can be when every child has to fit across the width.
 *
 * Picked from the width one column actually gets, not from how many
 * children there are: the same class on a laptop and on a SMART board
 * should look like the same board, just larger, and a rule counting
 * heads would give the wall the laptop's tiny type.
 */
function fontFor(perCol: number): { base: number; sub: number } {
  const base =
    perCol >= 170 ? 15 : perCol >= 140 ? 14 : perCol >= 115 ? 13 : perCol >= 95 ? 12 : perCol >= 80 ? 11 : perCol >= 66 ? 10 : 9;
  return { base, sub: Math.max(8, base - 2) };
}

/**
 * The children's names are read from across the room; the cells are
 * read by someone standing at the board. So the heading gets its own,
 * much larger size rather than inheriting the body's.
 *
 * It is capped by the LONGEST name on the roster against the width a
 * column actually gets, because a size that fits "Ava" and not
 * "Priyanka" would wrap one heading to three lines and leave the row
 * taller than the schedule under it. Never smaller than the body text,
 * whatever the arithmetic says.
 */
function nameSizeFor(perCol: number, cols: string[], base: number): number {
  const longest = cols.reduce((n, c) => Math.max(n, c.length), 1);
  // ~0.58em per character in this face, plus the cell's own padding.
  const fits = (perCol - 10) / (longest * 0.58);
  return Math.max(base, Math.min(34, Math.round(Math.min(base * 1.9, fits))));
}

/** The two time columns' width, which is not shared out. */
const TIME_W = 66;

/**
 * Below this, a column is too narrow to read and fitting stops being a
 * kindness. The board link opens on phones too — someone in the office
 * checking where a child is — and thirteen equal columns on a handset
 * is thirteen slivers. Under the floor it goes back to natural widths
 * and scrolls, which is the honest answer on a screen that small.
 */
const MIN_COL = 64;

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
 *
 * `fit` is the other. On a wall the whole class must be on the screen at
 * once — a board you have to scroll sideways to find a child on is not
 * doing its job — so every column shares the width equally and the type
 * shrinks to whatever makes that true. A phone cannot honour that: nine
 * equal columns on a handset is nine unreadable slivers, so it keeps the
 * natural widths and scrolls.
 */
export function ScheduleGrid({
  blocks,
  students,
  colors,
  absentNames,
  dense = false,
  fit = false,
}: {
  blocks: GridBlock[];
  /** Column order — the roster, so a child with nothing today still gets
   * a column and their empty day is visible rather than absent. */
  students: { name: string; teacher?: string }[];
  /** Staff name → hex, as pushed with the schedule. */
  colors: Record<string, string>;
  absentNames: Set<string>;
  dense?: boolean;
  /** Share the width out so everyone fits, instead of scrolling. */
  fit?: boolean;
}) {
  // Ticks so the "now" band follows the day. Half-hourly is what the band
  // marks, but a 30s tick keeps it honest near the boundary.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  // What the board is actually given to draw in. Measured rather than
  // assumed, so the wall and the laptop each get type sized to their
  // own width instead of one of them inheriting the other's.
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!fit) return;
    const el = wrapRef.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  const cols = students.map((s) => s.name);
  const perCol = cols.length
    ? Math.max(1, (width - TIME_W * 2) / cols.length)
    : 0;
  // Fitting is what the caller asked for, `fitting` is whether it can
  // actually be done here. Before the first measurement it is assumed
  // to be on — a board that flashes scrollable and then snaps to fit
  // reads as broken.
  const fitting = fit && (width === 0 || perCol >= MIN_COL);
  const font = fitting && width > 0 ? fontFor(perCol) : { base: 13, sub: 11 };
  const nameSize =
    fitting && width > 0 ? nameSizeFor(perCol, cols, font.base) : font.base;
  const teacherOf: Record<string, string | undefined> = Object.fromEntries(
    students.map((s) => [s.name, s.teacher]),
  );
  const { rows, cells } = layoutBoard(blocks, cols, (b) => b.student);

  const halfStart =
    Math.floor((now.getHours() * 60 + now.getMinutes()) / 30) * 30;
  const live = (row: { from: number; to: number }) =>
    row.from < halfStart + 30 && row.to > halfStart;

  const pad = dense ? "p-1" : "p-1.5";
  // With a fixed width the time column can wrap onto two lines rather
  // than force the table wider than the screen.
  const timeCell = `border border-slate-200 ${pad} text-center tabular-nums ${
    fitting ? "" : "whitespace-nowrap"
  }`;

  return (
    <div
      ref={wrapRef}
      className={`rounded-lg border border-slate-300 bg-white ${
        fitting ? "overflow-x-hidden" : "overflow-x-auto"
      }`}
    >
      <table
        className={`w-full border-collapse ${
          fitting ? "table-fixed" : dense ? "text-[10px]" : "text-xs"
        }`}
        style={fitting ? { fontSize: font.base } : undefined}
      >
        {/* Fixed layout plus widths only on the time columns: the rest
            of the table divides what is left equally between the
            children, which is what puts the whole class on the wall. */}
        {fitting && (
          <colgroup>
            <col style={{ width: TIME_W }} />
            {cols.map((c) => (
              <col key={c} />
            ))}
            <col style={{ width: TIME_W }} />
          </colgroup>
        )}
        <thead>
          <tr className="bg-slate-800 text-white">
            <th className={`sticky left-0 z-10 border border-slate-700 bg-slate-800 ${pad}`}>
              Time
            </th>
            {cols.map((c) => (
              <th
                key={c}
                data-col-name={c}
                className={`border border-slate-700 ${pad} ${
                  fitting ? "break-words leading-tight" : ""
                } ${absentNames.has(c) ? "text-slate-400 line-through" : ""}`}
                // The name is read from across the room, so it is sized
                // for that rather than inheriting the cells' size.
                style={fitting ? { fontSize: nameSize } : undefined}
              >
                {c}
                {absentNames.has(c) ? " · abs" : ""}
                {teacherOf[c] && (
                  <div
                    className={
                      fitting
                        ? "font-normal text-slate-300"
                        : `font-normal text-slate-300 ${
                            dense ? "text-[9px]" : "text-[10px]"
                          }`
                    }
                    style={fitting ? { fontSize: font.sub } : undefined}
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
                      className={`h-px border border-slate-200 ${
                        dense ? "p-0.5" : "p-1"
                      } text-center align-middle leading-tight ${
                        fitting ? "overflow-hidden" : ""
                      }`}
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
                              <div
                                className={`font-semibold ${
                                  fitting ? "break-words hyphens-auto" : ""
                                }`}
                              >
                                {b.activity}
                              </div>
                              {(b.staff || b.service) && !out && (
                                <div
                                  className={
                                    fitting
                                      ? "break-words opacity-80"
                                      : `opacity-80 ${
                                          dense ? "text-[9px]" : "text-[10px]"
                                        }`
                                  }
                                  style={fitting ? { fontSize: font.sub } : undefined}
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
