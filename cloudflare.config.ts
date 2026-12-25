import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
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
        id: "00000000-0000-4000-8000-000000000001",
      }),
      VOTE_LIMIT: bindings.rateLimit({
        namespace: "68241",
        simple: { limit: 30, period: 60 },
      }),
      ACCESS_TEAM: bindings.text("" as string),
      ACCESS_AUD: bindings.text("" as string),
      ADMIN_EMAIL: bindings.text("" as string),
    },
  },
});
