import { load, ok, section, done } from "./harness.mjs";

const {
  emptyRun, elapsed, switchTo, pctOnTask, fmtClock, remaining, asMinutes,
} = await load("src/lib/onTask.ts");

const T0 = 1_700_000_000_000;
const at = (s) => T0 + s * 1000;

section("Two clocks, and only one of them runs");
{
  let r = emptyRun();
  ok(elapsed(r, T0).on === 0 && elapsed(r, T0).off === 0, "nothing has run yet");
  r = switchTo(r, "on", T0);
  ok(elapsed(r, at(30)).on === 30, "the on clock counts once it is started");
  ok(elapsed(r, at(30)).off === 0, "and the other one does not");
  r = switchTo(r, "off", at(30));
  ok(elapsed(r, at(50)).on === 30, "handing over banks what the first one had");
  ok(elapsed(r, at(50)).off === 20, "and the second one takes it from there");
  r = switchTo(r, "on", at(50));
  ok(elapsed(r, at(60)).on === 40 && elapsed(r, at(60)).off === 20,
     "and back again, each picking up where it left off");
}

section("Tapping the side already running changes nothing");
{
  let r = switchTo(emptyRun(), "on", T0);
  const again = switchTo(r, "on", at(10));
  ok(again === r, "it is the same run object, so no time is banked or lost");
  ok(elapsed(again, at(30)).on === 30,
     "a double-tap must not stop an observation you are not looking at");
}

section("Paused time counts as neither");
{
  let r = switchTo(emptyRun(), "on", T0);
  r = switchTo(r, null, at(60));          // fire drill
  ok(elapsed(r, at(600)).on === 60, "the on clock stops where it was");
  ok(elapsed(r, at(600)).off === 0, "and nothing lands in off task either");
  r = switchTo(r, "on", at(600));
  ok(elapsed(r, at(630)).on === 90, "resuming carries on from the banked time");
  ok(pctOnTask(90, 0) === 100,
     "nine minutes away have not moved the number the tool exists to report");
}

section("Percent is of the watched time");
{
  ok(pctOnTask(60, 60) === 50, "half and half is 50%");
  ok(pctOnTask(90, 30) === 75, "three to one is 75%");
  ok(pctOnTask(0, 0) === null, "0 of 0 is not 0% — there is nothing to divide by");
  ok(pctOnTask(0, 40) === 0, "but no on-task time in forty seconds watched IS 0%");
  ok(pctOnTask(1, 2) === 33, "it rounds to a whole percent");
}

section("A set window counts the whole observation down");
{
  let r = switchTo(emptyRun(), "on", T0);
  ok(remaining(r, 600, at(60)) === 540, "a minute on task is a minute off the window");
  r = switchTo(r, "off", at(60));
  ok(remaining(r, 600, at(120)) === 480,
     "and so is a minute off task — the window is the observation, not the work");
  r = switchTo(r, null, at(120));
  ok(remaining(r, 600, at(900)) === 480,
     "pausing does not run it down, so stepping away does not eat the observation");
  ok(remaining(r, null, at(900)) === null, "an open-ended run has nothing to count down");
  r = switchTo(r, "on", at(900));
  ok(remaining(r, 600, at(1900)) === 0, "it stops at zero rather than going negative");
}

section("The clock reads the way a teacher says it");
{
  ok(fmtClock(0) === "0:00", "zero");
  ok(fmtClock(9) === "0:09", "seconds are padded");
  ok(fmtClock(75) === "1:15", "a minute and a quarter");
  ok(fmtClock(600) === "10:00", "ten minutes");
  ok(fmtClock(3661) === "1:01:01", "past the hour it grows an hour field");
  ok(fmtClock(-5) === "0:00", "and it never shows negative time");
}

section("Minutes for printing beside the percentage");
{
  ok(asMinutes(90) === "1.5", "a minute and a half");
  ok(asMinutes(0) === "0.0", "zero keeps its decimal, so a row of them lines up");
  ok(asMinutes(59) === "1.0", "it rounds rather than truncating");
}

done();
