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
- The fingerprint is `syncLine()`: today's schedule **and today's
  absences**. Ticking a child absent on the Data Tracker is a change the
  board has to show, so it goes up the same way. (`buildRoomState` must
  list `absentByDate` in its deps, or the push sends yesterday's list —
  it did, unnoticed, while the classroom screens sent absences another
  way.)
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
  room. `showSub` decides it for the day.
- **But it goes only from the blocks that cannot hold it.** On the
  ladder a half-hour block is two rungs tall, and dropping its "INT-R ·
  Dana" because a quarter hour elsewhere had no room left the teacher
  with a wall that never said who or where. `subFits` asks each cell
  separately: its rungs' height against the activity and the line,
  wrapped and MEASURED in the page's font (a cautious per-character
  guess dropped the line from "Morning meeting", which fits). It never
  changes the size, which was chosen for the short blocks and stands.
  An underestimate would grow a row and set off the shrink loop, which
  costs every cell its size, so it keeps 4px back.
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
- **The CLOCK must never decide how tall a row is.** This was the
  board's worst bug and it hid for months behind a width decision.
  The time column printed both ends of the range, stacked — two lines
  — which put a two-line floor under every row. On a full 8:40–3:45
  day that is 28 rows, so the day ran nearly 300px off the bottom of
  a 1080 wall WITH the body text pinned at its 15px minimum: the one
  case the board exists for, both illegible and cut off. Now it
  prints one reading a row (the row below starts where this one ends;
  only the last row states its end) and sets it at 0.72× the body,
  so the budget belongs to the activities. The same day now fits at
  22px on 1080 and at 15px on a 1366×768 laptop.
- **The time columns' width follows the CLOCK's type** (`timeWidthFor`
  → `timeSizeFor`), in a second pass, because "10:00" is five
  unbreakable digits and a column reserving width for type it does not
  use is width taken off the children for nothing. The two headers are
  sized with their column too — "Time" at the body size in a column
  sized for the clock was one pixel of sideways scroll.
- **Width sets a cautious size; height says whether a bigger one is
  affordable.** `fontFor` is deliberately timid because wider type
  wraps onto more lines, but a SHORT day has height going spare and on
  a wall the right thing to do with spare height is spend it on size.
  So the type may grow past the width curve, bounded by `wordCapFor` —
  the longest UNBREAKABLE word still fitting its column, measured
  after `breakable`'s own split points.
- **Which means the measured correction has to pull both ways.** The
  shrink loop checked height only; letting the type outgrow the width
  curve made it possible to push the last child off the side, so it
  now shrinks on `scrollWidth` too. Estimate, then measure, in both
  directions.
- **The shrink floor is about legibility, not scale** — 15 to 20px,
  never climbing with the ceiling. It had been `widthBase * 0.6`, so
  raising the ceiling to 40 pushed the floor to 24 and boards started
  dropping their service-and-adult line three pixels earlier than they
  had to.
- `breakable()` offers a line break after each slash and dash, because
  "Pack Backpack/Closure" is one token to the browser and a narrow
  column split it as "Backpack/Clos ure".
- **Under `MIN_COL` it gives up and scrolls.** The board link gets
  opened on phones too, and thirteen equal columns on a handset is
  thirteen slivers. `fit` is what the caller asked for; `fitting` is
  whether it can honestly be done at this width.
- **The names row stays pinned when the day scrolls.** A sticky header
  pins to its nearest scrolling box, and the grid's box has to scroll
  (or clip) sideways — so it never moved vertically and the header went
  off the top with the page. Under `fit` the box now scrolls in BOTH
  directions, capped at the measured height, and every heading is
  `sticky top-0` with its own background. The cap is the budget plus
  6px (the box's border and the shrink loop's 4px of forgiveness), or a
  board that fits grew a scrollbar for two pixels; the board page has
  no bottom padding so the cap still ends on the screen. The phone's
  "Everyone" tab does not pass `fit` and is untouched.
- **The current half hour is a dark band, outlined top and bottom** —
  on the wall AND on the para phones' "Everyone" tab (`litFill`,
  `data-now-band`); a para glancing at the phone needs to find "now" as
  fast as the room does. The band is as wide as the TABLE, not the box,
  so on a phone scrolled sideways it still runs under every child. The outline is ONE layer over the grid, not cell borders,
  because a block running through the band is a merged cell from an
  earlier row and borders would stop at its edges. It sits BEHIND the
  blocks (band z-0, blocks and notes z-[1], clocks z-10, names z-20):
  drawn on top it struck through their words, and a struck-through word
  on this board means absent. So a block with no adult gets a white
  background, or the line still runs through it, and the
  two sticky clocks draw their own edge as an inset shadow (a border in
  a collapsed table moves every row a pixel).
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

## The Notes column: what always happens, and what happened once

A meeting is not a child's lesson and does not belong in anybody's
column, so it gets one of its own: last on the Program Schedule, and
on the board between the last child and the right-hand clock.

**Two kinds, and the weekday joins them.** A note on the DEFAULT WEEK
(`weekNotes`, keyed by `DayKey`) happens every week on that weekday —
the Wednesday staff meeting, the Friday assembly. A note on a DATE
(`scheduleNotes`) is the exception: this Thursday, not every Thursday.
A real Wednesday shows both, the standing one in blue with a ↻ and the
date's own in amber.

- **Where they overlap, the DATE wins.** A note written on one
  Wednesday is the teacher saying what happens *instead* this week, and
  drawing the standing one over the top would hide the very thing that
  was worth writing down. `noteAt` lays the standing ones first and the
  dated ones second, then re-marks each note's first surviving slot —
  without that a half-covered standing note still claims its old
  rowspan and draws over the exception.
- **The marker is not colour alone.** On a real Wednesday the two sit
  in the same column and "is this every week?" is the question being
  asked, so a standing note carries ↻ as well as its own colour.
- **The editor asks "when" only where there are two answers.** On the
  default week every note is standing by definition, so it says so
  rather than offering a choice with one option.
- **Switching a note between the two MOVES it** (`saveNote`). Saving it
  into the other list without taking it out of the first would show it
  twice on the day it was changed, and removing one would leave the
  other behind.
- **A note is a RANGE, not a slot**, and draws as one merged cell: a
  meeting is three quarters of an hour and typing the same words into
  four cells is not a thing anybody does twice. The editor asks
  "until", not "how long" — the teacher knows it ends at eleven, not
  that it is three slots.
- **Staff, not students** (`PersonMultiChips`, several at once). A
  block is COVERED by somebody; a meeting HAS people in it.
- **Nothing reads a note.** `runChecks` does not treat it as a place to
  be, so an adult in a meeting and on a block at once is not flagged.
  It is a reminder, and the moment it constrains the schedule it is a
  block in disguise.
- **The push merges both for TODAY ONLY**, resolved to staff NAMES,
  with the same date-wins rule — a board cannot work out which
  weekday's standing notes apply, and it is told what happens today
  rather than how each line got on the list.
- **No notes, no column** on the board. An empty column every day is
  wall width spent on nothing.
- The board lays the notes out in the **same `layoutBoard` call** as
  the blocks, under a `NOTES_COL` key, because the ladder is clipped to
  the part of the day the blocks reach — a second call would build its
  own rows and the notes would line up with nothing. A standing note
  late in the day therefore LENGTHENS the board, which can cost every
  cell its second line; that is the right call on a wall and the wrong
  one for a test about whether staff names travelled, so that suite
  gives the board a tall viewport.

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

**A test prints as a week.** "🖨 Print every day" on the test bar (and
"Print week" beside "Print today" for the real one) opens
`#/schedule/print-week`: Monday to Friday of the default week, a page
each, every page fitted on its own. Plain weekdays, never dates — a test
has no dates, so there are no one-day changes or Specials rotation to
apply, and "Monday" means every Monday. Each sheet carries the TEST
badge, as the one-day sheet already did. The suite counts pages off a
real PDF.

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

## The teacher sets the order of a child's goals

`moveGoal` swaps a goal with its neighbour, ▲▼ on each row. The array
order IS the "order I entered them" mode, so this is how that mode
stops meaning "the order they happened to be typed in" — which is
nobody's working order after the first term — and starts meaning the
order the teacher wants to work down.

Buttons rather than a drag: this list is worked on a laptop trackpad
and on a tablet alike, and a drag that needs a steady hand is a drag
that drops a goal somewhere nobody meant. The ends are disabled rather
than wrapping, so one press is always one place.

**The page says when the order is not being used.** `goalOrder` has
three modes and only "entered" reads the array; on the other two the
Data Tracker sorts by staleness or by sample count instead. A teacher
moving goals about and watching nothing change on the page they were
doing it for would conclude the buttons are broken, so an amber line
names the mode that is winning and says where to change it. The
handles stay either way — the order is still worth setting for when
the mode goes back.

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

## The on-task timer is a chess clock

Two big buttons and only one of them runs: tap "Off task" and the time
is handed over the way a chess clock hands over the move. Pause stops
both. `src/lib/onTask.ts` holds the whole of the arithmetic, which is
why it can be unit-tested without a browser.

- **Paused time counts as NEITHER.** A fire drill in the middle of an
  observation is not off task, and letting it land in either column
  would quietly change the one number the tool exists to report. The
  percentage is on over on-plus-off, so a pause cannot move it.
- **The reading is `now` minus the start, never a tick count.** A
  counter adding a second per tick loses time the moment the tab is
  backgrounded — browsers throttle that interval to once a minute or
  stop it — and an observation that quietly under-reports is worse
  than one that will not run. Banked seconds and the running clock's
  start time are kept apart for the same reason.
- **Tapping the side already running is a no-op, not a stop.** These
  are pressed while watching a child, not the screen; a double-tap
  must not silently end the observation.
- **A set window counts the WHOLE observation down** — on plus off —
  because what was set is "watch this child for ten minutes", not
  "collect ten minutes of work". It stops itself and beeps, since the
  point of setting one is that you are not looking at the screen. The
  minutes box locks once it is running, or the window could move under
  the observation.
- **It is its own record, not a goal.** A percentage of a ten-minute
  window is not the same kind of number as a percentage of trials, and
  making it a goal would put it on a parent report under a criterion
  nobody wrote. `OnTaskSession` lives on the student, with the prompt
  count on the SAME record as the percentage, because the two are read
  together — prompts coming down as the percentage goes up is the
  shape a teacher is watching for.
- **Off by default** (`onTaskEnabled`, ticked on the Students card). It
  is a tool for the children being watched for attention; a timer on
  every card is a timer nobody reads.
- The demo gives two children a fortnight of observations, climbing
  with the prompts falling, and deliberately skips days — a panel with
  an empty history demonstrates a stopwatch, not the tool.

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

## The district report adds its own quarters up

Owed minutes are the number a district asks about at the END of a
year, and adding four quarters together by hand off four printouts is
exactly the sum a report should be doing for you. So the period picker
offers **Whole year** after the parts it is made of.

- **Its ends come from the PARTS, not from `termStart`/`termEnd`.** ESY
  normally falls outside the term, and a year that stopped at the
  term's end would quietly drop it — service owed over the summer is
  still service owed.
- **It is last in the list and never the default.** It is the sum, not
  another part, and a teacher opening this in October wants October.
- **With one period there is no sum to offer**, so the option is not
  there at all: a calendar with no quarter ends set already has the
  whole of it on one tab.
- **The wording follows the period** (`span`): "this quarter", "this
  ESY session", "this year", and the band says ANNUAL rather than
  QUARTERLY. Four hard-coded "this quarter"s on a year-long report is
  the kind of thing that gets read closely by exactly the audience it
  is wrong for.
- The parts need not tile the year. Where they leave a gap — data
  logged over a break between quarters — the year is MORE than their
  sum, which is the right answer and the reason to have it.

**And three ticks decide what prints**: Goals & progress, Missed
services, Duty-free time. The halves answer different questions and go
to different rooms — progress is "the programme is working", owed
minutes are "here is what the district has to make up" — and the page
an audience does not need is the page they read first.

- **The headline numbers follow the ticks**, and so does the closing
  note. "Goals improving" above a report with no progress section is
  the summary of something that is not there, and a note promising
  duty-free figures under a page without them is the report describing
  itself wrongly. Students served stays either way: it belongs to
  neither section.
- **The last tick cannot be cleared.** The box is disabled rather than
  the press ignored, because a report with nothing on it is not a
  report and finding that out by printing one is not a good way to
  learn it.
- **The ticks are `no-print`.** They are how the page was chosen, not
  part of it, and the suite asserts that under
  `emulateMedia({ media: "print" })` rather than trusting the class.
- Not persisted. It is a choice made in the minute before printing,
  and a remembered one would mean a teacher's next report quietly
  leaves out a section they had forgotten they turned off.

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
reasoning about the diff.

**No suite names the browser's path.** `PLAYWRIGHT_BROWSERS_PATH` is
set in the container and `chromium.launch()` resolves it, so a plain
launch is the portable one. Every suite used to hardcode
`/opt/pw-browsers/chromium-1194/chrome-linux/chrome`, and the day the
image moved to 1243 — under `chrome-linux64`, at that — all 25 failed
at once on a path, not on anything they were testing.

Two traps that have each cost a debugging session:

- **`page.goto` to the same URL only moves the hash.** The document is
  not reloaded, so the component never remounts and nothing that happens
  on mount runs. Call `page.reload()` when a test means "come back to
  this page".
- **`?demo=1` resets the demo classroom on load**, deliberately. Any
  suite about state surviving a reload has to run on a real seeded store,
  not the demo.

## The desktop app, and the two strings that must never change

The same source now ships two ways: the web copy GitHub Pages serves,
and a Mac app (`electron/main.cjs`, `npm run desktop`). The shell is
deliberately thin — it opens a window on the built web app and grants
the renderer no Node at all. Nothing in it knows what a goal or a child
is.

- **`base` is no longer baked in** (`APP_BASE`, default `/App/`). A
  GitHub Pages project site is served under the REPO's name, so moving
  the repo to another account or renaming it means setting this, or
  every script and stylesheet 404s on a page that still loads. The
  desktop build passes `./`, because it opens index.html off the disk
  where a path starting `/` is the root of the FILESYSTEM — absolute
  paths there are a blank window.
- **The app is served from `intr://app`, not `file://`.** Every score,
  goal and schedule is in localStorage and localStorage is keyed by
  ORIGIN; `file://` has no real origin, and browsers and Electron have
  each changed their minds about its storage more than once. The scheme
  is registered standard (so it has an origin) and secure — which also
  buys WebCrypto, so the AES-256-GCM sealing works exactly as it does on
  https. Verified in the packaged app, not assumed.
- **`app.setName("INT-R Data")` pins the data FOLDER.** Electron names
  it from package.json `name` when run from source and from the packaged
  productName once installed — two different folders, so without this a
  teacher's data sits in one while the installed app opens the other,
  empty. Pinning it was tested by watching exactly that happen.
- **Those two strings — the scheme and the name — orphan a year of real
  data if they change.** Neither is a label to tidy up later.
- **One copy at a time** (`requestSingleInstanceLock`). Two running
  copies is the "two tabs ate each other's work" bug in a new wrapper:
  both hold the whole store and write all of it on any change. A second
  launch raises the window already open.
- **The backup always asks where to save** (`will-download`). It is one
  `<a download>` of a JSON blob and the ONLY way a year of data moves
  between copies — including into a new install. Electron's default is
  to save it somewhere without saying so, which for this file is
  indistinguishable from the button not working.
- **A new install opens EMPTY, and that is not a bug.** The data lives
  under the web copy's origin; the desktop app is a different origin.
  Export a backup from the browser, restore it in the app.
- **The Mac build only runs on a Mac** (`.github/workflows/desktop.yml`,
  `macos-latest`). electron-builder cannot make a .dmg on Linux, so the
  container this repo is usually worked in cannot produce one — it was
  tried, and it fails in macOS-only tooling. Universal binary, because
  a school Mac may be Intel or Apple Silicon and nobody wants to ask.
- **It is UNSIGNED** (`identity: null`, explicit so CI does not fail
  hunting for a certificate). An unsigned app is Gatekeeper's problem on
  arrival, and on a district-MANAGED Mac it may simply refuse to open.
  Signing means an Apple Developer account.
- `ELECTRON_SKIP_BINARY_DOWNLOAD=1` on the Pages job: that job builds
  the web copy and has no use for a ~150MB toolchain.

**The share links are still the web copy.** A para's phone, the office
board and a colleague's rubric form open a URL; none of them can open a
desktop app, so packaging does not take the app off the web — it takes
the TEACHER's half off it. The hosted copy still has to live somewhere,
under whichever account is meant to own it.

## This repo

- Vite + React + TypeScript + Zustand (`persist`, currently version 25)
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
flash) returns to it on a bare launch. It only ever remembers the
no-login routes (`SHARED`), forgets a remembered home that is no longer
one (the removed `#/room` pages), it leaves `?demo=1` alone, and it leaves a teacher's own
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
  it.
- **Keys live after the `#`**, which browsers never send to a server.
  The para link carries `roomKey` + `viewKey`; the board link only
  `viewKey`, which opens a cut-down copy of the room (`viewOfRoom`:
  first names and today's schedule, no goals, PINs or para names); a
  rubric link only its round's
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

## No classroom screens, no faces

The morning meeting, rotation board and classroom links (`#/classroom`,
`#/rotations`, `#/room`, `#/room-view`) were removed at the teacher's
request, and face photos (`studentPhotos`, `staffPhotos`) with them —
their only job was those screens. Do not bring any of it back without
being asked.

- **The v25 migration** deletes `studentPhotos`, `staffPhotos`,
  `classLink`, `presentByDate`, `meetingPanels` and `awayRules` from a
  stored store (`migrate` spreads `...state`, so leaving them out of the
  defaults is not enough), and lists the sealed rows those screens kept
  in the cloud in `classroomCleanup`.
- **`useAutoSync` deletes them** on the next sync (`clearClassroomRows`),
  crossing each off as it goes. Attendance rows were ownerless and cannot
  be deleted by `sp_del`; they are sealed and hold only student ids.
- **Absence** is now one switch per child on the Data Tracker
  (`AbsentToday` → `setAbsent`), unioned with the weekly plan's chips in
  `absentIdsOn`. The children's sign-in taps went with the screens.
- `snapshotForExport` still strips the old photo and passcode fields, in
  case a store read before the migration ever passes through.
- `tests/classroom-removed-e2e.mjs` seeds a v24 store with all of it and
  checks the migration, the cloud cleanup and that no screen is left.

## The demo spread goes last

In `usePlanStore`'s initial state, `...(DEMO ? demoState() : {})` must
stay **below** every plain default. A default written after it silently
overwrites the fixture — that is how the demo children once lost their
faces, back when the app had photos: `studentPhotos: {}` sat one line too
low and discarded `demoPhotos()`.
