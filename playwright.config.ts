import { defineConfig, devices } from "@playwright/test";

// Smoke tests only: they never download a model, so they run anywhere.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  reporter: process.env["CI"] === undefined ? "list" : "github",
  use: { baseURL: "http://127.0.0.1:5189/" },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // A software WebGPU adapter, so the start button is enabled.
        launchOptions: { args: ["--enable-unsafe-webgpu"] },
      },
    },
  ],
  webServer: {
    command: "vp build --logLevel warn && vp preview",
    url: "http://127.0.0.1:5189/",
    reuseExistingServer: process.env["CI"] === undefined,
  },
});
