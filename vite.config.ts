import { execSync } from "node:child_process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/** Short commit + build date, shown in the app so anyone can say which
 * build they're actually looking at. */
function buildStamp(): string {
  let sha = "local";
  try {
    sha = execSync("git rev-parse --short HEAD").toString().trim();
  } catch {
    // building outside a checkout — the date alone still identifies it
  }
  const day = new Date().toISOString().slice(0, 10);
  return `${sha} · ${day}`;
}

export default defineConfig({
  // Matches the GitHub Pages path for the tatrogar/App repository.
  base: "/App/",
  define: { __BUILD_STAMP__: JSON.stringify(buildStamp()) },
  plugins: [react()],
});
