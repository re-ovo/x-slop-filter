import { bindings, defineConfig, triggers } from "cf/config";
import { loadEnv } from "vite-plus";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

// Production values live in .env.production, which is never committed. Other
// modes use these placeholders. db:local in package.json repeats the local ID.
const placeholders = {
  D1_ID: "00000000-0000-4000-8000-000000000001",
  ACCESS_TEAM: "",
  ACCESS_AUD: "",
  ADMIN_EMAIL: "",
};

function settings(mode?: string): typeof placeholders {
  if (mode !== "production") return placeholders;
  const env = loadEnv(mode, ".", "");
  const values = { ...placeholders };
  for (const key of Object.keys(values) as (keyof typeof values)[]) {
    const value = env[key];
    if (!value) throw Error(`Missing ${key}. Copy .env.example to .env.production and fill it in.`);
    values[key] = value;
  }
  return values;
}

export default defineConfig(({ mode }) => {
  const { D1_ID, ACCESS_TEAM, ACCESS_AUD, ADMIN_EMAIL } = settings(mode);
  return {
    worker: {
      name: "x-slop-filter",
      compatibilityDate: "2026-12-17", // Latest supported by the pinned workerd
      entrypoint,
      assets: { runWorkerFirst: ["/api/*"] },
      observability: {
        enabled: true,
        logs: { enabled: true },
        traces: { enabled: true, headSamplingRate: 0.05 },
      },
      triggers: [triggers.scheduled({ schedule: "5 0 * * *" })],
      env: {
        DB: bindings.d1({
          name: "x-slop-filter",
          id: D1_ID,
        }),
        VOTE_LIMIT: bindings.rateLimit({
          namespace: "68241",
          simple: { limit: 30, period: 60 },
        }),
        ACCESS_TEAM: bindings.text(ACCESS_TEAM),
        ACCESS_AUD: bindings.text(ACCESS_AUD),
        ADMIN_EMAIL: bindings.text(ADMIN_EMAIL),
      },
    },
  };
});
