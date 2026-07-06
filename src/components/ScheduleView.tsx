import { useEffect, useState } from "react";
import { usePlanStore } from "../state/usePlanStore";
import type { DayKey, Service } from "../types";
import { SERVICES } from "../types";
import { serviceColor, serviceLabel } from "../lib/colors";
import { todayDayKey } from "../lib/days";
import { minutesDashboard } from "../lib/minutes";
import { MORSE_SEED } from "../lib/morseSeed";
import { DayTabs } from "./DailyView";

type Tool = "select" | "paint" | "erase";

interface Editing {
  studentId: string;
  slot: number;
}

/**
 * Program schedule editor — the app version of the Excel scheduling tool.
 * Students as columns, 15-minute slots as rows, cells tagged by service.
 * Select (default) edits one cell at a time; Paint/Erase fill by drag.
 */
export function ScheduleView() {
  const students = usePlanStore((s) => s.students);
  const schedule = usePlanStore((s) => s.masterSchedule);
  const updateScheduleCell = usePlanStore((s) => s.updateScheduleCell);
  const beginScheduleStroke = usePlanStore((s) => s.beginScheduleStroke);
  const undoSchedule = usePlanStore((s) => s.undoSchedule);
  const canUndo = usePlanStore((s) => s.scheduleHistory.length > 0);

  const [day, setDay] = useState<DayKey>(todayDayKey());
  const [tool, setTool] = useState<Tool>("select");
  const [activity, setActivity] = useState("IEP Work");
  const [service, setService] = useState<Service | "">("sped");
  const [painting, setPainting] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [editActivity, setEditActivity] = useState("");
  const [editService, setEditService] = useState<Service | "">("");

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

  const openEditor = (studentId: string, slot: number) => {
    const cell = schedule[day]?.[studentId]?.[slot];
    setEditing({ studentId, slot });
    setEditActivity(cell?.activity ?? "");
    setEditService(cell?.service ?? "");
  };

  const applyEditor = () => {
    if (!editing) return;
    beginScheduleStroke();
    updateScheduleCell(
      day,
      editing.studentId,
      editing.slot,
      editActivity.trim() || editService
        ? { activity: editActivity.trim(), service: editService }
        : null,
    );
    setEditing(null);
  };

  const clearEditor = () => {
    if (!editing) return;
    beginScheduleStroke();
    updateScheduleCell(day, editing.studentId, editing.slot, null);
    setEditing(null);
  };

  const paintCell = (studentId: string, slot: number) => {
    updateScheduleCell(
      day,
      studentId,
      slot,
      tool === "erase" ? null : { activity: activity.trim(), service },
    );
  };

  const onCellDown = (studentId: string, slot: number) => {
    if (tool === "select") {
      openEditor(studentId, slot);
      return;
    }
    setPainting(true);
    beginScheduleStroke();
    paintCell(studentId, slot);
  };

  const editingStudent = editing
    ? students.find((s) => s.id === editing.studentId)
    : null;

  return (
    <div
      className="mx-auto max-w-[1500px] p-4"
      onMouseUp={() => setPainting(false)}
      onMouseLeave={() => setPainting(false)}
    >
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
          <a
            href="#/students"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
          >
            Students & minutes
          </a>
        </div>
      </header>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-slate-300 bg-white p-2 no-print">
        <div className="flex overflow-hidden rounded border border-slate-300">
          {(
            [
              ["select", "☝ Select"],
              ["paint", "🖌 Paint"],
              ["erase", "⌫ Erase"],
            ] as [Tool, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              onClick={() => {
                setTool(t);
                setEditing(null);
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
              className="w-44 rounded border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
            <ServiceChips value={service} onChange={setService} />
          </>
        )}
        <span className="ml-auto text-xs text-slate-500">
          {tool === "select" &&
            "Click a cell to edit it. Use Paint to fill many cells at once."}
          {tool === "paint" && "Click or drag over cells to fill them."}
          {tool === "erase" && "Click or drag over cells to clear them."}
        </span>
      </div>

      {editing && editingStudent && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded border-2 border-indigo-400 bg-indigo-50 p-2 no-print">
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
            className="w-44 rounded border border-slate-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
          <ServiceChips value={editService} onChange={setEditService} />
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

      <DayTabs day={day} onSelect={setDay} />

      <div className="mt-2 overflow-auto rounded border border-slate-300 bg-white">
        <table
          className="w-full border-collapse text-[11px]"
          style={{ userSelect: "none" }}
        >
          <thead>
            <tr className="bg-slate-800 text-white">
              <th className="sticky left-0 z-10 w-20 border border-slate-700 bg-slate-800 p-1">
                Time
              </th>
              {students.map((st) => (
                <th key={st.id} className="border border-slate-700 p-1">
                  {st.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MORSE_SEED.slotTimes.map((time, slot) => (
              <tr key={slot}>
                <td className="sticky left-0 z-10 border border-slate-300 bg-slate-50 p-1 text-center font-medium">
                  {time}
                </td>
                {students.map((st) => {
                  const cell = schedule[day]?.[st.id]?.[slot] ?? null;
                  const isEditing =
                    editing?.studentId === st.id && editing?.slot === slot;
                  return (
                    <td
                      key={st.id}
                      onMouseDown={() => onCellDown(st.id, slot)}
                      onMouseEnter={() => {
                        if (painting && tool !== "select")
                          paintCell(st.id, slot);
                      }}
                      className={`cursor-pointer border p-1 text-center align-middle leading-tight hover:outline hover:outline-2 hover:outline-indigo-400 ${
                        isEditing
                          ? "border-indigo-500 outline outline-2 outline-indigo-500"
                          : "border-slate-300"
                      } ${serviceColor[cell?.service ?? ""]}`}
                    >
                      {cell?.activity}
                      {cell?.service && (
                        <div className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                          {serviceLabel[cell.service]}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <MinutesDashboard />
    </div>
  );
}

function ServiceChips({
  value,
  onChange,
}: {
  value: Service | "";
  onChange: (s: Service | "") => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {([...SERVICES.map((s) => s.key), ""] as (Service | "")[]).map((sv) => (
        <button
          key={sv || "none"}
          onClick={() => onChange(sv)}
          className={`rounded border px-2 py-1 text-xs font-medium ${serviceColor[sv]} ${
            value === sv
              ? "border-slate-900 ring-2 ring-slate-900"
              : "border-slate-300"
          }`}
        >
          {sv === "" ? "No tag" : serviceLabel[sv]}
        </button>
      ))}
    </div>
  );
}

export function MinutesDashboard() {
  const students = usePlanStore((s) => s.students);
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
            {rows.map(({ student, scheduled, delta, short }) => (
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
                            d < 0
                              ? "bg-rose-100 text-rose-700"
                              : "bg-green-100 text-green-700"
                          }`}
                        >
                          {d > 0 ? `+${d}` : d}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className="border border-slate-300 p-1.5 text-center">
                  {short ? (
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 font-semibold text-rose-700">
                      Short
                    </span>
                  ) : (
                    <span className="rounded bg-green-100 px-1.5 py-0.5 font-semibold text-green-700">
                      OK
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Each schedule block counts 15 minutes toward its service tag,
        Monday–Friday. Set required minutes on the{" "}
        <a href="#/students" className="text-indigo-600 underline">
          Students
        </a>{" "}
        page.
      </p>
    </section>
  );
}
