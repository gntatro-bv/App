import { useEffect, useMemo, useRef, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { usePushRoom } from "../state/usePushRoom";
import { uid } from "../lib/defaults";
import { fmtTime } from "../lib/board";
import { slotRange } from "../lib/slots";
import { ScheduleTestBar } from "./ScheduleTestBar";
import { runChecks } from "../lib/scheduleCheck";
import type {
  DayKey,
  LockSkip,
  ScheduleNote,
  Service,
  StaffMember,
} from "../types";
import { DAYS, MAX_PARAS, SERVICES } from "../types";
import {
  ABSENT_COLOR,
  RELATED_SERVICE_COLOR,
  scheduleCellColor,
  serviceLabel,
} from "../lib/colors";
import { dayLabel, todayDayKey, todayISO } from "../lib/days";
import {
  CLOSE_TOLERANCE,
  OK_TOLERANCE,
  minutesDashboard,
} from "../lib/minutes";
import type { MinutesStanding } from "../lib/minutes";
import { MORSE_SEED } from "../lib/morseSeed";
import {
  dayKeyOf,
  effectiveDaySchedule,
  formatDate,
} from "../lib/scheduling";
import { DayTabs } from "./DailyView";
import { RelatedServicesPanel } from "./RelatedServices";
import { RoomInfoPanel } from "./RoomInfoPanel";
import { StaffTimeStrip } from "./StaffTimeStrip";
import { entriesFor, specialsLabels } from "../lib/specials";

type Tool = "select" | "paint" | "absent" | "erase";

interface Editing {
  studentId: string;
  slot: number;
}

/** A rectangle dragged out with the Select tool. Columns are positions
 * in the visible student list, rows are slot indexes. */
interface Selection {
  anchorCol: number;
  anchorSlot: number;
  focusCol: number;
  focusSlot: number;
}

/**
 * Program schedule editor. Students as columns, 15-minute slots as rows.
 * Cell colors follow the PERSON covering the block (teacher/paras);
 * SLP, OT, and PT blocks are always orange. Service tags still drive
 * the minutes dashboard.
 *
 * Two modes: "Default week" edits the recurring Mon–Fri schedule;
 * "Specific date" paints changes for one date only (sick para, assembly)
 * as an override that can be reset back to the default.
 */
export function ScheduleView() {
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const schedule = usePlanStore((s) => s.masterSchedule);
  const overrides = usePlanStore((s) => s.scheduleOverrides);
  const staff = usePlanStore((s) => s.staff);
  const updateScheduleCell = usePlanStore((s) => s.updateScheduleCell);
  const updateScheduleCellForDate = usePlanStore((s) => s.updateScheduleCellForDate);
  const clearScheduleOverride = usePlanStore((s) => s.clearScheduleOverride);
  const copyScheduleDay = usePlanStore((s) => s.copyScheduleDay);
  const setScheduleLock = usePlanStore((s) => s.setScheduleLock);
  const scheduleNotes = usePlanStore((s) => s.scheduleNotes);
  const saveScheduleNote = usePlanStore((s) => s.saveScheduleNote);
  const removeScheduleNote = usePlanStore((s) => s.removeScheduleNote);
  const weekNotes = usePlanStore((s) => s.weekNotes);
  const saveWeekNote = usePlanStore((s) => s.saveWeekNote);
  const removeWeekNote = usePlanStore((s) => s.removeWeekNote);
  const copyScheduleSlot = usePlanStore((s) => s.copyScheduleSlot);
  const moveStudent = usePlanStore((s) => s.moveStudent);
  const copyStudentSchedule = usePlanStore((s) => s.copyStudentSchedule);
  const beginScheduleStroke = usePlanStore((s) => s.beginScheduleStroke);
  const undoSchedule = usePlanStore((s) => s.undoSchedule);
  const canUndo = usePlanStore((s) => s.scheduleHistory.length > 0);

  const activeStaff = staff.filter((s) => s.active);

  const [day, setDay] = useState<DayKey>(todayDayKey());
  /** null = editing the default week; a date = editing that date only. */
  const [editDate, setEditDate] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [activity, setActivity] = useState("IEP Work");
  const [service, setService] = useState<Service | "">("sped");
  const [staffId, setStaffId] = useState<string>("teacher");
  const [painting, setPainting] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [editActivity, setEditActivity] = useState("");
  const [editService, setEditService] = useState<Service | "">("");
  const [editStaffId, setEditStaffId] = useState<string>("");
  const [editAbsent, setEditAbsent] = useState(false);
  const [editNeedsPlan, setEditNeedsPlan] = useState(false);
  /** Days the edited block is stamped onto besides the current one. */
  const [editAlsoDays, setEditAlsoDays] = useState<DayKey[]>([]);
  /** Drag-out rectangle (Select tool) + the bulk editor it opens. */
  const [sel, setSel] = useState<Selection | null>(null);
  const [selDragging, setSelDragging] = useState(false);
  /** Was the bulk bar open when the current press started? */
  const [barHeld, setBarHeld] = useState(false);
  /** 🔒 on the cell editor — the block is settled and nothing may
   * overwrite it. Loaded from the cell when the editor opens. */
  const [editLocked, setEditLocked] = useState(false);
  /** What the last bulk apply refused to touch, in words. */
  const [skipNote, setSkipNote] = useState("");
  /** The note being written, if any. A new one has an id of its own
   * already, so saving and re-saving it edits rather than piles up. */
  const [noteDraft, setNoteDraft] = useState<ScheduleNote | null>(null);
  /** Is the note being written a standing one (every week) or this
   * date's own? On the default week there is only one answer. */
  const [noteEvery, setNoteEvery] = useState(false);
  const [rangeActivity, setRangeActivity] = useState("");
  const [rangeService, setRangeService] = useState<Service | "">("");
  const [rangeStaffId, setRangeStaffId] = useState("");
  const [rangeAlsoDays, setRangeAlsoDays] = useState<DayKey[]>([]);
  /** 🔒 on the bulk bar: "" leaves each block's lock as it is. */
  const [rangeLock, setRangeLock] = useState<"" | "on" | "off">("");
  /** Only fields the teacher actually set get written — the rest leave
   * each selected block's own value alone. */
  const [rangeTouched, setRangeTouched] = useState({
    activity: false,
    service: false,
    staff: false,
  });
  /** Target days for the whole-day copy panel ("Copy day to…"). */
  const [copyDays, setCopyDays] = useState<DayKey[] | null>(null);
  /** "Copy a student…" panel: who to copy from, onto whom, how much. */
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const [copyTo, setCopyTo] = useState<string[]>([]);
  const [copyScope, setCopyScope] = useState<"day" | "week">("week");
  const [showStaff, setShowStaff] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  /** Where the pointer physically was on the last event we acted on.
   * Cells sliding under a still cursor (the bar opening/closing changes
   * the layout) also fire mouseenter — those must not extend a drag. */
  const pointerRef = useRef({ x: 0, y: 0 });
  /** Locked cells the current paint stroke declined to write. */
  const strokeSkips = useRef<LockSkip[]>([]);
  /** How far down the student-name row must sit so the sticky editor bar
   * never covers it. */
  const [barH, setBarH] = useState(0);
  /** How tall the pinned day row is, so the grid's own header sits below
   * it rather than under it. */
  const [tabsH, setTabsH] = useState(0);
  const tabsRef = useRef<HTMLDivElement | null>(null);
  const [showRoomInfo, setShowRoomInfo] = useState(false);
  // Open on its own whenever a test is live, so the way back is never
  // hidden behind a toggle.
  const [showTests, setShowTests] = useState(false);

  const specialsGrid = usePlanStore((st) => st.specialsGrid);
  const specialsDayByDate = usePlanStore((st) => st.specialsDayByDate);
  const setSpecialsDayForDate = usePlanStore((st) => st.setSpecialsDayForDate);

  // Pushing from here, so a schedule change reaches the paras without a
  // detour through Settings.
  const { ready: pushReady, blocked: pushBlocked, push } = usePushRoom();
  const testing = !!usePlanStore((s) => s.activeScenarioId);
  // Count only, so the toolbar says whether the week is clean without
  // making anyone open the page to find out.
  const allStudents = usePlanStore((s) => s.students);
  const allStaff = usePlanStore((s) => s.staff);
  const staffTimeAll = usePlanStore((s) => s.staffTime);
  const checkDismissals = usePlanStore((s) => s.checkDismissals);
  const checkCount = useMemo(
    () => {
      const today = todayISO();
      return runChecks({
        students: allStudents,
        staff: allStaff,
        schedule,
        staffTime: staffTimeAll,
      }).filter(
        (f) =>
          f.severity === "problem" &&
          // Something marked off on the check page stops nagging here
          // too, or the badge would go on counting what the teacher has
          // already looked at and decided about.
          checkDismissals[f.id] !== today,
      ).length;
    },
    [allStudents, allStaff, schedule, staffTimeAll, checkDismissals],
  );
  const [pushState, setPushState] = useState<
    "idle" | "pushing" | "done" | "error"
  >("idle");
  const [pushMsg, setPushMsg] = useState("");

  const pushSchedule = async () => {
    if (!pushReady) {
      setPushState("error");
      setPushMsg(
        pushBlocked === "test-schedule"
          ? "This is a test schedule — paras would get a day that isn't happening. Switch back to the real schedule to push."
          : pushBlocked === "paused"
            ? "Cloud sync is turned off — turn it back on in the Data Tracker → 🔗 Para sync to send anything."
            : pushBlocked === "needs-upgrade"
            ? "Para sync needs its security update before anything is sent — open the Data Tracker → 🔗 Para sync."
            : "No room is set up yet — open the Data Tracker → 🔗 Para sync and save one first.",
      );
      return;
    }
    setPushState("pushing");
    setPushMsg("");
    try {
      await push();
      setPushState("done");
      setPushMsg(
        `Pushed at ${new Date().toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        })} — paras and the board now show today's schedule.`,
      );
    } catch (err) {
      setPushState("error");
      setPushMsg(
        `Push failed: ${err instanceof Error ? err.message : "error"}. Try again, or check 🔗 Para sync on the Data Tracker.`,
      );
    }
  };
  const [showServices, setShowServices] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undoSchedule();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undoSchedule]);

  // No dep list on purpose: the bar appears, disappears, and changes
  // height as the selection changes.
  useEffect(() => {
    const measure = () =>
      setBarH(barRef.current ? barRef.current.offsetHeight : 0);
      setTabsH(tabsRef.current ? tabsRef.current.offsetHeight : 0);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  });

  const editWeekday = editDate ? dayKeyOf(editDate) : null;
  const grid = editDate
    ? effectiveDaySchedule(schedule, overrides, editDate)
    : schedule[day];
  const hasOverride = editDate ? !!overrides[editDate] : false;
  const overrideDates = Object.keys(overrides).sort();

  /**
   * The rotation day belongs to a DATE, not to a weekday: the default
   * week is a template, so substituting today's specials into Thursday's
   * tab would be a lie. Only a real date gets the swap — the date being
   * edited, or today when today's tab is showing.
   */
  const specialsDate =
    editDate ?? (day === todayDayKey() ? todayISO() : null);
  const rotationDay =
    specialsDate === null ? undefined : specialsDayByDate[specialsDate];
  /** studentId → slot → what that Specials block reads today. */
  const specialLabels: Record<string, Record<number, string>> = {};
  if (specialsDate !== null && rotationDay !== undefined) {
    for (const st of students) {
      specialLabels[st.id] = specialsLabels(
        grid?.[st.id] ?? [],
        entriesFor(specialsGrid, rotationDay, st.id),
        rotationDay === "",
      );
    }
  }

  const writeCell = (
    sid: string,
    slot: number,
    cell: Parameters<typeof updateScheduleCell>[3],
  ) => {
    if (editDate && editWeekday) {
      updateScheduleCellForDate(editDate, editWeekday, sid, slot, cell);
    } else {
      updateScheduleCell(day, sid, slot, cell);
    }
  };

  /**
   * Is this cell settled? Only on the DEFAULT week — a lock does not
   * follow the schedule onto a specific date. That date records a day
   * that actually happened, and the reason to record one is that it
   * did not go the way the settled week says.
   */
  const lockedAt = (sid: string, slot: number) =>
    !editDate && !!grid?.[sid]?.[slot]?.locked;

  /** "10:00–11:00" across a run of slots, for a note. */
  const slotRangeLabel = (from: number, to: number) =>
    `${fmtTime(slotRange(from)[0])}–${fmtTime(slotRange(to)[1])}`;

  // Two kinds, and the column shows both.
  //
  // A note on the DEFAULT WEEK happens every week on that weekday —
  // the Wednesday staff meeting, the Friday assembly. A note on a DATE
  // is the exception: this Thursday, not every Thursday.
  //
  // The weekday a date falls on is what joins them, so a real Wednesday
  // shows the standing Wednesday note AND whatever was written on that
  // date alone.
  const noteDay: DayKey | null = editDate ? editWeekday : day;
  const standing = noteDay ? (weekNotes[noteDay] ?? []) : [];
  const dated = editDate ? (scheduleNotes[editDate] ?? []) : [];

  /**
   * Slot → the note covering it, whether this is its first slot, and
   * whether it is the standing one.
   *
   * The date's own notes are laid down LAST, so where the two overlap
   * the date wins. That is the right way round: a note written on one
   * Wednesday is the teacher saying what happens instead this week,
   * and a standing note drawn over the top of it would hide the very
   * thing that was worth writing down.
   */
  const noteAt = new Map<
    number,
    { note: ScheduleNote; start: boolean; every: boolean }
  >();
  const lay = (list: ScheduleNote[], every: boolean) => {
    for (const n of list)
      for (let i = n.from; i <= n.to; i++)
        noteAt.set(i, { note: n, start: i === n.from, every });
  };
  lay(standing, true);
  lay(dated, false);
  // A standing note the date partly covers must not still claim to
  // start where it did, or it would draw a merged cell over the top of
  // the exception. Re-mark the first slot each note still owns.
  const seen = new Set<string>();
  for (let i = 0; i < MORSE_SEED.slotTimes.length; i++) {
    const here = noteAt.get(i);
    if (!here) continue;
    noteAt.set(i, { ...here, start: !seen.has(here.note.id) });
    seen.add(here.note.id);
  }
  /** How many slots from `slot` this note still owns, for the rowspan. */
  const noteSpan = (slot: number, id: string) => {
    let n = 0;
    while (noteAt.get(slot + n)?.note.id === id) n++;
    return Math.max(1, n);
  };

  /**
   * Write the note where the "When" buttons say it belongs.
   *
   * Switching a note from "this date only" to "every Wednesday" has to
   * take it OUT of the other list, or the teacher would see it twice
   * on the date they changed it — once standing, once dated — and
   * removing one would leave the other behind.
   */
  const saveNote = () => {
    if (!noteDraft || !noteDay) return;
    const was = noteAt.get(noteDraft.from);
    const moved = was?.note.id === noteDraft.id && was.every !== noteEvery;
    if (moved) {
      if (was.every) removeWeekNote(noteDay, noteDraft.id);
      else if (editDate) removeScheduleNote(editDate, noteDraft.id);
    }
    if (noteEvery) saveWeekNote(noteDay, noteDraft);
    else if (editDate) saveScheduleNote(editDate, noteDraft);
    setNoteDraft(null);
  };

  const openNote = (slot: number) => {
    const here = noteAt.get(slot);
    setNoteDraft(
      here?.note ?? { id: uid(), from: slot, to: slot, text: "", staffIds: [] },
    );
    setNoteEvery(here ? here.every : !editDate);
  };

  /** Name a skipped cell the way the teacher would say it. */
  const skipLabel = (k: { day: DayKey; studentId: string; slot: number }) => {
    const who = students.find((st) => st.id === k.studentId)?.name ?? "";
    const when = (MORSE_SEED.slotTimes[k.slot] ?? "").split("-")[0];
    return `${dayLabel(k.day)} ${when}${who ? ` (${who})` : ""}`;
  };

  /** Say what a stamp refused to do, rather than quietly doing less. */
  const reportSkips = (skipped: LockSkip[], didWhat: string) => {
    // A drag can cross the same cell twice; the count has to be of
    // cells, not of refusals, or the sentence overstates itself.
    const seen = new Set<string>();
    const cells = skipped.filter((k) => {
      const key = `${k.day}:${k.studentId}:${k.slot}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!cells.length) return setSkipNote("");
    const names = cells.slice(0, 3).map(skipLabel).join(", ");
    const more = cells.length > 3 ? ` and ${cells.length - 3} more` : "";
    setSkipNote(
      `${didWhat} — ${cells.length} locked ${
        cells.length === 1 ? "cell was" : "cells were"
      } left alone: ${names}${more}.`,
    );
  };

  const openEditor = (sid: string, slot: number) => {
    const cell = grid?.[sid]?.[slot];
    setEditing({ studentId: sid, slot });
    setEditActivity(cell?.activity ?? "");
    setEditService(cell?.service ?? "");
    setEditStaffId(cell?.staffId ?? "");
    setEditAbsent(!!cell?.absent);
    setEditNeedsPlan(!!cell?.needsPlan);
    setEditLocked(!editDate && !!cell?.locked);
    setEditAlsoDays([]);
  };

  const applyEditor = () => {
    if (!editing) return;
    const wasLocked = lockedAt(editing.studentId, editing.slot);
    // Still ticked means still settled, and Apply is refused — the way
    // to edit a locked block is to clear the 🔒 in the same press.
    // Refused here and not only in the store, because the also-days
    // copy reads the source cell: letting it run would stamp the OLD
    // content across the week and look like it had worked.
    if (wasLocked && editLocked) {
      reportSkips(
        [{ day, studentId: editing.studentId, slot: editing.slot }],
        "Nothing changed",
      );
      return;
    }
    beginScheduleStroke();
    if (wasLocked)
      setScheduleLock(day, editing.studentId, editing.slot, false);
    writeCell(
      editing.studentId,
      editing.slot,
      editAbsent
        ? { activity: editActivity.trim() || "Absent", service: "", absent: true }
        : editActivity.trim() || editService || editStaffId
          ? {
              activity: editActivity.trim(),
              service: editService,
              staffId: editStaffId || undefined,
              needsPlan: editNeedsPlan || undefined,
            }
          : null,
    );
    if (!editDate && editAlsoDays.length)
      reportSkips(
        copyScheduleSlot(day, editing.studentId, editing.slot, editAlsoDays),
        `Applied to ${editAlsoDays.length} other ${
          editAlsoDays.length === 1 ? "day" : "days"
        }`,
      );
    // Last, so the run it locks is the block as the Apply just left it.
    // The also-days copies are deliberately NOT locked: a lock is
    // placed on a block, not inherited by four copies of it.
    if (editLocked)
      setScheduleLock(day, editing.studentId, editing.slot, true);
    setEditing(null);
  };

  const clearEditor = () => {
    if (!editing) return;
    if (lockedAt(editing.studentId, editing.slot) && editLocked) {
      reportSkips(
        [{ day, studentId: editing.studentId, slot: editing.slot }],
        "Nothing cleared",
      );
      return;
    }
    setScheduleLock(day, editing.studentId, editing.slot, false);
    beginScheduleStroke();
    writeCell(editing.studentId, editing.slot, null);
    if (!editDate && editAlsoDays.length)
      reportSkips(
        copyScheduleSlot(day, editing.studentId, editing.slot, editAlsoDays),
        `Applied to ${editAlsoDays.length} other ${
          editAlsoDays.length === 1 ? "day" : "days"
        }`,
      );
    setEditing(null);
  };

  /** Cells inside the drag rectangle, as {studentId, slot}. */
  const selCells: { sid: string; slot: number }[] = [];
  if (sel) {
    const c0 = Math.min(sel.anchorCol, sel.focusCol);
    const c1 = Math.max(sel.anchorCol, sel.focusCol);
    const s0 = Math.min(sel.anchorSlot, sel.focusSlot);
    const s1 = Math.max(sel.anchorSlot, sel.focusSlot);
    for (let c = c0; c <= c1; c++) {
      const st = students[c];
      if (!st) continue;
      for (let sl = s0; sl <= s1; sl++) selCells.push({ sid: st.id, slot: sl });
    }
  }
  // The bar must never appear OR disappear while the mouse is down: any
  // change in its height moves the grid under the cursor mid-gesture. So
  // it opens only once a drag has ended, and a bar that was already open
  // stays put (held) until the button is released.
  const rangeOpen = selDragging ? barHeld : selCells.length > 1;
  const inSelection = (col: number, slot: number) => {
    if (!sel) return false;
    const c0 = Math.min(sel.anchorCol, sel.focusCol);
    const c1 = Math.max(sel.anchorCol, sel.focusCol);
    const s0 = Math.min(sel.anchorSlot, sel.focusSlot);
    const s1 = Math.max(sel.anchorSlot, sel.focusSlot);
    return col >= c0 && col <= c1 && slot >= s0 && slot <= s1;
  };

  const clearSelection = () => {
    setSel(null);
    setSelDragging(false);
    setRangeActivity("");
    setRangeService("");
    setRangeStaffId("");
    setRangeAlsoDays([]);
    setRangeLock("");
    setRangeTouched({ activity: false, service: false, staff: false });
  };

  /** Write the fields that were set onto every selected block. */
  const applyRange = () => {
    if (!selCells.length) return;
    beginScheduleStroke();
    const skips: LockSkip[] = [];
    for (const { sid, slot } of selCells) {
      const cur = grid?.[sid]?.[slot] ?? null;
      // 🔓 Unlock is the one thing a locked block accepts — it is the
      // teacher saying this is no longer settled. Everything else the
      // bar can do is refused and reported.
      if (lockedAt(sid, slot) && rangeLock !== "off") {
        skips.push({ day, studentId: sid, slot });
        continue;
      }
      if (lockedAt(sid, slot))
        setScheduleLock(day, sid, slot, false, { block: false });
      const activity = rangeTouched.activity ? rangeActivity : (cur?.activity ?? "");
      const service = rangeTouched.service ? rangeService : (cur?.service ?? "");
      const staffId = rangeTouched.staff ? rangeStaffId : (cur?.staffId ?? "");
      writeCell(
        sid,
        slot,
        activity.trim() || service || staffId
          ? {
              activity: activity.trim(),
              service,
              staffId: staffId || undefined,
              needsPlan: cur?.needsPlan,
            }
          : null,
      );
      if (!editDate && rangeAlsoDays.length)
        skips.push(...copyScheduleSlot(day, sid, slot, rangeAlsoDays));
      // Exactly the cells in the rectangle: the teacher drew it, so it
      // is the intent — no walking out to the ends of a block.
      if (rangeLock === "on")
        setScheduleLock(day, sid, slot, true, { block: false });
    }
    reportSkips(skips, `Applied to ${selCells.length} blocks`);
    setRangeTouched({ activity: false, service: false, staff: false });
  };

  const clearRange = () => {
    if (!selCells.length) return;
    if (!confirm(`Clear all ${selCells.length} selected blocks?`)) return;
    beginScheduleStroke();
    const skips: LockSkip[] = [];
    for (const { sid, slot } of selCells) {
      if (lockedAt(sid, slot) && rangeLock !== "off") {
        skips.push({ day, studentId: sid, slot });
        continue;
      }
      if (lockedAt(sid, slot))
        setScheduleLock(day, sid, slot, false, { block: false });
      writeCell(sid, slot, null);
      if (!editDate && rangeAlsoDays.length)
        skips.push(...copyScheduleSlot(day, sid, slot, rangeAlsoDays));
    }
    reportSkips(skips, `Cleared ${selCells.length - skips.length} blocks`);
    clearSelection();
  };

  const paintCell = (sid: string, slot: number) => {
    // One note for the whole stroke, on release. A drag across a row
    // crosses a locked block once but fires on every slot of it, and a
    // message per slot would be the same sentence four times.
    if (lockedAt(sid, slot)) {
      strokeSkips.current.push({ day, studentId: sid, slot });
      return;
    }
    writeCell(
      sid,
      slot,
      tool === "erase"
        ? null
        : tool === "absent"
          ? { activity: "Absent", service: "", absent: true }
          : {
              activity: activity.trim(),
              service,
              staffId: staffId || undefined,
            },
    );
  };

  const onCellDown = (
    e: React.MouseEvent,
    sid: string,
    slot: number,
    col: number,
  ) => {
    // Only the left button draws. A right-click that also started a
    // selection opened the cell editor on release, and the editor is
    // sticky — it pushed the grid DOWN before the context menu fired,
    // so the menu asked about whichever cell had slid under the cursor.
    if (e.button !== 0) return;
    pointerRef.current = { x: e.clientX, y: e.clientY };
    if (tool === "select") {
      // The editor opens on release, not here: showing it now would push
      // the grid down mid-drag and shift the cells out from under you.
      setBarHeld(rangeOpen);
      setEditing(null);
      setSel({
        anchorCol: col,
        anchorSlot: slot,
        focusCol: col,
        focusSlot: slot,
      });
      setSelDragging(true);
      return;
    }
    clearSelection();
    setPainting(true);
    strokeSkips.current = [];
    beginScheduleStroke();
    paintCell(sid, slot);
  };

  const onCellEnter = (
    e: React.MouseEvent,
    sid: string,
    slot: number,
    col: number,
  ) => {
    if (!selDragging && !painting) return;
    // A real drag moves the mouse; a reflow does not.
    const moved =
      Math.abs(e.clientX - pointerRef.current.x) > 1 ||
      Math.abs(e.clientY - pointerRef.current.y) > 1;
    if (!moved) return;
    pointerRef.current = { x: e.clientX, y: e.clientY };
    if (selDragging) {
      setSel((prev) =>
        prev ? { ...prev, focusCol: col, focusSlot: slot } : prev,
      );
      return;
    }
    if (painting && tool !== "select") paintCell(sid, slot);
  };

  const endDrag = () => {
    if (painting && strokeSkips.current.length) {
      reportSkips(strokeSkips.current, "Nothing changed there");
      strokeSkips.current = [];
    }
    setPainting(false);
    if (!selDragging) return;
    setSelDragging(false);
    setBarHeld(false);
    // A click (one cell) edits that block; a drag opens the bulk editor.
    if (selCells.length === 1)
      openEditor(selCells[0].sid, selCells[0].slot);
  };

  const editingStudent = editing
    ? students.find((s) => s.id === editing.studentId)
    : null;

  return (
    <div
      // The whole page goes amber while a test is open, not just a
      // banner: a glance at this screen has to say which week it is.
      className={`mx-auto max-w-[1500px] p-4 ${
        testing ? "bg-amber-50 ring-4 ring-inset ring-amber-300" : ""
      }`}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
    >
      {pushMsg && (
        <p
          data-push-status
          className={`mb-2 rounded px-3 py-1.5 text-sm no-print ${
            pushState === "error"
              ? "bg-rose-50 text-rose-800"
              : "bg-emerald-50 text-emerald-800"
          }`}
        >
          {pushMsg}
        </p>
      )}
      {skipNote && (
        <p
          data-skip-note
          className="mb-2 flex items-start gap-2 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-900 no-print"
        >
          <span className="flex-1">🔒 {skipNote}</span>
          <button
            onClick={() => setSkipNote("")}
            className="rounded px-1 font-bold hover:bg-amber-200"
            title="Dismiss"
          >
            ✕
          </button>
        </p>
      )}
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <a
            href="#/"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            ← Home
          </a>
          <h1 className="text-xl font-bold">Program Schedule</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={undoSchedule}
            disabled={!canUndo}
            title="Undo last schedule change (Ctrl+Z)"
            className={`rounded border px-3 py-1.5 text-sm font-medium ${
              canUndo
                ? "border-slate-300 hover:bg-slate-100"
                : "cursor-not-allowed border-slate-200 text-slate-300"
            }`}
          >
            ↩ Undo
          </button>
          <button
            onClick={() => setShowStaff(!showStaff)}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
          >
            👥 Staff, colors & pictures
          </button>
          <button
            onClick={() => setShowServices(!showServices)}
            title="Speech, OT and PT for the whole week — who comes when and which kid they pull"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
          >
            🩺 Related services
          </button>
          <button
            onClick={() => setShowRoomInfo(!showRoomInfo)}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
          >
            🚌 Buses & specials
          </button>
          <a
            href="#/schedule/check"
            data-check-link
            title="Worked lunches, adults in two places, blocks with nobody on them, minutes under target"
            className={`rounded border px-3 py-1.5 text-sm font-medium ${
              checkCount
                ? "border-rose-300 bg-rose-100 text-rose-800 hover:bg-rose-200"
                : "border-slate-300 hover:bg-slate-100"
            }`}
          >
            🔎 Check{checkCount ? ` (${checkCount})` : ""}
          </a>
          <button
            onClick={() => setShowTests(!showTests)}
            data-test-toggle
            title="Try a week without touching the real schedule"
            className={`rounded border px-3 py-1.5 text-sm font-medium ${
              testing
                ? "border-amber-500 bg-amber-400 text-amber-950 hover:bg-amber-300"
                : "border-slate-300 hover:bg-slate-100"
            }`}
          >
            🧪 {testing ? "In a test schedule" : "Test schedule"}
          </button>
          <button
            onClick={pushSchedule}
            disabled={pushState === "pushing"}
            title={
              pushReady
                ? "Send today's schedule to the paras' phones and the board"
                : pushBlocked === "test-schedule"
                  ? "Not while a test schedule is open"
                  : pushBlocked === "paused"
                    ? "Cloud sync is turned off"
                    : pushBlocked === "needs-upgrade"
                    ? "Para sync needs its security update first"
                    : "Set up Para sync on the Data Tracker first"
            }
            className={`rounded px-3 py-1.5 text-sm font-medium ${
              pushState === "pushing"
                ? "cursor-wait bg-emerald-600/70 text-white"
                : "bg-emerald-600 text-white hover:bg-emerald-700"
            }`}
          >
            {pushState === "pushing" ? "Pushing…" : "📤 Push schedule"}
          </button>
          <a
            href={`#/schedule/print/${todayISO()}`}
            title="Open today's schedule (with any one-day changes) as a one-page print sheet"
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            🖨 Print today
          </a>
          <a
            href="#/schedule/print-week"
            data-print-week
            title="Every day of the default week, Monday to Friday, one page each"
            className="rounded border border-indigo-600 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
          >
            🖨 Print week
          </a>
          <a
            href="#/student-week"
            title="One student's whole week — times across, days down. Printable for their gen-ed teacher."
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            🗓 Student week
          </a>
          <a
            href="#/students"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            Students & minutes
          </a>
        </div>
      </header>

      {(showTests || testing) && (
        <div className="no-print">
          <ScheduleTestBar />
        </div>
      )}
      {showStaff && <StaffPanel />}
      {showServices && <RelatedServicesPanel />}
      {showRoomInfo && <RoomInfoPanel />}

      {/* Print-only header for the one-page day sheet */}
      <div className="mb-2 hidden print:block">
        <h2 className="text-lg font-bold">
          Program Schedule —{" "}
          {editDate
            ? `${dayLabel(editWeekday ?? "mon")}, ${formatDate(editDate)}`
            : dayLabel(day)}
          {hasOverride && " (modified from default)"}
        </h2>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-slate-300 bg-white p-2 no-print">
        <div className="flex overflow-hidden rounded border border-slate-300">
          {(
            [
              ["select", "☝ Select"],
              ["paint", "🖌 Paint"],
              ["absent", "🚫 Absent"],
              ["erase", "⌫ Erase"],
            ] as [Tool, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              data-tool={t}
              onClick={() => {
                // Clicking a cell and then Paint loads that block into the
                // brush — drag and you repeat that person (and their color).
                if (t === "paint" && editing) {
                  setActivity(editActivity);
                  setService(editService);
                  setStaffId(editStaffId);
                }
                setTool(t);
                setEditing(null);
                clearSelection();
              }}
              className={`px-3 py-1.5 text-sm font-medium ${
                tool === t
                  ? "bg-slate-800 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {tool === "paint" && (
          <>
            <input
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              placeholder="Activity (e.g. Reading)"
              className="w-40 rounded border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
            <PersonChips staff={activeStaff} value={staffId} onChange={setStaffId} />
            <LocationChips value={service} onChange={setService} />
          </>
        )}
        <span className="ml-auto text-xs text-slate-500">
          {tool === "select" &&
            "Click a cell to edit it, or drag across cells to edit them together. Switch to Paint to reuse the clicked cell's person."}
          {tool === "paint" && "Click or drag over cells to fill them."}
          {tool === "absent" && "Click or drag to mark the student absent for those blocks."}
          {tool === "erase" && "Click or drag over cells to clear them."}
        </span>
      </div>

      {rangeOpen && (
        <div
          ref={barRef}
          data-range-editor
          className="sticky top-0 z-40 mb-3 flex flex-wrap items-center gap-2 rounded border-2 border-indigo-500 bg-indigo-50 p-2 shadow-lg no-print"
        >
          <span className="text-sm font-semibold">
            {selCells.length} blocks selected
          </span>
          <PersonChips
            staff={activeStaff}
            value={rangeTouched.staff ? rangeStaffId : null}
            onChange={(id) => {
              setRangeStaffId(id);
              setRangeTouched((t) => ({ ...t, staff: true }));
            }}
          />
          <input
            value={rangeActivity}
            onChange={(e) => {
              setRangeActivity(e.target.value);
              setRangeTouched((t) => ({ ...t, activity: true }));
            }}
            placeholder="Name (optional)"
            className="w-40 rounded border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
          <LocationChips
            value={rangeTouched.service ? rangeService : null}
            onChange={(sv) => {
              setRangeService(sv);
              setRangeTouched((t) => ({ ...t, service: true }));
            }}
          />
          {!editDate && <LockChips value={rangeLock} onChange={setRangeLock} />}
          {!editDate && (
            <DayCopyChips
              exclude={day}
              value={rangeAlsoDays}
              onChange={setRangeAlsoDays}
              label="Also apply to:"
              title="Stamp these blocks onto the same times on other days."
            />
          )}
          <div className="ml-auto flex gap-1.5">
            <button
              onClick={applyRange}
              className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Apply to {selCells.length}
            </button>
            <button
              onClick={clearRange}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              Clear blocks
            </button>
            <button
              onClick={clearSelection}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              Done
            </button>
          </div>
          <p className="w-full text-xs text-slate-600">
            Only what you set here is applied — leave the name or location
            alone now and come back to fill them in later.
          </p>
        </div>
      )}

      {editing && editingStudent && (
        <div
          ref={barRef}
          data-cell-editor
          className="sticky top-0 z-40 mb-3 flex flex-wrap items-center gap-2 rounded border-2 border-indigo-400 bg-indigo-50 p-2 shadow-lg no-print"
        >
          <span className="text-sm font-semibold">
            {editingStudent.name} · {MORSE_SEED.slotTimes[editing.slot]}
          </span>
          <input
            autoFocus
            value={editActivity}
            onChange={(e) => setEditActivity(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") applyEditor();
              if (e.key === "Escape") setEditing(null);
            }}
            placeholder="Activity"
            className="w-40 rounded border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
          <PersonChips
            staff={activeStaff}
            value={editStaffId}
            onChange={setEditStaffId}
          />
          <LocationChips value={editService} onChange={setEditService} />
          <label className="flex items-center gap-1.5 text-xs font-medium">
            <input
              type="checkbox"
              checked={editAbsent}
              onChange={(e) => setEditAbsent(e.target.checked)}
              className="h-4 w-4 accent-slate-600"
            />
            Absent
          </label>
          <label
            className="flex items-center gap-1.5 text-xs font-medium"
            title="Flag this block as needing a lesson plan — it seeds a row on the Weekly Lesson Plan"
          >
            <input
              type="checkbox"
              checked={editNeedsPlan}
              onChange={(e) => setEditNeedsPlan(e.target.checked)}
              className="h-4 w-4 accent-indigo-600"
            />
            📋 Needs plan
          </label>
          {!editDate && (
            <label
              className={`flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs font-medium ${
                editLocked ? "bg-amber-200 text-amber-900" : ""
              }`}
              title="Settled. Nothing overwrites a locked block — not a paint stroke, not an erase, not a five-day stamp, not a day copy. Clear the tick to edit it again."
            >
              <input
                type="checkbox"
                data-edit-lock
                checked={editLocked}
                onChange={(e) => setEditLocked(e.target.checked)}
                className="h-4 w-4 accent-amber-600"
              />
              🔒 Locked
            </label>
          )}
          {!editDate && (
            <DayCopyChips
              exclude={day}
              value={editAlsoDays}
              onChange={setEditAlsoDays}
              label="Also apply to:"
              title="Stamp this one block onto the same time on other days. The rest of those days is left alone."
            />
          )}
          <div className="ml-auto flex gap-1.5">
            <button
              onClick={applyEditor}
              className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Apply
            </button>
            <button
              onClick={clearEditor}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              Clear cell
            </button>
            <button
              onClick={() => setEditing(null)}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="mb-2 flex flex-wrap items-center gap-2 no-print">
        <div className="flex overflow-hidden rounded border border-slate-300">
          <button
            onClick={() => setEditDate(null)}
            className={`px-3 py-1.5 text-sm font-medium ${
              editDate === null
                ? "bg-slate-800 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            Default week
          </button>
          <button
            onClick={() => setEditDate(editDate ?? todayISO())}
            className={`px-3 py-1.5 text-sm font-medium ${
              editDate !== null
                ? "bg-amber-500 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            Specific date
          </button>
        </div>
        {editDate !== null && (
          <>
            <input
              type="date"
              value={editDate}
              onChange={(e) => e.target.value && setEditDate(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1 text-sm"
            />
            <button
              onClick={() => setEditDate(todayISO())}
              className="rounded border border-slate-300 px-2 py-1 text-sm hover:bg-slate-100"
            >
              Today
            </button>
          </>
        )}
        {overrideDates.length > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500">Changed days:</span>
            {overrideDates.map((d) => (
              <span
                key={d}
                className={`flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                  d === editDate
                    ? "border-amber-500 bg-amber-100 font-semibold"
                    : "border-slate-300 bg-white"
                }`}
              >
                <button onClick={() => setEditDate(d)} title="Edit this date">
                  ✎ {formatDate(d)}
                </button>
                <button
                  onClick={() => {
                    if (confirm(`Reset ${formatDate(d)} back to the default schedule?`)) {
                      beginScheduleStroke();
                      clearScheduleOverride(d);
                    }
                  }}
                  title="Reset to default"
                  className="text-rose-600"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {specialsDate !== null && (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm no-print">
          <span className="font-semibold text-slate-700">🤸 Specials today:</span>
          <select
            data-specials-day
            value={rotationDay ?? "__unset"}
            onChange={(e) =>
              setSpecialsDayForDate(
                specialsDate,
                e.target.value === "__unset" ? null : e.target.value,
              )
            }
            className="rounded border border-slate-300 px-2 py-1"
          >
            <option value="__unset">— not set —</option>
            {specialsGrid.days.filter(Boolean).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            <option value="">No Specials</option>
          </select>
          <span className="text-xs text-slate-500">
            {rotationDay === undefined
              ? "Blocks read “Specials” until you pick a day."
              : rotationDay === ""
                ? "Specials blocks read “No Specials” today."
                : `Specials blocks show what each child has on ${rotationDay}.`}
          </span>
        </div>
      )}

      {editDate === null ? (
        <div
          ref={tabsRef}
          data-day-bar
          style={{ top: barH, zIndex: 35 }}
          // Pinned, so the day can still be changed from the bottom of a
          // long roster. Sticky costs nothing until the scroll reaches
          // it: the row sits in its normal place first and only then
          // takes height from the grid.
          className="sticky -mx-1 flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-100/95 px-1 py-1 backdrop-blur no-print"
        >
          <DayTabs day={day} onSelect={setDay} />
          <button
            onClick={() => setCopyDays(copyDays ? null : [])}
            title="Copy this whole day (every student, every block) onto other days"
            className={`rounded border px-3 py-1.5 text-sm font-medium no-print ${
              copyDays
                ? "border-indigo-500 bg-indigo-600 text-white"
                : "border-slate-300 bg-white hover:bg-slate-100"
            }`}
          >
            ⧉ Copy {dayLabel(day)} to…
          </button>
          <button
            onClick={() => {
              setCopyFrom(copyFrom ? null : (students[0]?.id ?? null));
              setCopyTo([]);
            }}
            title="Give another student the same blocks — build one schedule, then copy it across"
            className={`rounded border px-3 py-1.5 text-sm font-medium no-print ${
              copyFrom
                ? "border-indigo-500 bg-indigo-600 text-white"
                : "border-slate-300 bg-white hover:bg-slate-100"
            }`}
          >
            ⧉ Copy a student…
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded border-2 border-amber-400 bg-amber-50 px-3 py-2 text-sm no-print">
          <span>
            {editWeekday ? (
              <>
                Editing <b>{formatDate(editDate)}</b> only —{" "}
                {hasOverride ? (
                  <b className="text-amber-700">this date has changes</b>
                ) : (
                  <>currently matches the default {dayLabel(editWeekday)}</>
                )}
                . The default week is untouched.
              </>
            ) : (
              <>That's a weekend — pick a school day.</>
            )}
          </span>
          {hasOverride && (
            <button
              onClick={() => {
                if (confirm(`Reset ${formatDate(editDate)} back to the default schedule?`)) {
                  beginScheduleStroke();
                  clearScheduleOverride(editDate);
                }
              }}
              className="ml-auto rounded border border-amber-500 bg-white px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100"
            >
              ↺ Reset this day to default
            </button>
          )}
        </div>
      )}

      {editDate === null && copyDays !== null && (
        <div
          data-copy-day-panel
          className="mt-2 flex flex-wrap items-center gap-2 rounded border-2 border-indigo-400 bg-indigo-50 p-2 text-sm no-print"
        >
          <span className="font-semibold">
            Copy all of {dayLabel(day)} to:
          </span>
          <DayCopyChips exclude={day} value={copyDays} onChange={setCopyDays} />
          <span className="text-xs text-slate-600">
            Replaces those days completely — blocks and the lunch/plan strip.
          </span>
          <div className="ml-auto flex gap-1.5">
            <button
              disabled={copyDays.length === 0}
              onClick={() => {
                const names = copyDays.map(dayLabel).join(", ");
                if (
                  !confirm(
                    `Replace ${names} with a copy of ${dayLabel(day)}?\n\nAnything currently on ${
                      copyDays.length > 1 ? "those days" : "that day"
                    } is overwritten. You can undo this.`,
                  )
                )
                  return;
                beginScheduleStroke();
                reportSkips(
                  copyScheduleDay(day, copyDays),
                  `Copied ${dayLabel(day)} onto ${copyDays.length} ${
                    copyDays.length === 1 ? "day" : "days"
                  }`,
                );
                setCopyDays(null);
              }}
              className={`rounded px-3 py-1.5 text-sm font-medium text-white ${
                copyDays.length
                  ? "bg-indigo-600 hover:bg-indigo-700"
                  : "cursor-not-allowed bg-slate-300"
              }`}
            >
              Copy day
            </button>
            <button
              onClick={() => setCopyDays(null)}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {editDate === null && copyFrom !== null && (
        <div
          data-copy-student-panel
          className="mt-2 flex flex-wrap items-center gap-2 rounded border-2 border-indigo-400 bg-indigo-50 p-2 text-sm no-print"
        >
          <span className="font-semibold">Copy</span>
          <select
            value={copyFrom}
            onChange={(e) => {
              setCopyFrom(e.target.value);
              setCopyTo((t) => t.filter((id) => id !== e.target.value));
            }}
            className="rounded border border-slate-300 px-2 py-1 text-sm"
          >
            {students.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
          <div className="flex overflow-hidden rounded border border-slate-300">
            {(
              [
                ["week", "whole week"],
                ["day", `just ${dayLabel(day)}`],
              ] as ["day" | "week", string][]
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setCopyScope(k)}
                className={`px-2 py-1 text-xs font-medium ${
                  copyScope === k
                    ? "bg-slate-800 text-white"
                    : "bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="font-semibold">onto:</span>
          <div className="flex flex-wrap items-center gap-1">
            {students
              .filter((st) => st.id !== copyFrom)
              .map((st) => {
                const on = copyTo.includes(st.id);
                return (
                  <button
                    key={st.id}
                    onClick={() =>
                      setCopyTo((t) =>
                        on ? t.filter((id) => id !== st.id) : [...t, st.id],
                      )
                    }
                    className={`rounded border px-2 py-1 text-xs font-medium ${
                      on
                        ? "border-slate-900 bg-slate-800 text-white"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {st.name}
                  </button>
                );
              })}
          </div>
          <span className="text-xs text-slate-600">
            Replaces their blocks — tweak the differences afterwards.
          </span>
          <div className="ml-auto flex gap-1.5">
            <button
              disabled={copyTo.length === 0}
              onClick={() => {
                const fromName =
                  students.find((st) => st.id === copyFrom)?.name ?? "";
                const names = copyTo
                  .map((id) => students.find((st) => st.id === id)?.name)
                  .filter(Boolean)
                  .join(", ");
                const what = copyScope === "week" ? "whole week" : dayLabel(day);
                if (
                  !confirm(
                    `Give ${names} a copy of ${fromName}'s ${what}?\n\nWhatever they have now is replaced. You can undo this.`,
                  )
                )
                  return;
                beginScheduleStroke();
                reportSkips(
                  copyStudentSchedule(
                    copyFrom,
                    copyTo,
                    copyScope === "day" ? day : undefined,
                  ),
                  `Copied to ${copyTo.length} ${
                    copyTo.length === 1 ? "student" : "students"
                  }`,
                );
                setCopyFrom(null);
                setCopyTo([]);
              }}
              className={`rounded px-3 py-1.5 text-sm font-medium text-white ${
                copyTo.length
                  ? "bg-indigo-600 hover:bg-indigo-700"
                  : "cursor-not-allowed bg-slate-300"
              }`}
            >
              Copy to {copyTo.length || ""}
            </button>
            <button
              onClick={() => setCopyFrom(null)}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {noteDraft && noteDay && (
        <div
          data-note-editor
          className={`sticky top-0 z-40 mb-3 flex flex-wrap items-center gap-2 rounded border-2 p-2 shadow-lg no-print ${
            noteEvery
              ? "border-sky-400 bg-sky-50"
              : "border-amber-400 bg-amber-50"
          }`}
        >
          <span
            className={`text-sm font-semibold ${
              noteEvery ? "text-sky-900" : "text-amber-900"
            }`}
          >
            📝 Note · {slotRangeLabel(noteDraft.from, noteDraft.to)}
          </span>
          <input
            autoFocus
            data-note-text
            value={noteDraft.text}
            onChange={(e) =>
              setNoteDraft({ ...noteDraft, text: e.target.value })
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") saveNote();
              if (e.key === "Escape") setNoteDraft(null);
            }}
            placeholder="Staff meeting, assembly, IEP meeting…"
            className="w-64 rounded border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          {/* Until, not how long: the teacher knows the meeting ends at
              eleven, not that it is three slots. */}
          <label className="flex items-center gap-1 text-xs font-medium text-slate-700">
            until
            <select
              data-note-until
              value={noteDraft.to}
              onChange={(e) =>
                setNoteDraft({ ...noteDraft, to: Number(e.target.value) })
              }
              className="rounded border border-slate-300 px-1 py-1.5 text-sm"
            >
              {MORSE_SEED.slotTimes.map((_, i) =>
                i < noteDraft.from ? null : (
                  <option key={i} value={i}>
                    {fmtTime(slotRange(i)[1])}
                  </option>
                ),
              )}
            </select>
          </label>
          {/* How often, asked only where there are two answers. On the
              default week every note is a standing one by definition. */}
          {editDate ? (
            <div className="flex items-center gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                When:
              </span>
              {(
                [
                  [false, `${formatDate(editDate)} only`],
                  [true, `↻ Every ${dayLabel(noteDay)}`],
                ] as [boolean, string][]
              ).map(([v, label]) => (
                <button
                  key={String(v)}
                  data-note-every={v ? "every" : "once"}
                  onClick={() => setNoteEvery(v)}
                  className={`rounded border px-2 py-1 text-xs font-medium ${
                    noteEvery === v
                      ? "border-slate-900 bg-slate-800 text-white"
                      : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-xs font-medium text-sky-800">
              ↻ Every {dayLabel(noteDay)}
            </span>
          )}
          <PersonMultiChips
            staff={activeStaff}
            value={noteDraft.staffIds ?? []}
            onChange={(ids) => setNoteDraft({ ...noteDraft, staffIds: ids })}
          />
          <div className="ml-auto flex gap-1.5">
            <button
              data-note-save
              onClick={saveNote}
              className={`rounded px-3 py-1.5 text-sm font-medium text-white ${
                noteEvery
                  ? "bg-sky-700 hover:bg-sky-800"
                  : "bg-amber-600 hover:bg-amber-700"
              }`}
            >
              Save
            </button>
            {noteAt.get(noteDraft.from)?.note.id === noteDraft.id && (
              <button
                data-note-remove
                onClick={() => {
                  const was = noteAt.get(noteDraft.from)!;
                  if (was.every) removeWeekNote(noteDay, noteDraft.id);
                  else if (editDate) removeScheduleNote(editDate, noteDraft.id);
                  setNoteDraft(null);
                }}
                className="rounded border border-rose-300 bg-white px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50"
              >
                Remove
              </button>
            )}
            <button
              data-note-cancel
              onClick={() => setNoteDraft(null)}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Full height on the page — the header row sticks instead, so the
          student names stay with you as you work down the day. */}
      <div
        data-schedule-grid
        className="mt-2 rounded border border-slate-500 bg-white"
      >
        <table
          className="w-full border-collapse text-[11px] print:text-[7px]"
          style={{ userSelect: "none" }}
        >
          <thead>
            <tr className="bg-slate-800 text-white">
              {/* The corner cell is the one place pinned both down and
                  across, so it is where the day belongs: the tabs above
                  the grid scroll away, and scrolling a long roster left
                  you with no way to tell Monday from Thursday. It is
                  80px wide, so the weekday is abbreviated on a specific
                  date to make room for the date under it. */}
              <th
                style={{ top: barH + tabsH }}
                className="sticky left-0 z-30 w-20 border border-slate-700 bg-slate-800 p-1 leading-tight print:static print:p-0.5"
              >
                <span
                  data-grid-day
                  className="block text-[11px] font-bold text-amber-300"
                >
                  {editDate && editWeekday
                    ? dayLabel(editWeekday).slice(0, 3)
                    : dayLabel(day)}
                </span>
                {editDate && (
                  <span
                    data-grid-date
                    className="block text-[10px] font-semibold text-amber-200"
                  >
                    {new Date(`${editDate}T12:00:00`).toLocaleDateString(
                      undefined,
                      { month: "short", day: "numeric" },
                    )}
                  </span>
                )}
                <span className="block text-[10px] font-normal text-slate-300">
                  Time
                </span>
              </th>
              {students.map((st) => (
                <th
                  key={st.id}
                  style={{ top: barH + tabsH }}
                  className="sticky z-20 border border-slate-700 bg-slate-800 p-1 print:static"
                >
                  <div className="flex items-center justify-center gap-1">
                    <button
                      onClick={() => moveStudent(st.id, -1)}
                      title={`Move ${st.name} left`}
                      className="rounded px-1 text-slate-400 hover:bg-slate-700 hover:text-white no-print"
                    >
                      ◀
                    </button>
                    <span>{st.name}</span>
                    <button
                      onClick={() => moveStudent(st.id, 1)}
                      title={`Move ${st.name} right`}
                      className="rounded px-1 text-slate-400 hover:bg-slate-700 hover:text-white no-print"
                    >
                      ▶
                    </button>
                  </div>
                  {st.teacher && (
                    <div className="text-[9px] font-normal text-slate-300">
                      {st.teacher}
                    </div>
                  )}
                </th>
              ))}
              {/* Last column, after the children: the day's exceptions.
                  A meeting is not a child's lesson and does not belong
                  in anybody's column. */}
              <th
                style={{ top: barH + tabsH }}
                className="sticky z-20 w-32 border border-slate-700 bg-slate-800 p-1 print:static"
              >
                Notes
                <div className="text-[9px] font-normal text-slate-300">
                  {editDate ? "↻ every week · this date" : "every week"}
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {MORSE_SEED.slotTimes.map((time, slot) => (
              <tr key={slot}>
                <td className="sticky left-0 z-10 border border-slate-500 bg-slate-50 p-1 text-center font-medium">
                  {time}
                </td>
                {students.map((st, col) => {
                  const cell = grid?.[st.id]?.[slot] ?? null;
                  const isEditing =
                    editing?.studentId === st.id && editing?.slot === slot;
                  const selected = inSelection(col, slot);
                  const person = cell?.staffId
                    ? staff.find((x) => x.id === cell.staffId)
                    : undefined;
                  return (
                    <td
                      key={st.id}
                      onMouseDown={(e) => onCellDown(e, st.id, slot, col)}
                      onMouseEnter={(e) => onCellEnter(e, st.id, slot, col)}
                      data-cell={`${st.id}:${slot}`}
                      data-locked={lockedAt(st.id, slot) ? "1" : undefined}
                      title={person ? `Covered by ${person.name}` : undefined}
                      style={{
                        backgroundColor: scheduleCellColor(cell, staff),
                      }}
                      className={`relative h-8 cursor-pointer border p-1 text-center align-middle leading-tight hover:outline hover:outline-2 hover:outline-indigo-400 print:h-auto print:p-px ${
                        cell?.absent ? "text-white" : ""
                      } ${
                        isEditing || selected
                          ? "border-indigo-500 outline outline-2 outline-indigo-500"
                          : "border-slate-500"
                      }`}
                    >
                      {cell?.needsPlan && (
                        <span
                          title="Needs a lesson plan"
                          className="absolute right-0.5 top-0 text-[9px] leading-none"
                        >
                          📋
                        </span>
                      )}
                      {lockedAt(st.id, slot) && (
                        <span
                          title="Locked — nothing will overwrite this. Click the cell and clear 🔒 Locked to edit it again."
                          className="absolute left-0.5 top-0 text-[9px] leading-none"
                        >
                          🔒
                        </span>
                      )}
                      {specialLabels[st.id]?.[slot] ?? cell?.activity}
                      {cell?.service && !cell.absent && (
                        <div className="text-[9px] font-semibold uppercase tracking-wide text-slate-600">
                          {serviceLabel[cell.service]}
                          {person ? ` · ${person.name}` : ""}
                        </div>
                      )}
                      {!cell?.service && !cell?.absent && person && (
                        <div className="text-[9px] font-semibold uppercase tracking-wide text-slate-600">
                          {person.name}
                        </div>
                      )}
                    </td>
                  );
                })}
                {/* The notes column. A note spans the slots it covers
                    as one merged cell, like a block on the board — a
                    meeting typed into four rows is four meetings. */}
                {(() => {
                  const here = noteAt.get(slot);
                  if (here && !here.start) return null;
                  if (!here)
                    return (
                      <td
                        data-note-cell={slot}
                        onClick={() => openNote(slot)}
                        className="group cursor-pointer border border-slate-500 bg-white p-1 align-middle hover:bg-amber-50"
                      >
                        <span className="text-[10px] text-transparent group-hover:text-slate-400">
                          + note
                        </span>
                      </td>
                    );
                  const who = (here.note.staffIds ?? [])
                    .map((id) => staff.find((x) => x.id === id)?.name)
                    .filter(Boolean);
                  return (
                    <td
                      data-note-cell={slot}
                      data-note-id={here.note.id}
                      data-note-every={here.every ? "1" : undefined}
                      rowSpan={noteSpan(slot, here.note.id)}
                      onClick={() => openNote(slot)}
                      title={`${slotRangeLabel(here.note.from, here.note.to)} — ${
                        here.every ? `every ${dayLabel(noteDay!)}` : "this date only"
                      }. Click to edit.`}
                      className={`cursor-pointer border p-1 align-top leading-tight ${
                        here.every
                          ? "border-sky-400 bg-sky-100 text-sky-950 hover:bg-sky-200"
                          : "border-amber-500 bg-amber-100 text-amber-950 hover:bg-amber-200"
                      }`}
                    >
                      <span className="block whitespace-pre-wrap break-words font-medium">
                        {/* The marker says which kind it is at a glance.
                            Colour alone would not: on a real Wednesday
                            the two sit in the same column, and "is this
                            every week?" is the question you ask. */}
                        {here.every && (
                          <span
                            title={`Every ${dayLabel(noteDay!)}`}
                            className="mr-0.5 text-[9px]"
                          >
                            ↻
                          </span>
                        )}
                        {here.note.text}
                      </span>
                      {who.length > 0 && (
                        <span
                          className={`mt-0.5 block text-[9px] font-semibold uppercase tracking-wide ${
                            here.every ? "text-sky-800" : "text-amber-800"
                          }`}
                        >
                          {who.join(", ")}
                        </span>
                      )}
                    </td>
                  );
                })()}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span className="font-semibold uppercase tracking-wide text-slate-500">
          Key:
        </span>
        {activeStaff.map((s) => (
          <span key={s.id} className="flex items-center gap-1.5">
            <span
              className="inline-block h-3.5 w-5 rounded border border-slate-300"
              style={{ backgroundColor: s.color }}
            />
            {s.name}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-3.5 w-5 rounded border border-slate-300"
            style={{ backgroundColor: RELATED_SERVICE_COLOR }}
          />
          SLP / OT / PT
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-3.5 w-5 rounded border border-slate-300"
            style={{ backgroundColor: ABSENT_COLOR }}
          />
          Absent
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-5 rounded border border-slate-300 bg-white" />
          No one assigned
        </span>
      </div>

      <div className="no-print">
        {editDate === null && <StaffTimeStrip day={day} />}
        <MinutesDashboard />
      </div>

    </div>
  );
}

/**
 * Several adults, not one. A block is covered by somebody; a meeting
 * HAS people in it, and the one case this was written for — "IEP
 * meeting: me, Ms. Bell, the speech therapist" — is plural by nature.
 */
function PersonMultiChips({
  staff,
  value,
  onChange,
}: {
  staff: StaffMember[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-amber-800">
        Who:
      </span>
      {staff.map((s) => {
        const on = value.includes(s.id);
        return (
          <button
            key={s.id}
            data-note-who={s.id}
            onClick={() =>
              onChange(
                on ? value.filter((id) => id !== s.id) : [...value, s.id],
              )
            }
            style={{ backgroundColor: on ? s.color : undefined }}
            className={`rounded border px-2 py-1 text-xs font-medium ${
              on
                ? "border-slate-900 ring-2 ring-slate-900"
                : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {s.name}
          </button>
        );
      })}
    </div>
  );
}

function PersonChips({
  staff,
  value,
  onChange,
}: {
  staff: StaffMember[];
  /** null = nothing picked yet (bulk edit: leave each block alone). */
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {staff.map((s) => (
        <button
          key={s.id}
          onClick={() => onChange(s.id)}
          style={{ backgroundColor: s.color }}
          className={`rounded border px-2 py-1 text-xs font-medium ${
            value === s.id
              ? "border-slate-900 ring-2 ring-slate-900"
              : "border-slate-300"
          }`}
        >
          {s.name}
        </button>
      ))}
      <button
        onClick={() => onChange("")}
        className={`rounded border bg-white px-2 py-1 text-xs font-medium ${
          value === ""
            ? "border-slate-900 ring-2 ring-slate-900"
            : "border-slate-300"
        }`}
      >
        No one
      </button>
    </div>
  );
}

/**
 * The location line under the activity — this alone decides where the
 * student's minutes count. Plain chips: color never comes from here
 * (cell color = covering person; SLP/OT/PT cells go orange on the
 * grid; absent cells blacked out).
 */
function LocationChips({
  value,
  onChange,
}: {
  /** null = nothing picked yet (bulk edit: leave each block alone). */
  value: Service | "" | null;
  onChange: (s: Service | "") => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Location:
      </span>
      {([...SERVICES.map((s) => s.key), ""] as (Service | "")[]).map((sv) => (
        <button
          key={sv || "none"}
          onClick={() => onChange(sv)}
          className={`rounded border px-2 py-1 text-xs font-medium ${
            value === sv
              ? "border-slate-900 bg-slate-800 text-white"
              : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          {sv === "" ? "—" : serviceLabel[sv]}
        </button>
      ))}
    </div>
  );
}

/**
 * Lock picker for the bulk bar. Three states, because "leave each
 * block's lock as it is" has to be the default — the bar is used to
 * paint a service across a region, and that must not quietly unlock
 * the settled blocks inside it.
 */
function LockChips({
  value,
  onChange,
}: {
  value: "" | "on" | "off";
  onChange: (v: "" | "on" | "off") => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-1"
      title="Lock or unlock exactly the blocks you selected. Leave it on — to keep whatever each one has now."
    >
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Lock:
      </span>
      {(
        [
          ["", "—"],
          ["on", "🔒 Lock"],
          ["off", "🔓 Unlock"],
        ] as ["" | "on" | "off", string][]
      ).map(([k, label]) => (
        <button
          key={k || "none"}
          data-range-lock={k || "none"}
          onClick={() => onChange(k)}
          className={`rounded border px-2 py-1 text-xs font-medium ${
            value === k
              ? "border-slate-900 bg-slate-800 text-white"
              : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Weekday picker used by both copy tools: the day you're standing on is
 * never a target, and "All" is a one-tap select/clear.
 */
function DayCopyChips({
  exclude,
  value,
  onChange,
  label,
  title,
}: {
  exclude: DayKey;
  value: DayKey[];
  onChange: (days: DayKey[]) => void;
  label?: string;
  title?: string;
}) {
  const choices = DAYS.filter((d) => d.key !== exclude);
  const all = value.length === choices.length;
  return (
    <div className="flex flex-wrap items-center gap-1" title={title}>
      {label && (
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </span>
      )}
      {choices.map((d) => {
        const on = value.includes(d.key);
        return (
          <button
            key={d.key}
            data-day-chip={d.key}
            onClick={() =>
              onChange(
                on ? value.filter((k) => k !== d.key) : [...value, d.key],
              )
            }
            className={`rounded border px-2 py-1 text-xs font-medium ${
              on
                ? "border-slate-900 bg-slate-800 text-white"
                : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {d.label.slice(0, 3)}
          </button>
        );
      })}
      <button
        onClick={() => onChange(all ? [] : choices.map((d) => d.key))}
        className={`rounded border px-2 py-1 text-xs font-medium ${
          all
            ? "border-indigo-600 bg-indigo-600 text-white"
            : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
        }`}
      >
        All
      </button>
    </div>
  );
}

/** Roster of who covers blocks: teacher + up to 6 paras with hex colors. */
function StaffPanel() {
  const staff = usePlanStore((s) => s.staff);
  const addStaff = usePlanStore((s) => s.addStaff);
  const updateStaff = usePlanStore((s) => s.updateStaff);
  const removeStaff = usePlanStore((s) => s.removeStaff);
  const moveStaff = usePlanStore((s) => s.moveStaff);
  const [newName, setNewName] = useState("");

  const paras = staff.filter((s) => !s.isTeacher);

  return (
    <section className="mb-3 rounded border border-slate-300 bg-white p-3 no-print">
      <div className="mb-2 text-sm font-semibold">Staff, colors & pictures</div>
      <div className="flex flex-col gap-1.5">
        {staff.map((s) => (
          <div key={s.id} className="flex items-center gap-2 text-sm">
            {s.isTeacher ? (
              <span className="w-5 text-center" title="Teacher — always shown">
                ★
              </span>
            ) : (
              <input
                type="checkbox"
                checked={s.active}
                onChange={() => updateStaff(s.id, { active: !s.active })}
                title="Checked paras appear in the schedule and key"
                className="h-4 w-4 accent-indigo-600"
              />
            )}
            <input
              value={s.name}
              onChange={(e) => updateStaff(s.id, { name: e.target.value })}
              className="w-36 rounded border border-slate-200 px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
            <input
              type="color"
              value={s.color}
              onChange={(e) => updateStaff(s.id, { color: e.target.value })}
              className="h-7 w-9 cursor-pointer rounded border border-slate-300"
              title="Pick color"
            />
            <input
              value={s.color}
              onChange={(e) => {
                const v = e.target.value.startsWith("#")
                  ? e.target.value
                  : `#${e.target.value}`;
                updateStaff(s.id, { color: v });
              }}
              className="w-24 rounded border border-slate-200 px-2 py-1 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400"
              title="Hex color"
            />
            {!s.isTeacher && (
              <label
                className="flex items-center gap-1 text-xs text-slate-600"
                title="Uncheck for half-time paras who work through without a duty-free lunch — no lunch is scheduled and their row is never flagged short."
              >
                <input
                  type="checkbox"
                  checked={!s.noLunch}
                  onChange={() => updateStaff(s.id, { noLunch: !s.noLunch })}
                  className="h-4 w-4 accent-indigo-600"
                />
                🍎 Lunch
              </label>
            )}
            <input
              value={s.pin ?? ""}
              onChange={(e) => updateStaff(s.id, { pin: e.target.value })}
              inputMode="numeric"
              placeholder="🔒 PIN"
              title={
                s.isTeacher
                  ? "Your personal PIN for the para page. You're on its name list so you can score there — without a PIN, anyone holding the link can tap your name. Push after changing."
                  : "Personal PIN — this para types it once on their phone before logging scores. Leave blank for none. Push in Data Tracker after changing."
              }
              className={`w-20 rounded border px-2 py-1 text-xs tracking-widest focus:outline-none focus:ring-1 focus:ring-indigo-400 ${
                s.isTeacher && !s.pin?.trim()
                  ? "border-amber-400 bg-amber-50"
                  : "border-slate-200"
              }`}
            />
            {!s.isTeacher && (
              <span className="flex overflow-hidden rounded border border-slate-300">
                <button
                  onClick={() => moveStaff(s.id, -1)}
                  title="Move up — this is the order paras see on their own page"
                  className="px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
                >
                  ▲
                </button>
                <button
                  onClick={() => moveStaff(s.id, 1)}
                  title="Move down — this is the order paras see on their own page"
                  className="border-l border-slate-300 px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
                >
                  ▼
                </button>
              </span>
            )}
            {!s.isTeacher && (
              <button
                onClick={() => {
                  if (confirm(`Remove ${s.name}?`)) removeStaff(s.id);
                }}
                className="rounded px-1.5 text-rose-600 hover:bg-rose-50"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
      {paras.length < MAX_PARAS ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            addStaff(newName.trim());
            setNewName("");
          }}
          className="mt-2 flex gap-2"
        >
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="+ add para"
            className="w-40 rounded border border-slate-300 px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </form>
      ) : (
        <p className="mt-2 text-xs text-slate-500">
          Para limit reached ({MAX_PARAS}).
        </p>
      )}
      <p className="mt-2 text-xs text-slate-500">
        Only checked paras show up in the paint palette, cell editor, and
        key. Cell color follows the person; SLP/OT/PT blocks are always{" "}
        <span className="font-mono">#ff9900</span>.
      </p>
    </section>
  );
}

const STANDING_CHIP: Record<MinutesStanding, string> = {
  ok: "bg-green-100 text-green-700",
  close: "bg-amber-100 text-amber-800",
  short: "bg-rose-100 text-rose-700",
};
const STANDING_LABEL: Record<MinutesStanding, string> = {
  ok: "OK",
  close: "Close",
  short: "Short",
};
const STANDING_HELP: Record<MinutesStanding, string> = {
  ok: `Every service is met or short by no more than ${OK_TOLERANCE} min a week (${OK_TOLERANCE / 5} a day).`,
  close: `A service is short by no more than ${CLOSE_TOLERANCE} min a week (${CLOSE_TOLERANCE / 5} a day).`,
  short: `A service is short by more than ${CLOSE_TOLERANCE} min a week (${CLOSE_TOLERANCE / 5} a day).`,
};

export function MinutesDashboard() {
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const schedule = usePlanStore((s) => s.masterSchedule);
  const rows = minutesDashboard(students, schedule);

  return (
    <section className="mt-4">
      <h2 className="mb-2 text-lg font-semibold">
        Weekly service minutes — scheduled vs required
      </h2>
      <div className="overflow-auto rounded border border-slate-300 bg-white">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-800 text-white">
              <th className="border border-slate-700 p-1.5 text-left">
                Student
              </th>
              {SERVICES.map((s) => (
                <th key={s.key} className="border border-slate-700 p-1.5">
                  {s.label}
                </th>
              ))}
              <th className="border border-slate-700 p-1.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ student, scheduled, delta, standing, worst }) => (
              <tr key={student.id}>
                <td className="border border-slate-300 p-1.5 font-medium">
                  {student.name}
                </td>
                {SERVICES.map((s) => {
                  const target = student.targets[s.key] ?? 0;
                  const d = delta[s.key];
                  return (
                    <td
                      key={s.key}
                      className="border border-slate-300 p-1.5 text-center tabular-nums"
                    >
                      <span className="font-semibold">
                        {scheduled[s.key]}
                      </span>
                      <span className="text-slate-400"> / {target}</span>{" "}
                      {target > 0 && (
                        <span
                          className={`rounded px-1 font-semibold ${
                            STANDING_CHIP[standing[s.key]]
                          }`}
                        >
                          {d > 0 ? `+${d}` : d}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className="border border-slate-300 p-1.5 text-center">
                  <span
                    title={STANDING_HELP[worst]}
                    className={`rounded px-1.5 py-0.5 font-semibold ${STANDING_CHIP[worst]}`}
                  >
                    {STANDING_LABEL[worst]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Each schedule block counts 15 minutes toward its service tag,
        Monday–Friday. A service counts as{" "}
        <b className="text-green-700">OK</b> when it's met or short by up to{" "}
        {OK_TOLERANCE} min a week ({OK_TOLERANCE / 5}/day), and{" "}
        <b className="text-amber-700">Close</b> up to {CLOSE_TOLERANCE} min a
        week ({CLOSE_TOLERANCE / 5}/day); past that it's{" "}
        <b className="text-rose-700">Short</b>. Set required minutes on the{" "}
        <a href="#/students" className="text-indigo-600 underline">
          Students
        </a>{" "}
        page.
      </p>
    </section>
  );
}
