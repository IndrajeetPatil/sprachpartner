import { defineConfig, devices } from "@playwright/test";

// Smoke tests use fresh browser contexts and never download a model.
const isCI = Boolean(process.env["CI"]);
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://127.0.0.1:5198/",
    trace: "retain-on-failure",
  },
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
    command: "vp build --logLevel warn && vp preview --port 5198",
    url: "http://127.0.0.1:5198/",
    reuseExistingServer: !isCI,
  },
});
