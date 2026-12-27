import { defineConfig } from "@playwright/test";
export default defineConfig({
  timeout: 60000,
  workers: 3,
  expect: { timeout: 6500 },
  use: {
    baseURL: "http://127.0.0.1:4173/wordpop/",
    // Cached responses would bypass request interception; one test opts in.
    serviceWorkers: "block",
  },
  projects: (["chromium", "webkit"] as const).flatMap((browserName) =>
    [1280, 360].map((width) => ({
      name: browserName + width,
      use: { browserName, viewport: { width, height: 840 } },
    })),
  ),
  webServer: {
    command: "npm run preview -- --host 127.0.0.1",
    url: "http://127.0.0.1:4173/wordpop/",
    reuseExistingServer: true,
  },
});
