import { load, ok, section, done } from "./harness.mjs";

const { goalDataCsv, goalDataFilename } = await load("src/lib/goalExport.ts");

const rows = (csv) => csv.split("\r\n");
const cols = (line) => {
  // A small CSV reader, so the tests check the FILE and not the
  // string we happened to build.
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
};

const ana = {
  id: "ana", name: "Ana", fullName: "Ana Example", targets: {},
  goals: [
    { id: "g1", label: "Follows 2-step directions", type: "percent", max: 100, target: 80, baseline: 20 },
    { id: "g2", label: "Prompts in 10 min", type: "count", max: 10 },
    { id: "g3", label: "Never scored", type: "percent", max: 100 },
  ],
  data: {
    g1: { "2026-09-14": 60, "2026-10-01": 80 },
    g2: { "2026-09-30": 3 },
  },
  dataTrials: { g1: { "2026-09-14": { c: 3, a: 5 } } },
  dataBy: { g1: { "2026-10-01": "Dana" } },
  dataNotes: { g1: { "2026-09-14": 'refused twice, then "got it"' } },
};

section("Every score this child has, in one sheet");
{
  const r = rows(goalDataCsv(ana));
  ok(r[0].startsWith("Student,Goal,Type,Baseline,Goal,Graph top,Date,Score"),
     "there is a header row, so the file reads without a key");
  ok(r.length === 5,
     `one line per score, plus the never-scored goal and the header (${r.length})`);

  const first = cols(r[1]);
  ok(first[0] === "Ana Example", "the child's full name, which is what a filed copy needs");
  ok(first[1] === "Follows 2-step directions", "the goal as it is written");
  ok(first[3] === "20", "where the child started");
  ok(first[4] === "80", "and where the IEP says they are going");
  ok(first[6] === "2026-09-14" && first[7] === "60", "the date and the score");
  ok(first[8] === "3" && first[9] === "5", "the tally behind the percentage, where there is one");
  ok(first[11] === 'refused twice, then "got it"',
     "and the note, quotes and all");

  const second = cols(r[2]);
  ok(second[10] === "Dana", "who logged it, when a para did");
  ok(second[8] === "" && second[9] === "",
     "and empty tally columns rather than invented zeroes");
}

section("Dates come out in order, goal by goal");
{
  const r = rows(goalDataCsv(ana)).slice(1).map(cols);
  ok(r[0][6] < r[1][6], "a goal's scores are oldest first");
  ok(r[2][1] === "Prompts in 10 min", "and the goals keep the order the teacher put them in");
}

section("A goal nobody scored still gets a line");
{
  const r = rows(goalDataCsv(ana)).map(cols);
  const never = r.find((c) => c[1] === "Never scored");
  ok(!!never, "it is in the file");
  ok(never[7] === "(never scored)",
     "saying so in words — leaving it out would read as 'this goal never existed'");
  ok(never[6] === "", "with no date to pretend otherwise");
}

section("The file survives being opened");
{
  const risky = {
    ...ana,
    goals: [{ id: "g1", label: "Math, reading\nand writing", type: "percent", max: 100 }],
    data: { g1: { "2026-09-14": 50 } },
    dataTrials: {}, dataBy: {},
    dataNotes: { g1: { "2026-09-14": "=HYPERLINK(\"http://x\",\"click\")" } },
  };
  const line = rows(goalDataCsv(risky))[1];
  ok(line.includes('"Math, reading\nand writing"'),
     "a comma or a newline in a label is quoted, not left to split the row");
  const c = cols(line);
  ok(c[11].startsWith("'="),
     "a note starting with = is defused — a spreadsheet runs that as a formula");
  ok(c[11].includes("HYPERLINK"), "while still showing what was written");
}

section("The filename is one a teacher recognises in six months");
{
  ok(goalDataFilename(ana, "2026-10-07") === "Ana-Example-goal-data-2026-10-07.csv",
     "name, what it is, and when it was taken");
  ok(
    goalDataFilename({ name: "Jo", fullName: "Jo O'Neill-Smith", goals: [], data: {} }, "2026-10-07")
      === "Jo-ONeill-Smith-goal-data-2026-10-07.csv",
    "punctuation that a file system would argue with is dropped",
  );
}

done();
