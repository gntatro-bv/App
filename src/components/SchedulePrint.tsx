import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import {
  ABSENT_COLOR,
  RELATED_SERVICE_COLOR,
  scheduleCellColor,
  serviceLabel,
} from "../lib/colors";
import { dayLabel, todayDayKey, todayISO } from "../lib/days";
import { DAYS, type DayKey, type DaySchedule, type ScheduleCell } from "../types";
import { MORSE_SEED } from "../lib/morseSeed";
import {
  dayKeyOf,
  effectiveDaySchedule,
  formatDate,
} from "../lib/scheduling";
import { entriesFor, specialsLabels } from "../lib/specials";
import { useTestName } from "./ScheduleTestBar";

type Orient = "landscape" | "portrait";

const ORIENT_KEY = "schedule-print-orient";

/** Letter paper, and the margins the @page rule below asks for. */
const PAPER = { landscape: [11, 8.5], portrait: [8.5, 11] } as const;
const MARGIN = { x: 0.25, top: 0.2, bottom: 0.12 };
const DPI = 96;

/** The printable box in CSS pixels — what the sheet has to fit inside. */
function pageBox(orient: Orient): { w: number; h: number } {
  const [w, h] = PAPER[orient];
  return {
    w: (w - MARGIN.x * 2) * DPI,
    h: (h - MARGIN.top - MARGIN.bottom) * DPI,
  };
}

/** One page of the print: a day's grid, laid out at the printable
 * width and zoomed until it lands on one sheet. */
interface SheetProps {
  weekday: DayKey;
  /** The real date this sheet is for, or null for the default week's
   * plain weekday. */
  date: string | null;
  grid: DaySchedule | undefined;
  modified: boolean;
  /** Per-child Specials names for a real date; none on a plain weekday,
   * which has no rotation to look up. */
  swapFor?: (studentId: string) => Record<number, string>;
  orient: Orient;
  testName: string | null;
  onFit: (scale: number) => void;
}

/**
 * Printable day schedules with the color key: today's (override-aware)
 * as one page, or the whole default week as five. A real page instead of
 * a mode switch, so "Print" always lands somewhere visibly printable.
 *
 * Fitting is measured, not guessed: each sheet is laid out at the exact
 * width of the printable area, its real height is read off the DOM, and
 * the zoom is whatever makes it land inside one page — key and buses
 * included. A fixed zoom looked right until a roster grew.
 */
export function SchedulePrint({ date, week = false }: { date?: string; week?: boolean }) {
  const schedule = usePlanStore((s) => s.masterSchedule);
  const overrides = usePlanStore((s) => s.scheduleOverrides);
  const specialsGrid = usePlanStore((s) => s.specialsGrid);
  const specialsDayByDate = usePlanStore((s) => s.specialsDayByDate);
  const testName = useTestName();

  const [orient, setOrient] = useState<Orient>(() =>
    localStorage.getItem(ORIENT_KEY) === "portrait" ? "portrait" : "landscape",
  );
  useEffect(() => {
    localStorage.setItem(ORIENT_KEY, orient);
  }, [orient]);

  const sheets: Omit<SheetProps, "orient" | "testName" | "onFit">[] = week
    ? // The WEEK is the default week — what a test schedule is, and what
      // the real one is before any day's changes. No dates, so no
      // one-day overrides and no Specials rotation: "Monday" here means
      // every Monday.
      DAYS.map((d) => ({
        weekday: d.key,
        date: null,
        grid: schedule[d.key],
        modified: false,
      }))
    : (() => {
        const day = date ?? todayISO();
        const weekday = dayKeyOf(day) ?? todayDayKey();
        // The sheet is for one real date, so Specials can name itself.
        const rotation = specialsDayByDate[day];
        const grid =
          effectiveDaySchedule(schedule, overrides, day) ?? schedule[weekday];
        return [
          {
            weekday,
            date: day,
            grid,
            modified: !!overrides[day],
            swapFor:
              rotation === undefined
                ? undefined
                : (id: string) =>
                    specialsLabels(
                      (grid?.[id] ?? []) as (ScheduleCell | null)[],
                      entriesFor(specialsGrid, rotation, id),
                      rotation === "",
                    ),
          },
        ];
      })();

  // Every sheet reports its own zoom; the slowest decides when the page
  // is ready to print and what the header says.
  const [scales, setScales] = useState<Record<string, number>>({});
  const fitted = sheets.every((sh) => scales[sh.weekday] > 0);
  const smallest = fitted
    ? Math.min(...sheets.map((sh) => scales[sh.weekday]))
    : 0;
  const key = week ? "week" : (date ?? todayISO());

  // Don't open the print dialog until every sheet has been fitted, or
  // the preview shows the unscaled version.
  useEffect(() => {
    if (!fitted) return;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
    // Only on first fit for this page — not every time orientation changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, fitted]);

  return (
    <div className="mx-auto max-w-[1400px] p-3 print:p-0">
      {/* Slim margins, and a zoom measured from the real content so the
          schedule, key, and bus list land on ONE page. */}
      <style>{`@media print {
        @page { size: letter ${orient}; margin: ${MARGIN.top}in ${MARGIN.x}in ${MARGIN.bottom}in ${MARGIN.x}in; }
      }`}</style>
      <header className="mb-2 flex flex-wrap items-center justify-between gap-2 no-print">
        <a
          href="#/schedule"
          className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          ← Back to editing
        </a>
        <div className="flex items-center gap-2">
          <div className="flex overflow-hidden rounded border border-slate-300">
            {(
              [
                ["landscape", "▭ Landscape"],
                ["portrait", "▯ Portrait"],
              ] as [Orient, string][]
            ).map(([o, label]) => (
              <button
                key={o}
                data-orient={o}
                onClick={() => setOrient(o)}
                className={`px-3 py-1.5 text-sm font-medium ${
                  orient === o
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span data-fit className="text-xs text-slate-500">
            {week && "5 pages, one a day · "}
            {smallest
              ? smallest >= 0.999
                ? "fits at full size"
                : `scaled to ${Math.round(smallest * 100)}% to fit one page`
              : "measuring…"}
          </span>
          <button
            onClick={() => window.print()}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            🖨 Print
          </button>
        </div>
      </header>

      {sheets.map((sh, i) => (
        <div
          key={sh.weekday}
          data-sheet={sh.weekday}
          // A fresh sheet of paper for each day after the first, and a
          // gap between them on screen so the preview reads as pages.
          className={i > 0 ? "mt-6 print:mt-0" : undefined}
          style={i > 0 ? { breakBefore: "page" } : undefined}
        >
          <Sheet
            {...sh}
            orient={orient}
            testName={testName}
            onFit={(scale) =>
              setScales((m) =>
                m[sh.weekday] === scale ? m : { ...m, [sh.weekday]: scale },
              )
            }
          />
        </div>
      ))}
    </div>
  );
}

function Sheet({
  weekday,
  date,
  grid,
  modified,
  swapFor,
  orient,
  testName,
  onFit,
}: SheetProps) {
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const staff = usePlanStore((s) => s.staff);
  const buses = usePlanStore((s) => s.buses);
  const activeStaff = staff.filter((s) => s.active);

  const boxRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; width: number } | null>(null);
  const box = pageBox(orient);

  /**
   * Print lays out a little taller than screen does, so aim at slightly
   * less than the true page height — landing exactly on the boundary is
   * how a sheet quietly becomes two pages.
   */
  const SAFETY = 0.975;

  // Measured on the live node in its final configuration: guessing at row
  // heights fails as soon as the roster, the names, or the font change.
  useLayoutEffect(() => {
    const measure = () => {
      const el = boxRef.current;
      if (!el) return;
      const { w: bw, h: bh } = pageBox(orient);
      const target = bh * SAFETY;
      el.style.zoom = "1";
      el.style.width = `${bw}px`;
      const scale = Math.min(
        1,
        target / el.scrollHeight,
        bw / el.scrollWidth,
      );
      // Zooming down would leave the right half of the sheet empty, so
      // widen by the same factor and let the zoom bring it back. A wider
      // layout never needs MORE height, but check rather than assume.
      let width = bw;
      if (scale < 1) {
        el.style.width = `${bw / scale}px`;
        if (el.scrollHeight * scale <= target) width = bw / scale;
        else el.style.width = `${bw}px`;
      }
      el.style.zoom = String(scale);
      setFit({ scale, width });
      onFit(scale);
    };
    measure();
    // Fonts land after first paint and take every row height with them.
    document.fonts?.ready.then(measure).catch(() => {});
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orient, date, weekday, students.length, buses.length, activeStaff.length, grid, testName]);

  return (
    <div
      ref={boxRef}
      className="sched-fit"
      // Same width and zoom on screen as on paper, so what is previewed
      // is the page — and so the measurement is of the real thing.
      style={{ width: fit?.width ?? box.w, zoom: fit?.scale ?? 1 }}
    >
      <h1 className="mb-0.5 text-xl font-bold">
        {testName && (
          // Says so on the paper, because a printed test sheet left on a
          // desk is otherwise indistinguishable from the real thing.
          <span className="mr-2 rounded bg-amber-200 px-1.5 py-0.5 text-sm font-extrabold uppercase tracking-wide text-amber-900">
            🧪 Test — {testName}
          </span>
        )}
        Program Schedule — {dayLabel(weekday)}
        {date ? `, ${formatDate(date)}` : ""}
        {modified && (
          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800">
            ✎ modified from default
          </span>
        )}
      </h1>

      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr className="bg-slate-800 text-white">
            <th className="w-16 border border-slate-600 p-0.5 text-[12px] leading-tight">
              Time
            </th>
            {students.map((st) => (
              <th
                key={st.id}
                className="border border-slate-600 p-0.5 text-[13px] leading-tight"
              >
                {st.name}
                {st.teacher && (
                  <div className="text-[9px] font-normal leading-tight text-slate-300">
                    {st.teacher}
                  </div>
                )}
              </th>
            ))}
            {/* Times again on the right — ten columns is a long way back
                to the left edge when you are reading off paper. */}
            <th className="w-16 border border-slate-600 p-0.5 text-[12px] leading-tight">
              Time
            </th>
          </tr>
        </thead>
        <tbody>
          {MORSE_SEED.slotTimes.map((time, slot) => (
            <tr key={slot}>
              <td className="border border-slate-300 bg-slate-50 px-0.5 py-px text-center font-medium leading-none">
                {time}
              </td>
              {students.map((st) => {
                const cell = grid?.[st.id]?.[slot] ?? null;
                const swap = swapFor?.(st.id)[slot];
                const person = cell?.staffId
                  ? staff.find((x) => x.id === cell.staffId)
                  : undefined;
                return (
                  <td
                    key={st.id}
                    style={{ backgroundColor: scheduleCellColor(cell, staff) }}
                    className={`border border-slate-300 px-0.5 py-px text-center leading-none ${
                      cell?.absent ? "text-white" : ""
                    }`}
                  >
                    {swap ?? cell?.activity}
                    {cell?.service && !cell.absent && (
                      <div className="mt-px text-[8px] font-semibold uppercase leading-none tracking-wide text-slate-600">
                        {serviceLabel[cell.service]}
                        {person ? ` · ${person.name}` : ""}
                      </div>
                    )}
                  </td>
                );
              })}
              <td className="border border-slate-300 bg-slate-50 px-0.5 py-px text-center font-medium leading-none">
                {time}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-700">
        <span className="font-bold uppercase tracking-wide">Key:</span>
        {activeStaff.map((s) => (
          <span key={s.id} className="flex items-center gap-1">
            <span
              className="inline-block h-3 w-5 rounded-sm border border-slate-300"
              style={{ backgroundColor: s.color }}
            />
            {s.name}
            {s.isTeacher ? " (teacher)" : " (para)"}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span
            className="inline-block h-3 w-5 rounded-sm border border-slate-300"
            style={{ backgroundColor: RELATED_SERVICE_COLOR }}
          />
          SLP / OT / PT pull-out
        </span>
        <span className="flex items-center gap-1">
          <span
            className="inline-block h-3 w-5 rounded-sm border border-slate-300"
            style={{ backgroundColor: ABSENT_COLOR }}
          />
          Absent
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-5 rounded-sm border border-slate-300 bg-white" />
          No staff assigned
        </span>
      </div>

      {buses.length > 0 && (
        <div
          style={{ breakInside: "avoid" }}
          className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 border-t border-slate-200 pt-0.5 text-[11px] text-slate-700"
        >
          <span className="font-bold uppercase tracking-wide">Buses:</span>
          {buses.map((b) => (
            <span key={b.id}>
              <span className="font-semibold">{b.label}:</span> {b.riders}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
