import { describe, expect, it } from "vitest";
import { parseRoute } from "./routes";

const loc = (search: string, hash = "") => ({ search, hash });

describe("parseRoute", () => {
  it("routes a para query param to that para's schedule", () => {
    expect(parseRoute(loc("?para=par_1"))).toEqual({ name: "print-para", id: "par_1" });
  });

  it("routes a student query param to that student's schedule", () => {
    expect(parseRoute(loc("?student=stu_1"))).toEqual({ name: "print-student", id: "stu_1" });
  });

  it("keeps the para view when the fragment is dropped, as Android bookmarks do", () => {
    // The link goes out as `/?para=par_1`; a bookmark may hand back the same
    // URL with no fragment at all. It must not fall through to the teacher app.
    expect(parseRoute(loc("?para=par_1", ""))).toEqual({ name: "print-para", id: "par_1" });
  });

  it("prefers the query param over a stale fragment", () => {
    expect(parseRoute(loc("?para=par_1", "#/"))).toEqual({ name: "print-para", id: "par_1" });
  });

  it("still understands the old hash links", () => {
    expect(parseRoute(loc("", "#/print/para/par_1"))).toEqual({ name: "print-para", id: "par_1" });
    expect(parseRoute(loc("", "#/print/student/stu_1"))).toEqual({ name: "print-student", id: "stu_1" });
    expect(parseRoute(loc("", "#/roster"))).toEqual({ name: "roster" });
  });

  it("decodes ids that were percent-encoded in a hash link", () => {
    expect(parseRoute(loc("", "#/print/para/par%201"))).toEqual({ name: "print-para", id: "par 1" });
  });

  it("falls back to the schedule", () => {
    expect(parseRoute(loc("", ""))).toEqual({ name: "schedule" });
    expect(parseRoute(loc("?utm_source=email", "#/"))).toEqual({ name: "schedule" });
  });
});
