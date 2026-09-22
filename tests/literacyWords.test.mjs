import { load, ok, section, done } from "./harness.mjs";

const W = await load("src/lib/literacyWords.ts");
const { SEQ_95 } = await load("src/lib/literacySeed.ts");

const id = (label) => SEQ_95.find((s) => s.label === label).id;
const seg = (w) => w.segments.map((s) => s.text).join("·");
const labels = (w) =>
  w.skillIds.map((sk) => SEQ_95.find((s) => s.id === sk)?.label ?? "?").join(", ");
const through = (label) => ({ throughSkillId: id(label) });

section("A word splits into its graphemes, longest first");
{
  const ship = W.makeWord("w1", "ship", SEQ_95);
  ok(seg(ship) === "sh·i·p", `ship is sh-i-p, not s-h-i-p (${seg(ship)})`);
  ok(ship.skillIds.length === 3, "carrying three skills");
  ok(labels(ship).includes("sh /sh/") && labels(ship).includes("i /ǐ/"),
     `the digraph and the vowel are both named (${labels(ship)})`);
}
{
  const chest = W.makeWord("w2", "chest", SEQ_95);
  ok(seg(chest) === "ch·e·s·t", `ch is one grapheme (${seg(chest)})`);
  const truck = W.makeWord("w3", "truck", SEQ_95);
  ok(seg(truck) === "t·r·u·ck", `and so is ck (${seg(truck)})`);
  const night = W.makeWord("w4", "night", SEQ_95);
  ok(seg(night) === "n·igh·t", `and igh, which is three letters (${seg(night)})`);
}

section("The earliest teaching of a grapheme wins");
{
  // ea is taught three times: /ē/, then /ĕ/, then /ā/.
  const beach = W.makeWord("w5", "beach", SEQ_95);
  ok(labels(beach).includes("ea /ē/"),
     `ea takes the step a child reaches first (${labels(beach)})`);
  ok(!labels(beach).includes("ea /ĕ/"), "not the later ones");
}

section("What the sequence cannot name is shown, not swallowed");
{
  const word = W.makeWord("w6", "sh!p", SEQ_95);
  ok(W.unknownLetters(word).join() === "!",
     `the stray character is surfaced (${W.unknownLetters(word).join()})`);
  ok(word.skillIds.length === 2, "and it contributes no skill");
}

section("Tagging is derived, never typed");
{
  const w = W.makeWord("w7", "ship", SEQ_95);
  const edited = W.retagWord(w, [
    { text: "sh", skillId: id("sh /sh/") },
    { text: "i", skillId: id("i /ǐ/") },
    { text: "p" },
  ]);
  ok(edited.skillIds.length === 2, "dropping a segment's skill drops it from the word");
  ok(seg(edited) === "sh·i·p", "without touching the letters");
}

section("A word is in play only when EVERY part of it is");
{
  const ship = W.makeWord("w8", "ship", SEQ_95);
  ok(!W.wordInPlay(ship, SEQ_95, through("i /ǐ/")),
     "ship is out while sh has not been taught, though short i has");
  ok(W.wordInPlay(ship, SEQ_95, through("sh /sh/")),
     "and in once sh is reached, since i and p came earlier");
  const night = W.makeWord("w9", "night", SEQ_95);
  ok(!W.wordInPlay(night, SEQ_95, through("sh /sh/")),
     "night waits for igh, 30 steps further on");
  ok(W.wordInPlay(night, SEQ_95, through("igh")), "and arrives with it");
}
{
  // The point of gating on every part: a word chosen to practise one
  // skill must not smuggle in a grapheme the child has never met.
  const cheat = W.makeWord("w10", "shoal", SEQ_95);
  ok(cheat.skillIds.length > 1, "shoal contains more than sh");
  ok(!W.wordInPlay(cheat, SEQ_95, through("sh /sh/")),
     "so it is not offered as an SH word before oa is taught");
}

section("Pulling words for a skill");
{
  const bank = ["ship", "shop", "chest", "night", "map"].map((t, i) =>
    W.makeWord(`b${i}`, t, SEQ_95),
  );
  const sh = W.wordsForSkill(bank, id("sh /sh/"), SEQ_95, through("sh /sh/"));
  ok(sh.map((w) => w.text).join() === "ship,shop",
     `only the SH words a child at sh may see (${sh.map((w) => w.text).join()})`);
  const later = W.wordsForSkill(bank, id("sh /sh/"), SEQ_95, through("igh"));
  ok(later.length === 2, "and the same two further along");
  const none = W.wordsForSkill(bank, id("igh"), SEQ_95, through("sh /sh/"));
  ok(none.length === 0, "nothing for a skill the child has not reached");
}

section("Split digraphs are left for the teacher");
{
  // a_e cannot be matched by scanning — the letters are not adjacent.
  const cake = W.makeWord("w11", "cake", SEQ_95);
  ok(seg(cake) === "c·a·k·e", `cake splits plainly (${seg(cake)})`);
  ok(!labels(cake).includes("a-e"), "the split digraph is not guessed at");
  const fixed = W.retagWord(cake, [
    { text: "c", skillId: id("c /k/") },
    { text: "a", skillId: id("a-e") },
    { text: "k", skillId: id("k") },
    { text: "e" },
  ]);
  ok(fixed.skillIds.includes(id("a-e")), "and can be assigned by hand");
  ok(!W.wordInPlay(fixed, SEQ_95, through("sh /sh/")),
     "after which it gates on a-e like anything else");
}

section("An empty bank and an empty word do not crash");
ok(W.segmentWord("", SEQ_95).length === 0, "an empty word has no segments");
ok(W.makeWord("x", "ship", []).skillIds.length === 0,
   "with no sequence loaded, nothing is tagged");
ok(W.wordsForSkill([], id("sh /sh/"), SEQ_95, through("sh /sh/")).length === 0,
   "an empty bank pulls nothing");

done();
