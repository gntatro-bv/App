import { load, ok, section, done } from "./harness.mjs";

const { runChecks } = await load("src/lib/scheduleCheck.ts");

const DAYS = ["mon", "tue", "wed", "thu", "fri"];
const blank = () => Array(28).fill(null);
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };

/** A week where every day is the same, built from one day's rows. */
function week(rows) {
  const out = {};
  for (const d of DAYS) out[d] = JSON.parse(JSON.stringify(rows));
  return out;
}
function strip(rows) {
  const out = {};
  for (const d of DAYS) out[d] = JSON.parse(JSON.stringify(rows));
  return out;
}
const kid = (id, name, targets = {}) => ({
  id, name, fullName: name, targets: { ...T, ...targets }, goals: [], data: {},
});
const cell = (activity, service, staffId) => ({ activity, service, staffId });

const base = {
  students: [kid("a", "Ana"), kid("b", "Ben")],
  staff: [
    { id: "t", name: "Tatro", color: "#faca9c", isTeacher: true, active: true },
    { id: "p1", name: "Carol", color: "#bfdbfe", active: true },
  ],
};
/** Teacher with a full, genuinely free lunch and plan — so the break
 *  checks stay quiet unless a test is deliberately breaking them. */
const cleanStrip = () => {
  const r = blank();
  r[13] = "lunch"; r[14] = "lunch";            // 12:00-12:30
  r[21] = "plan"; r[22] = "plan"; r[23] = "plan"; r[24] = "plan"; // 2:00-3:00
  return r;
};
const paraStrip = () => { const r = blank(); r[13] = "lunch"; r[14] = "lunch"; return r; };
const goodTime = () => strip({ t: cleanStrip(), p1: paraStrip() });

const find = (fs, kind) => fs.filter((f) => f.kind === kind);
const one = (fs, kind) => find(fs, kind)[0];

section("A clean week reports nothing");
{
  const rows = {};
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  ok(f.length === 0, `no findings on an empty but well-formed week (${f.length})`);
}

section("An adult marked on a break while holding a child");
{
  const rows = { a: blank() };
  rows.a[13] = cell("Reading", "sped", "p1"); // Carol's lunch slot
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  const w = one(f, "Breaks");
  ok(!!w, "it is flagged");
  ok(/Carol is working through a break/.test(w.title), w.title);
  ok(/Ana/.test(w.detail), "and names the child being held");
  ok(w.severity === "problem", "as a problem");
}

section("Short of the contractual lunch and plan");
{
  const st = strip({ t: blank(), p1: paraStrip() });
  const f = runChecks({ ...base, schedule: week({}), staffTime: st });
  const titles = find(f, "Breaks").map((x) => x.title);
  ok(titles.some((t) => /Tatro is short of lunch/.test(t)), "teacher's missing lunch is flagged");
  ok(titles.some((t) => /Tatro is short of plan/.test(t)), "and the missing plan");
  ok(!titles.some((t) => /Carol/.test(t)), "the para with a full lunch is not");
}
{
  // A para flagged noLunch is exempt by contract.
  const staff = [base.staff[0], { ...base.staff[1], noLunch: true }];
  const st = strip({ t: cleanStrip(), p1: blank() });
  const f = runChecks({ ...base, staff, schedule: week({}), staffTime: st });
  ok(!find(f, "Breaks").some((x) => /Carol/.test(x.title)),
     "a noLunch para is not asked for one");
}

section("One adult in two places at once");
// A "place" is the service tag: INT-R is this classroom, Gen Ed is
// somebody else's, Extracurricular is elsewhere again. Two children
// under the SAME tag are a group, whatever their blocks are called.
{
  const rows = { a: blank(), b: blank() };
  rows.a[5] = cell("Reading", "sped", "p1");
  rows.b[5] = cell("Inclusion — math", "genEd", "p1");
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  const c = one(f, "Two places at once");
  ok(!!c, "INT-R and Gen Ed at the same moment is a clash");
  ok(/INT-R/.test(c.detail) && /Gen Ed/.test(c.detail),
     `both places are named (${c.detail})`);
  ok(/Reading \[Ana\]/.test(c.detail) && /Ben/.test(c.detail),
     `along with what each child was doing (${c.detail})`);
  ok(c.where === "every day", `and it says how often (${c.where})`);
}
{
  const rows = { a: blank(), b: blank() };
  rows.a[5] = cell("Specials", "genEd", "p1");
  rows.b[5] = cell("Chess club", "extra", "p1");
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  ok(!!one(f, "Two places at once"), "so is Gen Ed and Extracurricular");
}
{
  const rows = { a: blank(), b: blank() };
  rows.a[5] = cell("Reading", "sped", "p1");
  rows.b[5] = cell("Math", "sped", "p1");
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  ok(find(f, "Two places at once").length === 0,
     "but two children on INT-R is one table, not a clash — however the two blocks are named");
}
{
  const rows = { a: blank(), b: blank() };
  rows.a[5] = cell("Reading", "sped", "p1");
  rows.b[5] = cell("Reading", "sped", "p1");
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  ok(find(f, "Two places at once").length === 0,
     "two children in ONE activity is a group, as before");
}
{
  const rows = { a: blank(), b: blank(), c: blank() };
  rows.a[5] = cell("Math", "sped", "p1");
  rows.b[5] = cell("Reading", "sped", "p1");
  rows.c[5] = cell("Writing", "sped", "p1");
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  ok(find(f, "Two places at once").length === 0,
     "nor are three of them");
}
{
  // Nothing on an untagged block says where it is, so it is not evidence
  // of being anywhere — "Counts toward nothing" already names it.
  const rows = { a: blank(), b: blank() };
  rows.a[5] = cell("Reading", "sped", "p1");
  rows.b[5] = cell("Something", "", "p1");
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  ok(find(f, "Two places at once").length === 0,
     "an untagged block is not treated as a second place");
  ok(find(f, "Counts toward nothing").length > 0,
     "but it is still flagged for having no service on it");
}
{
  const rows = { a: blank(), b: blank() };
  rows.a[5] = cell("Speech", "speech", "p1");
  rows.b[5] = cell("Math", "sped", "p1");
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  ok(!!one(f, "Two places at once"),
     "a related-service pull-out is somewhere else, so that still clashes");
}

section("Blocks with nobody on them");
{
  const rows = { a: blank() };
  rows.a[3] = cell("Science", "genEd", undefined);
  rows.a[4] = cell("Science", "genEd", undefined);
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  const h = find(f, "Nobody assigned");
  ok(h.length === 1, `consecutive slots are one hole, not two (${h.length})`);
  ok(/30 min a day/.test(h[0].detail), `with the length added up (${h[0].detail})`);
}
{
  const rows = { a: blank() };
  rows.a[3] = cell("Speech", "speech", undefined);
  rows.a[4] = cell("OT", "ot", undefined);
  rows.a[5] = cell("Reading", "genEdNS", undefined);
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  ok(find(f, "Nobody assigned").length === 0,
     "speech, OT and no-support blocks are expected to have no staff box");
}

section("An adult booked past the week");
{
  const rows = { a: blank() };
  for (let i = 0; i < 28; i++) rows.a[i] = cell("On", "sped", "p1");
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  const o = one(f, "Over-committed");
  ok(!!o && /Carol is booked past the week/.test(o.title), "a full week plus a break overflows");
  ok(/150 more/.test(o.detail), `and says by how much (${o.detail})`);
}
{
  const staff = [base.staff[0], { ...base.staff[1], active: false }];
  const rows = { a: blank() };
  rows.a[5] = cell("Reading", "sped", "p1");
  const f = runChecks({ ...base, staff, schedule: week(rows), staffTime: goodTime() });
  ok(find(f, "Over-committed").some((x) => /switched off but still scheduled/.test(x.title)),
     "work left on a switched-off para is flagged");
}

section("Time that counts toward nothing");
{
  const rows = { a: blank() };
  rows.a[0] = cell("Morning Meeting", "", undefined);
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  const u = one(f, "Counts toward nothing");
  ok(!!u, "an untagged block is flagged");
  ok(/100 min a week/.test(u.title), `20 min x 5 days (${u.title})`);
  ok(/Morning Meeting/.test(u.detail), "and names the block");
}

section("The same block tagged two ways");
{
  const rows = {};
  const per = {};
  for (const d of DAYS) {
    const r = blank();
    r[10] = cell("ELA", d === "tue" ? "sped" : "genEd", "p1");
    per[d] = { a: r };
  }
  const f = runChecks({ ...base, schedule: per, staffTime: goodTime() });
  const m = one(f, "Tagged inconsistently");
  ok(!!m, "one day tagged differently is flagged");
  ok(/on Tue/.test(m.detail), `naming the odd day (${m.detail})`);
  ok(/"ELA"/.test(m.title), `with the label as written (${m.title})`);
}
{
  // Two different Math blocks, deliberately tagged differently: not a fault.
  const rows = { a: blank() };
  rows.a[5] = cell("Math", "sped", "p1");
  rows.a[20] = cell("Math", "genEd", "p1");
  const f = runChecks({ ...base, schedule: week(rows), staffTime: goodTime() });
  ok(find(f, "Tagged inconsistently").length === 0,
     "the same name at two different times may legitimately differ");
}

section("Minutes against target");
{
  const students = [kid("a", "Ana", { sped: 300 })];
  const rows = { a: blank() };
  rows.a[5] = cell("Reading", "sped", "p1"); // 15 x 5 = 75 of 300
  const f = runChecks({ ...base, students, schedule: week(rows), staffTime: goodTime() });
  const m = one(f, "Minutes under target");
  ok(!!m && /Ana is short/.test(m.title), "a shortfall is reported");
  ok(/-225 min/.test(m.detail), `by the right amount (${m.detail})`);
}
{
  const students = [kid("a", "Ana", { sped: 75 })];
  const rows = { a: blank() };
  rows.a[5] = cell("Reading", "sped", "p1");
  const f = runChecks({ ...base, students, schedule: week(rows), staffTime: goodTime() });
  ok(find(f, "Minutes under target").length === 0, "a met target is silent");
}

section("Archived children are left out");
{
  const students = [{ ...kid("a", "Ana"), archived: true }];
  const rows = { a: blank() };
  rows.a[0] = cell("Morning Meeting", "", undefined);
  const f = runChecks({ ...base, students, schedule: week(rows), staffTime: goodTime() });
  ok(f.length === 0, `nothing is reported for an archived child (${f.length})`);
}

done();
