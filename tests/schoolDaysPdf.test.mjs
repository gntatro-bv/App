import { load, ok, section, done } from "./harness.mjs";

const { schoolDaysPdf } = await load("src/lib/schoolDaysPdf.ts");
const { classDays } = await load("src/lib/scheduling.ts");

const calendar = {
  termStart: "2026-08-24",
  termEnd: "2027-06-04",
  schoolDays: ["mon", "tue", "wed", "thu", "fri"],
  noSchoolDays: { "2026-09-07": "Labor Day", "2026-11-26": "Thanksgiving" },
  rotationLabels: ["A", "B"],
  quarterEnds: [],
};
const pdf = schoolDaysPdf(calendar, "2026-10-09");
const n = classDays(calendar).length;

section("Every school day is on it, and no day off is");
ok(pdf.includes(`(${n} school days, Mon, Aug 24, 2026 to Fri, Jun 4, 2027)`), "the term is summed up at the top");
ok(pdf.includes(`(${n}) Tj`), "the last day carries the last number");
ok(pdf.includes("(Tue  Sep 8) Tj"), "a normal school day is listed");
ok(!pdf.includes("(Mon  Sep 7) Tj"), "Labor Day is left off");
ok(!pdf.includes("(Thu  Nov 26) Tj"), "Thanksgiving is left off");
ok(!pdf.includes("(Sat  Aug 29) Tj"), "weekends are left off");

section("A reader can find every object in the file");
const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
ok(pdf.slice(xref, xref + 4) === "xref", "startxref points at the xref table");
const rows = pdf.slice(xref).split("\n").filter((l) => / n $/.test(l));
ok(
  rows.every((row, i) => pdf.startsWith(`${i + 1} 0 obj`, Number(row.slice(0, 10)))),
  "each xref offset lands on its object",
);
ok(/\/Count [2-9] /.test(pdf), "a full year runs to more than one page");

section("ESY gets its own section");
const withEsy = schoolDaysPdf({ ...calendar, esyStart: "2027-06-21", esyEnd: "2027-06-25" }, "2026-10-09");
ok(withEsy.includes("(Extended School Year \\(5 days\\)) Tj"), "the ESY week is listed under its own heading");

done();
