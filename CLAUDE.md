# Working notes

## Keep the demo in step with the app

`?demo=1` runs the whole app on an invented classroom (`src/lib/demo.ts`)
so it can be shown to other people. **Any change to the real app has to
land in the demo too** — a feature that looks empty or broken in the demo
is worse than not having it there.

Most of it flows automatically: the demo starts from the same seeded
students and schedule, so new fields, new views, and new columns just
appear. What needs doing by hand:

- **New data a feature reads.** If a panel reads something the demo never
  sets, it renders empty. Add it to `demoState()` (that is how the Buses
  panel ended up showing the real roster's rider names — the demo was
  inheriting `seedRoomInfo()`).
- **Anything with a name in it.** Students, staff, riders, providers,
  notes. The demo must contain no real name anywhere, including inside
  form-field values, which is where the bus names hid.
- **New sync calls.** The para demo has no backend: `fetchRoomState`,
  `insertEntries`, `fetchEntriesForDate`, and `fetchGoalPhotos` in
  `src/lib/sync.ts` each branch on `DEMO` and read local storage instead.
  A fifth network call needs the same treatment or the para demo will
  hang on it.
- **New persisted state.** `demoState()` returns the opening classroom;
  add the field there if the demo should show something other than the
  default.
- **Anything gated on a share link.** The para page and the schedule
  board normally need a `c=` config decoded from a teacher's link. The
  demo has no room to encode, so each has to let `DEMO` past that gate —
  otherwise the page just says "ask the teacher for the link".
- **Fixtures that would demo nothing.** `buildDemoRoom()`'s blocks are
  deliberately ragged (a long Specials against neighbours switching every
  15 minutes) because that is what the board's shared time axis exists to
  handle. A tidy fixture hides the behavior instead of showing it.

The demo e2e (scratchpad `demo-e2e.mjs`) sweeps every page for real names
and checks that the real storage slot is untouched. Re-run it after
changes that touch data.

## The board must never be stale

A teacher edits the schedule and looks at the wall. Nothing about that
involves remembering to press Push, so nothing about it does:

- `useTodayScheduleSync` uploads the room whenever **today's** schedule
  changes, six seconds after the hand stops so a drag across a row is one
  upload. It compares against `scheduleSync`, a fingerprint of what was
  last sent — the same trick `photoSync` uses for photos, and the reason
  a change made while the app was shut is still noticed next time it
  opens. `push()` records it too, so the button and the automatic sender
  do not fight.
- The `class-settings` row carries the room's `pushedAt`, so a screen
  holding an older one refetches on its next minute instead of waiting
  out the five-minute room poll.
- A test schedule is never sent, automatically or otherwise —
  `usePushRoom` refuses while `activeScenarioId` is set, and the
  automatic sender goes through it.

## Watch what the room state costs

Supabase bills egress, and the room state is **polled all day** — by
every para phone and by the board, which is the thing most likely to be
left open from 8:40 to 3:45. Anything added to `RoomState` is therefore
multiplied by a few hundred fetches a day.

Goal photos taught this the hard way: as data URLs inside `goals` they
were 99% of a 1.66MB payload and ran up ~15GB in a month, to draw a
board that never reads a photo. They now live in their own rows
(`pushGoalPhotos` / `fetchGoalPhotos`, keyed by a hash of room id + goal
id) and load on the tap that opens the ⓘ sheet. Before putting anything
bulky in the room state, ask whether the board needs it — and if only
one screen does, fetch it from that screen instead.

The same logic applies to the para phones' own polling. `fetchEntriesForDate`
takes a `since` watermark and asks only for entries newer than the last
one merged — entries are append-only, so a re-score is a new row and
merging beats rebuilding. Re-reading the whole day every 60 seconds on
every phone was ~600MB/month on its own. Photos fetched for the ⓘ sheet
are cached for the life of the page (`photoCache`), because the sheet
unmounts on close and a para opens the same one all day.

## The board and the para page share one grid

`ScheduleGrid` draws today's schedule as students × time, and both the
view-only board and the para page's "Everyone" tab render it — same
columns, staff colours, absent blackout and current-half-hour band. A
change to how the day is displayed belongs in that component, not in
either screen.

Two props separate the wall from the phone:

- `dense` is type and padding — a phone, not a wall.
- **`fit` is "the whole class must be on the screen at once".** The
  board passes it. A wall board you have to drag sideways to find a
  child on is not doing its job, so the table goes `table-fixed` with
  widths only on the two time columns, and the children divide what is
  left equally. `ScheduleBoard` has **no max width** for the same
  reason: capped at `max-w-6xl` it drew a 1152px strip with a third of
  a SMART board empty beside it while the last children sat off the
  right-hand edge.
- **The type is sized from the measured column width, not the head
  count** (`fontFor`, via a `ResizeObserver`). The same class on a
  laptop and on a SMART board should be the same board, larger — a rule
  counting children would hand the wall the laptop's tiny type. Before
  the first measurement it assumes fitting works: a board that flashes
  scrollable and then snaps reads as broken.
- **The wall lays the day on a fixed LADDER of the real slots**
  (`slotLadder`, passed into `layoutBoard`); the phone keeps the old
  boundary rows. Rows derived from block boundaries make a row's
  height mean nothing: a stretch where nobody changes is one row
  whatever its length, so half an hour of the whole class doing one
  thing took the same space as a quarter hour in which one child
  moved — a long block reading as SHORT. On the ladder a row IS a
  length of time, and a block spans the rungs it covers as one merged
  cell.
- The ladder comes from the app's real slots rather than a generated
  15-minute step, because the first slot of the day is 20 minutes
  (8:40–9:00) and a pure step would cut it in half. It is clipped to
  the part of the day the blocks actually reach — an empty hour at
  either end is wasted height on a wall — and a block that is not
  exactly aligned takes every rung it overlaps rather than being
  dropped for being a minute out.
- **Width is only half of it; the HEIGHT is sized too.** A full day is
  28 rows, and on a 1080 wall that is 34px a row — two lines of text in
  34px is 9px type, which fits and cannot be read, the exact opposite
  of the point. So `fontForHeight` divides the remaining height out
  too and the smaller of the two answers wins. The budget is measured
  from the container's own top, never from its contents, or growing
  the type would change the budget that sized it.
- **When a long day cannot afford two lines, the SECOND LINE goes, not
  the size.** The service and the adult are already carried by the
  cell's colour; the activity is what is read from the back of the
  room. `showSub` decides it.
- **There is a floor, and below it the board scrolls and says so.**
  Never smaller than 15px — what this board showed before any fitting
  existed — unless the columns are too narrow to carry 15px anyway, in
  which case width is the real limit. A board nobody can read from
  their seat has failed at the only job it has, so illegible-but-fitting
  is not an outcome worth having.
- **An estimate then a measured correction.** The height sum assumes
  tidy lines; real activity names wrap. After layout, if the day still
  overflows, the size steps down (6% a pass, bounded, shrink-only, and
  reset whenever the inputs change — a loop that could grow again would
  oscillate between two sizes forever).
- **The time columns' width follows the type** (`timeWidthFor`), in a
  second pass, because "10:00" is five unbreakable digits: at 23px it
  no longer fits 66px and the cell pushes the whole table off the
  screen. The two ends of the range are stacked rather than joined by a
  dash, so the column only has to be as wide as one clock reading.
- `breakable()` offers a line break after each slash and dash, because
  "Pack Backpack/Closure" is one token to the browser and a narrow
  column split it as "Backpack/Clos ure".
- **Under `MIN_COL` it gives up and scrolls.** The board link gets
  opened on phones too, and thirteen equal columns on a handset is
  thirteen slivers. `fit` is what the caller asked for; `fitting` is
  whether it can honestly be done at this width.
- With fixed widths nothing may push a column wider than its share, so
  the cells wrap (`break-words`) and the time columns stop being
  `whitespace-nowrap`.
- **The children's names get their own size, roughly twice the cells'
  (`nameSizeFor`).** They are what you read from across the room; the
  cells are read by someone standing at the board, and one size cannot
  serve both. The cap comes from the LONGEST name on the roster against
  the width a column actually gets — a size that fits "Ava" but not
  "Bartholomew" would wrap one heading onto three lines and leave the
  header taller than the schedule beneath it. It never goes below the
  body text, whatever the arithmetic says.

## The Notes column is the day's exceptions

A meeting is not a child's lesson and does not belong in anybody's
column, so it gets one of its own: last on the Program Schedule, and
on the board between the last child and the right-hand clock.

- **A note is on a DATE, never on the default week.** An IEP meeting
  next Thursday must not come back every Thursday after that; a
  standing commitment is a block on somebody's column. The default
  week's Notes column is therefore one merged cell saying so, rather
  than 28 cells that could not be saved anywhere.
- **A note is a RANGE, not a slot.** `ScheduleNote` carries `from`/`to`
  and draws as one merged cell, because a meeting is three quarters of
  an hour and typing the same words into four cells is not a thing
  anybody does twice. The editor asks "until", not "how long" — the
  teacher knows it ends at eleven, not that it is three slots.
- **Staff, not students** (`PersonMultiChips`, several at once). A
  block is COVERED by somebody; a meeting HAS people in it, and the
  case this was written for is plural.
- **Nothing reads a note.** `runChecks` does not treat it as a place to
  be, so an adult in a meeting and on a block at once is not flagged.
  It is a reminder, and the moment it starts constraining the schedule
  it is a block in disguise.
- **Only TODAY's notes are pushed**, resolved to staff NAMES — a linked
  screen has no staff list to look an id up in. A board showing next
  Thursday's meeting all week is worse than showing none, and the row
  is polled all day, so this adds bytes in the tens.
- **No notes, no column.** It appears on the board only when the day
  has one. An empty column every day is wall width spent on nothing.
- The board lays the notes out in the **same `layoutBoard` call** as
  the blocks, under a `NOTES_COL` key, because the ladder is clipped to
  the part of the day the blocks reach — a second call would build its
  own rows and the notes would line up with nothing.

## A locked cell is settled, and nothing argues with it

Building a week is weeks of work, and the parts that are finished keep
getting flattened by the stamps used to build the rest. `locked` on the
cell is the whole of the feature's data.

**It is a FIELD, set where the other fields are set** — not a gesture
to discover. A 🔒 tick on the cell editor, beside 📋 Needs plan and the
person/location chips; a three-state 🔒 / 🔓 / — chip on the bulk bar,
beside "Also apply to:". It was a right-click menu first, and a
right-click is a thing a teacher has to be told exists. (That version
also had a real bug worth remembering: the right-click started a
selection too, which opened the sticky cell editor on release and
pushed the grid DOWN before `contextmenu` fired, so the menu asked
about whichever cell had slid under the cursor. `onCellDown` still
ignores any button but the left one.)

- **The tick is the state, so the state is never a guess.** Opening a
  settled block shows it ticked. Clearing it and pressing Apply in the
  same press is how a settled block is edited — one action, and the
  lock is visibly the thing that was in the way.
- **Apply with the tick still on is REFUSED**, and says so. Otherwise
  "nothing may overwrite a locked block" would have an exception the
  size of the editor.
- **The editor locks the BLOCK; the bulk bar locks the RECTANGLE.** A
  teacher settles "Math, 9:30 to 10:00", not one 15-minute rung, so the
  editor's tick walks out to the ends of the contiguous run
  (`setScheduleLock` with `block` defaulting true). The bar passes
  `block: false`, because the box the teacher dragged IS the intent.
- **The bar's third state has to be the default.** "—" leaves each
  block's lock as it is, because the bar is mostly used to paint a
  service across a region and that must not quietly unlock the settled
  blocks inside it. 🔓 Unlock is the one thing a locked block accepts
  from the bar.
- **The lock is refused in the STORE, not at each caller.**
  `updateScheduleCell` and `updateScheduleCellForDate` both return the
  state unchanged on a locked cell, so paint, erase, the cell editor
  and the bulk bar are all covered by one guard and a new write path is
  safe by default. The copies (`copyScheduleSlot`, `copyScheduleDay`,
  `copyStudentSchedule`) write whole rows and so carry their own check.
- **Every bulk operation that declines says so**, in an amber line
  naming the day, the time and the child (`reportSkips`). A stamp that
  quietly did less than it was asked to is how a schedule ends up not
  matching what the teacher believes it says — and the whole point of a
  lock is that the teacher stops checking. A paint stroke reports once,
  on release, because a drag crosses one locked block several times.
- **A lock is placed, never inherited.** Copies strip it (`unlocked`)
  while preserving it on the TARGET, and the editor's "Also apply to:"
  days do not get it either. Locking Monday and stamping it across
  would otherwise hand back four more days to unlock.
- **Locking an empty slot leaves a placeholder**, because the slot is
  the only honest place to record it — and unlocking puts the slot back
  to `null` rather than leaving a blank block behind. `isLockOnly` is
  how readers that count painted time look past one; `runChecks` uses
  it, and `mergeStudentDay` already skipped empty activities.
- **A lock is on the DEFAULT WEEK and stops there.** A specific date
  records a day that actually happened, and the reason to record one is
  that it did not go the way the settled week says — so an override is
  seeded lock-free (`unlocked`), nothing refuses a locked cell on a
  date, and both controls disappear there, exactly as the "Also apply
  to:" day chips already did. `lockedAt` is the view's single read, and
  it answers false whenever `editDate` is set.
- **It never leaves the laptop.** Pushed blocks are built field by
  field, so no para phone or board sees a lock; there is nothing on
  either screen it could mean.

The e2e seeds Monday and **clicks the Monday tab** before doing
anything. The grid opens on TODAY's tab, so a suite that assumed
Monday passed for one day and failed the next.

## Test schedules park the real week

A test schedule is a named copy of the whole week (`Scenario`: master
grid + staff lunch/plan). Entering one moves the real week into
`parkedSchedule` and puts the test in `masterSchedule`/`staffTime`, so
the grid, minutes maths, printing and undo all carry on reading the same
fields — nothing downstream knows which week it is looking at. Two
consequences worth remembering:

- **Pushing is refused** while `activeScenarioId` is set, in
  `usePushRoom`, so every push path is covered at once. A test schedule
  reaching a para phone is the one genuinely bad outcome.
- **`restoreBackup` must prefer `parkedSchedule`.** A backup taken
  mid-test has the TEST in `masterSchedule`; restoring the live field
  verbatim silently promotes it.

Per-date overrides stay with the real schedule — they record days that
actually happened.

**Promoting is undoable, and destroys nothing.** `promoteScenario` keeps
the week it replaced as a `Replaced …` scenario and records
`lastPromotion` — the snapshot's id and the promoted test's NAME, which
the snapshot alone cannot tell you. `undoPromotion` swaps them back and
hands the promoted week its original name again, so it is a reversal
rather than a second promotion wearing a stranger's label. It also
clears `scheduleSync`, or the board would be left holding a week that is
no longer the real one.

`promotionToUndo` falls back to the newest `Replaced …` scenario when
there is no mark, which is what a promotion made before the mark existed
left behind. Without that the first teacher to need the button could not
have used it.

**But the app must not be the only one who knows which week is which.**
"↩ Put a week back" opens a list of every saved week with its date and
how many blocks it differs from the real schedule by, with the one the
app believes was replaced marked. `makeScenarioReal(id)` is the general
action; `undoPromotion` is it with the choice made automatically. A
guessed one-click undo is not enough on its own: if the guess is wrong,
or the teacher promoted twice, there is nothing to see and nothing to
correct.

The panel confirms afterwards, in words, which week is now real — and
says that a grid which looks unchanged probably means the view is on a
specific date rather than the default week, since per-date overrides
stay with whichever week is real.

## The schedule checks are arithmetic, not judgement

`runChecks` in `src/lib/scheduleCheck.ts` is every pass that used to be
run by hand over an exported JSON: an adult marked on a break while still
holding children, short lunch/plan, one adult in two places at once,
blocks with nobody on them, someone booked past the 2125-minute week,
work left on a switched-off para, painted time carrying no service, the
same block tagged two ways on different days, and minutes under target.

None of it needs a model, so none of it leaves the device. It reads
whichever week is live, which means it checks a test schedule exactly as
it checks the real one.

**"Two places at once" means two ROOMS, and the service tag is what says
which room.** INT-R is this classroom, Gen Ed is somebody else's,
Extracurricular is elsewhere again, and speech/OT/PT are with an outside
provider — an adult on two of those in one slot cannot be in both. Two
children under the SAME tag are a group however differently their blocks
are named: running Math with one and Reading with another at one table
is an ordinary morning, and flagging it buried the real clashes.
Activities are still printed in the detail, they just do not decide it.
Untagged blocks are skipped — nothing on them says where they are, and
"Counts toward nothing" already names them.

Note this cuts both ways. Grouping by activity also MISSED a clash when
both blocks happened to share a name: an adult on "Math (Gen Ed)" with
one child and "Math (INT-R)" with another was two rooms and read as one
group.

Four things are deliberately NOT faults:

- speech/OT/PT blocks with an empty staff box — outside providers who are
  not on the staff list;
- a para flagged `noLunch`, who is not asked for one;
- the same activity name at two different times of day tagged
  differently — Math can be INT-R in the morning and Gen Ed after lunch.
  Only the same slot tagged differently across days is suspicious;
- one adult with several children on the same tag at the same time.

**Marking off is not fixing.** A finding can be ticked on the check
page: it leaves the list, stops counting toward the toolbar badge, and
comes back tomorrow if it is still true. `checkDismissals` maps a
finding id to the date it was ticked, and a tick only hides a finding on
the day it was made — so "it comes back on the next check" needs no
extra machinery. `pruneCheckMarks` drops ticks whose finding has gone
(it was actually fixed) and ticks from other days, so the map cannot
grow without bound. "Start a fresh check" clears the lot.

This works because finding ids are stable and describe the thing, not
its numbers — `minutes:${student.id}` stays the same id when a shortfall
changes from -225 to -100, which is right: it is the same problem.

`npm test` runs the unit suite in `tests/`, which is committed — it
bundles the real source with esbuild rather than testing a copy.

## A rubric is an opinion, and the app says so

Other adults see a child where the teacher does not — a gen-ed room, PE,
art. A rubric asks them, and the whole feature is built around the fact
that they have no account and are not going to make one: they get a
link, tap their own name from a list the teacher typed, and tap a level
for each category.

- **The rubric hangs off the GOAL**, because the goal is the thing being
  judged. `GoalDef.rubric` present = the goal offers one; absent = the
  goal is untouched and does not appear on the rubrics page at all.
- **Two shapes, and `style` picks which.** "shared" (the default, and
  what a rubric written before this existed still is) names the levels
  once and judges every category against those same words — quick to
  write, quick to tap, right when the categories are alike. "cells"
  writes out every box: what a 1, a 2, a 3 looks like for THAT category.
  Executive functioning is the case that needs it, because "usually"
  means something different for starting a task than it does for packing
  a bag, and a shared column quietly asks two questions under one
  heading.
- **Switching shape throws nothing away** — the level names stay, and
  cells already written stay on their category — so a rubric can be
  tried both ways. `cellText` falls back to the shared level name
  wherever a box was left empty, so a half-written rubric is still
  answerable rather than offering a blank button.
- **Resizing the scale must take the cells with it** (`resizeLevels`, not
  `setLevelCount` alone). A row whose words no longer line up with the
  columns is worse than a blank one, because it still reads as an
  answer.
- On the rater's page a written-out rubric's choices **stack full width**
  and the shared one keeps its row of columns. Side by side, sentences
  shrink to two words a line on a phone.
- **How MANY columns is per rubric either way (3–6)**: a
  yes/working-on-it/got-it needs three, a behaviour scale wants six.
  `pctOfScale` is how two different lengths are compared — level 1 is
  0%, the top level is 100%, so 2.5 of 4 and 3.5 of 6 both read as
  halfway.
- **A ROUND is one send**, and it keeps its own copy of the rubric and
  its own rater list. A rubric rewritten in January must not change what
  October's raters were shown, or the two rounds cannot be read against
  each other.
- **The due date closes a round; only the teacher reopens it.** Nobody
  presses anything to close one — `roundOpen` is `today <= due`, and the
  link then says so and names the teacher instead of swallowing answers.
  `reopenRubricRound` REQUIRES a new date, because the old one would
  shut it again the moment it was looked at. Reopening still needs a
  Send: the page reads the date off the pushed row, so a round the
  teacher closed is closed for everybody regardless of what any one
  device's clock says.
- **The average never becomes a score.** `rubricPoints` returns its own
  list, drawn as a diamond in its own colour beside the goal's data, and
  `student.data` is never written to. Letting it in would quietly move
  every percentage, trend, parent report and assessment count in the app
  — and an opinion three colleagues formed is not an observation the
  teacher made. The goal card says "not counted as a score" in words.
- **Only closed rounds are drawn.** A point that moves as answers
  trickle in is not a data point.
- **Overall is the mean of the CATEGORY averages**, not of every tap.
  Otherwise a category three people answered outvotes one that two did.
  A category nobody answered is absent rather than zero, and a category
  the raters split on (more than one level apart) is flagged — that
  disagreement is the thing a rubric is worth reading for, and an
  average is exactly what hides it.
- **Answers ride the `entries` table**, namespaced
  `rubric:<roundId>:<goalId>:<categoryId>` the way routine check-offs
  use `pt:<itemId>`. It is already append-only and insert-only, so
  several colleagues answering at once cannot overwrite each other and a
  change of mind is a newer row; and the teacher's existing pull
  collects them, so a rubric adds no second poll to the day.
  `applyParaEntries` takes them out of the stream before the goal
  lookup — an id that matches no goal is ignored by every other reader,
  but relying on that would be an accident waiting to be a bug.
- **The round row carries first names only**, like the room state, and
  no photographs at all. This link leaves the caseload team.
- **`sentMark` covers the rubrics too**, not just the round's own
  fields. Rewriting a box after sending leaves the link asking the old
  question, and the card says "Changed since it was sent" until Send is
  tapped — the same fingerprint trick as `scheduleSync`.
- The round's four-digit code sits in the row in plaintext, like the
  room PIN: it decides which colleague answers under which name, not
  whether someone holding the link can read it.
- **Taps are kept on the rater's own device as they go.** A lesson
  interrupting someone halfway costs nothing, and they can send part of
  a rubric and finish later.

## A goal row labels its own boxes

Six unlabelled numbers in a row is a puzzle solved by hovering, and the
two that matter most — where the child started and where the IEP says
they are going — looked identical. Every box now carries a caption
(`GoalField`): Measure, Window, Baseline, Goal, Graph top, Mine only.

The captions repeat on each row rather than sitting in one header above
the list. The timed-window box only appears on count goals, so a
header's columns would stop lining up with the rows they label the
moment two goals had different types — and a caption seven rows away
from its field is a legend, not a label.

**The goal's NAME gets its own line**, with the action buttons. Squeezed
beside the boxes in a card that is half of a two-column grid it showed
"CVC Wor", and the name is the one thing on the row that has to be
readable. The e2e asserts the input is not narrower than its own
`scrollWidth`.

## Deleting a goal asks, and hands you the file first

It is the one irreversible thing on the Students page — `removeGoal`
takes the scores, the tallies, the notes, the who-logged-it and the
colleagues' rubric answers with the definition, and there is no undo.
The × used to do it on one click, and used to leave `data[goalId]`
behind as weight nothing reads: invisible, unrecoverable through any
screen, and still in every backup. If the teacher said delete, the
numbers go.

Which is why the second box offers the CSV **before** the button that
needs it. A teacher deleting a goal is tidying up, not thinking about
backups, and the one moment to hand them a copy is the moment they are
about to need one. `goalDataCsv` saves the WHOLE CHILD, not the goal
going — "all of Ava's data on the day I tidied her goals" is the more
useful thing to have kept. A JSON backup already exists and is what to
restore from; this is the thing to OPEN, because nobody reads a JSON
file to find out what Ava's percentages were in October.

Three things the file has to get right, each with a test:

- **A cell starting `=`, `+`, `-` or `@` is run as a FORMULA** when the
  sheet is opened, so a para's note is a way to attack whoever reads
  it. `csvCell` puts an apostrophe in front, which shows nothing.
- **A BOM**, or Excel opens UTF-8 as Windows-1252 and turns a name with
  an accent in it into mojibake.
- **A goal nobody scored still gets a line**, saying so in words.
  Leaving it out would read as "this goal never existed", which is a
  different fact.

The box itself is not "Are you sure?". It names the goal, counts the
scores and gives the span they cover, names the note, rubric, photos
and directions going with them, and says in bold that nothing puts it
back; the delete button repeats the count, so the last thing read
before the press is the size of it. That is the recovery panel's
lesson again: a confirm that shows nothing is a confirm people clear
without reading.

It also offers **⏸ Pause instead**, because most presses of × are "I
am finished with this goal" rather than "erase it". Pausing takes it
off the para page and leaves every score where it is.

Two small things: a second press on the × closes its own box, so a
double-tap is harmless, and opening one closes any other. The span
uses `spanDate`, not `formatDate` — a weekday belongs on one school
day, not on "Jul 29 to Oct 7".

## Two tabs used to eat each other's work

This destroyed a day of real scores, so it is worth the space.

Every tab holds the whole store in memory and `persist` writes ALL of
it to local storage on any change. A second tab — the parent report,
the rubrics page, the board, anything opened in a new tab and left
there — is a snapshot of the moment it opened. The instant anything
makes it write, that snapshot lands on top of everything the working
tab has done since.

**Nothing has to be clicked.** `useAutoSync` pulls every two minutes
and on focus, then stamps `setLastAutoSyncAt`, which is a store change
like any other. A background tab is a timer counting down to
overwriting the day.

The symptom is precise and worth recognising: **one day disappears and
no other, from every source at once.** Anything entered before the
second tab opened is in both copies and survives; everything entered
after it exists only in the working tab and does not. It looks like
deletion and it is not — nothing deleted anything.

`crossTab.ts` fixes it by reading storage back before writing:

- `watchOtherTabs()` runs in `main.tsx` before React and rehydrates on
  the `storage` event (which fires in every tab except the one that
  wrote — exactly the tabs now out of date), on focus, and on becoming
  visible.
- **`useAutoSync`'s pull awaits `syncFromStorage()` first**, because
  the two-minute tick writes from a background tab that no focus event
  ever reaches.
- `lastSeen` stops two tabs bouncing the same bytes back and forth
  forever.

It is still last-writer-wins between two tabs typed into in the same
second, which nobody does. What it ends is an idle tab silently
reverting an afternoon.

**Scores survive this anyway, and that is the thing to remember when it
happens again.** The `entries` table is append-only and insert-only —
no code path deletes a row — so every score anyone logged is still
there. "⟲ A day's scores, from the cloud" in the Para sync panel reads
one date and merges all of it, including the teacher's own mirrored
scores, which the ordinary pull skips on purpose.

**It shows before it changes.** The first version was one button called
"Put a day's scores back", behind a confirm — and it went unused on the
day it was written for, because that reads like a rollback and nobody
presses a rollback on a day they cannot see. The teacher retyped a
morning from memory instead while the real thing sat in the table. So
the default press only LOOKS: child, goal, what the cloud has, what
this device has, who logged it, and any note, with differences in red.
Merging is a second press. The panel says in bold that it reads one
date only, cannot change another day, and never removes anything —
because that was the fear, and the fear was the bug.

## Notes are written on both sides now

A para has always been able to put a line beside a score — "refused
twice, then 4/5" — and the teacher could only read it. The Data Tracker
writes them too, in the three places a note is actually thought of:

- **Beside a score being entered**, with the same 📝 the para page has:
  it opens a line, and stays open once there is something in it. The
  note is saved after the score, because `setGoalValue` clears the
  date's note when a point is cleared and would otherwise race it.
- **On a goal already scored today**, and **on any cell of the grid** —
  a note about last Tuesday belongs on last Tuesday, not on the day it
  was remembered. In the grid an empty 📝 only appears under the
  pointer, because one in every cell of a full grid is noise.
- **`NoteBadge` is still the one marker for every note in the app.**
  Give it `onSave` and its popup becomes editable; without it, it reads.
  There is no second note component to drift.

Two decisions worth keeping:

- **A note does not need a score.** "Refused, nothing to record" is
  worth keeping, and dropping it for want of a number beside it would
  be the opposite of the point. `setGoalNote` is therefore independent
  of `setGoalValue`.
- **The teacher's note is not mirrored to the paras.** `mirrorEntry`
  exists to tell para screens a goal is already scored today; it sends
  the number and not the words. A para's note travels to the teacher
  because it was written for them. The reverse was never asked for, and
  it is the same instinct as the "why" on a missed service, which stays
  on its own screen.

## The assessment report is scoped to a window

"How often" is meaningless without a span of time, so the report is
always looking at one, chosen from `reportPeriods`: each quarter, the
two semesters, the school year, ESY, and a rolling 30 or 60 days. It
opens on the period containing today.

- **Semesters are derived, not stored.** The calendar knows terms,
  quarters and ESY; a semester is the quarter list split down the
  middle (an odd count puts the extra quarter in the first half). No
  quarter ends set means no semesters offered rather than a guess.
- **The rolling windows earn their place.** A quarter-scoped report is
  least useful on the first morning of a quarter, when every number is
  zero through no fault of anybody's. "Last 30 days" never resets.
- **The rate divides by the window, not by the data.** A period still
  running is measured to TODAY, not to its own end — dividing this
  quarter's scores by the whole quarter reports a rate diluted by weeks
  that have not happened, and it would climb on its own as the term
  went on. A finished period divides by all of itself.
- **Zero is a real rate now.** Outside a window a single score cannot
  say how often, which is why the old report showed a dash; with a
  fixed denominator, one score in six weeks is 0.2 a week and none is
  0. That is the number the report exists to show, so it is printed
  rather than dashed.
- **"Never" and "not this period" are different, and both are said.**
  `onlyOutside` marks a goal that has scores, none of them here. A goal
  worked on all last quarter is not a goal nobody has ever touched, and
  calling it "never" would be the report lying about its own date
  range.
- **The longest gap counts across the edge.** It starts from the last
  score BEFORE the window, so a goal untouched from three days before
  the quarter until a fortnight into it reads as seventeen days. The
  calendar boundary did not make that gap shorter.

## The parent report shows the picture, not the paperwork

It is a page that goes home, so it says what a parent came to find out
and nothing that starts a different conversation.

- **No counts.** Not how many trials were tallied, not how many times a
  goal was practised. A number of sessions invites "why only four?" and
  answers nothing about the child; the raw tallies are still kept and
  still on the Data Tracker, where they belong.
- **Graph first, then one number.** The chart is the argument and the
  line under it is the caption, not the other way round.
- **The number is the mean of the last five scores** — recent enough to
  mean something today, wide enough to ride out one bad morning. With
  five or fewer it says "average so far" rather than claiming a window
  it does not have, and it never names a count above five.
- **No invented titles.** The teacher's name prints exactly as the staff
  list has it. The report used to put "Ms." in front of it.
- **"Goal met" outranks both.** A child sitting at the criterion all
  quarter is not "not making progress" — they have arrived, and a flat
  line at 95% against a target of 80 is the best news on the page. So
  `goal.target`, when set, is read before the direction of travel, and
  it is the one line on a report printed in green. On a timed count
  the target is a CEILING, so met is at or below it.
- **It takes the same three scores the direction does.** "Goal met"
  off one good morning is a claim that gets quoted back at an IEP
  meeting. Two scores above the target say nothing; the numbers still
  print, the verdict does not.
- **Two verdicts otherwise, and no others: "Making progress" or "Not
  making progress".** The old wording had five. "Needs more practice" told a
  parent what to do about it, which is not this page's job and reads as
  a reproach at the kitchen table; "holding steady" said nothing at
  all, and a goal that has not moved in a quarter is not steady, it is
  stuck. There is no emoji on a page that goes home.
- **Which way is progress depends on the goal.** A timed prompt count
  improves by going DOWN, so the comparison flips while the words stay
  the same. Getting that backwards tells a parent the opposite of the
  truth, and the demo has no count goal to catch it — the suite seeds
  one deliberately, rising and falling.
- **A score needs something to be measured against.** `GoalDef.target`
  is the IEP criterion — separate from `max`, which is only how tall
  the graph is — set on the goal row in Students and drawn as a dashed
  green goal line, under the data so it never hides a dot. On a
  timed-count goal it is a ceiling: "no more than 3 prompts". Blank
  means no line, so nothing is invented for a goal that has no
  criterion written yet.
- **And something to be measured FROM.** `GoalDef.baseline` is the
  present level the IEP was written against, drawn as its own grey
  dotted line. A goal line on its own says what "met" is and nothing
  about how far there was to come: 62% against a goal of 80% is most
  of the journey from a baseline of 20 and almost none of it from 55,
  and a parent cannot tell which. Grey, thinner and dotted rather than
  dashed — told apart from the goal line by two things, not by colour
  alone — because two lines of equal weight read as two goals. The
  summary names it last and unbolded ("· started at 20%"), as context
  for the average rather than a second headline.
- **On a timed count the baseline is ABOVE the goal**, because fewer
  prompts is better and the child started needing more of them. That
  is the pair most likely to be drawn upside down, so the suite seeds
  one and asserts the two lines' y order.
- **The x axis is time, not the order the scores arrived.** Evenly
  spaced dots made three quiet weeks look like three consecutive days
  and gave the line a slope that was really a fact about when somebody
  had a clipboard. Each dot now sits on its own date across the whole
  period, and the axis is labelled with the period's own start and end
  — with dots placed by date, a label anywhere else sits under empty
  space.
- **Every printed page carries the child's name**, via a `<thead>` that
  the printer repeats, which is why each report is wrapped in a
  one-cell table. A `position: fixed` banner would sit on top of page
  two's content in Chrome. A loose second sheet of somebody's scores
  with no name on it is a filing problem before it is anything else.
- **`#/reports` prints the whole class**, one child per sheet, each
  starting on a fresh page, with a tick list for who is included. It
  deliberately offers no "Since IEP" period: that means a different
  span for every child, and one printout cannot honestly claim nine
  different date ranges under one heading.

**Check the print with a PDF, not the DOM.** `.running-head` was hidden
on paper for a while because its base rule was written AFTER the media
query and won at equal specificity. Every DOM assertion passed. Reading
a `page.pdf()` back showed it instantly. The suite now asserts computed
styles under `emulateMedia({ media: "print" })`, which is the cheap
version of the same check.

## Verify by driving the app

Changes get checked with Playwright against `npm run preview`, not by
reasoning about the diff. Browsers are at `/opt/pw-browsers/`.

Two traps that have each cost a debugging session:

- **`page.goto` to the same URL only moves the hash.** The document is
  not reloaded, so the component never remounts and nothing that happens
  on mount runs. Call `page.reload()` when a test means "come back to
  this page".
- **`?demo=1` resets the demo classroom on load**, deliberately. Any
  suite about state surviving a reload has to run on a real seeded store,
  not the demo.

## This repo

- Vite + React + TypeScript + Zustand (`persist`, currently version 24)
  + Tailwind. Deploys to GitHub Pages on push.
- Student day is 8:40–3:45: **28 slots**, the first worth 20 minutes and
  the rest 15 (`slotMinutes`), totalling 425.
- Store changes that reshape persisted data need a `migrate` step —
  teachers have a year of real data in local storage.


## An installed app launches with no hash

Every share link is the same page with a different `#` on it, and an
Android home-screen icon opens the manifest's `start_url` — which throws
the hash away. A para tapping their icon landed on the teacher's app
being asked for a link they had already been given.

So `deviceHome.ts` remembers the share link a device was opened with and
`goToDeviceHome()` (called in `main.tsx`, before React, so there is no
flash) returns to it on a bare launch. It only ever remembers the four
no-login routes, it leaves `?demo=1` alone, and it leaves a teacher's own
laptop alone by checking for a `syncConfig` in the store — which no para
device ever has. A new share link still wins, because the hash is read
first.

## Everything in the cloud is sealed, and each link opens only its screen

Until the security update the `rooms` and `entries` tables had
`using (true)` policies, so anyone holding ANY link — a para's, the
office's board link, a PE teacher's rubric link — had the anon key and
could list every row, including the teacher's full backup with every
child's full name, goals and scores, and could overwrite or delete it.
Checked against a real Postgres: the anon role read the backup row.

Now:

- **Every row and every entry is AES-256-GCM sealed on the device that
  writes it** (`putRow` / `addEntries` in `sync.ts`). The server holds
  ciphertext plus what it must filter on: an entry's room, date and
  arrival time.
- **The database cannot be browsed.** `sealed_rows` / `sealed_entries`
  have RLS on and no policies; the five `sp_*` functions in `SETUP_SQL`
  are the only way in, and each needs the id of what it touches.
- **An owner secret** (`ownerKey`, hashed server-side) guards every row
  the teacher writes: a link can read the room but not replace or delete
  it. Attendance is the one ownerless row, because the screen by the
  door must be able to write it.
- **Keys live after the `#`**, which browsers never send to a server.
  The para link carries `roomKey` + `viewKey`; the board and classroom
  links only `viewKey`, which opens a cut-down copy of the room
  (`viewOfRoom`: first names and today's schedule, no goals, PINs or
  para names) plus the classroom rows; a rubric link only its round's
  own `key`. A round-sealed entry is only accepted for that round's own
  `rubric:` ids, so a rubric link cannot slip in a score.
- **The backup has its own key and id**, in no link.
  `snapshotForExport` strips all four keys, so neither the cloud backup
  nor a downloaded file is a way into later data; `restoreBackup` keeps
  this device's keys when the file has none.
- **A config without keys sends nothing.** `isSealed` gates auto-sync,
  the backup, every push path and the rubric page; the Sync panel shows
  the two-step update instead (run `SETUP_SQL`, press Switch), which
  mints a new room so every old link stops working. `CLEANUP_SQL` drops
  the old tables afterwards.

`SETUP_SQL` is safe to run twice and was tested on Postgres 16 with
Supabase's `anon` role: old tables denied, owner checks enforced, one
room's entries invisible to another. The sealed payload is base64, about
a third larger than the JSON it replaces — but the board now polls the
cut-down view row instead of the whole room, so the all-day poll is
smaller, not larger.

## Photographs travel in exactly one direction, sealed

Faces — children's in `studentPhotos`, the adults' in `staffPhotos` —
never leave the laptop by any route except the classroom link, and down
that one they are encrypted. Both maps obey every rule here alike; they
are separate only so "how many pictures are there" can be answered per
group. Keep all of it true:

- `usePushRoom` never reads either map, so nothing reaches a para
  phone or the board — `Face` falls back to initials there, which is why
  it renders a tint rather than failing.
- `snapshotForExport` strips both maps **and `classLink`** from
  both the downloaded backup and the automatic cloud one. The passcode
  must not sit in the same table as the rows it unlocks.
- `restoreBackup` keeps `current.studentPhotos`, `current.staffPhotos`
  and `current.classLink`, because a file that carries none of them
  would otherwise wipe all three.
- The classroom link (`ClassLinkPanel` → `sendClassPhotos`) is the only
  uploader, it only runs when the teacher presses the button, and every
  face is sealed by `lockbox.ts` first.

**The room id is the salt.** Anything that moves the room — today that
is "New para link" — must re-seal and re-send every face and delete the
old rows, which is why both callers go through `sendClassPhotos` /
`dropClassPhotos` rather than rolling their own loop.

(Goal photos are a different thing — evidence of a skill, deliberately
synced, in their own rows. See the egress note above.)

## The demo spread goes last

In `usePlanStore`'s initial state, `...(DEMO ? demoState() : {})` must
stay **below** every plain default. A default written after it silently
overwrites the fixture — that is how the demo children lost their faces:
`studentPhotos: {}` sat one line too low and discarded `demoPhotos()`.

## Classroom screens

The morning meeting and the rotation board are pointed at the class
rather than at an adult, so they are dark, large and touchable. They run
in two places and **there is only one copy of each**: `MorningMeeting`
and `RotationBoard` are presentational and take a `ClassData`.
`ClassroomScreens.tsx` builds that from the store (`#/classroom`,
`#/rotations`); `SharedClassroom.tsx` builds it from a pushed room
(`#/room?c=…`). A change to either screen belongs in the component, like
`ScheduleGrid`.

- **A tap means present, never absent.** Signing in is not a toggle — a
  second tap, or a neighbour's finger, must not send a child home.
  Marking someone away is the adult's small corner button, and
  `signInOnly` takes that button away on a screen that is not the
  teacher's. It must never disable the sign-in itself: a screen by the
  door exists so children can tap themselves in.
- **Three states, and the third is not absence.** `presentByDate` is who
  signed in; `absentByDate` is who is out. Everyone else is "not in yet",
  and nothing downstream may read that as absent, or the board would
  black out the whole class every morning until they tapped.
- Rotation groups are **derived**, never stored: whoever shares an adult
  and an activity at this minute is a part, and the countdown reads the
  block's own end from `slotRange`, not the slot's. A schedule edit moves
  the screen; there is nothing to keep in step.
- **One adult is one card.** An adult running two things at once is one
  box split into parts, not two boxes — on a wall you look for the person
  first, and two cards under the same name read as two groups that do not
  exist. Each part keeps its own end time; the card's countdown follows
  the FIRST part to finish, because that is when something changes. The
  per-part time is printed only when the parts actually differ.
- Card colour is `scheduleCellColor`'s precedence: **speech, OT and PT
  are `RELATED_SERVICE_COLOR` wherever they appear**, ahead of whoever is
  covering; everything else is the adult's own colour, and slate when
  nobody is on it. The colour is part of the card key, so a speech
  pull-out is never folded into an adult's other work and loses its
  orange.
- **The time back is unconditional.** It is printed above the children on
  an away card, not below them, because as the last line it was the first
  thing to go when a card was squeezed — and a wall cannot be scrolled to
  find it. The away column flows into two or three columns as more of the
  class goes out, and takes more of the width to do it, rather than
  running off the bottom.
- The board is laid out **to the viewport**, not to its contents: it is
  the whole of a wall, so the cards divide the height between them rather
  than stacking at the top with two thirds of a SMART board left black.
  The away column only takes its width when it has something in it, and
  face size is decided by the card (parts × members), because a card
  split in two cannot give both halves full-size faces without one
  falling off the bottom.
- The countdown is only a countdown when the clock is in the block.
  While previewing another one it shows that block's start and end and
  its length instead — counting down from now reported the time until a
  lesson that had not started ("127 min").
- **In the room or out of it is `awayRules`, not a hard-coded list.** A
  service tag cannot decide it on its own: in a real week `genEd` covers
  both Specials, which is down the corridor, and Morning Meeting, which
  is not. So the tag sets the rule and the activity's own name overrides
  it — `inWords` beats `outWords` beats the tag. Set in Settings, pushed
  with the room so a linked screen splits the day the same way.
  `DEFAULT_AWAY_RULES` reproduces what used to be hard-coded, so an
  existing store's board is unchanged.
- Names match **whole words**, both punctuation-stripped ("P.E." = "PE")
  and punctuation-split ("RR/Lunch" contains "Lunch"), and multi-word
  entries match as phrases. The old regex was a substring test, which
  had "Speech" counting as out of the room because it contains "pe" —
  it happened to give the right answer for the wrong reason, and it hid
  the fact that pushed blocks carry a service LABEL where the rules want
  the key. `roomToSchedule` reads it back through `serviceLabel`.
- A linked screen has no store, so `roomToSchedule` unrolls the pushed
  blocks back into a day grid and `rotationAt` groups it unchanged. That
  is what keeps the two screens identical — see `tests/classData.test.mjs`.
- Faces come from `PhotoContext`, not the store, because the two sides
  get them from different places. Children and adults go into the one
  map — ids are unique across the rosters — so a card's group leader and
  its children are drawn by the same component. An empty map means
  initials, which is a working screen, not a broken one.
- **Staff pictures are set in the Program Schedule's staff panel**, next
  to the name and colour, not in Settings. An adult's face is found by
  their real id, but blocks are pushed carrying staff NAMES, so
  `schedule.staffIds` maps one to the other. Without it a linked screen
  keys the adult by name, finds no row and silently shows initials — the
  seeded week assigns nobody to any block, so only the demo catches this.

### The classroom link

`#/room?c=…` is the only link that carries photographs, so it is the
only one with a passcode, and the passcode is real rather than a screen
to click past: faces are AES-GCM sealed with a PBKDF2 key derived from
it before upload, so a row read straight out of `rooms` is ciphertext.
The passcode is never uploaded. A room with no faces in it opens with no
passcode at all — there is nothing to protect that the board does not
already show.

There are two links, and the difference is photographs:

- `#/room?c=…` carries them, so it has the passcode.
- `#/room-view?c=…` does not fetch a single one, so it needs no passcode
  and no login of any kind — hand it to the office, an RSP or a sub the
  way the schedule board link is handed out. Children can still tap
  themselves in on it, because that is what a screen by the door is for;
  only the away button is missing. Everyone shows as initials.

A view-only screen must therefore still WRITE the attendance row. Only
`setAway` is a no-op on it — do not make `write` itself conditional.

Attendance is the one thing on these screens that travels **both** ways,
in a small row of its own polled every 60s rather than in the room state
(which is pushed by hand, and a sign-in cannot wait for that). Conflicts
go to whichever device wrote last; with one screen and one laptop that
is the honest answer, and merging could resurrect a child just sent home.
