import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Matches the GitHub Pages path for the tatrogar/App repository.
  base: "/App/",
  plugins: [react()],
});
