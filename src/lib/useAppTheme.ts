import { useEffect } from "react";
import { usePlanStore } from "../state/usePlanStore";
import { THEME_PRESETS } from "./themes";

/**
 * Apply the chosen background to <body>: a muted preset color, or the
 * uploaded photo under a light white wash so text stays readable. The
 * print stylesheet still forces a white background, so printouts are
 * unaffected.
 */
export function useAppTheme() {
  const theme = usePlanStore((s) => s.appTheme);

  useEffect(() => {
    const body = document.body;
    if (theme?.imageData) {
      body.style.backgroundImage = `linear-gradient(rgba(255,255,255,0.82), rgba(255,255,255,0.82)), url(${theme.imageData})`;
      body.style.backgroundSize = "cover";
      body.style.backgroundAttachment = "fixed";
      body.style.backgroundPosition = "center";
      body.style.backgroundColor = "";
    } else {
      const preset = THEME_PRESETS.find(
        (t) => t.key === (theme?.preset ?? "default"),
      );
      body.style.backgroundImage = "";
      body.style.backgroundSize = "";
      body.style.backgroundAttachment = "";
      body.style.backgroundPosition = "";
      body.style.backgroundColor =
        preset && preset.key !== "default" ? preset.color : "";
    }
  }, [theme]);
}
