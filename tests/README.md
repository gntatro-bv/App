# Tests

Two kinds, and they are run differently.

**`npm test`** — the unit suites (`*.test.mjs`). They bundle the real
source with esbuild via `harness.mjs`, so they test the app's own code
rather than a copy, and they need nothing running.

**`npm run e2e`** — the browser suites (`*-e2e.mjs`), driven with
Playwright against `npm run preview`. Start the preview first:

    npm run build && npm run preview -- --port 4403 --strictPort &
    npm run e2e

Nothing in here contains a real child's name — the sweeps check against
the seeded pseudonyms, which is the same test on a teacher's laptop
where those slots hold real people. One suite (the schedule check
against a live export) is deliberately NOT in the repo, because its
fixture is a real classroom's data.

`fakesupa.mjs` is an in-memory stand-in for the Supabase project,
installed as a Playwright route. It answers only the five functions
`SETUP_SQL` creates — there is no table to browse, as on the real server
— and it stores what arrives, which is ciphertext. It intercepts at the
HTTP layer on purpose: a test that mocked the app's own sync functions
would prove nothing about whether anything actually goes up sealed.
Suites seed configs with `TEST_KEYS` so the fake can open rows for their
assertions; `raw` and `rawEntries` are what the server really holds.
`sealedSync.test.mjs` drives the same fake through `fetch`, without a
browser.
