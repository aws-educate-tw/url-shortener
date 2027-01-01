import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "./tests",
  testMatch: "layout.spec.mjs",
  outputDir: "build/playwright",
  workers: 1,
  use: { baseURL, timezoneId: "UTC", reducedMotion: "reduce" },
  webServer: {
    command:
      "pnpm exec vite preview --host 127.0.0.1 --port 4173 --strictPort --outDir build/client",
    url: baseURL,
  },
});
