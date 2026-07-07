import { usePlanStore } from "../state/usePlanStore";
import { uid } from "../lib/defaults";

/** Editable bus riders + specials rotation, like the spreadsheet footer. */
export function RoomInfoPanel() {
  const buses = usePlanStore((s) => s.buses);
  const specials = usePlanStore((s) => s.specials);
  const setBuses = usePlanStore((s) => s.setBuses);
  const setSpecials = usePlanStore((s) => s.setSpecials);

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

      <div>
        <div className="mb-1.5 text-sm font-semibold">🤸 Specials</div>
        <div className="flex flex-col gap-1">
          {specials.map((s) => (
            <div key={s.id} className="flex items-center gap-1.5 text-sm">
              <input
                value={s.label}
                onChange={(e) =>
                  setSpecials(
                    specials.map((x) =>
                      x.id === s.id ? { ...x, label: e.target.value } : x,
                    ),
                  )
                }
                className="w-24 rounded border border-slate-200 px-1.5 py-1"
              />
              <input
                value={s.times}
                onChange={(e) =>
                  setSpecials(
                    specials.map((x) =>
                      x.id === s.id ? { ...x, times: e.target.value } : x,
                    ),
                  )
                }
                placeholder="Times"
                className="w-full rounded border border-slate-200 px-1.5 py-1"
              />
              <button
                onClick={() =>
                  setSpecials(specials.filter((x) => x.id !== s.id))
                }
                className="rounded px-1 text-rose-600 hover:bg-rose-50"
              >
                ×
              </button>
            </div>
          ))}
          <button
            onClick={() =>
              setSpecials([...specials, { id: uid(), label: "", times: "" }])
            }
            className="self-start rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
          >
            + Add row
          </button>
        </div>
      </div>
      <p className="text-xs text-slate-500 sm:col-span-2">
        Shown on the substitute day sheet automatically.
      </p>
    </section>
  );
}
