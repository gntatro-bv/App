import { usePlanStore } from "../state/usePlanStore";
import { uid } from "../lib/defaults";

/** Editable bus riders + specials rotation, like the spreadsheet footer. */
export function RoomInfoPanel() {
  const buses = usePlanStore((s) => s.buses);
  const setBuses = usePlanStore((s) => s.setBuses);

  return (
    <section className="mb-3 grid gap-4 rounded border border-slate-300 bg-white p-3 no-print sm:grid-cols-2">
      <div>
        <div className="mb-1.5 text-sm font-semibold">🚌 Buses</div>
        <div className="flex flex-col gap-1">
          {buses.map((b) => (
            <div key={b.id} className="flex items-center gap-1.5 text-sm">
              <input
                value={b.label}
                onChange={(e) =>
                  setBuses(
                    buses.map((x) =>
                      x.id === b.id ? { ...x, label: e.target.value } : x,
                    ),
                  )
                }
                className="w-36 rounded border border-slate-200 px-1.5 py-1"
              />
              <input
                value={b.riders}
                onChange={(e) =>
                  setBuses(
                    buses.map((x) =>
                      x.id === b.id ? { ...x, riders: e.target.value } : x,
                    ),
                  )
                }
                placeholder="Riders"
                className="w-full rounded border border-slate-200 px-1.5 py-1"
              />
              <button
                onClick={() => setBuses(buses.filter((x) => x.id !== b.id))}
                className="rounded px-1 text-rose-600 hover:bg-rose-50"
              >
                ×
              </button>
            </div>
          ))}
          <button
            onClick={() =>
              setBuses([...buses, { id: uid(), label: "Bus ", riders: "" }])
            }
            className="self-start rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
          >
            + Add bus
          </button>
        </div>
      </div>

      <div className="sm:col-span-2">
        <SpecialsGridEditor />
      </div>
      <p className="text-xs text-slate-500 sm:col-span-2">
        Shown on the substitute day sheet automatically.
      </p>
    </section>
  );
}

/**
 * Which special each child has on each rotation day — rows are A/B/C/D,
 * columns are the students, exactly like the sheet from the office.
 * A cell holds the specials in the order they happen, so a 60-minute
 * block that is really PE then Music is typed "PE/Music".
 */
function SpecialsGridEditor() {
  const students = usePlanStore((s) => s.students).filter((st) => !st.archived);
  const grid = usePlanStore((s) => s.specialsGrid);
  const setDays = usePlanStore((s) => s.setSpecialsDays);
  const setCell = usePlanStore((s) => s.setSpecialsCell);

  return (
    <div>
      <div className="mb-1.5 text-sm font-semibold">🤸 Specials rotation</div>
      <div className="overflow-x-auto rounded border border-slate-300">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100">
              <th className="w-28 border border-slate-300 p-1 text-left font-semibold">
                Day
              </th>
              {students.map((st) => (
                <th
                  key={st.id}
                  className="border border-slate-300 p-1 font-semibold"
                >
                  {st.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.days.map((day, i) => (
              <tr key={day + i}>
                <td className="border border-slate-300 p-0.5">
                  <input
                    value={day}
                    onChange={(e) =>
                      setDays(
                        grid.days.map((d, j) => (j === i ? e.target.value : d)),
                      )
                    }
                    className="w-full rounded px-1 py-1 font-medium"
                  />
                </td>
                {students.map((st) => (
                  <td key={st.id} className="border border-slate-300 p-0.5">
                    <input
                      value={(grid.cells[day]?.[st.id] ?? []).join("/")}
                      onChange={(e) =>
                        setCell(
                          day,
                          st.id,
                          // "PE/Music" → two specials, in that order.
                          e.target.value
                            .split("/")
                            .map((x) => x.trim())
                            .filter(Boolean),
                        )
                      }
                      placeholder="—"
                      title={`${st.name} on ${day}`}
                      className="w-full rounded px-1 py-1 text-center"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <button
          onClick={() => setDays([...grid.days, ""])}
          className="rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
        >
          + Add day
        </button>
        {grid.days.length > 0 && (
          <button
            onClick={() => setDays(grid.days.slice(0, -1))}
            className="rounded px-2 py-1 text-xs text-rose-600 hover:bg-rose-50"
          >
            − Remove last day
          </button>
        )}
        <span className="text-xs text-slate-500">
          Two specials in one block? Type them with a slash: PE/Music.
        </span>
      </div>
    </div>
  );
}
