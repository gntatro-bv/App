# Live miss marking, tagging, and carryover — design

Answers to the four questions asked before building. Written against
what already exists: `src/types/literacy.ts`, `src/lib/literacyQueue.ts`
(41 unit assertions), the 95% sequence in `src/lib/literacySeed.ts`, and
literacy as a format a Course can take.

---

## Decided

| Question | Answer |
|---|---|
| Word miss | **Tap which part they got wrong** — the miss counts against that segment's skill only |
| Group auditory drill | **One merged queue**: every child's queue built, then merged; length is the largest card count |
| Miss window | **Until it is right again** — a miss stays live every session until the card is dealt and not missed |
| Word gating | **All tags must be at or below the pointer** — exhaustive tagging required |

Two of these need something the model does not have yet.

### "Tap which part" means words are segmented, not just tagged

To offer `sh` and `i` as separate touch targets in `ship`, the app has to
know **which letters carry which skill**. A list of `skillIds` cannot say
that. So a word becomes a sequence of segments:

```
ship → [ {text:"sh", skillId:"sh"}, {text:"i", skillId:"short-i"},
         {text:"p", skillId:"p"} ]
```

This is more than a rename. It is what tagging *is* in this app now, and
it pays for itself three times: the tap targets come straight from it,
`skillIds` is derived rather than typed, and the all-tags-in-play gate
becomes exact instead of relying on the teacher having tagged
exhaustively.

Entry stays fast if the app **proposes the segmentation** — longest
match against the graphemes in the sequence, so `ship` splits itself and
the teacher only corrects the awkward ones. Untagged letters stay as
plain segments and simply are not tappable.

### "Until it is right again" means recording what was DEALT

The drill records misses only; a card with no miss was correct. That
works while "live" means *the last session*, because the miss itself
carries the date. It does not work for "until it is right again":
knowing a card was **not** missed requires knowing it was **shown**.

So a session has to record its deal — `(studentId, date, component,
cards dealt)` — and a miss clears when a later session dealt the card
and logged nothing against it. Small addition, unavoidable given the
answer, and it is also what makes "shown 4 times, missed 3" reportable
later.

---

## 1. Data model

### Already built, unchanged

| Type | Holds |
|---|---|
| `LitSkill` | one step of the sequence: label, `cards[]`, `isVowel` |
| `LitPointer` | `throughSkillId` + optional `onlySkillIds[]` (the ticked subset) |
| `LitStudentSettings` | per-child pointer override, `auditoryCards`, `paGoalId`, handwriting mode |
| `LitWord` | `text`, `skillIds[]` (multi-tag), free `tags[]` |
| `litCycle` | `studentId → position`, the persistent rotation |
| `litPriorityOrder`, `litVowelFocus`, `litPresentation` | the settings |
| `Course.literacy` | the group's pointer — a Course *is* the group |

### Changes the fuller spec requires

**`LitMiss.skillIds: string[]`, not `skillId?: string`.** A word carries
several tags and a miss against it has to feed all of them. One field
serves both cases: a grapheme miss has one skill in the array, a word
miss has however many the word is tagged with.

**`LitMiss` gains `courseId` and `lessonId`.** "Tagged with the lesson"
is in the spec and nothing currently records it. It is also what makes a
lesson reviewable afterwards.

**`LitMiss.target: "card" | "word"` plus `wordId?`.** A miss on `ship`
and a miss on `sh` both feed the `sh` skill, but only one of them should
be re-shown as a word. Without this the queue cannot tell them apart.

**Empty `reasons: []` means uncategorised, not "no reason".** That is
what makes "mark now, categorise later" possible without a second table.

**Error categories become data: `litCategories: Record<LitComponent, string[]>`,**
seeded per component — handwriting gets reversal / wrong start point /
spacing / letter size; visual and auditory share visually-similar
(b/d/p/q) / added schwa / no response / wrong sound. Teacher-editable,
because a preset list that cannot be edited becomes a free-text box in
practice.

**`litMissWindow`** — how long a miss stays live. See §4.

**The queue must deal `(skillId, card)` pairs, not bare cards.** See §4;
this is the most consequential of these.

---

## 2. Tap flow

### The spec's step 1 is redundant in a drill

"Tap the grapheme that was missed" assumes several things on screen. In
a visual or auditory drill there is exactly one card up. Tapping it adds
a tap per miss and buys nothing — **the card on screen is the item.**

That step earns its place in the word components, where "which part did
they get wrong" is a real question (§4, open question A).

### Group lesson — visual/auditory drill

```
┌─────────────────────────────────────────────┐
│  Reading group A · Visual drill   card 4/15 │
│                                             │
│                    sh                       │   ← the card, huge
│                                             │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐                │
│  │ AV │ │ BA │ │ CA │ │ DE │                │   ← faces, always up
│  └────┘ └────┘ └────┘ └────┘                │
│                                             │
│  b/d/p/q   schwa   no response   wrong snd  │   ← appear once a face is lit
│                                             │
│  ↩ undo                        NEXT  →      │
└─────────────────────────────────────────────┘
```

1. A child misses → **tap their face.** It turns red. That IS the miss;
   it is saved on the tap.
2. More than one missed it → tap the others. Multi-select falls out of
   this for free.
3. **Tap a category.** It applies to every lit face. One tap categorises
   the whole group's miss on that card.
4. **NEXT.** Lit faces clear, next card.

**Two taps for a miss** (face, category), one of which is shared across
however many children missed it. Nothing for a correct answer.

- **Undo is tapping the face again** — it unlights and the row is
  deleted. No confirm. `↩ undo` covers the case where NEXT has already
  been pressed.
- **A category is never required.** NEXT with a lit face and no category
  saves an uncategorised miss; the drill's end screen lists them for
  tidying. Blocking NEXT on a category would stop a lesson.

### Individual lesson

No faces. One full-width **MISSED** button under the card, then the
category row. One tap for a miss, two with a category.

### What would slow you down — flag list

- A category dialog that must be dismissed. Everything inline.
- Faces that scroll. At 10 children on a tablet in landscape the faces
  must fit in one row without scrolling, so they cap around 96px. This
  is a real layout constraint, not a detail.
- NEXT adjacent to the faces — a mis-hit advances the card and the miss
  is attached to the wrong item. Put NEXT in the opposite corner.
- Any confirm on a miss. It is one tap to undo; confirming costs more
  than the mistake.
- Marking correct answers. Explicitly out, per the spec.

---

## 3. The auditory queue, step by step

For one student, on one date. This is what `buildAuditoryQueue` does
today, with the two changes §4 calls for marked **[new]**.

1. **Pointer.** The child's own `LitStudentSettings.pointer` if set,
   otherwise `Course.literacy`. No pointer → empty queue, and the drill
   says so rather than showing nothing.
2. **Cards in play.** Walk the sequence from step 1 to the pointer. If
   `onlySkillIds` is set, keep only those. Flat-map each skill's
   `cards[]`. A concept step (`cards: []`) contributes nothing, so
   "VC/CV Syllable Division" is never dealt. Keep each card paired with
   the skill it came from **[new]** — `ea` belongs to three different
   steps and a miss has to know which.
3. **Count.** `auditoryCards` for this child.
4. **Fill, band by band, in `litPriorityOrder`,** stopping the moment
   the count is reached:
   - **a. Missed in the last session.** Find the most recent date before
     today on which this child has any miss — not today minus one, or
     Friday's misses never come back on Monday. Take that date's misses
     where the component is visual or auditory. Handwriting is excluded
     by name. A word miss contributes its skills' cards **[new]**.
   - **b. Vowels.** In-play cards whose skill is a vowel, narrowed to
     `litVowelFocus` when it is non-empty. See the starvation warning in
     §4.
   - **c. Missed in today's visual drill.** Same lesson, ten minutes ago.
   - **d. Remainder.** Start at `litCycle[studentId] % pool.length`, walk
     forward, wrap once. Skip anything already chosen. **Advance the
     stored position only for cards actually dealt** — a day that took
     nothing from this band must not skip a stretch of the sequence.
5. **Never twice.** A card claimed by a higher band is not re-taken by a
   lower one; the lower band moves to its next candidate.
6. **Never out of play.** A miss on a skill now above the pointer is
   skipped — a pointer moved backwards must not resurrect it.
7. **Presentation.** `random` (default) shuffles the chosen list;
   `priority` leaves it. This never changes *which* cards were chosen.
8. **Persist** the new cycle position.

Worked example — pointer at `ck` (37 of 119), count 15, vowel focus
empty, nothing missed yesterday: band (a) contributes 0, band (b)
contributes all 5 short vowels, band (c) contributes today's visual
misses, band (d) fills the rest from the rotation and moves the position
on by that many.

---

## 4. Gaps and conflicts

### The vowel band can starve the rotation — the important one

With the pointer late in the sequence there are ~49 vowel cards in play.
A 15-card queue that fills band (a) then band (b) **never reaches band
(d) on any day**. The remainder — the band whose whole purpose is that
"nothing falls off completely" — would never run, and consonants would
stop being drilled entirely.

The spec says lower priorities are skipped when higher ones fill, and
that is right for a band that is *occasionally* large. It is wrong for
one that is permanently larger than the queue. Three ways out:

- **Cap the vowel band** at n cards a day, rotating within it the same
  way band (d) rotates. Recommended.
- Use `litVowelFocus` as a hard requirement rather than an option, so
  the band is only ever the handful of vowels being worked on.
- Move vowels below the remainder.

This needs deciding before the auditory drill is built.

### A grapheme belongs to more than one skill

`ea` appears three times in the sequence (/ē/, /ĕ/, /ā/), `oo` and `ie`
twice, `-ed` three ways, `y` twice. The queue de-duplicates by card, so
one `ea` is dealt — but **which sound was being asked for?** Without the
skill attached, a miss cannot be attributed, and carryover re-drills an
ambiguous card. Fix: deal `(skillId, card)` pairs throughout and record
`skillId` on the miss at deal time rather than inferring it later.

### Red words cannot be gated by a phonics sequence

Red / heart words are non-phonetic *by definition* — that is why they
are taught as wholes. "The mastery pointer gates everything" cannot
apply to them: they have no place in the scope and sequence. They need
a list of their own, with their own introduced-on date.

### One shared card count cannot serve a group — DECIDED

Resolved as a merged queue: build each child's, then merge. A card is
in if any child needs it; order by how many need it, so the cards the
whole group is weak on come first. Queue length is the largest card
count in the group. Everyone sees every card, misses stay per child, and
nobody sits idle.

Consequence: a child with a count of 12 in a group whose longest is 20
sees 20 cards. The count stops being a hard limit and becomes "at least
this many", which is the right trade for not drilling children one at a
time in front of each other.

### Phonological awareness in a group lesson

PA writes to each child's own linked goal, and a group may contain a
child with no PA goal at all. The component needs to handle "not
applicable to this child" without it looking like missing data. And the
store holds **one value per goal per day**, so PA contributes one score
per child per day however many items were run.

### Within-lesson carryover outranked by yesterday's

A sound missed sixty seconds ago in the visual drill sits in band (c),
below yesterday's misses in band (a). That is what the spec says and it
is defensible — yesterday's is the more persistent evidence — but it is
worth knowing that today's error is not the top priority.

### Letter of the day, for a group that does not meet daily

Handwriting mode A picks the letter "based on the date". A group meeting
Monday/Wednesday/Friday would skip letters. Per-lesson advancement is
probably meant, which is the same persistent-position trick band (d)
uses.

### Undo makes the miss log not append-only

Unlike the IEP entries, which are append-only so a re-score is a new
row, an undone miss must actually be deleted or it stays in carryover.
Worth being deliberate about, since the two logs will look similar.

### Components 4 and 6–14 have no carryover rules

Blending, review words, review spelling, red words, new concept, new
words, new spelling, dictation, game, reading. Ten of the fourteen. Each
needs its own pass; guessing would build the wrong thing ten times.
