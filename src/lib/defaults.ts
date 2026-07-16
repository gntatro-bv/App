import type {
  DayCell,
  DayKey,
  DefaultWeek,
  SessionRow,
  SessionType,
  TimeBlock,
  WeeklyPlan,
} from "../types";
import { emptyAbsences } from "../types";
import { materialItems } from "./materials";

export const TIME_SLOTS = [
  "8:30–9:00",
  "9:00–9:30",
  "9:30–10:00",
  "10:00–10:30",
  "10:30–11:00",
  "11:00–11:30",
  "11:30–12:00",
  "12:00–12:30",
  "12:30–1:00",
  "1:00–1:30",
  "1:30–2:00",
  "2:00–2:30",
  "2:30–3:00",
  "3:00–3:30",
];

export function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function defaultTemplates() {
  const t = (name: string, sections: string[]) => ({
    id: uid(),
    name,
    sections: sections.map((s) => ({
      name: s,
      defaultContent: "",
      visible: true,
    })),
    standards: "",
  });
  return [
    t("Direct Instruction", [
      "Do Now",
      "Objective",
      "Guided Practice",
      "Independent Practice",
      "Closure",
    ]),
    t("Small Group Rotation", [
      "Warm-up",
      "Teacher Table",
      "Independent Station",
      "Wrap-up",
    ]),
    t("Simple", ["Activity", "Notes"]),
  ];
}

function emptyDays(): Record<DayKey, DayCell> {
  return {
    mon: { text: "", style: "normal" },
    tue: { text: "", style: "normal" },
    wed: { text: "", style: "normal" },
    thu: { text: "", style: "normal" },
    fri: { text: "", style: "normal" },
  };
}

export function emptySteps(): Record<DayKey, string> {
  return { mon: "", tue: "", wed: "", thu: "", fri: "" };
}

export function makeRow(name: string, type: SessionType): SessionRow {
  return {
    id: uid(),
    name,
    type,
    status: "",
    days: emptyDays(),
    objective: "",
    materials: [],
    steps: emptySteps(),
    notes: "",
  };
}

function makeBlock(time: string, rows: SessionRow[]): TimeBlock {
  return { id: uid(), time, rows };
}

function cell(text: string, style: DayCell["style"] = "normal"): DayCell {
  return { text, style };
}

export function buildDefaultPlan(weekOf: string): WeeklyPlan {
  const now = new Date().toISOString();

  const rounds = makeRow("Rounds / Check-Ins", "independent");
  rounds.materials = materialItems("iPad");
  rounds.days = {
    mon: cell("Rounds"),
    tue: cell("PLC"),
    wed: cell("Jordan & Harper Late\nRounds"),
    thu: cell("Rounds"),
    fri: cell("Rounds"),
  };

  const emeryReading = makeRow("Emery Reading", "reading");
  const devonArrives = makeRow("Devon Arrives 9:15", "transition");

  const devonReading = makeRow("Devon Reading (9:25–9:50)", "reading");
  const emeryInd = makeRow("Emery Ind. or Para", "para");

  const rowanMath1 = makeRow("Rowan Math", "math");
  const devonIready1 = makeRow("Devon iReady/Speech/OT, etc.", "independent");
  devonIready1.days = {
    mon: cell("Devon Speech", "pullout"),
    tue: cell("My Path"),
    wed: cell("Devon OT", "pullout"),
    thu: cell("Devon Speech", "pullout"),
    fri: cell("Devon OT", "pullout"),
  };
  const emeryIready1 = makeRow("Emery iReady/Speech/OT, etc.", "independent");
  emeryIready1.days = {
    mon: cell("Emery Speech", "pullout"),
    tue: cell("My Path/Snack"),
    wed: cell("", "unavailable"),
    thu: cell("", "unavailable"),
    fri: cell("", "unavailable"),
  };

  const rowanReading = makeRow("Rowan Reading", "reading");
  const devonIready2 = makeRow("Devon iReady/Speech/OT, etc.", "independent");
  devonIready2.days = {
    mon: cell("My Path"),
    tue: cell("Math Bin with Para"),
    wed: cell("My Path"),
    thu: cell("My Path"),
    fri: cell("Devon OT", "pullout"),
  };
  const emeryIready2 = makeRow("Emery iReady/Speech/OT, etc.", "independent");
  emeryIready2.days = {
    mon: cell("Math Bin with Para"),
    tue: cell("Math Bin with Para"),
    wed: cell("Math Bin with Para"),
    thu: cell("", "unavailable"),
    fri: cell("Emery Speech", "pullout"),
  };
  const harperFinley = makeRow("Harper and Finley", "independent");
  harperFinley.days = {
    mon: cell("Floor Time"),
    tue: cell("Floor Time"),
    wed: cell("Harper OT", "pullout"),
    thu: cell("Harper OT", "pullout"),
    fri: cell("Jordan OT", "pullout"),
  };

  const gr2Math = makeRow("2nd Gr Math Group or Amplify", "math");
  gr2Math.days = { ...emptyDays(), mon: cell("iReady") };
  const k1Reading = makeRow("K/1 Reading Group", "reading");

  const sharedReading = makeRow("Shared Reading", "reading");
  const finleyCaseySpeech = makeRow("", "independent");
  finleyCaseySpeech.days = {
    mon: cell("Finley Speech", "pullout"),
    tue: cell("", "unavailable"),
    wed: cell("Casey Speech", "pullout"),
    thu: cell("Finley Speech", "pullout"),
    fri: cell("Casey Speech", "pullout"),
  };

  const k1Sel = makeRow("K/1 SEL", "sel");

  const kinderMath = makeRow("Kinder Math", "math");

  const readingComp = makeRow("Reading Comp", "reading");
  const jordanHarper = makeRow("Jordan / Harper", "independent");
  jordanHarper.days = {
    mon: cell("Jordan/Harper Speech", "pullout"),
    tue: cell("", "unavailable"),
    wed: cell("", "unavailable"),
    thu: cell("Jordan/Harper Speech", "pullout"),
    fri: cell("Jordan OT", "pullout"),
  };

  const quinnReading = makeRow("Quinn Reading", "reading");
  quinnReading.days = {
    ...emptyDays(),
    wed: cell("Quinn Speech", "pullout"),
  };

  const writingGroup = makeRow("Writing Group", "writing");
  const quinnMath = makeRow("Quinn Math", "math");
  quinnMath.days = { ...emptyDays(), thu: cell("Finley OT", "pullout") };

  const harperFinleyLate = makeRow("Harper, Finley", "para");

  const timeBlocks: TimeBlock[] = [
    makeBlock("8:30–9:00", [rounds]),
    makeBlock("9:00–9:30", [emeryReading, devonArrives]),
    makeBlock("9:30–10:00", [devonReading, emeryInd]),
    makeBlock("10:00–10:30", [rowanMath1, devonIready1, emeryIready1]),
    makeBlock("10:30–11:00", [rowanReading, devonIready2, emeryIready2, harperFinley]),
    makeBlock("11:00–11:30", [gr2Math]),
    makeBlock("11:30–12:00", [k1Reading]),
    makeBlock("12:00–12:30", [sharedReading, finleyCaseySpeech]),
    makeBlock("12:30–1:00", [k1Sel]),
    makeBlock("1:00–1:30", [kinderMath]),
    makeBlock("1:30–2:00", [readingComp, jordanHarper]),
    makeBlock("2:00–2:30", [quinnReading]),
    makeBlock("2:30–3:00", [writingGroup, quinnMath]),
    makeBlock("3:00–3:30", [harperFinleyLate]),
  ];

  return {
    id: uid(),
    weekOf,
    timeBlocks,
    absences: emptyAbsences(),
    createdAt: now,
    updatedAt: now,
  };
}

export function buildBlankPlan(weekOf: string): WeeklyPlan {
  const now = new Date().toISOString();
  return {
    id: uid(),
    weekOf,
    timeBlocks: TIME_SLOTS.map((t) =>
      makeBlock(t, [makeRow("", "independent")]),
    ),
    absences: emptyAbsences(),
    createdAt: now,
    updatedAt: now,
  };
}

/** A new week pre-filled from the teacher's ⭐ default week: same block
 * times and group names/types, all content empty. */
export function buildPlanFromDefault(
  weekOf: string,
  dw: DefaultWeek,
): WeeklyPlan {
  const now = new Date().toISOString();
  return {
    id: uid(),
    weekOf,
    timeBlocks: dw.blocks.map((b) =>
      makeBlock(
        b.time,
        b.rows.length > 0
          ? b.rows.map((r) => makeRow(r.name, r.type))
          : [makeRow("", "independent")],
      ),
    ),
    absences: emptyAbsences(),
    createdAt: now,
    updatedAt: now,
  };
}
