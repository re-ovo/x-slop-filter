import { createRoot } from "react-dom/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { limits, type Review, type Manual, type Post } from "../src/score";
import { Icon, Mark, EmptyArt } from "./icons";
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
      {a.manual === "auto" && a.disputed && " · 有争议"}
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
          <Icon name="close" />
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
    all.filter((a) => a.manual === "auto" && (a.level !== "normal" || a.disputed)),
    all.filter((a) => a.level === "hide"),
    all.filter((a) => a.manual === "allowed"),
  ];
  const matches = groups[tab].filter(
    (a) =>
      a.uid.includes(search.trim()) ||
      a.handle.toLowerCase().includes(search.trim().replace(/^@/, "").toLowerCase()),
  );

  const [chosenSort, setSort] = useState<string>();
  const sort = chosenSort ?? (tab === 1 ? "bad" : "recent");
  const [mobileNav, setMobileNav] = useState(false);
  const [compact, setCompact] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);
  const authenticated = !!data;
  const icons = ["all", "review", "hide", "allow"] as const;

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileNav(false);
      if (
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.target instanceof HTMLInputElement ||
        document.querySelector("dialog[open]")
      )
        return;
      event.preventDefault();
      searchField.current?.focus();
    }

    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  if (sort === "bad") matches.sort((a, b) => b.bad - a.bad);
  if (sort === "good") matches.sort((a, b) => b.good - a.good);
  const pages = Math.max(1, Math.ceil(matches.length / 20));

  return (
    <>
      <div
        className={"workspace" + (compact ? " compact" : "") + (mobileNav ? " mobile-open" : "")}
      >
        {mobileNav && (
          <button className="scrim" aria-label="关闭导航" onClick={() => setMobileNav(false)} />
        )}
        <aside>
          <div className="brand">
            <Mark />
            Slop Filter
          </div>
          <div className="caption">社区审核</div>
          <nav aria-label="账号分类">
            {filters.map((f, i) => (
              <button
                key={f}
                aria-pressed={i === tab}
                onClick={() => {
                  setTab(i);
                  setPage(0);
                  setMobileNav(false);
                }}
              >
                <Icon name={icons[i]} size={17} />
                {f}
                <span className="count">{data ? groups[i].length : "—"}</span>
              </button>
            ))}
          </nav>
          <div className="separator" />
          <button
            className="rules"
            onClick={() => {
              setMobileNav(false);
              setHelp(true);
            }}
          >
            <Icon name="rules" size={17} />
            过滤规则
          </button>
          <div className="identity">
            <span className="avatar">
              {data?.actor === "local"
                ? "L"
                : data?.actor.slice(0, 1).toUpperCase() || <Icon name="lock" />}
            </span>
            <div>
              <strong>
                {data?.actor === "local" ? "本地开发" : authenticated ? "管理员" : "未登录"}
              </strong>
              <small>
                {data?.actor === "local" ? "localhost" : data?.actor || "Cloudflare Access"}
              </small>
            </div>
          </div>
        </aside>
        <main>
          <header>
            <button
              className="icon toggle"
              title="切换侧栏"
              aria-label="切换侧栏"
              onClick={() =>
                window.matchMedia("(max-width: 760px)").matches
                  ? setMobileNav(!mobileNav)
                  : setCompact(!compact)
              }
            >
              <Icon name="panel" size={18} />
            </button>
            <span className="crumb">社区审核</span>
            <Icon name="next" size={13} />
            <h1>{filters[tab]}</h1>
            <div className="space" />
            <button
              className="icon"
              disabled={busy}
              onClick={reload}
              aria-label="刷新"
              title="刷新"
            >
              <Icon name="refresh" />
            </button>
            <button disabled={!authenticated} className="primary" onClick={() => setEditing("")}>
              <Icon name="plus" />
              管理账号
            </button>
          </header>
          {authenticated && (
            <div className="toolbar">
              <label className="search">
                <Icon name="search" size={17} />
                <input
                  ref={searchField}
                  type="search"
                  aria-label="搜索用户名或 ID"
                  placeholder="搜索用户名或 ID"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                />
                {!search && <kbd>/</kbd>}
              </label>
              <div className="space" />
              <span className="period">
                <Icon name="calendar" />
                最近 90 天
              </span>
              <label className="sort">
                <Icon name="sort" size={14} />
                <select
                  aria-label="排序"
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="recent">最近更新</option>
                  <option value="bad">举报最多</option>
                  <option value="good">误判反馈最多</option>
                </select>
                <Icon name="down" size={13} />
              </label>
            </div>
          )}
          {error && data && (
            <div role="alert" className="notice">
              {error} <a href="/api/admin/login">重新登录</a>
            </div>
          )}
          {authenticated && (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {["账号", "状态", "举报 / 正常", "涉及内容", "举报天数", "最近更新", ""].map(
                      (h) => (
                        <th key={h}>{h}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {matches.slice(page * 20, page * 20 + 20).map((a) => (
                    <tr key={a.uid}>
                      <td>
                        <button className="user" onClick={() => setEditing(a.uid)}>
                          <span className="avatar">{a.handle[0]?.toUpperCase() || "#"}</span>
                          <span>
                            {a.handle ? "@" + a.handle : "查看账号"}
                            <small className="uid">{a.uid}</small>
                          </span>
                        </button>
                      </td>
                      <td>
                        <Badge a={a} />
                      </td>
                      <td>
                        {a.bad} <small>/ {a.good}</small>
                      </td>
                      <td>{a.posts} 条</td>
                      <td>{a.days} 天</td>
                      <td>
                        <small>{date(a.updated)}</small>
                      </td>
                      <td>
                        <button
                          className="icon"
                          aria-label={"审核 " + (a.handle || a.uid)}
                          onClick={() => setEditing(a.uid)}
                        >
                          <Icon name="next" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!matches.length && (
            <div className="empty">
              <EmptyArt />
              {error && !data ? (
                <>
                  <h2>登录社区审核后台</h2>
                  <p>通过 Cloudflare Access 验证管理员身份。</p>
                  <a className="primary" href="/api/admin/login">
                    <Icon name="lock" />
                    管理员登录
                  </a>
                  <button onClick={reload}>重新加载</button>
                </>
              ) : (
                <>
                  <h2>
                    {busy
                      ? "加载中…"
                      : search
                        ? "没有匹配的账号"
                        : ["还没有反馈", "没有待复核的账号", "暂无屏蔽账号", "白名单为空"][tab]}
                  </h2>
                  {!busy && (
                    <>
                      <p>
                        {search
                          ? "试试其他用户名或数字 ID。"
                          : [
                              "在 X 帖子右上角点击漏斗图标，提交第一条反馈。",
                              "需要复核的账号会显示在这里。",
                              "手动屏蔽的账号会显示在这里。",
                              "手动放行的账号会显示在这里。",
                            ][tab]}
                      </p>
                      {search ? (
                        <button
                          className="secondary"
                          onClick={() => {
                            setSearch("");
                            setPage(0);
                          }}
                        >
                          清除搜索
                        </button>
                      ) : (
                        <button className="secondary" onClick={() => setHelp(true)}>
                          <Icon name="rules" />
                          查看过滤规则
                        </button>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          )}
          {authenticated && (
            <footer>
              <span>共 {matches.length} 个账号</span>
              <div className="space" />
              <span>
                {page + 1} / {pages}
              </span>
              <button
                className="icon"
                aria-label="上一页"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                <Icon name="prev" />
              </button>
              <button
                className="icon"
                aria-label="下一页"
                disabled={page + 1 >= pages}
                onClick={() => setPage(page + 1)}
              >
                <Icon name="next" />
              </button>
            </footer>
          )}
        </main>
      </div>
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
            单条内容与作者独立计票。每个安装标识对每条内容保留一票，作者只计该标识最近一票。撤销后自动回退。
          </p>
          <h3>自动处理</h3>
          <p>
            {limits.warn} 人举报起提示。单条内容满 {limits.post} 人举报后折叠；作者需要{" "}
            {limits.author.voters} 人举报，并覆盖 {limits.author.posts} 条内容和{" "}
            {limits.author.days} 个 UTC 日期。屏蔽只能由管理员决定。
          </p>
          <h3>误判反馈</h3>
          <p>
            “正常内容”达到 {limits.dispute.votes} 票且占比不低于 {limits.dispute.share * 100}%
            时降低一级，并将作者列入待复核；不少于举报数时恢复正常显示。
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
