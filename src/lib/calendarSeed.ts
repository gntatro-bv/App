// Seeded from the 📅 Dates sheet of SPED_IEP_Data_Tracker (Q1 2026).
// That sheet covers Q1 only (2026-08-13 → 2026-10-08, 37 class days), so the term end
// below is a typical school-year end — adjust it in Calendar Setup.
// The no-school days are the real weekday gaps from the sheet.
import type { SchoolCalendar } from "../types";

const CALENDAR_SEED: SchoolCalendar = {
  "termStart": "2026-08-13",
  "termEnd": "2027-05-28",
  "schoolDays": [
    "mon",
    "tue",
    "wed",
    "thu",
    "fri"
  ],
  "noSchoolDays": {
    "2026-08-28": "No school",
    "2026-09-07": "No school",
    "2026-09-08": "No school",
    "2026-09-25": "No school"
  },
  "rotationLabels": [],
  "quarterEnds": []
};

export function seedCalendar(): SchoolCalendar {
  return JSON.parse(JSON.stringify(CALENDAR_SEED));
}
