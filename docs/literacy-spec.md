# Structured Literacy Lesson App — Project Spec

An Orton-Gillingham structured literacy lesson-planning and live data-collection app for a special education teacher. It embeds into an existing scheduling app and connects to an existing data collection (IEP goals) app.

This file is the source of truth for design decisions. When a decision here conflicts with an assumption, follow this file. When something is marked **OPEN**, ask before implementing it.

---

## Core concepts

### Lesson types
- Individual lesson plans and small-group lesson plans.
- Group lessons track data per student.

### Lesson component sequence (in this order)
1. Handwriting
2. Visual drill
3. Auditory drill
4. Blending drill
5. Phonological awareness
6. Review words
7. Review spelling
8. Red words
9. New concept
10. New words
11. New spelling
12. Dictation
13. Game
14. Reading

### Scope-and-sequence mastery pointer (settings)
- The teacher loads a scope and sequence of skills.
- Marking a skill as the pointer includes every skill up to and including that point.
- The pointer gates the visual drill, auditory drill, word lists, and every other component, **except phonological awareness** (see below).
- Two selection modes: run everything from skill 1 through the pointer, or tick individual skills to narrow the set.
- A group-level pointer drives the group lesson. Per-student pointers can also be set, though groups are expected to move together.

### Feed-forward
- Data from most components feeds forward into future lessons (e.g. misses resurface in later drills).
- **Exception:** handwriting data is for reporting only and does not feed forward.

### Error logging (live teaching)
- Fast, tap-based, no free text.
- Tap the grapheme that was missed, then tap which student(s) in the group missed it.
- Errors are categorized with preset checkboxes.
- The app should offer many data-collection opportunities throughout.

### Word bank
- The teacher builds their own word bank, tagged/sorted by characteristics.
- The app pulls skill-specific word lists from it (e.g. SH-specific words when a student misses SH).

---

## Components

### 1. Handwriting
- **Mode A — Letter of the day:** pulled automatically from a teacher-entered sequence, based on the date.
- **Mode B — Alphabet in sequence:** for students who have mastered letter formation.
- Formation errors logged via preset checkboxes (e.g. reversal, wrong start point, spacing).
- Reporting only; does not feed forward.

### 2. Visual drill
- Gated by the mastery pointer.
- Records misses only (not right/wrong on every card).
- Miss categories via preset checkboxes, e.g. visually similar confusion (b/d/p/q), added schwa sound.

### 3. Auditory drill
- Mirrors the visual drill: same gating, same miss-only logging, same/similar checkbox categories as appropriate.
- **Card count is set per student.**
- **Priority-fill queue.** Default priority order:
  1. Sounds missed in yesterday's visual or auditory drill
  2. Vowels
  3. Sounds missed in the visual drill
  4. Remaining slots cycle through everything introduced up to the pointer
- If higher priorities fill the queue, it simply fills; lower priorities are skipped that day.
- The remainder cycle **rotates evenly across days** using a persistent position, so less-needed items never fall off completely. It must not restart from the beginning each day.
- **Settings:**
  - The priority order is reorderable.
  - For vowels, the teacher can tick which specific vowels are prioritized.
  - Presentation toggle: randomized every time (teacher's default) or shown in priority order. Randomization affects display order only, not which cards are selected.

### 4. Blending drill
**OPEN — not yet designed.**

### 5. Phonological awareness
- **Not gated** by the scope-and-sequence pointer; runs on its own track.
- Ties into the existing data collection app:
  - Prompt: does this student have a phonological awareness goal?
  - If yes, open the student's goals and pick the specific goal.
  - The goal link is chosen once per student, persists, and can be changed later.
- PA data flows into that goal so drill data and IEP progress live in one place.

### 6–14. Remaining components
**OPEN — not yet designed.** (Review words, review spelling, red words, new concept, new words, new spelling, dictation, game, reading.)

---

## Settled

- **Tech stack and embedding.** There is no second app. This IS the
  scheduling and data-collection app: Vite + React + TypeScript + Zustand
  (`persist`) + Tailwind, on GitHub Pages. Literacy is a route in it.
- **How goals are reached.** Same store, in memory. `students[].goals` is
  `GoalDef[]`; scores are `students[].data[goalId][dateISO] = number`. A
  goal link is a `goalId` string and nothing more.
- **Where literacy data lives.** In `usePlanStore` with everything else,
  so it is one app.
- **It is not a section of its own — it is a FORMAT a course can have.**
  A course in the Year Planner already is the group: it has the
  children, the meeting days and the lessons. So "structured literacy"
  is a choice made when the group is set up, `Course.literacy` holds
  that group's pointer, and there is no separate idea of a literacy
  group to keep in step with it. A literacy course's lessons come with
  the fourteen components in order instead of a template's sections, and
  its course page carries a chip saying where the group is working.
- **Paras get an outline, not the app.** The drills, the error logging,
  the word bank, the queues and the scope and sequence are the teacher's
  alone. What a para receives is the general shape of the day's lesson,
  read-only. So the para payload grows by a few lines rather than by
  this model — which is what keeps it off the egress bill.
- **Phonological awareness writes the goal score and nothing else.** No
  separate PA log, which means PA does not feed forward — decided
  deliberately, and it matches "PA data flows into that goal so drill
  data and IEP progress live in one place".

## The sequence

Loaded: **95% Phonics Core, as modified by Colleen Zink** (K-12 Literacy
& Dyslexia Coordinator, revised Fall 2025) — 119 steps, digraphs before
blends, `-alk` removed, vowel teams separated. Seeded in
`src/lib/literacySeed.ts`; the teacher can edit, reorder and extend it.

Reading the real document settled something the model had assumed wrong:

- **Not every step is a card.** 23 of the 119 are concepts — the
  syllable types and divisions, the FLOSS rule, the Great Spelling
  Rules, the blend families, schwa position. They take their place in
  the sequence and the pointer moves past them, but they put nothing in
  front of a child. A model of "one skill, one card" would have printed
  a flashcard saying "VC/CV Syllable Division".
- **A grapheme recurs under different sounds.** `ea` three times, `oo`
  and `ie` twice, `-ed` three ways, `y` twice. They are separate
  teaching points and separate rows; the drill de-duplicates cards
  within a session so a child is never shown `ea` twice in one drill.
- **A step can carry several cards.** `ing/ang/ong/ung`, the Wild Old
  Words, Soft c, Wicked W.

## Open questions
- Which steps count as **vowels** for the auditory priority band. Seeded
  as every vowel grapheme including teams and r-controlled (49 of 119),
  which is a guess at what "vowels" means in that band.
- **Blend families have no cards** at present, on the grounds that a
  blend is a combination of known graphemes rather than a new one, and
  that blends belong to the blending drill (component 4, still open).
- **What the para outline actually says.** Settled that it is an outline
  and read-only; not settled what is on it — the component list, the
  skill being taught, the words, a note? To be asked when that part is
  built, not guessed at now.
- What tags the word bank needs beyond the skill a word exercises.
- Blending drill and components 6–14.

## One value per goal per day

`students[].data` is `goalId → dateISO → number`. A component that feeds
an IEP goal can contribute one number for that date, no more. This is a
long-standing rule of the app, not an accident, and it is why PA writes a
session score rather than item-level data.

## Working agreements for Claude Code
- Build in phases. Start with the data model (students, groups, scope and sequence, pointer, word bank, drill queues, miss logs, goal links) before any UI.
- Propose a plan before writing code for each component.
- Keep this file updated when decisions change.
