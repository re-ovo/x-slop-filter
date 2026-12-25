import { createRoot } from "react-dom/client";
import { useCallback, useEffect, useState } from "react";
import type { Review, Manual, Post } from "../src/score";
import "./style.css";

const status = { normal: "正常", warn: "可疑", fold: "折叠", hide: "屏蔽" };
const manual = { auto: "自动判断", allowed: "白名单", blocked: "黑名单" };
const filters = ["全部账号", "待复核", "已屏蔽", "白名单"] as const;

type Log = {
  id: number;
  actor: string;
  manual: Manual;
  updated: number;
  note: string;
};

type Data = { actor: string; accounts: Review[] };

type Detail = { posts: Post[]; logs: Log[] };

function date(ts: number) {
  return new Date(ts).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

async function api<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(
    "/api/admin/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!res.headers.get("Content-Type")?.includes("application/json"))
    throw Error("请登录 Cloudflare Access 后重试");
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "加载失败");
  return data;
}

function Badge({ a }: { a: Review }) {
  return (
    <span className={"badge " + a.level}>
      {a.manual === "auto" ? status[a.level] : "手动" + (a.manual === "allowed" ? "放行" : "屏蔽")}
    </span>
  );
}

function Dialog({ close, children }: { close: () => void; children: React.ReactNode }) {
  return (
    <dialog
      ref={(d) => {
        if (d && !d.open) d.showModal();
      }}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section>
        <button className="close" aria-label="关闭" onClick={close}>
          ×
        </button>
        {children}
      </section>
    </dialog>
  );
}

function Editor({
  initial,
  close,
  saved,
}: {
  initial: string;
  close: () => void;
  saved: () => void;
}) {
  const [name, setName] = useState(initial);
  const uid = name.trim();
  const [detail, setDetail] = useState<Detail>();
  const [action, setAction] = useState<Manual>();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const valid = /^[1-9]\d{0,19}$/.test(uid);

  useEffect(() => {
    if (!valid) return;
    let alive = true;
    const timer = setTimeout(
      () =>
        api<Detail>("accounts/" + uid)
          .then((d) => {
            if (alive) setDetail(d);
          })
          .catch((e) => {
            if (alive) setError(e.message);
          }),
      initial ? 0 : 300,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [uid, valid, initial]);

  async function submit() {
    if (!valid || !action || saving) return;
    setSaving(true);
    try {
      await api("override", { uid, manual: action, note });
      saved();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <Dialog close={close}>
      <h2>{initial ? "ID " + initial : "管理账号"}</h2>
      {initial ? (
        <a href={"https://x.com/i/user/" + initial} target="_blank" rel="noreferrer">
          查看 X 主页 ↗
        </a>
      ) : (
        <input
          aria-label="数字 ID"
          value={name}
          placeholder="输入作者数字 ID"
          inputMode="numeric"
          autoFocus
          onChange={(e) => {
            setName(e.target.value);
            setDetail(undefined);
            setError("");
          }}
        />
      )}
      <h3>人工决定</h3>
      <div className="choices">
        {(["blocked", "allowed", "auto"] as const).map((m) => (
          <button key={m} aria-pressed={action === m} onClick={() => setAction(m)}>
            {manual[m]}
          </button>
        ))}
      </div>
      <p>白名单同时放行作者和单条内容。选择自动判断后重新按社区评分过滤。</p>
      <input
        placeholder="操作备注（可选）"
        aria-label="操作备注"
        maxLength={200}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      <button className="primary save" disabled={!valid || !action || saving} onClick={submit}>
        {saving ? "保存中…" : "保存决定"}
      </button>
      {detail && (
        <>
          <h3>近期反馈</h3>
          {!detail.posts.length && <p>暂无反馈记录</p>}
          {detail.posts.map((p) => (
            <div className="record" key={p.post}>
              <a target="_blank" rel="noreferrer" href={"https://x.com/i/status/" + p.post}>
                {p.post} ↗
              </a>
              <small>
                {p.bad} 举报 / {p.good} 正常
              </small>
            </div>
          ))}
          <h3>操作历史</h3>
          {!detail.logs.length && <p>暂无人工操作</p>}
          {detail.logs.map((l) => (
            <div key={l.id} className="record">
              <b>
                {manual[l.manual]} {l.note}
              </b>
              <small>
                {l.actor} · {date(l.updated)}
              </small>
            </div>
          ))}
        </>
      )}
    </Dialog>
  );
}

function App() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const [tab, setTab] = useState(0);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<string>();
  const [help, setHelp] = useState(false);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(true);

  const load = useCallback(
    () =>
      api<Data>("accounts")
        .then((result) => {
          setData(result);
          setPage(0);
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setBusy(false)),
    [],
  );

  function reload() {
    setBusy(true);
    setError("");
    void load();
  }

  useEffect(() => {
    void load();
  }, [load]);

  const all = data?.accounts || [];
  const groups = [
    all,
    all.filter((a) => a.level === "warn" || a.level === "fold"),
    all.filter((a) => a.level === "hide"),
    all.filter((a) => a.manual === "allowed"),
  ];
  const matches = groups[tab].filter(
    (a) =>
      a.uid.includes(search.trim()) ||
      a.handle.toLowerCase().includes(search.trim().replace(/^@/, "").toLowerCase()),
  );

  return (
    <>
      <header>
        <nav>
          <div className="logo">
            <svg viewBox="0 0 36 36" width="36" height="36">
              <rect width="36" height="36" rx="11" fill="#106853" />
              {[12, 18, 24].map((y) => (
                <path
                  key={y}
                  d={"M7 " + y + " c8 4 14 -7 22 -3"}
                  stroke="#fff"
                  fill="none"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              ))}
            </svg>
            Slop Filter
          </div>
          <div className="space" />
          <button onClick={() => setHelp(true)}>过滤规则</button>
        </nav>
      </header>
      <main>
        <div className="lead">
          <div>
            <small className="eyebrow">
              <i />
              {data?.actor === "local" ? "本地开发" : data?.actor || "管理控制台"}
            </small>
            <h1>社区审核</h1>
            <p>查看最近 90 天的反馈，管理时间线与回复中的过滤规则。</p>
          </div>
          <button disabled={!data} className="primary" onClick={() => setEditing("")}>
            ＋ 管理账号
          </button>
        </div>
        {error && (
          <div className="notice" role="alert">
            {error} <a href="/api/admin/login">管理员登录</a> <button onClick={reload}>重试</button>
          </div>
        )}
        <div className="stats">
          {filters.map((f, i) => (
            <button
              key={f}
              aria-pressed={i === tab}
              onClick={() => {
                setTab(i);
                setPage(0);
              }}
            >
              <span>
                <i />
                {f}
              </span>
              <strong>{data ? groups[i].length : "—"}</strong>
            </button>
          ))}
        </div>
        <div className="list">
          <div className="tools">
            <h2>{filters[tab]}</h2>
            <div className="space" />
            <input
              type="search"
              placeholder="搜索用户名或 ID"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
            <button className="refresh" aria-label="刷新" disabled={busy} onClick={reload}>
              ↻
            </button>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "账号",
                    "举报 / 正常",
                    "涉及内容",
                    "举报天数",
                    "Wilson 评分",
                    "当前状态",
                    "最近更新",
                    "",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matches.slice(page * 20, page * 20 + 20).map((a) => (
                  <tr key={a.uid}>
                    <td>
                      <button className="user" onClick={() => setEditing(a.uid)}>
                        {a.handle ? "@" + a.handle : "查看账号"}
                      </button>
                      <small className="uid">{a.uid}</small>
                    </td>
                    <td>
                      {a.bad} <span>/ {a.good}</span>
                    </td>
                    <td>{a.posts} 条</td>
                    <td>{a.days} 天</td>
                    <td>
                      <div className="bar">
                        <div style={{ width: a.score + "%" }} />
                      </div>
                      {a.score.toFixed(1)}
                    </td>
                    <td>
                      <Badge a={a} />
                    </td>
                    <td>
                      <small>{date(a.updated)}</small>
                    </td>
                    <td>
                      <button className="link" onClick={() => setEditing(a.uid)}>
                        审核 →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!matches.length && (
            <div className="empty">
              <svg
                width="62"
                height="52"
                viewBox="0 0 62 52"
                fill="none"
                stroke="#52917d"
                strokeWidth="1.7"
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                <path d="M7 30 17 8h28l10 22v13H7Z" fill="#f3faf6" />
                <path d="M7 30h15q9 13 18 0h15M23 16h16M20 22h17" />
              </svg>
              <h2>
                {busy
                  ? "加载中…"
                  : error
                    ? "暂时无法读取名单"
                    : search
                      ? "没有匹配的账号"
                      : tab || all.length
                        ? "暂无相关账号"
                        : "还没有反馈"}
              </h2>
              {!busy && !error && (
                <p>
                  {search
                    ? "试试其他用户名。"
                    : tab || all.length
                      ? "符合条件的账号会显示在这里。"
                      : "安装脚本后，点击推文上的「Slop Filter · 反馈」即可提交第一票。"}
                </p>
              )}
            </div>
          )}
          <footer>
            <span>共 {matches.length} 个账号</span>
            <div className="space" />
            <button disabled={!page} onClick={() => setPage(page - 1)}>
              上一页
            </button>
            <button disabled={matches.length <= (page + 1) * 20} onClick={() => setPage(page + 1)}>
              下一页
            </button>
          </footer>
        </div>
      </main>
      {editing !== undefined && (
        <Editor
          initial={editing}
          close={() => setEditing(undefined)}
          saved={() => {
            setEditing(undefined);
            reload();
          }}
        />
      )}
      {help && (
        <Dialog close={() => setHelp(false)}>
          <h2>过滤规则</h2>
          <h3>社区投票</h3>
          <p>
            单条内容与作者独立计分。每个安装标识对每条内容保留一票，作者只计该标识最近一票。撤销后自动回退。
          </p>
          <h3>Wilson 评分</h3>
          <p>
            低于 40 正常显示，40 起提示，60 起折叠，75 起屏蔽。屏蔽作者还需要至少 15 票，举报覆盖 5
            条内容和 3 个 UTC 日期。
          </p>
          <h3>优先顺序</h3>
          <p>
            个人名单优先于管理员决定，最后采用社区规则。脚本每 30
            分钟同步一次，可在油猴菜单立即同步。
          </p>
        </Dialog>
      )}
    </>
  );
}

createRoot(document.querySelector("#root")!).render(<App />);
