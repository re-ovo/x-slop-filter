import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [cloudflareTest({ config: true })],
  define: {
    TEST_MIGRATIONS: JSON.stringify(await readD1Migrations("migrations")),
  },
});
