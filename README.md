# Classroom

One app for running the room and planning it: attendance and morning meeting the
children tap themselves, a live board showing who is where right now, and the
SpEd Scheduler's IEP-minute tracking and scheduling checks.

This is the SpEd Scheduler and the classroom board merged. The scheduler's model
won: a **block** is a set of children, in one place, with whoever has them,
between two clock times. There are no fixed groups — the children in a block are
the group, which is how a resource room actually works and what IEP minutes are
counted against. A speech slot is just a block with one child in it.

## Screens

| Route | What it does |
|---|---|
| `#/` | Date, and the way in to the other two boards. |
| `#/meeting` | Attendance grid, calendar and weather, feelings check-in, question of the day, and a grown-ups in/out row. |
| `#/rotations` | The live board. Blocks in your room fill the left three quarters; everyone out of the room is stacked down the right. |
| `#/rotations/edit` | The day as a timeline, the places, and the checks. |
| `#/setup` | Roster and photos for students and grown-ups, board settings, sync. |

A child taps their own face and walks through three big screens: here or not
here, how they feel, and today's question. The board keeps the tallies.

## The board

Everything runs off the wall clock. There is no Start button: each group has its
own blocks with real times, and the board follows along. Reading group's twenty
minutes can end while lunch is still out.

**Left three quarters — in your room.** One panel per block, split evenly, each
with the place, a picture of what kind of group it is, what they're working on,
whoever has them with their photo, every child's face and name, and that block's
own countdown.

**Right quarter — everyone else.** Blocks that are out — lunch, specials, speech,
OT — as compact cards with who has them and when they're back. A one-child speech
block renders as its own small card automatically; there is no separate notion of
a pull-out to keep in step. A child at speech is simply not in the INT-R block at
that time, so their group shows a head short, which is the truth.

The right column disappears entirely when nobody is out, and the left spreads to
the full width.

## Setting it up

- **Places** — everywhere the children can be. Each carries what it *counts as*
  (`With me` / Gen-Ed / Speech / OT / Lunch / Specials), which decides both the IEP
  bucket its minutes land in and, by default, whether it is in your room — only
  time with you is. Plus an activity, a usual leader, an uploadable picture, and an
  in-room override.
- **Schedule** — the day as a timeline. Each block has a start, an end, a place,
  whoever has them, the children in it, and which days it runs. `Make every day
  look like this` copies a day across the week.
- **Check** — the scheduler's warnings, and a weekly service-minutes table.

## What Check looks at

Structural problems are always reported: a child or an adult in two places at once,
a provider booked twice, a block with no place or nobody in it.

Everything else is opt-in and silent until you enter the paperwork — a student with
no plan and an adult with no rules are never warned about:

- IEP service minutes per week against target, per bucket
- a 1:1 child in a block with no adult on it
- room changes per day above a child's threshold
- an adult's lunch: long enough, and inside their window
- an adult's consecutive minutes and daily total, lunch excluded
- an adult's room changes per day

## Bringing your SpEd Scheduler across

Setup → **Bring in your SpEd Scheduler**. If the old app's data is in the same
browser it is found automatically; otherwise paste the save. Students arrive with
their IEP targets, paras become grown-ups with their working rules, settings become
places with their kind intact, slot indices become clock times, and a block repeated
Monday to Friday is merged into one entry across five days.

Saturday or a setup evening, **Preview a day** runs the board against any weekday.

## Where the data lives

- **Roster, photos, groups, stations** — this browser (`localStorage`, with photos
  in IndexedDB). Optionally synced, see below.
- **Today's attendance, feelings, answers, and who is out** — this browser only,
  wiped when the date rolls over. Never synced, never uploaded.

Photos are centre-cropped and shrunk to a 256px JPEG on the way in, so a full
roster is a few hundred kilobytes.

## Sync, and why it is encrypted

Sync copies the roster to a GitHub gist so a second device can pick it up. A
"secret" gist is **unlisted, not private**: anyone holding the URL can read it
without signing in. Photographs of children must not sit there in the clear, so
everything pushed is encrypted in the browser first — AES-GCM under a key derived
from a passphrase (PBKDF2-SHA256, 200k iterations) that never leaves the device.

Use the same passphrase on every device. There is no recovery: lose it and the
data cannot be read, by you or by anyone else.

The gist holds one encrypted file for the roster and one per person's photo, so a
push only carries what changed.

## Running it

```sh
npm install
npm run dev      # http://localhost:5173/classroom/
npm run build
npm test         # scheduling, group dealing, crypto round-trip, timer, dates
```

Deploys to GitHub Pages from `main` via `.github/workflows/deploy.yml`. Set the
repository's Pages source to "GitHub Actions" once, and the app lives at
`/classroom/`.

Open Setup → **Load an example class** to see the whole thing working: 22 students,
three grown-ups, six places, and a morning where two groups are with you while one
is at lunch, one is at music, and two children are pulled out for services.
