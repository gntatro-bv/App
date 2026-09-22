/**
 * The structured literacy lesson app's data model.
 *
 * All of this is the TEACHER's. The drills, the error logging, the word
 * bank, the queues and the scope and sequence never reach a para phone —
 * what a para gets is a short read-only outline of the day, built from
 * this at push time. That is deliberate: the room payload is polled all
 * day by every phone and by the board.
 *
 * It lives in `usePlanStore` with the schedule and the IEP data, because
 * it is one app and a lesson needs a child's goals. It is in its own
 * file only because it is long. The decisions are in
 * `docs/literacy-spec.md`.
 */

/** The fourteen components, in the order a lesson runs them. */
export const LIT_COMPONENTS = [
  "handwriting",
  "visual",
  "auditory",
  "blending",
  "phonological",
  "reviewWords",
  "reviewSpelling",
  "redWords",
  "newConcept",
  "newWords",
  "newSpelling",
  "dictation",
  "game",
  "reading",
] as const;

export type LitComponent = (typeof LIT_COMPONENTS)[number];

export const LIT_COMPONENT_LABEL: Record<LitComponent, string> = {
  handwriting: "Handwriting",
  visual: "Visual drill",
  auditory: "Auditory drill",
  blending: "Blending drill",
  phonological: "Phonological awareness",
  reviewWords: "Review words",
  reviewSpelling: "Review spelling",
  redWords: "Red words",
  newConcept: "New concept",
  newWords: "New words",
  newSpelling: "New spelling",
  dictation: "Dictation",
  game: "Game",
  reading: "Reading",
};

/**
 * One step of the teacher's scope and sequence.
 *
 * A skill is a teaching point, and a teaching point can put more than
 * one card in front of a child — "consonant digraphs" is one step but
 * several graphemes. The drills deal in cards, so a skill carries its
 * own list rather than being assumed to be a single letter.
 */
export interface LitSkill {
  id: string;
  /** The teacher's own wording, e.g. "Consonant digraph SH". */
  label: string;
  /** What goes on a card: graphemes to see, sounds to hear. */
  cards: string[];
  /** Vowels are a priority band of their own in the auditory queue. */
  isVowel?: boolean;
}

/**
 * How far along the sequence a child or group is working.
 *
 * The pointer includes everything up to and including the skill it
 * names. `onlySkillIds`, when set, narrows that to a ticked subset —
 * the spec's second selection mode. An empty array is not the same as
 * unset: it means nothing is ticked yet.
 */
export interface LitPointer {
  throughSkillId: string | null;
  onlySkillIds?: string[];
}

/** A small group that runs a lesson together. */
export interface LitGroup {
  id: string;
  name: string;
  studentIds: string[];
  /** Groups are expected to move together, so the pointer lives here. */
  pointer: LitPointer;
  createdAt: string;
}

/**
 * The auditory drill's priority bands, in the order they fill the queue.
 *
 * The order is the teacher's to rearrange, which is why it is a list in
 * the store rather than the sequence of an `if`.
 */
export const LIT_PRIORITIES = [
  "missedYesterday",
  "vowels",
  "missedVisual",
  "remainder",
] as const;

export type LitPriority = (typeof LIT_PRIORITIES)[number];

export const LIT_PRIORITY_LABEL: Record<LitPriority, string> = {
  missedYesterday: "Missed in yesterday's drills",
  vowels: "Vowels",
  missedVisual: "Missed in today's visual drill",
  remainder: "Everything else, in rotation",
};

/** Per-child settings that override the group's. */
export interface LitStudentSettings {
  /** Overrides the group pointer when a child is not with the group. */
  pointer?: LitPointer;
  /** The auditory drill's card count is set per child. */
  auditoryCards?: number;
  /**
   * The IEP goal phonological awareness scores are written to. Chosen
   * once, kept, changeable. Null means asked and answered: no goal.
   */
  paGoalId?: string | null;
  handwritingMode?: "letterOfTheDay" | "alphabet";
}

/**
 * One thing a child got wrong, in one component, on one day.
 *
 * Misses only: the drills do not record a verdict on every card, so no
 * row means it was not missed rather than not seen. This is what
 * feed-forward reads.
 *
 * Phonological awareness is deliberately NOT here — it writes a session
 * score to its IEP goal and keeps nothing else, so it does not feed
 * forward. Handwriting IS here but is for reporting only, and feed
 * forward must skip it.
 */
export interface LitMiss {
  id: string;
  /** dateISO. */
  date: string;
  studentId: string;
  component: LitComponent;
  /** The card missed — a grapheme in the drills, a letter in handwriting. */
  item: string;
  skillId?: string;
  /** Preset categories, e.g. "b/d/p/q", "added schwa", "wrong start". */
  reasons: string[];
}

/** A word in the teacher's own bank. */
export interface LitWord {
  id: string;
  text: string;
  /** Which teaching points it exercises — how "SH words" gets asked. */
  skillIds: string[];
  /** The teacher's own characteristics: syllable type, real/nonsense… */
  tags: string[];
}

/** Everything literacy keeps, as one slice of the store. */
export interface LitState {
  /** The scope and sequence. The order of this array IS the sequence. */
  litSkills: LitSkill[];
  litGroups: LitGroup[];
  litStudents: Record<string, LitStudentSettings>;
  litWords: LitWord[];
  /** Append-only, like the IEP entries: a re-score is another row. */
  litMisses: LitMiss[];
  litPriorityOrder: LitPriority[];
  /** Which vowels the vowel band prioritises. Empty means all of them. */
  litVowelFocus: string[];
  /** Randomised is the teacher's default. It changes the order cards are
   * shown in, never which cards were chosen. */
  litPresentation: "random" | "priority";
  /**
   * Where each child's remainder cycle has got to: studentId → how many
   * cards have been dealt from it, all time.
   *
   * This kept position is the whole reason the rotation is even. Without
   * it the remainder restarts at the beginning of the sequence every day
   * and the tail is never reached.
   */
  litCycle: Record<string, number>;
  /** Letter of the day, in the teacher's order; the date picks one. */
  litHandwritingSequence: string[];
}

export const LIT_DEFAULTS: LitState = {
  litSkills: [],
  litGroups: [],
  litStudents: {},
  litWords: [],
  litMisses: [],
  litPriorityOrder: ["missedYesterday", "vowels", "missedVisual", "remainder"],
  litVowelFocus: [],
  litPresentation: "random",
  litCycle: {},
  litHandwritingSequence: [],
};
