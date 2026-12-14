import { defineConfig, devices } from "@playwright/test";

const databaseUrl = process.env.RAHYAR_TEST_DATABASE_URL;
const password = process.env.RAHYAR_TEST_DEMO_PASSWORD;
const sessionSecret = process.env.RAHYAR_TEST_SESSION_SECRET;

if (!databaseUrl || !password || !sessionSecret || sessionSecret.length < 32) {
  throw new Error("Set RAHYAR_TEST_DATABASE_URL, RAHYAR_TEST_DEMO_PASSWORD, and RAHYAR_TEST_SESSION_SECRET for an isolated seeded database");
}

const frontend = "http://127.0.0.1:5178";
const backend = "http://127.0.0.1:3018";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL: frontend,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" } },
  ],
  webServer: [
    {
      command: "npm run dev:api",
      url: `${backend}/api/v1/health/`,
      env: {
        DATABASE_URL: databaseUrl,
        SESSION_SECRET: sessionSecret,
        NODE_ENV: "test",
        PORT: "3018",
        HOST: "127.0.0.1",
      },
    },
    {
      command: "npm run dev --workspace frontend -- --port 5178 --strictPort",
      url: frontend,
      env: { RAHYAR_API_PROXY: backend },
    },
  ],
});
