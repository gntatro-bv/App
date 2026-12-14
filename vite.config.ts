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
  // Where the built app will be served from, as a URL path.
  //
  // It has to be configurable, not baked in, because the same source now
  // ships to three places that disagree about it:
  //  - GitHub Pages serves a project site under the REPO's name, so the
  //    default matches a repo called "App". Move the repo to another
  //    account or rename it and this is the one thing that has to follow,
  //    or every script and stylesheet 404s on a page that still loads.
  //  - the desktop build opens index.html off the disk, where a path
  //    starting "/" means the root of the filesystem — absolute paths
  //    there give a blank window, so it passes "./".
  //  - the e2e suites preview at /App/, which the default keeps true.
  base: process.env.APP_BASE ?? "/App/",
  define: { __BUILD_STAMP__: JSON.stringify(buildStamp()) },
  plugins: [react()],
});
