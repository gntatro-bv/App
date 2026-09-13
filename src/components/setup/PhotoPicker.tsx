import { useRef, useState } from "react";
import type { Person } from "../../types";
import { downscale } from "../../lib/photos";
import { useClassStore } from "../../state/useClassStore";
import { PersonAvatar } from "../PersonAvatar";

export function PhotoPicker({ person }: { person: Person }) {
  const setPersonPhoto = useClassStore((s) => s.setPersonPhoto);
  const clearPersonPhoto = useClassStore((s) => s.clearPersonPhoto);
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File) => {
    setError(null);
    try {
      const dataUrl = await downscale(file);
      await setPersonPhoto(person.id, dataUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not use that photo.");
    }
  };

  return (
    <div className="flex items-center gap-3">
      <PersonAvatar person={person} size="sm" />
      <div className="flex flex-col gap-1">
        <div className="flex gap-2">
          <button
            onClick={() => inputRef.current?.click()}
            className="rounded-xl bg-slate-100 px-4 py-2 font-medium"
          >
            {person.photoId ? "Replace photo" : "Add photo"}
          </button>
          {person.photoId && (
            <button
              onClick={() => void clearPersonPhoto(person.id)}
              className="rounded-xl bg-slate-100 px-4 py-2 font-medium text-red-700"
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
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onFile(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
