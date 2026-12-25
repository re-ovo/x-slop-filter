import { build } from "esbuild";
import { releaseConfig } from "./release.mjs";

const release = process.argv.includes("--release");

const { version, origin } = release
  ? releaseConfig(process.env.GITHUB_REF_NAME, process.env.SLOP_API_ORIGIN)
  : { version: "0.0.0", origin: "http://127.0.0.1:5173" };

const header = `// ==UserScript==
// @name         Slop Filter${release ? "" : " (Local)"}
// @namespace    https://github.com/re-ovo/x-slop-filter
// @version      ${version}
// @description  本地过滤 X 时间线与回复，参与社区反馈
// @match        https://x.com/*
// @match        https://www.x.com/*
// @match        https://twitter.com/*
// @sandbox      JavaScript
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @connect      ${new URL(origin).hostname}
// @run-at       document-idle
// @noframes
// ==/UserScript==`;

await build({
  entryPoints: ["userscript/index.ts"],
  bundle: true,
  format: "iife",
  target: "es2022",
  charset: "utf8",
  minify: false,
  define: { SLOP_API_ORIGIN: JSON.stringify(origin) },
  outfile: (process.env.SLOP_TEST_OUTPUT ?? "dist") + "/slop-filter.user.js",
  banner: { js: header },
});
