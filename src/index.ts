import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { identity } from "./auth";
import { limits, postLevel, review, type Account, type Post } from "./score";

type Input = {
  uid: string;
  handle: string;
  vote: string;
  post: string;
  manual: string;
  note?: string;
};

const app = new Hono<{ Bindings: Env; Variables: { actor: string } }>();

const validId = (v: unknown): v is string => typeof v === "string" && /^[1-9]\d{0,19}$/.test(v);

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  if (err.message.includes("daily_quota")) return c.json({ error: "已达每日 60 次反馈上限" }, 429);
  console.error(JSON.stringify({ path: c.req.path, error: err.name }));
  return c.json({ error: "服务器暂不可用" }, 500);
});

app.use(
  "/api/*",
  bodyLimit({
    maxSize: 2048,
    onError: (c) => c.json({ error: "请求过大" }, 413),
  }),
);

app.use("/api/*", async (c, next) => {
  if (c.req.path !== "/api/list") c.header("Cache-Control", "no-store");
  if (c.req.method === "POST") {
    if (c.req.header("content-type")?.split(";")[0] !== "application/json")
      return c.json({ error: "请提交 JSON" }, 415);
    const data = await c.req.json<Input>().catch(() => null);
    if (!data || !validId(data.uid)) return c.json({ error: "账号格式无效" }, 400);
  }
  await next();
});

app.post("/api/vote", async (c) => {
  const { uid, handle, post, vote } = await c.req.json<Input>();
  const token = c.req.header("X-Filter-Token");
  if (
    !token ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)
  )
    return c.json({ error: "安装标识无效" }, 401);
  if (
    typeof handle !== "string" ||
    !/^[A-Za-z0-9_]{1,15}$/.test(handle) ||
    !validId(post) ||
    post === uid ||
    !["bad", "good", "undo"].includes(vote)
  )
    return c.json({ error: "投票参数无效" }, 400);
  const now = Date.now(),
    day = Math.floor(now / 86400000);
  const voter = await digest(token);
  const ip = c.req.header("CF-Connecting-IP") || "local";
  if (!(await c.env.VOTE_LIMIT.limit({ key: ip })).success)
    return c.json({ error: "提交频繁，请稍后再试" }, 429);
  const db = c.env.DB;
  if (vote === "undo") {
    await db
      .prepare("DELETE FROM votes WHERE uid=? AND post=? AND voter=?")
      .bind(uid, post, voter)
      .run();
  } else {
    await db.batch([
      db
        .prepare("INSERT INTO daily VALUES(?,?,1) ON CONFLICT(day,voter) DO UPDATE SET n=n+1")
        .bind(day, voter),
      db
        .prepare(
          "INSERT INTO accounts(uid,handle,updated) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET updated=excluded.updated,handle=excluded.handle",
        )
        .bind(uid, handle, now),
      db
        .prepare(
          "INSERT INTO votes(voter,uid,post,bad,updated) VALUES(?,?,?,?,?) ON CONFLICT(voter,uid,post) DO UPDATE SET bad=excluded.bad,updated=excluded.updated",
        )
        .bind(voter, uid, post, vote === "bad" ? 1 : 0, now),
    ]);
  }
  return c.json({ ok: true });
});

app.get("/api/list", async (c) => {
  const key = new Request(new URL("/api/list", c.req.url));
  const cache = caches.default;
  if (!import.meta.env.DEV) {
    const hit = await cache.match(key);
    if (hit) {
      const response = new Response(hit.body, hit);
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
  }
  const db = c.env.DB;
  const [authors, posts] = await db.batch([
    db
      .prepare("SELECT * FROM author_stats WHERE manual='blocked' OR (manual='auto' AND bad>=?)")
      .bind(limits.warn),
    db
      .prepare(
        "SELECT p.* FROM post_stats p JOIN accounts a USING(uid) WHERE a.manual='auto' AND p.bad>=?",
      )
      .bind(limits.warn),
  ]);
  const rules: Record<string, string> = Object.create(null);
  for (const row of authors.results) {
    const a = review(row as Account);
    if (a.level !== "normal") rules[a.uid] = a.level;
  }
  for (const row of posts.results) {
    const p = row as Post;
    const l = postLevel(p);
    if (l !== "normal") rules[p.uid + "/" + p.post] = l;
  }
  const res = Response.json(
    { rules, updated: Date.now() },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
  if (!import.meta.env.DEV) c.executionCtx.waitUntil(cache.put(key, res.clone()));
  res.headers.set("Cache-Control", "no-store");
  return res;
});

app.use("/api/admin/*", async (c, next) => {
  if (c.req.method !== "GET" && c.req.header("Origin") !== new URL(c.req.url).origin)
    return c.json({ error: "来源不匹配" }, 403);
  const actor = await identity(c.req.raw, c.env);
  if (!actor) return c.json({ error: "需要管理员授权，请检查 Cloudflare Access 配置" }, 403);
  c.set("actor", actor);
  await next();
});

app.get("/api/admin/login", (c) => c.redirect("/"));

app.get("/api/admin/accounts", async (c) => {
  const db = c.env.DB;
  const { results } = await db
    .prepare("SELECT * FROM author_stats WHERE bad+good>0 OR manual!='auto' ORDER BY updated DESC")
    .all<Account>();
  return c.json({ actor: c.get("actor"), accounts: results.map(review) });
});

app.get("/api/admin/accounts/:uid", async (c) => {
  const h = c.req.param("uid");
  if (!validId(h)) return c.json({ error: "无效账号" }, 400);
  const db = c.env.DB;
  const [posts, logs] = await db.batch([
    db.prepare("SELECT * FROM post_stats WHERE uid=? ORDER BY updated DESC LIMIT 50").bind(h),
    db.prepare("SELECT * FROM audit WHERE uid=? ORDER BY id DESC LIMIT 30").bind(h),
  ]);
  return c.json({ posts: posts.results, logs: logs.results });
});

app.post("/api/admin/override", async (c) => {
  const { uid, manual, note = "" } = await c.req.json<Input>();
  if (
    !["auto", "blocked", "allowed"].includes(manual) ||
    typeof note !== "string" ||
    note.length > 200
  )
    return c.json({ error: "操作或备注无效" }, 400);
  const db = c.env.DB,
    h = uid,
    now = Date.now();
  await db.batch([
    db
      .prepare(
        "INSERT INTO accounts(uid,manual,updated) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET manual=excluded.manual,updated=excluded.updated",
      )
      .bind(h, manual, now),
    db
      .prepare("INSERT INTO audit(actor,uid,manual,note,updated) VALUES(?,?,?,?,?)")
      .bind(c.get("actor"), h, manual, note.trim(), now),
  ]);
  if (!import.meta.env.DEV)
    await caches.default.delete(new Request(new URL("/api/list", c.req.url)));
  return c.json({ ok: true });
});

export default {
  fetch: app.fetch,
  async scheduled(_event, env) {
    const db = env.DB;
    await db.batch([
      db.prepare("DELETE FROM votes WHERE updated <= (unixepoch()-90*86400)*1000"),
      db.prepare("DELETE FROM daily WHERE day < unixepoch()/86400"),
      db.prepare(
        "DELETE FROM accounts WHERE manual='auto' AND NOT EXISTS(SELECT 1 FROM votes WHERE votes.uid=accounts.uid)",
      ),
    ]);
  },
} satisfies ExportedHandler<Env>;
