import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    ignorePatterns: ["node_modules/**", ".cloudflare/**", ".wrangler/**", "dist/**", "bun.lock"],
    printWidth: 100,
    useTabs: false,
    tabWidth: 2,
    semi: true,
    singleQuote: false,
    trailingComma: "all",
    endOfLine: "lf",
  },
  lint: {
    ignorePatterns: ["node_modules/**", ".cloudflare/**", ".wrangler/**", "dist/**"],
    plugins: ["typescript", "unicorn", "oxc", "react", "vitest"],
    categories: { correctness: "error", suspicious: "warn" },
    rules: {
      "react/react-in-jsx-scope": "off",
      "typescript/no-explicit-any": "error",
      "typescript/consistent-type-imports": "error",
      "no-debugger": "error",
    },
  },
  plugins: [cloudflare()],
  server: { host: "127.0.0.1", strictPort: true },
});
