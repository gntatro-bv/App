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
columns, staff colours, absent blackout and current-half-hour band, with
`dense` the only difference (a phone, not a wall). A change to how the
day is displayed belongs in that component, not in either screen.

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

## The schedule checks are arithmetic, not judgement

`runChecks` in `src/lib/scheduleCheck.ts` is every pass that used to be
run by hand over an exported JSON: an adult marked on a break while still
holding children, short lunch/plan, one adult in two places at once,
blocks with nobody on them, someone booked past the 2125-minute week,
work left on a switched-off para, painted time carrying no service, the
same block tagged two ways on different days, and minutes under target.

None of it needs a model, so none of it leaves the device. It reads
whichever week is live, which means it checks a test schedule exactly as
it checks the real one. Three things are deliberately NOT faults:

- speech/OT/PT blocks with an empty staff box — outside providers who are
  not on the staff list;
- a para flagged `noLunch`, who is not asked for one;
- the same activity name at two different times of day tagged
  differently — Math can be INT-R in the morning and Gen Ed after lunch.
  Only the same slot tagged differently across days is suspicious.

`npm test` runs the unit suite in `tests/`, which is committed — it
bundles the real source with esbuild rather than testing a copy.

## Verify by driving the app

Changes get checked with Playwright against `npm run preview`, not by
reasoning about the diff. Browsers are at `/opt/pw-browsers/`.

## This repo

- Vite + React + TypeScript + Zustand (`persist`, currently version 11)
  + Tailwind. Deploys to GitHub Pages on push.
- Student day is 8:40–3:45: **28 slots**, the first worth 20 minutes and
  the rest 15 (`slotMinutes`), totalling 425.
- Store changes that reshape persisted data need a `migrate` step —
  teachers have a year of real data in local storage.


## Photographs stay on the device

Children's faces (`studentPhotos`) make attendance and the rotation
screen work, and they are the one thing in the store that must never
travel. Three places enforce that and all three have to keep doing so:

- `usePushRoom` never reads `studentPhotos`, so nothing reaches a para
  phone or the board — `Face` falls back to initials there, which is why
  it renders a tint rather than failing.
- `snapshotForExport` strips them from **both** the downloaded backup
  file and the automatic cloud backup (`useAutoSync.maybeBackup`).
- `restoreBackup` keeps `current.studentPhotos`, because a file that
  carries no photos would otherwise wipe the ones on this laptop.

(Goal photos are a different thing — evidence of a skill, deliberately
synced, in their own rows. See the egress note above.)

## The demo spread goes last

In `usePlanStore`'s initial state, `...(DEMO ? demoState() : {})` must
stay **below** every plain default. A default written after it silently
overwrites the fixture — that is how the demo children lost their faces:
`studentPhotos: {}` sat one line too low and discarded `demoPhotos()`.

## Classroom screens

`#/classroom` (morning meeting) and `#/rotations` are the two screens
pointed at the class rather than at an adult, so they are dark, large,
and touchable.

- Attendance writes `absentByDate`, which `absentIdsOn` unions with the
  plan chips — so signing a child out at morning meeting blacks them out
  on the board, the para pages and the printed sheet with no second step.
- Rotation groups are **derived**, never stored: whoever shares an adult
  and an activity in `masterSchedule` at this minute is a group, and the
  countdown reads the block's own end from `slotRange`, not the slot's.
  There is nothing to keep in step, and a schedule edit moves the screen.
- Which panels the meeting shows lives in `meetingPanels`, toggled in
  Settings. A panel that is off is not built, not hidden.
