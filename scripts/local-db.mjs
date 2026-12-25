import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const id = readFileSync("cloudflare.config.ts", "utf8").match(/\bid:\s*"([0-9a-f-]{36})"/i)?.[1];
if (!id) throw Error("请检查 DB 的 id 配置");
execFileSync("cf", ["d1", "migrations", "apply", id, "--local"], {
  stdio: "inherit",
});
