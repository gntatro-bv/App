import { useEffect, useState } from "react";
import { Home } from "./components/Home";
import { MeetingBoard } from "./components/meeting/MeetingBoard";
import { RotationRunner } from "./components/rotations/RotationRunner";
import { RotationEditor } from "./components/rotations/RotationEditor";
import { Setup } from "./components/setup/Setup";
import { usePhotoCache } from "./state/usePhotoCache";
import { useTodayStore } from "./state/useTodayStore";

function getRoute(): string {
  return window.location.hash.replace(/^#/, "") || "/";
}

export default function App() {
  const [route, setRoute] = useState(getRoute());
  const loadPhotos = usePhotoCache((s) => s.loadAll);
  const ensureToday = useTodayStore((s) => s.ensureToday);

  useEffect(() => {
    const onHash = () => {
      setRoute(getRoute());
      // Hash routing never reloads the document, so without this the board opens
      // at whatever scroll position the previous screen was left at — landing a
      // class halfway down the roster.
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  useEffect(() => {
    // The board is left running overnight, so the rollover has to be caught on
    // wake as well as on load.
    ensureToday();
    const onVisible = () => {
      if (document.visibilityState === "visible") ensureToday();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [ensureToday]);

  if (route.startsWith("/meeting")) return <MeetingBoard />;
  if (route.startsWith("/rotations/edit")) return <RotationEditor />;
  if (route.startsWith("/rotations")) return <RotationRunner />;
  if (route.startsWith("/setup")) return <Setup />;
  return <Home />;
}

export function navigate(path: string): void {
  window.location.hash = path;
}
