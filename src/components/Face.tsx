import { createContext, useContext } from "react";

/**
 * Whose faces these are.
 *
 * The same screens run on the teacher's laptop, where photographs come
 * out of the store, and on a classroom device down a link, where they
 * were fetched sealed and opened with the passcode. Face reads neither
 * source directly — it reads whatever the screen around it provided,
 * and an empty map simply means initials.
 */
export const PhotoContext = createContext<Record<string, string>>({});

/** Deterministic tint per person, so a face without a photo is still
 * recognisable at a glance and does not change between renders. */
const TINTS = [
  "bg-rose-200 text-rose-900",
  "bg-sky-200 text-sky-900",
  "bg-emerald-200 text-emerald-900",
  "bg-amber-200 text-amber-900",
  "bg-violet-200 text-violet-900",
  "bg-teal-200 text-teal-900",
  "bg-orange-200 text-orange-900",
  "bg-lime-200 text-lime-900",
];

function tintFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** First two letters, which is what a child recognises fastest. */
export function initialsOf(name: string): string {
  const t = name.trim();
  const parts = t.split(/\s+/);
  if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
  return t.slice(0, 2).toUpperCase();
}

const SIZES = {
  sm: "h-9 w-9 text-[11px]",
  md: "h-14 w-14 text-base",
  lg: "h-28 w-28 text-3xl",
  xl: "h-40 w-40 text-5xl",
} as const;

/**
 * Somebody's face — their photograph if one has been added on this
 * device, otherwise their initials on a colour of their own.
 *
 * Photographs never leave the device, so this falls back rather than
 * failing: on a para phone or the board there simply are no photos, and
 * the initials carry it.
 */
export function Face({
  personId,
  name,
  size = "md",
  ring,
  dim,
}: {
  personId: string;
  name: string;
  size?: keyof typeof SIZES;
  /** Border colour, e.g. the covering adult's tint. */
  ring?: string;
  dim?: boolean;
}) {
  const photo = useContext(PhotoContext)[personId];
  const cls = `${SIZES[size]} shrink-0 overflow-hidden rounded-full border-2 object-cover ${
    dim ? "opacity-40 grayscale" : ""
  }`;
  if (photo)
    return (
      <img
        src={photo}
        alt={name}
        data-face={personId}
        style={ring ? { borderColor: ring } : undefined}
        className={`${cls} ${ring ? "" : "border-white"}`}
      />
    );
  return (
    <span
      data-face={personId}
      style={ring ? { borderColor: ring } : undefined}
      className={`${cls} ${tintFor(personId)} ${
        ring ? "" : "border-white"
      } flex items-center justify-center font-bold`}
    >
      {initialsOf(name)}
    </span>
  );
}
