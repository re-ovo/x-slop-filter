import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { releaseConfig } from "./release.mjs";

const endpoint = "https://filter.example.org";

for (const tag of ["main", "v01.2.3", "v1.2", "v1.2.3-beta", "v1.2.3\n//"]) {
  assert.throws(() => releaseConfig(tag, endpoint));
}

for (const url of [
  undefined,
  "",
  "http://test.org",
  "https://127.0.0.1",
  endpoint + "/api",
  endpoint + "?key=x",
]) {
  assert.throws(() => releaseConfig("v1.2.3", url));
}

// Build in a temporary directory so tests cannot replace a local or release build.
const output = mkdtempSync(join(tmpdir(), "slop-test-"));

try {
  execFileSync("bun", ["scripts/bundle.mjs", "--release"], {
    env: {
      ...process.env,
      GITHUB_REF_NAME: "v1.2.3",
      SLOP_API_ORIGIN: endpoint,
      SLOP_TEST_OUTPUT: output,
    },
  });
  const script = readFileSync(join(output, "slop-filter.user.js"), "utf8");
  assert.match(script, /^\/\/ ==UserScript==/);
  assert.match(script, /@version\s+1\.2\.3\n/);
  assert.match(script, /@connect\s+filter\.example\.org\n/);
  assert.ok(script.includes(endpoint));
  assert.doesNotMatch(script, /127\.0\.0\.1|SLOP_API_ORIGIN|@downloadURL|@updateURL/);
  console.log("Release metadata and configuration checks passed");
} finally {
  rmSync(output, { recursive: true, force: true });
}
