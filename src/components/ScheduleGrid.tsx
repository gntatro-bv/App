import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ABSENT_COLOR,
  RELATED,
  RELATED_SERVICE_COLOR,
  serviceLabel,
  textOn,
} from "../lib/colors";
import { fmtTime, layoutBoard, slotLadder } from "../lib/board";
import { MORSE_SEED } from "../lib/morseSeed";

/**
 * How big the type can be when every child has to fit across the width.
 *
 * Picked from the width one column actually gets, not from how many
 * children there are: the same class on a laptop and on a SMART board
 * should look like the same board, just larger, and a rule counting
 * heads would give the wall the laptop's tiny type.
 */
/** Nothing on this board goes bigger than this, however much room
 *  there is. Past it the type stops reading as a schedule. */
const CEILING = 40;

function fontFor(perCol: number): { base: number; sub: number } {
  // Continuous rather than stepped, and with a much higher ceiling: the
  // board is read from across the room, so the type takes all the width
  // a column can spare instead of stopping at a laptop's idea of small
  // print. The divisor is deliberately generous — wider type wraps onto
  // more lines, and the height fitter below is what decides whether the
  // day can afford that.
  // Two curves: a generous one that governs narrow columns (and never
  // falls below what this board showed before the ceiling was raised),
  // and a wider-reaching one that lets a roomy column go much larger.
  const base = Math.max(
    9,
    Math.min(
      CEILING,
      Math.max(Math.round(perCol / 8.5), Math.min(15, Math.round(perCol / 6.6))),
    ),
  );
  return { base, sub: Math.max(8, Math.round(base * 0.78)) };
}

/**
 * The tallest type that still gets the whole day onto the screen.
 *
 * Width is only half the problem. Type sized to the columns alone
 * pushes a full day off the bottom, and a wall cannot be scrolled — a
 * board you have to walk over and swipe has stopped being a board. So
 * the height each row can have is divided out too, and the smaller of
 * the two answers wins.
 *
 * A row is two lines (the activity, then the service and adult) plus
 * its padding, which is what the 2.6 is.
 */
function fontForHeight(
  availHeight: number,
  rowCount: number,
  lines: number,
): number {
  if (!availHeight || !rowCount) return 99;
  return Math.floor((availHeight / rowCount - 8) / (lines === 2 ? 2.6 : 1.35));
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

/**
 * The two time columns' width, which is not shared out.
 *
 * It has to follow the type: "10:00" is five characters that cannot be
 * broken, and at 23px that no longer fits in 66px — the cell pushes the
 * whole table wider than the screen and the fit is lost. Roughly three
 * ems plus the padding.
 */
const TIME_W_MIN = 48;
/** "10:00" is five tabular digits plus a colon — about three ems — and
 *  the cell's own padding on both sides. One reading per row, never a
 *  range, so the dash never has to fit.
 *
 *  It is measured from the TIME's own size, not the body's: the clock
 *  is set smaller, and a column reserving width for type it does not
 *  use is width taken off the children for nothing. */
const timeWidthFor = (base: number) =>
  Math.max(TIME_W_MIN, Math.round(timeSizeFor(base) * 3.1 + base * 0.22 * 2 + 4));

/** The clock's own size: below the body, never below legible. */
const timeSizeFor = (base: number) => Math.max(11, Math.round(base * 0.72));

/**
 * The largest size at which the longest UNBREAKABLE word still fits a
 * column.
 *
 * `fontFor` is deliberately cautious, because wider type wraps onto
 * more lines and a long day cannot afford them. But a SHORT day has
 * height going spare, and on a wall the right thing to do with spare
 * height is spend it on size. The only hard limit then is a word that
 * cannot break: past this, "Inclusion" juts out of its own cell.
 *
 * Measured after `breakable`'s own split points, since a reader — and
 * the browser — may break "Science/SS" at the slash.
 */
function wordCapFor(perCol: number, blocks: { activity: string }[]): number {
  let longest = 1;
  for (const b of blocks)
    for (const word of b.activity.split(/[\s/–-]+/))
      if (word.length > longest) longest = word.length;
  // ~0.58em a character in this face, plus the cell's own padding.
  return Math.floor((perCol - 4) / (longest * 0.58 + 0.44));
}

/**
 * Below this, a column is too narrow to read and fitting stops being a
 * kindness. The board link opens on phones too — someone in the office
 * checking where a child is — and thirteen equal columns on a handset
 * is thirteen slivers. Under the floor it goes back to natural widths
 * and scrolls, which is the honest answer on a screen that small.
 */
const MIN_COL = 64;

/**
 * Let a long label break where a reader would break it.
 *
 * "Pack Backpack/Closure" is one unbroken token to the browser, so a
 * narrow column splits it as "Backpack/Clos ure". A zero-width space
 * after each slash and dash offers the line-breaker somewhere sensible
 * to stop without putting a visible character in the text.
 */
function breakable(text: string): string {
  return text.replace(/([/\-])/g, "$1\u200B");
}

/** One canvas, reused, for measuring text in the board's own font. */
let measureCtx: CanvasRenderingContext2D | null | undefined;

/** The width of `text` at `size` px in the page's font, or a wide
 * guess where no canvas is to be had. */
function textWidth(text: string, size: number, weight: number): number {
  if (measureCtx === undefined)
    measureCtx =
      typeof document === "undefined"
        ? null
        : document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * size * 0.6;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  measureCtx.font = `${weight} ${size}px ${family}`;
  return measureCtx.measureText(text).width;
}

/**
 * How many lines `text` takes in a column `width` pixels wide at `size`
 * px: a greedy wrap on spaces, slashes and dashes (where `breakable`
 * lets the browser stop), with a word too long for the line split
 * wherever it runs out. Measured, not guessed — a guess cautious enough
 * to be safe dropped the line from "Morning meeting", which fits.
 */
function linesFor(text: string, width: number, size: number, weight: number): number {
  let lines = 1;
  let line = "";
  for (const word of text.split(/(?<=[\s/\-])/)) {
    const tried = line + word;
    if (line && textWidth(tried.trimEnd(), size, weight) > width) {
      lines++;
      line = word;
    } else {
      line = tried;
    }
    const w = textWidth(line.trimEnd(), size, weight);
    if (w > width) {
      lines += Math.ceil(w / width) - 1;
      line = "";
    }
  }
  return lines;
}

/** The shape the grid needs from a pushed schedule block. */
export interface GridBlock {
  time: string;
  student: string;
  activity: string;
  staff?: string;
  service?: string;
  absent?: boolean;
}

/** The pushed blocks carry the service's label, not its key, so speech,
 * OT and PT are recognised by what they are called. */
const RELATED_LABELS = new Set(
  [...RELATED].map((k) => serviceLabel[k as keyof typeof serviceLabel]),
);

/** A note beside the day: a meeting, a visitor — the exceptions, which
 * belong to nobody's column. */
export interface GridNote {
  time: string;
  text: string;
  /** Adults in it, by name. */
  who?: string[];
}

/** The notes column's key in the layout. Not a name anyone could have,
 * so it cannot collide with a child's. */
const NOTES_COL = "\u0000notes";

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
  notes = [],
  dense = false,
  fit = false,
}: {
  blocks: GridBlock[];
  /** The day's exceptions. The column only appears when there are
   * any — an empty Notes column every day is wall width spent on
   * nothing. */
  notes?: GridNote[];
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
  const [availHeight, setAvailHeight] = useState(0);
  useEffect(() => {
    if (!fit) return;
    const el = wrapRef.current;
    if (!el) return;
    // The height left between the top of the grid and the bottom of the
    // window. Measured from the container's own position, never from
    // its contents, or growing the type would change the budget that
    // sized it and the two would chase each other.
    const measure = () => {
      setWidth(el.clientWidth);
      setAvailHeight(
        Math.max(120, window.innerHeight - el.getBoundingClientRect().top - 10),
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [fit]);

  const cols = students.map((s) => s.name);
  const hasNotes = notes.length > 0;
  // One layout call, not two: the ladder is clipped to the part of the
  // day the blocks reach, so a second call would produce its own rows
  // and the notes would line up with nothing.
  const layoutCols = hasNotes ? [...cols, NOTES_COL] : cols;
  const noteItems: GridBlock[] = notes.map((n) => ({
    time: n.time,
    student: NOTES_COL,
    activity: n.text,
  }));
  const noteByText = new Map(notes.map((n) => [n.text, n]));
  // Two passes, because the type's size and the time column's width
  // each depend on the other: size against a minimum column, then give
  // the clock the room that size needs and size again against what is
  // left. One extra pass settles it; it cannot oscillate.
  const colWidth = (tw: number) =>
    layoutCols.length
      ? Math.max(1, (width - tw * 2) / layoutCols.length)
      : 0;
  const timeW = timeWidthFor(fontFor(colWidth(TIME_W_MIN)).base);
  const perCol = colWidth(timeW);
  // Fitting is what the caller asked for, `fitting` is whether it can
  // actually be done here. Before the first measurement it is assumed
  // to be on — a board that flashes scrollable and then snaps to fit
  // reads as broken.
  const fitting = fit && (width === 0 || perCol >= MIN_COL);
  const teacherOf: Record<string, string | undefined> = Object.fromEntries(
    students.map((s) => [s.name, s.teacher]),
  );
  // On the wall the day sits on a fixed ladder of the real slots, so a
  // row's height can stand for a length of time. The phone keeps the
  // old boundary rows: a ladder is a lot of scrolling on a handset.
  const ladder = fit ? slotLadder(MORSE_SEED.slotTimes) : undefined;
  const { rows, cells } = layoutBoard(
    [...blocks, ...noteItems],
    layoutCols,
    (b) => b.student,
    ladder,
  );
  const dayMinutes = rows.reduce((n, r) => n + (r.to - r.from), 0) || 1;

  // The estimate above assumes two tidy lines per row. Real activity
  // names wrap, so after laying out we look at whether the day
  // actually fits and step down if it does not. Shrink only, bounded,
  // and reset whenever the inputs change — a loop that could grow
  // again would oscillate forever between two sizes.
  const [shrink, setShrink] = useState(0);
  const shape = `${width}|${availHeight}|${rows.length}|${cols.length}`;
  const lastShape = useRef(shape);
  if (lastShape.current !== shape) {
    lastShape.current = shape;
    if (shrink !== 0) setShrink(0);
  }

  // A full day is 28 rows. On a 1080 wall that is 34px a row, and two
  // lines of text in 34px is 9px type — which fits and cannot be read,
  // the exact opposite of the point. So when the day is long the
  // second line goes instead of the size: the service and the adult
  // are already carried by the cell's COLOUR, and the activity is what
  // you read from the back of the room.
  //
  // Below `floor` nothing is worth shrinking to; past that the board
  // scrolls and says so, rather than pretending illegible type is a
  // board.
  const widthBase = fitting && width > 0 ? fontFor(perCol).base : 13;
  // Never shrink below 15px — the size this board used before any of
  // this fitting existed — unless the columns are too narrow to carry
  // 15px anyway, in which case the width is the real limit and there
  // is nothing to be gained by pretending otherwise. A long day then
  // scrolls, which is the honest failure: a board nobody can read from
  // their seat has failed at the only job it has.
  // Capped at 20, not left to climb with the ceiling. The floor is
  // about LEGIBILITY — 15px is what this board showed before any
  // fitting existed — and a wide board refusing to shrink past 24px
  // does not become more readable, it just drops the service-and-adult
  // line earlier than it had to.
  const floor = Math.min(
    widthBase,
    Math.max(15, Math.min(20, Math.round(widthBase * 0.6))),
  );
  const twoLineFont = fontForHeight(availHeight, rows.length, 2);
  const showSub = !fitting || width === 0 || twoLineFont >= floor;
  const heightFont = showSub
    ? twoLineFont
    : fontForHeight(availHeight, rows.length, 1);
  // Width sets a cautious size; height says whether the board can
  // afford a bigger one. Where it can — a short day, a big wall — the
  // type grows past the width curve and simply wraps, bounded by the
  // longest word still fitting its column. The measured correction
  // below is what catches an estimate that turned out optimistic, so
  // being hopeful here is safe and being timid costs legibility.
  const roomy =
    fitting && width > 0
      ? Math.min(heightFont, wordCapFor(perCol, blocks))
      : 0;
  const wanted =
    fitting && width > 0
      ? Math.max(floor, Math.min(CEILING, Math.max(widthBase, roomy)))
      : 13;
  const baseSize = Math.max(
    fitting && width > 0 ? floor : 9,
    Math.round(wanted * 0.94 ** shrink),
  );
  const font = fitting
    ? { base: baseSize, sub: Math.max(8, Math.round(baseSize * 0.78)) }
    : { base: 13, sub: 11 };
  const nameSize =
    fitting && width > 0 ? nameSizeFor(perCol, cols, font.base) : font.base;

  // Pixels per minute: the day's whole height shared out by the clock.
  // Only once there is a height to share — before the first
  // measurement the rows size themselves, as they always did.
  const headRoom = Math.round(nameSize * 2.4);
  const rowPx =
    fitting && availHeight > 0
      ? Math.max(0.35, (availHeight - headRoom) / dayMinutes)
      : null;

  useLayoutEffect(() => {
    if (!fitting || !availHeight) return;
    const el = wrapRef.current;
    if (!el) return;
    // 4px of slack: a sub-pixel row is not worth another pass.
    //
    // WIDTH as well as height, because the size is now allowed to grow
    // past what the width curve would have picked when the day is
    // short enough to afford it. A word too wide for its column pushes
    // the table off the side of the screen, and a board with the last
    // child hidden behind an edge has failed at its only job — so the
    // same measured correction pulls both ways.
    const tooTall = el.scrollHeight > availHeight + 4;
    const tooWide = el.scrollWidth > el.clientWidth + 1;
    if ((tooTall || tooWide) && shrink < 8) setShrink(shrink + 1);
  }, [fitting, availHeight, shrink, shape]);

  const halfStart =
    Math.floor((now.getHours() * 60 + now.getMinutes()) / 30) * 30;
  const live = (row: { from: number; to: number }) =>
    row.from < halfStart + 30 && row.to > halfStart;
  // A darker band, outlined top and bottom — on the wall, where a pale
  // wash beside pastel cells all but disappeared from across the room,
  // and on the para phones, which asked for the same.
  const litFill = "bg-slate-400";
  const litRows = rows.flatMap((r, i) => (live(r) ? [i] : []));
  // The clocks' share of the outline. An inset shadow rather than a
  // border, which in a collapsed table would move every row by a pixel.
  const nowEdge = (ri: number): React.CSSProperties | undefined => {
    if (!litRows.length) return undefined;
    const top = ri === litRows[0];
    const bottom = ri === litRows[litRows.length - 1];
    if (!top && !bottom) return undefined;
    return {
      boxShadow: [
        top ? "inset 0 3px 0 #1e293b" : "",
        bottom ? "inset 0 -3px 0 #1e293b" : "",
      ]
        .filter(Boolean)
        .join(", "),
    };
  };

  // The outline is one layer across the grid rather than borders on the
  // band's cells, because a block that runs through the current half
  // hour is one tall merged cell starting in an earlier row, and cell
  // borders would stop dead at its edges. It sits BEHIND the coloured
  // blocks, though: drawn on top it struck through their words, and a
  // struck-through word on this board already means "absent". So a
  // long block sits on the band, the line runs through the gaps around
  // it, and the two clocks carry their own line (`nowEdge`) because
  // they are sticky and paint above anything beneath them.
  // Measured off the lit rows after layout, so it follows the ladder,
  // the type and the clock without doing any of their arithmetic.
  // The WIDTH is the table's, not the box's: on a phone the table is
  // wider than the screen and scrolls sideways, and a line as wide as
  // the box would stop at the first screenful.
  const [band, setBand] = useState<{ top: number; height: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const lit = wrap?.querySelectorAll<HTMLElement>("tbody tr[data-live]");
    const table = wrap?.querySelector("table");
    let next: { top: number; height: number; width: number } | null = null;
    if (wrap && table && lit && lit.length) {
      const origin = wrap.getBoundingClientRect().top - wrap.scrollTop + wrap.clientTop;
      const first = lit[0].getBoundingClientRect();
      const last = lit[lit.length - 1].getBoundingClientRect();
      next = {
        top: Math.round(first.top - origin),
        height: Math.round(last.bottom - first.top),
        width: table.offsetWidth,
      };
    }
    if (
      next?.top !== band?.top ||
      next?.height !== band?.height ||
      next?.width !== band?.width
    )
      setBand(next);
  });

  const pad = dense ? "p-1" : "p-1.5";
  // Padding grows with the type: 20px text in a 6px box reads as
  // cramped from the back of the room even when it fits.
  const cellPad = fitting ? Math.max(2, Math.round(font.base * 0.22)) : undefined;
  // With a fixed width the time column can wrap onto two lines rather
  // than force the table wider than the screen.
  const timeCell = `border border-slate-200 ${fitting ? "" : pad} text-center tabular-nums ${
    fitting ? "leading-tight" : "whitespace-nowrap"
  }`;
  const padStyle = cellPad === undefined ? undefined : { padding: cellPad };
  // The clock is reference, not content. Set below the body size it
  // can never be what decides a row's height, which leaves the whole
  // budget to the activities — the thing actually read from the back
  // of the room. It still has to be legible up close, hence the floor.
  const timeStyle = fitting
    ? { ...padStyle, fontSize: timeSizeFor(font.base) }
    : padStyle;

  // A long day drops the second line for the day as a whole, because a
  // quarter-hour row cannot carry two. But on the ladder a row IS a
  // length of time, so an hour of Specials is four rows tall and has
  // the room a quarter hour does not. Each block therefore gets its own
  // answer: keep the service-and-adult line wherever the block's own
  // height holds it at the size already chosen. The size is never
  // touched for it — that decision was made for the short blocks, and
  // stands.
  const subFits = (
    ri: number,
    span: number,
    items: { activity: string; sub: string }[],
  ): boolean => {
    if (showSub) return true;
    if (rowPx === null || cellPad === undefined || perCol <= 0) return false;
    let tall = 0;
    for (let i = ri; i < ri + span && i < rows.length; i++)
      tall += Math.round(rowPx * (rows[i].to - rows[i].from));
    // The cell's padding and border, then the gap between stacked
    // blocks, then each block's own py-0.5.
    const each = (tall - 2 * cellPad - 2 - 4 * (items.length - 1)) / items.length - 4;
    // px-1 on the block, the cell's padding and border.
    const inner = perCol - 2 * cellPad - 2 - 8;
    // 4px kept back: a row pushed taller by a rounding error sets off
    // the shrink loop, and that would cost every cell its size.
    return items.every(
      ({ activity, sub }) =>
        1.25 *
          (font.base * linesFor(activity, inner, font.base, 600) +
            font.sub * linesFor(sub, inner, font.sub, 400)) <=
        each - 4,
    );
  };

  return (
    <div
      ref={wrapRef}
      className={`rounded-lg border border-slate-300 bg-white ${
        fitting ? "overflow-x-hidden" : "overflow-x-auto"
      } relative ${fit ? "overflow-y-auto" : ""}`}
      // On the wall the grid scrolls inside its own box, sized to the
      // screen, so the names row can stay pinned at the top when a long
      // day runs past the bottom. A box that scrolls only sideways (which
      // this one has to, to clip or scroll the width) is the thing a
      // sticky header pins to, and it never moves vertically — so the
      // header scrolled away with the page.
      // 6px over the budget: its 2px of border, plus the 4px the shrink
      // loop forgives before calling a day too tall. Without it a board
      // that fits grew a scrollbar for two pixels. The budget leaves 10px
      // under the grid, so this still ends on the screen.
      style={fit && availHeight ? { maxHeight: availHeight + 6 } : undefined}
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
            <col style={{ width: timeW }} />
            {cols.map((c) => (
              <col key={c} />
            ))}
            {hasNotes && <col />}
            <col style={{ width: timeW }} />
          </colgroup>
        )}
        <thead>
          <tr className="bg-slate-800 text-white">
            <th
              className={`sticky left-0 ${fit ? "top-0 z-30" : "z-10"} border border-slate-700 bg-slate-800 ${
                fitting ? "" : pad
              }`}
              style={timeStyle}
            >
              Time
            </th>
            {cols.map((c) => (
              <th
                key={c}
                data-col-name={c}
                className={`border border-slate-700 ${fitting ? "" : pad} ${
                  fitting ? "break-words leading-tight" : ""
                } ${fit ? "sticky top-0 z-20 bg-slate-800" : ""} ${
                  absentNames.has(c) ? "text-slate-400 line-through" : ""
                }`}
                // The name is read from across the room, so it is sized
                // for that rather than inheriting the cells' size.
                style={
                  fitting ? { ...padStyle, fontSize: nameSize } : undefined
                }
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
            {hasNotes && (
              <th
                className={`border border-amber-700 bg-amber-700 ${fit ? "sticky top-0 z-20" : ""} ${
                  fitting ? "" : pad
                }`}
                style={padStyle}
              >
                Notes
              </th>
            )}
            {/* Times again on the right: on a wide board the left column
                is a long way from the last student, and on a phone it has
                scrolled off the screen entirely. */}
            <th
              className={`border border-slate-700 ${fitting ? "" : pad} ${
                fit ? "sticky top-0 z-20 bg-slate-800" : ""
              }`}
              style={timeStyle}
            >
              Time
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => {
            const lit = live(row);
            const timeClass = `${timeCell} ${
              lit
                ? `${litFill} font-bold text-slate-900`
                : "bg-slate-50 font-medium"
            }`;
            return (
              <tr
                key={row.from}
                data-row-mins={row.to - row.from}
                data-live={lit ? "" : undefined}
                className={lit ? litFill : ""}
                // A row's height IS its length of time. Half an hour is
                // twice a quarter of an hour, everywhere on the board —
                // which is the whole point of putting the day on a
                // ladder. The first slot of the day is 20 minutes and
                // is duly a little taller.
                style={
                  rowPx === null
                    ? undefined
                    : { height: Math.round(rowPx * (row.to - row.from)) }
                }
              >
                <td
                  className={`sticky left-0 z-10 ${timeClass}`}
                  style={{ ...timeStyle, ...nowEdge(ri) }}
                >
                  <TimeLabel
                    from={row.from}
                    to={row.to}
                    stacked={fitting}
                    last={ri === rows.length - 1}
                  />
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
                        style={{
                          ...padStyle,
                          ...(out ? { background: ABSENT_COLOR } : {}),
                        }}
                        className={`border border-slate-200 ${
                          fitting ? "" : pad
                        } text-center align-middle leading-tight`}
                      />
                    );
                  return (
                    <td
                      key={c}
                      rowSpan={cell.span}
                      style={{
                        ...padStyle,
                        ...(out ? { background: ABSENT_COLOR } : {}),
                      }}
                      // h-px lets the inner h-full resolve: the row layout
                      // gives the cell its real height, and the block then
                      // stretches to fill it rather than floating as a
                      // chip with dead space around it.
                      className={`h-px border border-slate-200 ${
                        fitting ? "" : dense ? "p-0.5" : "p-1"
                      } text-center align-middle leading-tight ${
                        fitting ? "overflow-hidden" : ""
                      }`}
                    >
                      <div className="flex h-full flex-col gap-1">
                        {(() => {
                          const roomy = subFits(
                            ri,
                            cell.span,
                            cell.blocks.map((b) => ({
                              activity: b.activity,
                              sub: `${b.service ? `${b.service} · ` : ""}${b.staff ?? ""}`,
                            })),
                          );
                          return cell.blocks.map((b, i) => {
                          // A child who is out is blacked out across the
                          // day: what they were down for is not what is
                          // happening, and the square should say so.
                          // A single absent block is blacked out the same
                          // way, and related services are always orange,
                          // as they are on the teacher's own schedule.
                          const bg = out
                            ? undefined
                            : b.absent
                              ? ABSENT_COLOR
                              : b.service && RELATED_LABELS.has(b.service)
                                ? RELATED_SERVICE_COLOR
                                : b.staff
                                  ? colors[b.staff]
                                  : undefined;
                          return (
                            <div
                              key={i}
                              className={`flex flex-1 flex-col justify-center rounded px-1 py-0.5 ${
                                out ? "text-slate-500 line-through" : ""
                              } ${
                                // A block nobody covers has no colour of its
                                // own; white keeps the band's line and fill
                                // from running through its words.
                                `relative z-[1] ${bg || out ? "" : "bg-white"}`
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
                                {fitting ? breakable(b.activity) : b.activity}
                              </div>
                              {(b.staff || b.service) && !out && !b.absent && roomy && (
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
                          });
                        })()}
                      </div>
                    </td>
                  );
                })}
                {hasNotes &&
                  (() => {
                    const cell = cells.get(NOTES_COL)?.get(ri);
                    // null = a note from an earlier row still covers
                    // this one, so it contributes no <td>.
                    if (cell === null) return null;
                    if (!cell)
                      return (
                        <td
                          style={padStyle}
                          className={`border border-slate-200 ${
                            fitting ? "" : pad
                          }`}
                        />
                      );
                    return (
                      <td
                        data-note
                        rowSpan={cell.span}
                        style={padStyle}
                        className={`border border-amber-300 bg-amber-100 align-middle leading-tight text-amber-950 relative z-[1] ${
                          fitting ? "" : dense ? "p-0.5" : "p-1"
                        }`}
                      >
                        {(() => {
                          const roomy = subFits(
                            ri,
                            cell.span,
                            cell.blocks.map((b) => ({
                              activity: b.activity,
                              sub: (noteByText.get(b.activity)?.who ?? []).join(", "),
                            })),
                          );
                          return cell.blocks.map((b, i) => {
                          const who = noteByText.get(b.activity)?.who ?? [];
                          return (
                            <div key={i} className="text-center">
                              <div
                                className={`font-semibold ${
                                  fitting ? "break-words hyphens-auto" : ""
                                }`}
                              >
                                {fitting ? breakable(b.activity) : b.activity}
                              </div>
                              {who.length > 0 && roomy && (
                                <div
                                  className={
                                    fitting
                                      ? "break-words opacity-80"
                                      : `opacity-80 ${
                                          dense ? "text-[9px]" : "text-[10px]"
                                        }`
                                  }
                                  style={
                                    fitting ? { fontSize: font.sub } : undefined
                                  }
                                >
                                  {who.join(", ")}
                                </div>
                              )}
                            </div>
                          );
                          });
                        })()}
                      </td>
                    );
                  })()}
                <td
                  className={`${timeClass} relative z-10`}
                  style={{ ...timeStyle, ...nowEdge(ri) }}
                >
                  <TimeLabel
                    from={row.from}
                    to={row.to}
                    stacked={fitting}
                    last={ri === rows.length - 1}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {band && (
        <div
          data-now-band
          aria-hidden
          // z-0: above the bare cells and the band's fill, below the
          // blocks and notes (z-[1]), the sticky clocks (z-10) and the
          // sticky names row (z-20).
          className="pointer-events-none absolute left-0 z-0 border-y-[3px] border-slate-800"
          style={{ top: band.top, height: band.height, width: band.width }}
        />
      )}
    </div>
  );
}

/**
 * The time a row covers. On a fitted board the two ends stack, so the
 * column only has to be as wide as one clock reading — joined by a
 * dash it needs half as much again, and that width comes straight out
 * of the children's columns.
 */
/**
 * The time a row covers.
 *
 * On a fitted board it is ONE line — the start — because the row below
 * starts where this one ends, so a column of start times reads as a
 * clock without saying anything twice. The last row adds its end,
 * which is the only one a reader cannot infer.
 *
 * This is a height decision, and it was the whole of the board's worst
 * bug: two stacked clock readings put a floor of two lines under every
 * row, 28 of them on a full day, and the day ran nearly 300px off the
 * bottom of a 1080 wall while the body text sat pinned at its 15px
 * minimum. The time is reference — you read it when hunting for a row,
 * not from the back of the room — so it must never be the thing that
 * decides how much room the activities get.
 */
function TimeLabel({
  from,
  to,
  stacked,
  last = false,
}: {
  from: number;
  to: number;
  stacked: boolean;
  /** The last row of the day, whose end nothing else states. */
  last?: boolean;
}) {
  if (!stacked)
    return (
      <>
        {fmtTime(from)}–{fmtTime(to)}
      </>
    );
  return (
    <>
      <span className="block">{fmtTime(from)}</span>
      {last && <span className="block opacity-70">{fmtTime(to)}</span>}
    </>
  );
}
