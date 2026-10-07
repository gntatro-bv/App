import type { Student } from "../types";

/**
 * Every score this child has, as a spreadsheet.
 *
 * Written for the moment before a goal is deleted, which is the one
 * moment in the app where numbers really do stop existing. A JSON
 * backup already exists and is the thing to restore from; this is the
 * thing to OPEN — a teacher who wants to know what Ava's percentages
 * were in October is not going to read a JSON file, and a record
 * nobody can read is not a record.
 *
 * It is the whole child rather than the one goal being deleted. The
 * file is for keeping, and "all of Ava's data on the day I tidied her
 * goals" is a more useful thing to have kept than one column of it.
 */
export function goalDataCsv(student: Student): string {
  const rows: string[][] = [
    [
      "Student",
      "Goal",
      "Type",
      "Baseline",
      "Goal",
      "Graph top",
      "Date",
      "Score",
      "Correct",
      "Attempts",
      "Logged by",
      "Note",
    ],
  ];
  for (const goal of student.goals) {
    const scores = student.data?.[goal.id] ?? {};
    const dates = Object.keys(scores).sort();
    if (!dates.length) {
      // A goal with nothing on it still gets a line. Its absence from
      // the file would read as "this goal was never set up", which is a
      // different fact from "nobody ever scored it".
      rows.push([
        student.fullName || student.name,
        goal.label,
        goal.type,
        goal.baseline == null ? "" : String(goal.baseline),
        goal.target == null ? "" : String(goal.target),
        String(goal.max),
        "",
        "(never scored)",
        "",
        "",
        "",
        "",
      ]);
      continue;
    }
    for (const date of dates) {
      const trials = student.dataTrials?.[goal.id]?.[date];
      rows.push([
        student.fullName || student.name,
        goal.label,
        goal.type,
        goal.baseline == null ? "" : String(goal.baseline),
        goal.target == null ? "" : String(goal.target),
        String(goal.max),
        date,
        String(scores[date]),
        trials ? String(trials.c) : "",
        trials ? String(trials.a) : "",
        student.dataBy?.[goal.id]?.[date] ?? "",
        student.dataNotes?.[goal.id]?.[date] ?? "",
      ]);
    }
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/**
 * Excel reads a bare newline inside a quoted field, so a para's note
 * only has to be quoted — but a cell starting =, +, - or @ is run as a
 * FORMULA when the file is opened, which is how a note becomes an
 * attack on the person who reads it. A leading apostrophe stops that
 * and shows nothing.
 */
function csvCell(value: string): string {
  const risky = /^[=+\-@\t\r]/.test(value);
  const text = risky ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The filename a teacher will recognise in six months. */
export function goalDataFilename(student: Student, today: string): string {
  const who = (student.fullName || student.name || "student")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  return `${who}-goal-data-${today}.csv`;
}
