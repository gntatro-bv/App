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
  `insertEntries`, and `fetchEntriesForDate` in `src/lib/sync.ts` each
  branch on `DEMO` and read local storage instead. A fourth network call
  needs the same treatment or the para demo will hang on it.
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

