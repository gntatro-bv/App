import type {
  LitMiss,
  LitPointer,
  LitPriority,
  LitSkill,
} from "../types/literacy";

/**
 * Choosing the cards for an auditory drill.
 *
 * Pure functions on purpose: this is the only part of the literacy app
 * with real reasoning in it, and it is far easier to be sure of at a
 * desk than in front of a child.
 *
 * The shape is a priority fill. Each band contributes cards in turn
 * until the child's card count is reached; if the top bands fill it, the
 * lower ones simply do not run that day. The bands, and their order,
 * are the teacher's to rearrange.
 */

/** The cards a pointer puts in play, in sequence order. */
export function cardsInPlay(
  skills: LitSkill[],
  pointer: LitPointer | undefined,
): { card: string; skillId: string; isVowel: boolean }[] {
  if (!pointer?.throughSkillId) return [];
  const end = skills.findIndex((s) => s.id === pointer.throughSkillId);
  if (end < 0) return [];
  // Everything up to and including the pointer — then, if the teacher
  // has ticked individual skills, only those.
  const ticked = pointer.onlySkillIds;
  return skills
    .slice(0, end + 1)
    .filter((s) => !ticked || ticked.includes(s.id))
    .flatMap((s) =>
      s.cards.map((card) => ({
        card,
        skillId: s.id,
        isVowel: !!s.isVowel,
      })),
    );
}

export interface QueueInput {
  skills: LitSkill[];
  pointer: LitPointer | undefined;
  /** How many cards this child gets. */
  count: number;
  /** Every miss on record for this child. */
  misses: LitMiss[];
  /** Today, so "yesterday" means the session before this one. */
  today: string;
  /** Misses logged in today's visual drill, which runs first. */
  missedVisualToday?: string[];
  order: LitPriority[];
  /** Which vowels the vowel band prioritises. Empty means all of them. */
  vowelFocus: string[];
  /** Most vowels the band may take in one drill; 0 is no cap. */
  vowelCap?: number;
  /** How many cards this child has been dealt from the remainder, ever. */
  cyclePosition: number;
  /** The same, inside the vowel band, when it is capped. */
  vowelPosition?: number;
}

export interface QueueResult {
  /** The chosen cards, in priority order. */
  cards: string[];
  /** Which band each card came from, for showing the teacher why. */
  from: Record<string, LitPriority>;
  /** The new cycle position to store — only the remainder moves it. */
  cyclePosition: number;
  /** The new position inside the vowel band, when it is capped. */
  vowelPosition: number;
}

/**
 * The most recent session before today that this child was drilled in.
 *
 * "Yesterday" cannot be today minus one: a child is not drilled at the
 * weekend, or on a day they were away, and the misses from the last
 * lesson are the ones that should come back first.
 */
export function previousSessionDate(
  misses: LitMiss[],
  today: string,
): string | null {
  const before = misses
    .filter((m) => m.date < today)
    .map((m) => m.date)
    .sort();
  return before.length ? before[before.length - 1] : null;
}

export function buildAuditoryQueue(input: QueueInput): QueueResult {
  const {
    skills,
    pointer,
    count,
    misses,
    today,
    missedVisualToday = [],
    order,
    vowelFocus,
    vowelCap = 0,
    cyclePosition,
    vowelPosition = 0,
  } = input;

  const inPlay = cardsInPlay(skills, pointer);
  const allowed = new Set(inPlay.map((c) => c.card));
  const cards: string[] = [];
  const fromBand: Record<string, LitPriority> = {};
  let position = cyclePosition;
  let vowelPos = vowelPosition;

  /**
   * Deal from a pool by walking it from a kept position, wrapping once.
   *
   * Both the remainder and a capped vowel band need this: serving a
   * pool from the front every day means the back of it is never
   * reached. `limit` is how many this band may take; the overall card
   * count still applies on top.
   */
  const rotate = (pool: string[], band: LitPriority, from: number, limit: number) => {
    if (pool.length === 0) return from;
    let at = from;
    let dealt = 0;
    const start = from % pool.length;
    for (let i = 0; i < pool.length; i++) {
      if (cards.length >= count || dealt >= limit) break;
      const card = pool[(start + i) % pool.length];
      if (!allowed.has(card) || fromBand[card]) continue;
      cards.push(card);
      fromBand[card] = band;
      dealt++;
      // Only what was actually dealt moves the position on, or a day
      // that needed nothing here would skip a stretch of the pool.
      at++;
    }
    return at;
  };

  const take = (candidates: string[], band: LitPriority) => {
    for (const card of candidates) {
      if (cards.length >= count) return;
      // A card already chosen by a higher band is not taken twice — the
      // lower band just moves on to its next candidate.
      if (!allowed.has(card) || fromBand[card]) continue;
      cards.push(card);
      fromBand[card] = band;
    }
  };

  const yesterday = previousSessionDate(misses, today);

  for (const band of order) {
    if (cards.length >= count) break;
    if (band === "missedYesterday") {
      if (!yesterday) continue;
      take(
        misses
          .filter(
            (m) =>
              m.date === yesterday &&
              (m.component === "visual" || m.component === "auditory"),
          )
          .map((m) => m.item),
        band,
      );
    } else if (band === "vowels") {
      const wanted = new Set(vowelFocus);
      const pool = inPlay
        .filter((c) => c.isVowel && (wanted.size === 0 || wanted.has(c.card)))
        .map((c) => c.card);
      // Uncapped, the band takes every vowel in play — which late in the
      // sequence is around fifty, enough to fill any queue on its own and
      // leave the remainder never running. A cap rotates through them
      // instead, so the vowels are all covered over a few days AND the
      // rest of the sequence still gets dealt.
      if (vowelCap > 0) vowelPos = rotate(pool, band, vowelPos, vowelCap);
      else take(pool, band);
    } else if (band === "missedVisual") {
      take(missedVisualToday, band);
    } else if (band === "remainder") {
      // The rotation. Start where this child left off and walk forward,
      // wrapping once — so the tail of the sequence is reached in time
      // instead of the first few cards being re-dealt every day.
      position = rotate(inPlay.map((c) => c.card), band, position, Infinity);
    }
  }

  return { cards, from: fromBand, cyclePosition: position, vowelPosition: vowelPos };
}

/**
 * The order the chosen cards are shown in.
 *
 * Presentation only. Which cards were chosen is already settled above,
 * and shuffling here must never change that — the teacher's default is
 * randomised so a child cannot learn the running order.
 */
export function presentationOrder(
  cards: string[],
  mode: "random" | "priority",
  rand: () => number = Math.random,
): string[] {
  if (mode === "priority") return [...cards];
  const out = [...cards];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
