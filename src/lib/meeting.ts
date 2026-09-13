import type { MeetingSectionKey, MeetingSections } from "../types";

export const DEFAULT_SECTIONS: MeetingSections = {
  calendar: true,
  weather: true,
  feelings: true,
  question: true,
  staff: true,
};

export const MEETING_SECTIONS: {
  key: MeetingSectionKey;
  label: string;
  hint: string;
}[] = [
  { key: "calendar", label: "Day and date", hint: "Day of the week, the date, and the school-day counter." },
  { key: "weather", label: "Weather", hint: "Tap-to-pick weather icons." },
  { key: "feelings", label: "Feelings check-in", hint: "Children pick a feeling as they tap in, and the board shows who feels what." },
  { key: "question", label: "Question of the day", hint: "A prompt with picture choices, answered at check-in, tallied on the board." },
  { key: "staff", label: "Grown-ups in/out", hint: "Who is in today. Rotation slides flag a leader marked out." },
];

/** Fills in any section missing from stored settings, so an older save still loads. */
export function withSectionDefaults(
  sections: Partial<MeetingSections> | undefined,
): MeetingSections {
  return { ...DEFAULT_SECTIONS, ...(sections ?? {}) };
}

export type CheckInStep = "attendance" | "feeling" | "question";

/**
 * Which screens a child walks through when they tap their face.
 *
 * The steps follow the board: switching off the feelings panel also stops the
 * app asking for a feeling, because collecting an answer nothing displays would
 * just be a tax on the child's morning.
 */
export function checkInSteps(
  sections: MeetingSections,
  hasQuestion: boolean,
): CheckInStep[] {
  const steps: CheckInStep[] = ["attendance"];
  if (sections.feelings) steps.push("feeling");
  if (sections.question && hasQuestion) steps.push("question");
  return steps;
}

/** The step after `current`, or null when the child is done. */
export function stepAfter(
  steps: CheckInStep[],
  current: CheckInStep,
): CheckInStep | null {
  const next = steps[steps.indexOf(current) + 1];
  return next ?? null;
}
