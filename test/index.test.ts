import { env, exports } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { beforeAll, expect, it } from "vite-plus/test";
import { review, score } from "../src/score";

declare const TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];

const base = "http://127.0.0.1";
const uid = "1200000000000000001";
const post = "2100000000000000001";
const token = crypto.randomUUID();

const send = (path: string, body: object, origin = base) =>
  exports.default.fetch(base + "/api/" + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Filter-Token": token,
      Origin: origin,
    },
    body: JSON.stringify(body),
  });

const rules = async () =>
  (
    await (
      await exports.default.fetch(base + "/api/list")
    ).json<{ rules: Record<string, string> }>()
  ).rules;

beforeAll(async () => {
  await applyD1Migrations(env.DB, TEST_MIGRATIONS);
});

it("limits small samples and checks author evidence", () => {
  expect(score({ bad: 1, good: 0 })).toBeCloseTo(20.65, 1);
  const a = {
    bad: 15,
    good: 0,
    posts: 5,
    days: 3,
    manual: "auto" as const,
    handle: "test",
    uid,
    updated: 1,
  };
  expect(review(a).level).toBe("hide");
  expect(review({ ...a, days: 2 }).level).toBe("fold");
  expect(review({ ...a, posts: 4 }).level).toBe("fold");
  expect(review({ ...a, bad: 14 }).level).toBe("fold");
  expect(review({ ...a, manual: "allowed" }).level).toBe("normal");
});

it("rejects invalid input and unauthenticated administration", async () => {
  expect(
    (
      await send("vote", {
        uid: Number(uid),
        post,
        handle: "test",
        vote: "bad",
      })
    ).status,
  ).toBe(400);
  expect(
    (await send("admin/override", { uid, manual: "blocked" }, "https://evil.example")).status,
  ).toBe(403);
  expect((await exports.default.fetch("https://example.com/api/admin/accounts")).status).toBe(403);
});

it("consolidates renamed accounts and restores a prior opinion on undo", async () => {
  const vote = { uid, post, handle: "one", vote: "bad" };

  const stats = () => env.DB.prepare("SELECT * FROM author_stats WHERE uid=?").bind(uid).first();

  expect((await send("vote", vote)).status).toBe(200);
  await send("vote", vote);
  expect(await stats()).toMatchObject({ bad: 1, good: 0 });
  await send("vote", { ...vote, handle: "two", post: "22", vote: "good" });
  expect(await stats()).toMatchObject({ bad: 0, good: 1, handle: "two" });
  await send("vote", { ...vote, post: "22", vote: "undo" });
  expect(await stats()).toMatchObject({ bad: 1, good: 0 });
  await send("vote", { ...vote, vote: "good" });
  expect(await stats()).toMatchObject({ bad: 0, good: 1 });
});

it("keeps overrides separate, excludes expired votes, and writes an audit trail", async () => {
  const id = "98765432100";
  await env.DB.prepare("INSERT INTO accounts(uid,updated) VALUES(?,0)").bind(id).run();
  await env.DB.batch(
    Array.from({ length: 16 }, (_, i) =>
      env.DB.prepare("INSERT INTO votes VALUES(?,?,?,?,?)").bind(
        "user" + i,
        id,
        post,
        1,
        i === 15 ? 0 : Date.now(),
      ),
    ),
  );
  expect(await rules()).toMatchObject({
    [id]: "fold",
    [id + "/" + post]: "hide",
  });
  for (const manual of ["blocked", "allowed", "auto"]) {
    expect((await send("admin/override", { uid: id, manual })).status).toBe(200);
    const list = await rules();
    expect(list[id]).toBe(
      manual === "allowed" ? undefined : manual === "blocked" ? "hide" : "fold",
    );
    expect(list[id + "/" + post]).toBe(manual === "auto" ? "hide" : undefined);
  }
  expect(
    await env.DB.prepare("SELECT count(*) AS n FROM audit WHERE uid=?").bind(id).first("n"),
  ).toBe(3);
  expect(
    await env.DB.prepare("SELECT bad FROM author_stats WHERE uid=?").bind(id).first("bad"),
  ).toBe(15);
});

it("does not distribute the userscript from the Worker", async () => {
  expect((await exports.default.fetch(base + "/x-slop-filter.user.js")).status).toBe(404);
});

it("never hands the browser a stale list after a local override", async () => {
  const res = await exports.default.fetch(base + "/api/list");
  expect(res.headers.get("cache-control")).toBe("no-store");
});

it("rolls back an over-quota vote without affecting undo", async () => {
  const id = "56789012345";
  const input = { uid: id, handle: "quota", post, vote: "bad" };
  await send("vote", input);
  await env.DB.prepare("UPDATE daily SET n=60 WHERE voter IN (SELECT voter FROM votes WHERE uid=?)")
    .bind(id)
    .run();
  expect((await send("vote", { ...input, post: "444" })).status).toBe(429);
  expect(
    await env.DB.prepare("SELECT count(*) AS n FROM votes WHERE uid=?").bind(id).first("n"),
  ).toBe(1);
  expect((await send("vote", { ...input, vote: "undo" })).status).toBe(200);
});
