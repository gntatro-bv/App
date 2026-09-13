import type { Station } from "../../types";
import { usePhoto } from "../../state/usePhotoCache";

const SIZES = {
  sm: "h-16 w-16 text-3xl",
  md: "h-24 w-24 text-5xl",
  lg: "h-32 w-32 text-6xl",
} as const;

/** The station's uploaded picture, falling back to its emoji. */
export function StationFace({
  station,
  size = "md",
}: {
  station: Station | null;
  size?: keyof typeof SIZES;
}) {
  const photo = usePhoto(station?.photoId ?? null);
  const base = `${SIZES[size]} shrink-0 rounded-2xl object-cover`;

  if (photo) {
    return <img src={photo} alt="" draggable={false} className={base} />;
  }
  return (
    <span
      aria-hidden
      className={`${base} flex items-center justify-center leading-none`}
    >
      {station?.emoji ?? "❓"}
    </span>
  );
}
