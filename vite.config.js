import { defineConfig } from "vite";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  // Project root is the repo root; index.html lives here.
  plugins: [tailwindcss()],
  // In dev, /api goes to the Worker running under `npm run dev:api`
  // (wrangler dev, port 8787, local D1). The Host header is kept, so the
  // Worker sees the same origin as the browser and the Origin check passes.
  server: {
    proxy: {
      "/api": { target: "http://localhost:8787", changeOrigin: false },
    },
  },
  build: {
    // Emit a clean, self-contained bundle. Vite tree-shakes JS and
    // fingerprints assets referenced through import statements.
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      // Each HTML file is a separate page (multi-page app).
      input: {
        main: resolve(__dirname, "index.html"),
        abc: resolve(__dirname, "abc/index.html"),
        "abc-task1": resolve(__dirname, "abc-task1/index.html"),
        "abc-task2": resolve(__dirname, "abc-task2/index.html"),
        "abc-bookmark": resolve(__dirname, "abc-bookmark/index.html"),
        symbols: resolve(__dirname, "symbols/index.html"),
        "symbols-task1": resolve(__dirname, "symbols-task1/index.html"),
        "symbols-task3": resolve(__dirname, "symbols-task3/index.html"),
        "symbols-task-lama": resolve(__dirname, "symbols-task-lama/index.html"),
        "symbols-bookmark": resolve(__dirname, "symbols-bookmark/index.html"),
        "sound-chart": resolve(__dirname, "sound-chart/index.html"),
        "numbers-sounds": resolve(__dirname, "numbers-sounds/index.html"),
        "numbers-sounds-task1": resolve(__dirname, "numbers-sounds-task1/index.html"),
        "numbers-sounds-task2": resolve(__dirname, "numbers-sounds-task2/index.html"),
        "numbers-sounds-task3": resolve(__dirname, "numbers-sounds-task3/index.html"),
        "numbers-sounds-bookmark": resolve(__dirname, "numbers-sounds-bookmark/index.html"),
        instructions: resolve(__dirname, "instructions/index.html"),
        "instructions-task1": resolve(__dirname, "instructions-task1/index.html"),
        "instructions-task2": resolve(__dirname, "instructions-task2/index.html"),
        "instructions-task3": resolve(__dirname, "instructions-task3/index.html"),
        "instructions-bookmark": resolve(__dirname, "instructions-bookmark/index.html"),
        adjectives: resolve(__dirname, "adjectives/index.html"),
        "adjectives-task1": resolve(__dirname, "adjectives-task1/index.html"),
        "adjectives-task2": resolve(__dirname, "adjectives-task2/index.html"),
        "adjectives-task3": resolve(__dirname, "adjectives-task3/index.html"),
        "adjectives-bookmark": resolve(__dirname, "adjectives-bookmark/index.html"),
        state: resolve(__dirname, "state/index.html"),
        "state-task1": resolve(__dirname, "state-task1/index.html"),
        "state-task2": resolve(__dirname, "state-task2/index.html"),
        "state-task3": resolve(__dirname, "state-task3/index.html"),
        "checkpoint-1": resolve(__dirname, "checkpoint-1/index.html"),
        "checkpoint-1-task1": resolve(__dirname, "checkpoint-1-task1/index.html"),
        "checkpoint-1-task2": resolve(__dirname, "checkpoint-1-task2/index.html"),
        "checkpoint-1-task3": resolve(__dirname, "checkpoint-1-task3/index.html"),
        login: resolve(__dirname, "login/index.html"),
        profile: resolve(__dirname, "profile/index.html"),
      },
    },
  },
});
