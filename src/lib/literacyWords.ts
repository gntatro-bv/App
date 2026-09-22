import type { LitPointer, LitSegment, LitSkill, LitWord } from "../types/literacy";
import { cardsInPlay } from "./literacyQueue";

/**
 * The word bank: segmenting words, and pulling them back out by skill.
 *
 * Tagging a word IS segmenting it here. That falls out of one decision —
 * that a miss is recorded against the part of the word that was wrong,
 * not against every skill the word happens to contain — and it pays for
 * itself: the tap targets come straight from the segments, the skill
 * list is derived rather than typed, and "is this word in play" becomes
 * an exact question rather than a matter of having tagged thoroughly.
 */

/**
 * Every grapheme in the sequence, pointing at the skill that teaches it.
 *
 * A grapheme can belong to several steps — `ea` is taught three times,
 * for /ē/, /ĕ/ and /ā/. The EARLIEST wins here, because that is the one
 * a child has been taught by the time the word is usable. The teacher
 * can reassign a segment afterwards.
 *
 * Split digraphs (`a_e`) are skipped: they are not contiguous letters
 * and cannot be matched by scanning. Assign them by hand.
 */
export function graphemeIndex(skills: LitSkill[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const skill of skills)
    for (const card of skill.cards) {
      if (card.includes("_")) continue;
      const key = card.toLowerCase();
      if (!index.has(key)) index.set(key, skill.id);
    }
  return index;
}

/**
 * Split a word into its graphemes, longest match first.
 *
 * Longest first matters: without it `ship` becomes s-h-i-p and the
 * digraph is lost. Anything unrecognised comes back as a single
 * character with no skill, so the teacher can see what the app did not
 * know rather than it being silently absorbed.
 */
export function segmentWord(text: string, skills: LitSkill[]): LitSegment[] {
  const index = graphemeIndex(skills);
  const graphemes = [...index.keys()].sort((a, b) => b.length - a.length);
  const out: LitSegment[] = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i).toLowerCase();
    const hit = graphemes.find((g) => rest.startsWith(g));
    if (hit) {
      out.push({ text: text.slice(i, i + hit.length), skillId: index.get(hit) });
      i += hit.length;
    } else {
      out.push({ text: text[i] });
      i += 1;
    }
  }
  return out;
}

/** The skills a word contains, in order, without repeats. */
export function skillsOf(segments: LitSegment[]): string[] {
  return [...new Set(segments.map((s) => s.skillId).filter(Boolean))] as string[];
}

/** Build a word from its text, ready to store. */
export function makeWord(
  id: string,
  text: string,
  skills: LitSkill[],
  tags: string[] = [],
): LitWord {
  const segments = segmentWord(text.trim(), skills);
  return { id, text: text.trim(), segments, skillIds: skillsOf(segments), tags };
}

/** Re-derive after the teacher edits a segment's skill. */
export function retagWord(word: LitWord, segments: LitSegment[]): LitWord {
  return { ...word, segments, skillIds: skillsOf(segments) };
}

/**
 * Whether a word may be shown to a child at this pointer.
 *
 * EVERY skill in the word must be in play, not just the one it is being
 * used to practise — a child should never meet a grapheme they have not
 * been taught inside a word chosen to practise one they have. Segments
 * the sequence does not name do not gate: nothing is known about them,
 * so refusing the word on their account would only hide words.
 */
export function wordInPlay(
  word: LitWord,
  skills: LitSkill[],
  pointer: LitPointer | undefined,
): boolean {
  const live = new Set(cardsInPlay(skills, pointer).map((c) => c.skillId));
  return word.skillIds.every((id) => live.has(id));
}

/** Words that practise a skill, and that this child may be shown. */
export function wordsForSkill(
  words: LitWord[],
  skillId: string,
  skills: LitSkill[],
  pointer: LitPointer | undefined,
): LitWord[] {
  return words.filter(
    (w) => w.skillIds.includes(skillId) && wordInPlay(w, skills, pointer),
  );
}

/** Letters the sequence could not name, for the word bank to surface. */
export function unknownLetters(word: LitWord): string[] {
  return word.segments.filter((s) => !s.skillId).map((s) => s.text);
}
