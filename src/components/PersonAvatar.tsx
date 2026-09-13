import type { Person } from "../types";
import { usePhoto } from "../state/usePhotoCache";

const SIZES = {
  xs: "h-10 w-10 text-base",
  sm: "h-14 w-14 text-lg",
  md: "h-24 w-24 text-2xl",
  lg: "h-32 w-32 text-4xl",
  xl: "h-44 w-44 text-6xl",
} as const;

export type AvatarSize = keyof typeof SIZES;

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

type Props = {
  person: Person;
  size?: AvatarSize;
  /** Dimmed and desaturated, for a student not yet checked in. */
  muted?: boolean;
  className?: string;
};

export function PersonAvatar({
  person,
  size = "md",
  muted = false,
  className = "",
}: Props) {
  const photo = usePhoto(person.photoId);
  const base = `${SIZES[size]} rounded-full object-cover bg-slate-200 shrink-0`;
  const tone = muted ? "grayscale opacity-50" : "";

  if (photo) {
    return (
      <img
        src={photo}
        alt=""
        draggable={false}
        className={`${base} ${tone} ${className}`}
      />
    );
  }

  return (
    <div
      aria-hidden
      className={`${base} ${tone} ${className} flex items-center justify-center font-semibold text-slate-600`}
    >
      {initials(person.name)}
    </div>
  );
}
