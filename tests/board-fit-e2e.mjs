import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * The schedule board has to put the whole class on the wall.
 *
 * It used to be capped at max-w-6xl and centred, so a SMART board
 * showed a 1152px strip with a third of the screen empty beside it —
 * and, because the table sized itself to its content, the last children
 * were off the right-hand edge behind a scrollbar nobody standing at a
 * wall is going to drag.
 */
const NAMES = ["Arlo","Bree","Cass","Dev","Esme","Finn","Gus","Hana","Iris","Jude","Kai","Lena","Moss"];
// The longest labels from a real week: these are what pushed the old
// board off the side of the screen.
const LONG = [
  "Recess - Kristen Brings Back at 10:05",
  "Take Casey to Lunch and Then 3rd Specials",
  "Specials/Pick Up Casey from Lunch",
  "Backpack to Class/Morn. Meet.",
  "Put in Activity Chair",
  "Gait Trainer/Floor",
];
const bigRoom = {
  pin: "1234",
  paras: ["Dana"],
  pushedAt: new Date().toISOString(),
  students: NAMES.map((n, i) => ({
    id: `s${i}`, name: n, teacher: ["Ms. Bell — B2", "Mr. Ortiz", "Ms. Hargrove"][i % 3], goals: [],
  })),
  schedule: {
    date: new Date().toISOString().slice(0, 10),
    blocks: NAMES.flatMap((n, i) => [
      { time: "9:00–9:30", student: n, activity: LONG[i % LONG.length], staff: "Dana", service: "INT-R" },
      { time: "9:30–10:00", student: n, activity: LONG[(i + 2) % LONG.length], staff: "Marco", service: "Gen Ed" },
    ]),
    staffColors: { Dana: "#bfdbfe", Marco: "#e9d5ff" },
  },
};

const browser = await chromium.launch();

/** Open the board, optionally replacing the demo room first. */
async function openBoard(width, height, room) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
  await p.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));
  await p.goto(`${BASE}?demo=1#/board`);
  await p.waitForTimeout(1500);
  if (room) {
    // ?demo=1 wipes the demo room on load, so a fixture has to go in
    // after that; the board's own focus refetch picks it up.
    await p.evaluate((r) => {
      localStorage.setItem("demo-room", JSON.stringify(r));
      window.dispatchEvent(new Event("focus"));
    }, room);
    await p.waitForTimeout(1200);
  }
  return { p, ctx };
}

const measure = (p) =>
  p.evaluate(() => {
    const t = document.querySelector("table");
    const wrap = t.parentElement;
    const ths = [...t.querySelectorAll("thead th")];
    const cells = [...t.querySelectorAll("tbody td")];
    const kidW = ths.slice(1, -1).map((x) => Math.round(x.getBoundingClientRect().width));
    return {
      view: document.documentElement.clientWidth,
      wrap: wrap.clientWidth,
      sideways: wrap.scrollWidth - wrap.clientWidth,
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      kids: kidW.length,
      kidW,
      font: parseFloat(getComputedStyle(t).fontSize),
      spill: cells.filter((c) => c.scrollWidth > c.clientWidth + 1).length,
      names: ths.slice(1, -1).map((x) => x.textContent.trim()),
    };
  });

console.log("— The board uses the whole wall —");
{
  const { p, ctx } = await openBoard(1920, 1080);
  const m = await measure(p);
  ok(m.wrap > m.view * 0.95, `the grid spans the screen (${m.wrap} of ${m.view})`);
  ok(m.sideways === 0, "with nothing hidden off the side");
  ok(m.page === 0, "and no sideways scroll on the page either");
  await ctx.close();
}

console.log("— A full class fits, long labels and all —");
{
  const { p, ctx } = await openBoard(1920, 1080, bigRoom);
  const m = await measure(p);
  ok(m.kids === NAMES.length, `all ${NAMES.length} children have a column (${m.kids})`);
  ok(m.sideways === 0 && m.page === 0, "and every one of them is on the screen");
  ok(m.spill === 0, "no cell's text spills out of it");
  ok(new Set(m.kidW).size === 1, `the children share the width equally (${m.kidW[0]}px each)`);
  // The header cell carries the gen-ed teacher under the name, so this
  // matches on the start of it rather than the whole thing.
  ok(NAMES.every((n) => m.names.some((h) => h.startsWith(n))),
     `every name is drawn, the last one included (${m.names[m.names.length - 1].split("\n")[0]})`);
  await ctx.close();
}

console.log("— The names are sized to be read from across the room —");
{
  const { p, ctx } = await openBoard(1920, 1080);
  const m = await p.evaluate(() => {
    const t = document.querySelector("table");
    const head = t.querySelector("[data-col-name]");
    const cell = t.querySelector("tbody td");
    return {
      name: parseFloat(getComputedStyle(head).fontSize),
      body: parseFloat(getComputedStyle(t).fontSize),
      // Does the heading fit on one line, or has it wrapped?
      lines: Math.round(head.getBoundingClientRect().height / parseFloat(getComputedStyle(head).fontSize)),
      cellFont: parseFloat(getComputedStyle(cell).fontSize),
    };
  });
  ok(m.name > m.body * 1.25,
     `a child's name is larger than the schedule text (${m.name}px vs ${m.body}px)`);
  ok(m.body >= 20,
     `and the schedule text itself is sized for the room, not for a laptop (${m.body}px)`);
  ok(m.name >= 28, `with the names bigger again (${m.name}px)`);
  await ctx.close();
}

console.log("— A long name is capped rather than allowed to break the row —");
{
  // One very long name against the narrowest sensible column. The size
  // has to come down, but never below the body text.
  const longRoom = JSON.parse(JSON.stringify(bigRoom));
  longRoom.students[0].name = "Bartholomew";
  longRoom.schedule.blocks = longRoom.schedule.blocks.map((b) =>
    b.student === "Arlo" ? { ...b, student: "Bartholomew" } : b,
  );
  const { p, ctx } = await openBoard(1366, 768, longRoom);
  const m = await p.evaluate(() => {
    const t = document.querySelector("table");
    const wrap = t.parentElement;
    const heads = [...t.querySelectorAll("[data-col-name]")];
    return {
      sideways: wrap.scrollWidth - wrap.clientWidth,
      body: parseFloat(getComputedStyle(t).fontSize),
      sizes: [...new Set(heads.map((h) => parseFloat(getComputedStyle(h).fontSize)))],
      spill: heads.filter((h) => h.scrollWidth > h.clientWidth + 1).length,
      longest: heads.find((h) => h.textContent.includes("Bartholomew")) ? true : false,
    };
  });
  ok(m.longest, "the long name is drawn");
  ok(m.sideways === 0, "and the board still fits without scrolling");
  ok(m.spill === 0, "with no heading spilling out of its column");
  ok(m.sizes.length === 1, `every name is the same size (${m.sizes.join()})`);
  ok(m.sizes[0] >= m.body,
     `shrunk to fit the longest, but never below the schedule text (${m.sizes[0]}px vs ${m.body}px)`);
  await ctx.close();
}

console.log("— The type is sized to the screen, not to the class list —");
let wallFont = 0, laptopFont = 0;
{
  const { p, ctx } = await openBoard(1920, 1080, bigRoom);
  wallFont = (await measure(p)).font;
  await ctx.close();
}
{
  const { p, ctx } = await openBoard(1366, 768, bigRoom);
  const m = await measure(p);
  laptopFont = m.font;
  ok(m.sideways === 0 && m.page === 0, "a laptop fits the same class without scrolling");
  ok(m.spill === 0, "and still without spilling");
  await ctx.close();
}
ok(wallFont > laptopFont,
   `the wall gets bigger type than the laptop (${wallFont}px vs ${laptopFont}px)`);
ok(laptopFont >= 9, `and the small end stays legible (${laptopFont}px)`);

console.log("— A smaller class gets more room, not more empty space —");
{
  const { p, ctx } = await openBoard(1920, 1080);
  const few = await measure(p);
  const { p: p2, ctx: ctx2 } = await openBoard(1920, 1080, bigRoom);
  const many = await measure(p2);
  ok(few.kidW[0] > many.kidW[0],
     `nine children get wider columns than thirteen (${few.kidW[0]} vs ${many.kidW[0]})`);
  ok(few.font >= many.font, `and at least as large type (${few.font} vs ${many.font})`);
  await ctx.close();
  await ctx2.close();
}

console.log("— A row's height is a length of time, not a change of activity —");
{
  // The complaint, reproduced: 1:00–1:30 is two 15-minute blocks for
  // everyone, 2:30–3:00 is one 30-minute block everyone shares. Laid
  // out from the blocks' own boundaries that is two rows against one,
  // so the same half hour takes two different amounts of space.
  const even = {
    ...bigRoom,
    schedule: {
      ...bigRoom.schedule,
      blocks: NAMES.flatMap((n) => [
        { time: "1:00–1:15", student: n, activity: "Math", staff: "Dana", service: "INT-R" },
        { time: "1:15–1:30", student: n, activity: "Reading", staff: "Dana", service: "INT-R" },
        { time: "2:30–3:00", student: n, activity: "Assembly", staff: "Marco", service: "Gen Ed" },
      ]),
    },
  };
  const { p, ctx } = await openBoard(1920, 1080, even);
  const m = await p.evaluate(() => {
    const rows = [...document.querySelectorAll("tbody tr")];
    const byMins = rows.map((r) => ({
      mins: Number(r.getAttribute("data-row-mins")),
      h: Math.round(r.getBoundingClientRect().height),
      time: (r.querySelector("td")?.textContent || "").replace(/\s+/g, ""),
    }));
    const span = [...document.querySelectorAll("tbody td[rowspan]")].map((td) =>
      Number(td.getAttribute("rowspan")),
    );
    return { byMins, maxSpan: Math.max(0, ...span) };
  });
  const fifteens = m.byMins.filter((r) => r.mins === 15).map((r) => r.h);
  ok(fifteens.length > 4, `the day is laid on a ladder of equal rungs (${fifteens.length} of them)`);
  ok(Math.max(...fifteens) - Math.min(...fifteens) <= 1,
     `every quarter-hour is the same thickness (${Math.min(...fifteens)}–${Math.max(...fifteens)}px)`);

  const h = (t) => m.byMins.find((r) => r.time.startsWith(t))?.h ?? 0;
  const oneToHalf = h("1:00") + h("1:15");
  const twoThirtyToThree = h("2:30") + h("2:45");
  ok(oneToHalf > 0 && twoThirtyToThree > 0, "both half hours are on the board");
  ok(Math.abs(oneToHalf - twoThirtyToThree) <= 2,
     `and they take the same space, however many activities are in them (${oneToHalf}px vs ${twoThirtyToThree}px)`);
  ok(m.maxSpan >= 2,
     `a block that lasts longer is still ONE merged cell spanning its rungs (span ${m.maxSpan})`);
  await ctx.close();
}

console.log("— The phone keeps the old rows —");
{
  // A ladder is a lot of scrolling on a handset, so only the wall gets
  // it; the para page still packs rows to the blocks' boundaries.
  const { p, ctx } = await openBoard(390, 780, bigRoom);
  const laddered = await p.evaluate(() =>
    [...document.querySelectorAll("tbody tr")].some((r) =>
      r.hasAttribute("data-row-mins") && r.style.height,
    ),
  );
  ok(!laddered, "no fixed rung heights on a screen that was never going to fit anyway");
  await ctx.close();
}

console.log("— The day is sized to the height as well as the width —");
{
  // A real day is 28 rows. Two lines of text in each would be 9px type
  // on a 1080 wall: it fits, and it cannot be read, which is the exact
  // opposite of the point. The service-and-adult line goes instead of
  // the size, since the colour already says who.
  const SLOTS = 28;
  const long = {
    ...bigRoom,
    schedule: {
      ...bigRoom.schedule,
      blocks: NAMES.flatMap((n, ni) =>
        Array.from({ length: SLOTS }, (_, i) => ({
          time: `${8 + Math.floor(i / 4)}:${String((i % 4) * 15).padStart(2, "0")}–${8 + Math.floor((i + 1) / 4)}:${String(((i + 1) % 4) * 15).padStart(2, "0")}`,
          student: n,
          activity: LONG[(ni + i) % LONG.length],
          staff: "Dana",
          service: "INT-R",
        })),
      ),
    },
  };
  // A long day against a short screen, so the two-line budget cannot
  // be met and the rule is actually exercised. On a taller wall the
  // same day keeps its detail, which the next block checks.
  const { p, ctx } = await openBoard(1920, 620, long);
  const m = await p.evaluate(() => {
    const t = document.querySelector("table");
    const wrap = t.parentElement;
    const body = t.querySelector("tbody td div div");
    return {
      rows: t.querySelectorAll("tbody tr").length,
      font: parseFloat(getComputedStyle(t).fontSize),
      sideways: wrap.scrollWidth - wrap.clientWidth,
      // The faint second line under each activity.
      subs: t.querySelectorAll("tbody .opacity-80").length,
      hasBody: !!body,
    };
  });
  ok(m.rows > 15, `a full day is a lot of rows (${m.rows})`);
  ok(m.sideways === 0, "and it still fits across");
  ok(m.font >= 15,
     `the type never drops below what the board showed before any fitting existed (${m.font}px)`);
  ok(m.subs === 0,
     "the service-and-adult line is dropped rather than the size — the colour already says who");
  await ctx.close();
}

console.log("— Given the room, it keeps the detail and goes large —");
{
  const { p, ctx } = await openBoard(1920, 1080);
  const m = await p.evaluate(() => {
    const t = document.querySelector("table");
    return {
      font: parseFloat(getComputedStyle(t).fontSize),
      subs: t.querySelectorAll("tbody .opacity-80").length,
    };
  });
  ok(m.subs > 0, `with room to spare the detail stays (${m.subs} lines)`);
  ok(m.font >= 20, `and the type is large with it (${m.font}px)`);
  await ctx.close();
}

console.log("— On a phone it gives up and scrolls, which is the honest answer —");
{
  // The board link gets opened on phones too — the office checking
  // where a child is. Thirteen equal columns on a handset would be
  // thirteen unreadable slivers, so under the legibility floor the
  // grid goes back to natural widths.
  const { p, ctx } = await openBoard(390, 780, bigRoom);
  const m = await p.evaluate(() => {
    const t = document.querySelector("table");
    const wrap = t.parentElement;
    return {
      fixed: getComputedStyle(t).tableLayout,
      sideways: wrap.scrollWidth - wrap.clientWidth,
      font: parseFloat(getComputedStyle(t).fontSize),
    };
  });
  ok(m.fixed !== "fixed", "it stops forcing the columns to fit");
  ok(m.sideways > 0, "and scrolls sideways instead of shrinking to nothing");
  ok(m.font >= 12, `with type still worth reading (${m.font}px)`);
  await ctx.close();
}

console.log("— A WHOLE DAY fits, which is the case this board exists for —");
{
  // 8:40 to 3:45 on the real ladder: 28 rungs, nine children, every
  // slot painted. This is the teacher's actual board, and it used to
  // run nearly 300px off the bottom of a 1080 wall with the type
  // pinned at its 15px floor — because the time column printed TWO
  // clock readings a row and put a two-line floor under all 28.
  const fmt = (m) =>
    `${Math.floor(m / 60) > 12 ? Math.floor(m / 60) - 12 : Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  const starts = [];
  for (let i = 0; i < 28; i++) starts.push(i === 0 ? 520 : 540 + (i - 1) * 15);
  const KIDS = NAMES.slice(0, 9);
  const ACTS = ["Shared reading", "Phonics group", "IEP Work", "Science/SS",
                "Math group", "Specials", "Lunch", "Recess", "Writing"];
  const fullDay = {
    pin: "1234", paras: ["Dana"], pushedAt: new Date().toISOString(),
    students: KIDS.map((n, i) => ({ id: `f${i}`, name: n, teacher: "Ms. Bell — B2", goals: [] })),
    schedule: {
      date: new Date().toISOString().slice(0, 10),
      blocks: KIDS.flatMap((n, ki) =>
        Array.from({ length: 14 }, (_, j) => {
          const i = j * 2;
          return {
            time: `${fmt(starts[i])}–${fmt((starts[Math.min(i + 1, 27)] ?? 1005) + 15)}`,
            student: n, activity: ACTS[(i + ki) % ACTS.length],
            staff: ["Dana", "Marco"][(i + ki) % 2], service: "INT-R",
          };
        })),
      staffColors: { Dana: "#bfdbfe", Marco: "#e9d5ff" },
    },
  };

  for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    const { p, ctx } = await openBoard(w, h, fullDay);
    const m = await p.evaluate(() => {
      const t = document.querySelector("table");
      const wrap = t.closest("div");
      const body = [...t.querySelectorAll("tbody td")]
        .find((c) => c.textContent.trim() && !c.className.includes("tabular"));
      const timeCell = t.querySelector("tbody td.tabular-nums, tbody td");
      const times = [...t.querySelectorAll("tbody tr")].map(
        (r) => r.firstElementChild.innerText.trim().split("\n").length);
      return {
        rows: t.querySelectorAll("tbody tr").length,
        overflowY: wrap.scrollHeight - wrap.clientHeight,
        overflowX: wrap.scrollWidth - wrap.clientWidth,
        font: parseFloat(getComputedStyle(body).fontSize),
        timeFont: parseFloat(getComputedStyle(t.querySelector("tbody td")).fontSize),
        timeLines: times,
        fills: wrap.clientHeight / (innerHeight - wrap.getBoundingClientRect().top),
      };
    });
    ok(m.rows === 28, `${w}×${h}: the whole day is on the ladder (${m.rows} rows)`);
    ok(m.overflowY <= 4, `${w}×${h}: and on the screen, not off the bottom (${m.overflowY}px over)`);
    ok(m.overflowX <= 1, `${w}×${h}: with nothing off the side either (${m.overflowX}px)`);
    ok(m.fills > 0.95, `${w}×${h}: filling the height it was given (${m.fills.toFixed(2)})`);
    if (w === 1920) {
      ok(m.font >= 20,
         `a 1080 wall carries real type for a full day, not the floor (${m.font}px)`);
      ok(m.timeFont < m.font,
         `the clock is set below the body (${m.timeFont} vs ${m.font}), so it never decides a row's height`);
      ok(m.timeLines.slice(0, -1).every((n) => n === 1),
         "one reading a row — the row below starts where this one ends");
      ok(m.timeLines[m.timeLines.length - 1] === 2,
         "except the last, whose end nothing else states");
    }
    await ctx.close();
  }
}

console.log("— The measured correction pulls back on width, not only height —");
{
  // A short day leaves height going spare, so the type is allowed past
  // what the width curve alone would pick — and then the only thing
  // stopping it is the measurement. Thirteen children with long labels
  // is the narrowest this board gets.
  const { p, ctx } = await openBoard(1920, 1080, bigRoom);
  const m = await measure(p);
  ok(m.sideways === 0 && m.page === 0,
     "even grown into spare height, nothing ends up off the side");
  ok(m.spill === 0, "and no word juts out of its own cell");
  await ctx.close();
}

console.log("— A long day drops the second line only where it does not fit —");
{
  // The real shape of a day: 8:40–3:45, mostly half-hour blocks, a
  // first slot of 20 minutes and a last of 15. A 1080 wall cannot give
  // every quarter hour two lines, so the day as a whole goes to one —
  // but a half-hour block is two rungs tall and has the room. It keeps
  // its "INT-R · Dana"; the quarter-hour at the end does not. The type
  // is sized as before: the line is fitted to the size, never the
  // other way round.
  const hm = (m) => `${Math.floor(m / 60) > 12 ? Math.floor(m / 60) - 12 : Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  const ranges = [];
  for (let m = 520; m < 945; ) {
    const e = Math.min(m + (m === 520 ? 20 : 30), 945);
    ranges.push(`${hm(m)}–${hm(e)}`);
    m = e;
  }
  const ACTS = ["Morning meeting", "Math", "Reading", "Recess", "Specials", "Lunch", "Writing", "Science/SS", "Pack up"];
  const day = {
    ...bigRoom,
    students: bigRoom.students.slice(0, 10),
    schedule: {
      ...bigRoom.schedule,
      blocks: NAMES.slice(0, 10).flatMap((n, ni) =>
        ranges.map((time, k) => ({
          time,
          student: n,
          activity: ACTS[(ni + k) % ACTS.length],
          staff: k % 2 ? "Dana" : "Marco",
          service: k % 2 ? "INT-R" : "Gen Ed",
        })),
      ),
    },
  };
  const { p, ctx } = await openBoard(1920, 1080, day);
  const m = await p.evaluate(() => {
    const t = document.querySelector("table");
    const wrap = t.parentElement;
    const rows = [...t.querySelectorAll("tbody tr")];
    const last = rows[rows.length - 1];
    const halfHours = [...t.querySelectorAll("tbody td[rowspan='2']:not([data-note])")];
    return {
      rows: rows.length,
      font: parseFloat(getComputedStyle(t).fontSize),
      tall: wrap.getBoundingClientRect().bottom - window.innerHeight,
      sideways: wrap.scrollWidth - wrap.clientWidth,
      halfHours: halfHours.length,
      halfWithLine: halfHours.filter((c) => c.querySelector(".opacity-80")).length,
      lastWithLine: last.querySelectorAll(".opacity-80").length,
    };
  });
  ok(m.rows === 28, `the whole day is on the ladder (${m.rows} rows)`);
  ok(m.font >= 18, `the activities keep their size (${m.font}px)`);
  ok(m.halfWithLine >= m.halfHours * 0.8,
     `the half-hour blocks keep their service and adult (${m.halfWithLine} of ${m.halfHours})`);
  ok(m.lastWithLine === 0, "the quarter hour at the end does not try to");
  ok(m.tall <= 4 && m.sideways === 0, `and the day still fits the wall (${Math.round(m.tall)}px past the bottom)`);
  await ctx.close();
}

console.log("— The names stay at the top when the day scrolls —");
{
  // A day too long for the screen scrolls, and a board whose names
  // have scrolled off the top is a grid of coloured boxes belonging to
  // nobody. The grid scrolls in its own box so the header can pin to it.
  const NAMES13 = NAMES;
  const long = {
    ...bigRoom,
    schedule: {
      ...bigRoom.schedule,
      blocks: NAMES13.flatMap((n) =>
        Array.from({ length: 28 }, (_, i) => ({
          time: `${8 + Math.floor(i / 4)}:${String((i % 4) * 15).padStart(2, "0")}–${8 + Math.floor((i + 1) / 4)}:${String(((i + 1) % 4) * 15).padStart(2, "0")}`,
          student: n, activity: LONG[i % LONG.length], staff: "Dana", service: "INT-R",
        })),
      ),
    },
  };
  const { p, ctx } = await openBoard(1366, 600, long);
  const m = await p.evaluate(async () => {
    const wrap = document.querySelector("table").parentElement;
    const scrolls = wrap.scrollHeight > wrap.clientHeight + 1;
    wrap.scrollTop = 400;
    await new Promise((r) => setTimeout(r, 100));
    const top = wrap.getBoundingClientRect().top;
    const ths = [...document.querySelectorAll("thead th")];
    const name = ths[2].getBoundingClientRect();
    return {
      scrolls,
      moved: wrap.scrollTop,
      page: document.documentElement.scrollHeight - innerHeight,
      offsets: ths.map((t) => Math.round(t.getBoundingClientRect().top - top)),
      seen: document.elementFromPoint(name.left + 10, name.top + 8)?.closest("th")?.dataset.colName,
    };
  });
  ok(m.scrolls && m.moved > 300, `the long day scrolls, inside the grid (${m.moved}px)`);
  ok(m.offsets.every((o) => o <= 2), `every heading is still at the top (${[...new Set(m.offsets)]}px)`);
  ok(m.seen === NAMES13[1], `and is what is drawn there, over the cells (${m.seen})`);
  ok(m.page <= 0, "with no second scrollbar on the page");
  await ctx.close();

  const fits = await openBoard(1920, 1080);
  const f = await fits.p.evaluate(() => {
    const wrap = document.querySelector("table").parentElement;
    return wrap.scrollHeight - wrap.clientHeight;
  });
  ok(f <= 0, `a day that fits grows no scrollbar (${f}px over)`);
  await fits.ctx.close();
}

console.log("— The current half hour is a dark band with a line top and bottom —");
{
  // Read from across the room, so darker than the phone's and outlined.
  // The outline sits BEHIND the blocks: on top it struck through their
  // words, and a struck-through word on this board means absent.
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const p = await ctx.newPage();
  const at = new Date(); at.setHours(9, 40, 0, 0);
  await p.clock.install({ time: at });
  await p.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));
  await p.goto(`${BASE}?demo=1#/board`);
  await p.clock.runFor(2500);
  await p.waitForLoadState("load");
  await p.clock.runFor(2500);
  await p.waitForSelector("[data-now-band]");
  const m = await p.evaluate(() => {
    const band = document.querySelector("[data-now-band]");
    const lit = [...document.querySelectorAll("tbody tr[data-live]")];
    const b = band.getBoundingClientRect();
    const blocks = [...document.querySelectorAll("tbody td:not([data-note]) .rounded")];
    const crossing = blocks.filter((d) => {
      const r = d.getBoundingClientRect();
      return r.top < b.top && r.bottom > b.top;
    });
    return {
      times: lit.map((r) => r.querySelector("td").innerText.trim()),
      top: Math.round(b.top) - Math.round(lit[0].getBoundingClientRect().top),
      bottom: Math.round(b.bottom) - Math.round(lit.at(-1).getBoundingClientRect().bottom),
      fill: getComputedStyle(lit[0]).backgroundColor,
      line: getComputedStyle(band).borderTopWidth,
      clockEdge: getComputedStyle(lit[0].querySelector("td")).boxShadow,
      crossing: crossing.length,
      above: crossing.every((d) => Number(getComputedStyle(d).zIndex) > Number(getComputedStyle(band).zIndex)),
      opaque: crossing.every((d) => getComputedStyle(d).backgroundColor !== "rgba(0, 0, 0, 0)"),
    };
  });
  ok(m.times.join() === "9:30,9:45", `the band is 9:30 to 10:00 at 9:40 (${m.times})`);
  ok(m.fill === "rgb(148, 163, 184)", `darker than the phone's grey (${m.fill})`);
  ok(m.line === "3px" && m.top === 0 && m.bottom === 0, "a 3px line on its exact top and bottom edges");
  ok(/inset/.test(m.clockEdge), "the sticky clock carries the line too");
  ok(m.crossing > 0 && m.above, `the blocks it crosses sit above the line (${m.crossing})`);
  ok(m.opaque, "and every one of them is opaque, so no word is struck through");
  await ctx.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
