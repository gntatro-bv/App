import { COLOR_KEYS, colorSet } from "../../lib/colors";
import { STATION_EMOJI } from "../../lib/catalog";
import { useRef, useState } from "react";
import { useClassStore } from "../../state/useClassStore";
import { downscale } from "../../lib/photos";
import { SETTING_KINDS } from "../../lib/schedule";
import { StationFace } from "./StationFace";
import type { ColorKey, Station } from "../../types";

/** Upload a picture of this kind of group — what the board shows instead of the emoji. */
function StationPhoto({ station }: { station: Station }) {
  const setStationPhoto = useClassStore((s) => s.setStationPhoto);
  const clearStationPhoto = useClassStore((s) => s.clearStationPhoto);
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex items-center gap-3">
      <StationFace station={station} size="sm" />
      <div className="flex flex-col gap-1">
        <div className="flex gap-2">
          <button
            onClick={() => inputRef.current?.click()}
            className="rounded-xl bg-white px-4 py-2 font-medium shadow-sm"
          >
            {station.photoId ? "Replace picture" : "Add a picture"}
          </button>
          {station.photoId && (
            <button
              onClick={() => void clearStationPhoto(station.id)}
              className="rounded-xl bg-white px-4 py-2 font-medium text-red-700 shadow-sm"
            >
              Remove
            </button>
          )}
        </div>
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setError(null);
          try {
            await setStationPhoto(station.id, await downscale(file));
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not use that picture.");
          }
        }}
      />
    </div>
  );
}

export function StationEditor() {
  const stations = useClassStore((s) => s.stations);
  const adults = useClassStore((s) => s.adults);
  const addStation = useClassStore((s) => s.addStation);
  const updateStation = useClassStore((s) => s.updateStation);
  const removeStation = useClassStore((s) => s.removeStation);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-slate-600">
          Everywhere the children can be. What it counts as decides which IEP
          bucket its minutes land in and, by default, whether it is in your room —
          only time with you is. The usual leader prefills each new block.
        </p>
        <button
          onClick={addStation}
          className="touch-target rounded-2xl bg-slate-900 px-6 py-3 text-board font-medium text-white"
        >
          Add station
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {stations.map((station) => {
          const tone = colorSet(station.colorKey);
          return (
            <div
              key={station.id}
              className={`${tone.soft} ${tone.border} space-y-3 rounded-3xl border-2 p-5`}
            >
              <div className="flex gap-3">
                <select
                  value={station.emoji}
                  onChange={(e) => updateStation(station.id, { emoji: e.target.value })}
                  aria-label="Station icon"
                  className="w-24 rounded-2xl border border-slate-300 bg-white px-3 py-3 text-center text-3xl"
                >
                  {STATION_EMOJI.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </select>
                <input
                  value={station.name}
                  onChange={(e) => updateStation(station.id, { name: e.target.value })}
                  aria-label="Station name"
                  className="flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-board font-semibold"
                />
              </div>

              <textarea
                value={station.activity}
                onChange={(e) => updateStation(station.id, { activity: e.target.value })}
                placeholder="What are they working on here?"
                rows={2}
                aria-label="Activity"
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-board"
              />

              <div className="flex flex-wrap items-center gap-4">
                <StationPhoto station={station} />

                <label className="flex items-center gap-2">
                  <span className="font-medium text-slate-700">Counts as</span>
                  <select
                    value={station.kind}
                    onChange={(e) =>
                      updateStation(station.id, {
                        kind: e.target.value as (typeof SETTING_KINDS)[number]["key"],
                      })
                    }
                    className="rounded-2xl border border-slate-300 bg-white px-4 py-3 text-board"
                  >
                    {SETTING_KINDS.map((k) => (
                      <option key={k.key} value={k.key}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm">
                  <input
                    type="checkbox"
                    checked={station.inRoom}
                    onChange={(e) => updateStation(station.id, { inRoom: e.target.checked })}
                    className="h-6 w-6"
                  />
                  <span className="font-medium text-slate-700">
                    {station.inRoom ? "In my room" : "Out of the room"}
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2">
                  <span className="font-medium text-slate-700">Usual leader</span>
                  <select
                    value={station.defaultLeaderId ?? ""}
                    onChange={(e) =>
                      updateStation(station.id, {
                        defaultLeaderId: e.target.value || null,
                      })
                    }
                    className="rounded-2xl border border-slate-300 bg-white px-4 py-3 text-board"
                  >
                    <option value="">Nobody</option>
                    {adults.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {COLOR_KEYS.map((key: ColorKey) => (
                    <button
                      key={key}
                      onClick={() => updateStation(station.id, { colorKey: key })}
                      aria-label={`Colour ${key}`}
                      className={`h-9 w-9 rounded-full ${colorSet(key).dot} ${
                        station.colorKey === key ? "ring-4 ring-slate-900/40" : ""
                      }`}
                    />
                  ))}
                </div>

                <button
                  onClick={() => removeStation(station.id)}
                  className="ml-auto rounded-2xl bg-white px-5 py-3 font-medium text-red-700 shadow-sm"
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {stations.length === 0 && (
        <p className="card-surface p-6 text-board text-slate-500">
          No stations yet. Add one for each place a group can be.
        </p>
      )}
    </div>
  );
}
