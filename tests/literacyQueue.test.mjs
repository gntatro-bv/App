import { load, ok, section, done } from "./harness.mjs";

const { buildAuditoryQueue, cardsInPlay, presentationOrder, previousSessionDate } =
  await load("src/lib/literacyQueue.ts");

const skill = (id, cards, isVowel = false) => ({ id, label: id, cards, isVowel });
// A short sequence: consonants, then a vowel, then more consonants.
const SEQ = [
  skill("s1", ["m"]),
  skill("s2", ["s"]),
  skill("s3", ["a"], true),
  skill("s4", ["t"]),
  skill("s5", ["sh", "ch"]),
  skill("s6", ["i"], true),
  skill("s7", ["b"]),
];
const through = (id, only) => ({ throughSkillId: id, onlySkillIds: only });
const miss = (date, item, component = "auditory") => ({
  id: `${date}:${item}`, date, studentId: "a", component, item, reasons: [],
});
const ORDER = ["missedYesterday", "vowels", "missedVisual", "remainder"];
const base = {
  skills: SEQ, pointer: through("s7"), misses: [], today: "2026-09-22",
  order: ORDER, vowelFocus: [], cyclePosition: 0,
};

section("The pointer decides what is in play");
ok(cardsInPlay(SEQ, through("s4")).map((c) => c.card).join() === "m,s,a,t",
   "everything up to and including the pointer");
ok(cardsInPlay(SEQ, through("s5")).map((c) => c.card).join() === "m,s,a,t,sh,ch",
   "a skill can put more than one card in play");
ok(cardsInPlay(SEQ, through("s7"), []).length === 8, "and the whole sequence when it is at the end");
ok(cardsInPlay(SEQ, undefined).length === 0, "no pointer, nothing in play");
ok(cardsInPlay(SEQ, through("nope")).length === 0, "a pointer at a skill that is gone is not a crash");

section("Ticking individual skills narrows it");
ok(cardsInPlay(SEQ, through("s7", ["s3", "s6"])).map((c) => c.card).join() === "a,i",
   "only the ticked skills, still in sequence order");
ok(cardsInPlay(SEQ, through("s4", ["s5"])).length === 0,
   "a ticked skill past the pointer is still out of play");

section("Bands fill in the teacher's order");
{
  const q = buildAuditoryQueue({
    ...base, count: 3,
    misses: [miss("2026-09-21", "t"), miss("2026-09-21", "b")],
  });
  ok(q.cards.slice(0, 2).join() === "t,b", "yesterday's misses come first");
  ok(q.from["t"] === "missedYesterday", "and are marked as such");
  ok(q.cards.length === 3, "then the queue fills to the card count");
}
{
  const q = buildAuditoryQueue({ ...base, count: 2 });
  ok(q.cards.join() === "a,i", "with no misses, vowels lead");
  ok(q.from["a"] === "vowels", "marked as the vowel band");
}
{
  const q = buildAuditoryQueue({ ...base, count: 1, vowelFocus: ["i"] });
  ok(q.cards.join() === "i", "and the teacher can narrow which vowels");
}
{
  const q = buildAuditoryQueue({
    ...base, count: 4, vowelFocus: [], missedVisualToday: ["sh"],
  });
  ok(q.from["sh"] === "missedVisual", "today's visual misses come after the vowels");
}

section("A full higher band simply squeezes the lower ones out");
{
  const q = buildAuditoryQueue({
    ...base, count: 2,
    misses: [miss("2026-09-21", "m"), miss("2026-09-21", "s"), miss("2026-09-21", "t")],
  });
  ok(q.cards.length === 2, "the count is never exceeded");
  ok(q.cards.every((c) => q.from[c] === "missedYesterday"),
     "and the lower bands do not run that day");
  ok(q.cyclePosition === 0, "so the rotation does not move");
}

section("The order is the teacher's to rearrange");
{
  const q = buildAuditoryQueue({
    ...base, count: 2, missedVisualToday: ["sh"],
    order: ["missedVisual", "vowels", "missedYesterday", "remainder"],
  });
  ok(q.cards[0] === "sh", "putting visual misses first puts them first");
}

section("Yesterday means the last session, not the previous date");
{
  // Friday's lesson, then nothing over the weekend.
  const misses = [miss("2026-09-18", "t"), miss("2026-09-15", "m")];
  ok(previousSessionDate(misses, "2026-09-21") === "2026-09-18",
     "the most recent session before today");
  const q = buildAuditoryQueue({ ...base, count: 1, today: "2026-09-21", misses });
  ok(q.cards.join() === "t", "so Friday's misses come back on Monday");
}
ok(previousSessionDate([], "2026-09-22") === null, "a child with no history has no yesterday");
{
  const q = buildAuditoryQueue({ ...base, count: 1, misses: [] });
  ok(q.cards.length === 1, "and their queue still fills");
}

section("Handwriting misses never feed the drill");
{
  const q = buildAuditoryQueue({
    ...base, count: 1, misses: [miss("2026-09-21", "b", "handwriting")],
  });
  ok(q.cards.join() !== "b", "handwriting is for reporting only");
}

section("The remainder rotates and does not restart");
{
  // No misses, no vowels wanted: the remainder does all the work.
  const day = (pos) => buildAuditoryQueue({
    ...base, count: 2, order: ["remainder"], cyclePosition: pos,
  });
  const d1 = day(0);
  ok(d1.cards.join() === "m,s", `day one deals the first two (${d1.cards.join()})`);
  ok(d1.cyclePosition === 2, "and moves the position on");
  const d2 = day(d1.cyclePosition);
  ok(d2.cards.join() === "a,t", `day two carries on (${d2.cards.join()})`);
  const d3 = day(d2.cyclePosition);
  ok(d3.cards.join() === "sh,ch", `day three too (${d3.cards.join()})`);
  const d4 = day(d3.cyclePosition);
  ok(d4.cards.join() === "i,b", `and reaches the tail of the sequence (${d4.cards.join()})`);
  const d5 = day(d4.cyclePosition);
  ok(d5.cards.join() === "m,s", "then wraps round to the beginning");
}
{
  // The bug this position exists to prevent.
  const fresh = buildAuditoryQueue({ ...base, count: 2, order: ["remainder"], cyclePosition: 0 });
  const again = buildAuditoryQueue({ ...base, count: 2, order: ["remainder"], cyclePosition: 0 });
  ok(fresh.cards.join() === again.cards.join(),
     "without advancing the position the same cards come up again — which is why it is kept");
}
{
  const q = buildAuditoryQueue({
    ...base, count: 3, order: ["missedYesterday", "remainder"],
    misses: [miss("2026-09-21", "a")], cyclePosition: 0,
  });
  ok(q.cards[0] === "a", "a higher band still goes first");
  ok(q.cyclePosition === 2, `and only what the remainder dealt moves the position (${q.cyclePosition})`);
}
{
  const q = buildAuditoryQueue({
    ...base, count: 99, order: ["remainder"], cyclePosition: 0,
  });
  ok(q.cards.length === 8, "asking for more cards than exist deals each one once");
  ok(new Set(q.cards).size === 8, "with no repeats");
}

section("No card is dealt twice in one drill");
{
  const q = buildAuditoryQueue({
    ...base, count: 6, missedVisualToday: ["a"],
    misses: [miss("2026-09-21", "a"), miss("2026-09-21", "i")],
  });
  ok(new Set(q.cards).size === q.cards.length,
     `every card is distinct (${q.cards.join()})`);
  ok(q.from["a"] === "missedYesterday",
     "and a card claimed by a higher band keeps that band");
}

section("A card out of play is never dealt");
{
  const q = buildAuditoryQueue({
    ...base, count: 5, pointer: through("s2"),
    misses: [miss("2026-09-21", "b")], missedVisualToday: ["sh"],
  });
  ok(!q.cards.includes("b") && !q.cards.includes("sh"),
     `misses on skills past the pointer are skipped (${q.cards.join()})`);
  ok(q.cards.join() === "m,s", "leaving only what is in play");
}

section("Presentation changes the order, never the cards");
{
  const chosen = ["m", "s", "a", "t"];
  ok(presentationOrder(chosen, "priority").join() === "m,s,a,t",
     "priority order shows them as chosen");
  let n = 0;
  const shuffled = presentationOrder(chosen, "random", () => [0.9, 0.1, 0.5, 0][n++ % 4]);
  ok(shuffled.slice().sort().join() === chosen.slice().sort().join(),
     `the same cards, reordered (${shuffled.join()})`);
  ok(presentationOrder([], "random").length === 0, "and an empty drill is not a crash");
}


section("An uncapped vowel band starves the rotation");
{
  // Five vowels in play, a queue of four: the vowels fill it and the
  // remainder never runs. This is the behaviour the cap exists for.
  const many = [
    skill("v1", ["a"], true), skill("v2", ["e"], true), skill("v3", ["i"], true),
    skill("v4", ["o"], true), skill("v5", ["u"], true),
    skill("c1", ["m"]), skill("c2", ["s"]), skill("c3", ["t"]),
  ];
  const q = buildAuditoryQueue({
    ...base, skills: many, pointer: through("c3"), count: 4,
    order: ["vowels", "remainder"], cyclePosition: 0,
  });
  ok(q.cards.every((c) => "aeiou".includes(c)),
     `every card is a vowel (${q.cards.join()})`);
  ok(q.cyclePosition === 0, "and the remainder never moved");
}

section("A cap lets the remainder run again");
{
  // Eight cards in play, five of them vowels, a queue of four a day.
  const many = [
    skill("v1", ["a"], true), skill("v2", ["e"], true), skill("v3", ["i"], true),
    skill("v4", ["o"], true), skill("v5", ["u"], true),
    skill("c1", ["m"]), skill("c2", ["s"]), skill("c3", ["t"]),
  ];
  const run = (cap, days) => {
    let pos = 0, vpos = 0;
    const seen = new Set();
    for (let d = 0; d < days; d++) {
      const q = buildAuditoryQueue({
        ...base, skills: many, pointer: through("c3"), count: 4,
        order: ["vowels", "remainder"], vowelCap: cap,
        cyclePosition: pos, vowelPosition: vpos,
      });
      q.cards.forEach((c) => seen.add(c));
      pos = q.cyclePosition;
      vpos = q.vowelPosition;
    }
    return seen;
  };

  const capped = buildAuditoryQueue({
    ...base, skills: many, pointer: through("c3"), count: 4,
    order: ["vowels", "remainder"], vowelCap: 2, cyclePosition: 0, vowelPosition: 0,
  });
  const fromVowelBand = Object.values(capped.from).filter((b) => b === "vowels");
  ok(fromVowelBand.length === 2, `the band itself took only its cap (${fromVowelBand.length})`);
  ok(Object.values(capped.from).includes("remainder"),
     "and the remainder ran, which is the whole point");

  // Over a week: uncapped, the consonants are never reached at all.
  const never = run(0, 5);
  ok(!["m", "s", "t"].some((c) => never.has(c)),
     `uncapped, five days of drills never deal a consonant (${[...never].join()})`);
  const withCap = run(2, 5);
  ok(["m", "s", "t"].every((c) => withCap.has(c)),
     `capped, every consonant comes up inside five days (${[...withCap].join()})`);
  ok(["a", "e", "i", "o", "u"].every((c) => withCap.has(c)),
     "and every vowel still does too");
}

section("The cap rotates through the vowels");
{
  const many = [
    skill("v1", ["a"], true), skill("v2", ["e"], true), skill("v3", ["i"], true),
    skill("v4", ["o"], true), skill("v5", ["u"], true),
  ];
  const day = (vp) => buildAuditoryQueue({
    ...base, skills: many, pointer: through("v5"), count: 2,
    order: ["vowels"], vowelCap: 2, cyclePosition: 0, vowelPosition: vp,
  });
  const d1 = day(0);
  ok(d1.cards.join() === "a,e", `day one (${d1.cards.join()})`);
  ok(d1.vowelPosition === 2, "and the vowel position moved");
  const d2 = day(d1.vowelPosition);
  ok(d2.cards.join() === "i,o", `day two carries on (${d2.cards.join()})`);
  const d3 = day(d2.vowelPosition);
  ok(d3.cards.join() === "u,a", `day three wraps (${d3.cards.join()})`);
  ok(d3.vowelPosition === 6, "the position keeps counting past the wrap");
}

section("A cap bigger than the pool takes the pool");
{
  const many = [skill("v1", ["a"], true), skill("v2", ["e"], true)];
  const q = buildAuditoryQueue({
    ...base, skills: many, pointer: through("v2"), count: 9,
    order: ["vowels"], vowelCap: 5, vowelPosition: 0,
  });
  ok(q.cards.length === 2, "each vowel once, no repeats");
  ok(q.vowelPosition === 2, "and the position advances by what was dealt");
}

section("No cap is the old behaviour exactly");
{
  const q = buildAuditoryQueue({ ...base, count: 2, vowelCap: 0 });
  ok(q.cards.join() === "a,i", "uncapped still takes the vowels in order");
  ok(q.vowelPosition === 0, "and never touches the vowel position");
}

section("The cap never outranks the overall count");
{
  const many = [
    skill("v1", ["a"], true), skill("v2", ["e"], true), skill("v3", ["i"], true),
  ];
  const q = buildAuditoryQueue({
    ...base, skills: many, pointer: through("v3"), count: 1,
    order: ["vowels"], vowelCap: 3, vowelPosition: 0,
  });
  ok(q.cards.length === 1, "the child's card count still wins");
}

done();
