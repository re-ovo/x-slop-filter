import { selector, resolveAuthor } from "./author";
import type { Level } from "../src/score";

declare const SLOP_API_ORIGIN: string;

const origin = SLOP_API_ORIGIN;
const interval = 30 * 60 * 1000;
const install = GM_getValue<string>("token") || crypto.randomUUID();
GM_setValue("token", install);

type Snapshot = { rules: Record<string, Level>; synced: number };

type Personal = Record<string, "allowed" | "blocked">;

let personal = GM_getValue<Personal>("personal", {});
let snapshot = GM_getValue<Snapshot>("snapshot", { rules: {}, synced: 0 });
const opened = new Set<string>();
const votes: Record<string, string> = Object.create(null);

function request<T>(path: string, data?: object): Promise<T> {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: data ? "POST" : "GET",
      url: origin + path,
      anonymous: true,
      timeout: 12000,
      headers: data ? { "Content-Type": "application/json", "X-Filter-Token": install } : {},
      data: data ? JSON.stringify(data) : undefined,
      onload(res) {
        try {
          const json = JSON.parse(res.responseText);
          if (res.status !== 200) throw Error(json.error || "服务不可用");
          resolve(json);
        } catch (e) {
          reject(e);
        }
      },
      ontimeout: () => reject(Error("请求超时")),
      onerror: () => reject(Error("连接失败，请检查 Slop Filter 服务")),
    });
  });
}

function toast(message: string) {
  document.querySelector("#xsf-toast")?.remove();
  const t = document.createElement("div");
  t.id = "xsf-toast";
  t.textContent = message;
  t.setAttribute("role", "status");
  document.body.append(t);
  setTimeout(() => t.remove(), 3200);
}

let syncing = false;

async function sync(force = false) {
  if (syncing) return;
  const persisted = GM_getValue<Snapshot>("snapshot", snapshot);
  if (persisted.synced > snapshot.synced) {
    snapshot = persisted;
    scan();
  }
  if (!force && Date.now() - snapshot.synced < interval) return;
  syncing = true;
  try {
    const body = await request<{ rules: Snapshot["rules"] }>(
      force ? "/api/list?sync=" + Date.now() : "/api/list",
    );
    if (!body.rules || typeof body.rules !== "object") throw Error();
    snapshot = { rules: body.rules, synced: Date.now() };
    GM_setValue("snapshot", snapshot);
    scan();
    if (force) toast("Slop Filter · 名单已更新");
  } catch {
    if (force || !snapshot.synced) toast("Slop Filter · 同步失败，保留本地规则");
  } finally {
    syncing = false;
  }
}

const css = document.createElement("style");
css.textContent = `
.xsf-off > :not(.xsf-bar){display:none!important}
.xsf-bar,#xsf-menu,#xsf-toast{font:13px/1.5 -apple-system,BlinkMacSystemFont,sans-serif;box-sizing:border-box}
.xsf-bar{position:relative;z-index:2;display:flex;align-items:center;gap:8px;justify-content:flex-end;color:#778a96;padding:2px 12px}
.xsf-bar.xsf-note{padding:9px 14px;background:#82989e10;flex-wrap:wrap}
.xsf-bar span{margin-right:auto}
.xsf-bar button,#xsf-menu button{color:inherit;border:0;background:transparent;font:inherit;cursor:pointer;padding:3px 8px;border-radius:7px}
.xsf-bar button:hover,#xsf-menu button:hover{background:#0e998d16;color:#109d8e}
#xsf-menu,#xsf-toast{position:fixed;z-index:2147483646;border-radius:15px;box-shadow:0 6px 32px #06192636}
#xsf-menu{width:218px;background:#fff;color:#1d3238;display:grid;padding:9px;border:1px solid #8798a531}
#xsf-menu button{padding:9px;text-align:left;font-size:14px}
#xsf-menu strong{padding:5px 9px;color:#148377;overflow-wrap:anywhere}
#xsf-toast{background:#122a2c;color:white;left:50%;transform:translateX(-50%);bottom:64px;padding:12px 20px}
@media(prefers-color-scheme:dark){#xsf-menu{background:#18242c;color:#eef6fa}}
`;
document.head.append(css);

function button(label: string, click: (b: HTMLButtonElement) => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.isTrusted) click(b);
  });
  return b;
}

let menu: HTMLDivElement | undefined;

function close() {
  menu?.remove();
  menu = undefined;
}

document.addEventListener(
  "pointerdown",
  (e) => {
    if (!menu?.contains(e.target as Node)) close();
  },
  true,
);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") close();
});

window.addEventListener("scroll", close, true);

function edit(handle: string, state: Personal[string] | "auto") {
  personal = GM_getValue<Personal>("personal", {});
  if (state === "auto") delete personal[handle];
  else personal[handle] = state;
  GM_setValue("personal", personal);
  for (const id of opened) if (id.startsWith(handle + "/")) opened.delete(id);
  close();
  scan();
}

function feedback(b: HTMLElement, handle: string, post: string, uid?: string) {
  close();
  menu = document.createElement("div");
  menu.id = "xsf-menu";
  const h = document.createElement("strong");
  h.textContent = "@" + handle;
  menu.append(h);
  const key = uid || "@" + handle,
    id = key + "/" + post;
  const info = document.createElement("small");
  info.textContent = uid ? "ID " + uid : "未识别数字 ID，仅限本地过滤";
  info.style.padding = "0 9px 6px";
  menu.append(info);
  if (uid)
    menu.append(
      button("复制作者 ID", async () => {
        close();
        try {
          await navigator.clipboard.writeText(uid);
          toast("已复制作者 ID");
        } catch {
          prompt("作者 ID", uid);
        }
      }),
    );
  if (uid)
    for (const [vote, label] of [
      ["bad", "AI 垃圾内容"],
      ["good", "正常内容"],
      ["undo", "撤销本条反馈"],
    ]) {
      menu.append(
        button(label, async () => {
          close();
          try {
            await request("/api/vote", { uid, handle, post, vote });
            votes[id] = vote === "undo" ? "" : label;
            scan();
            toast(vote === "undo" ? "已撤销反馈" : "反馈已记录 · " + label);
          } catch (e) {
            toast(e instanceof Error ? e.message : "提交失败");
          }
        }),
      );
    }
  menu.append(
    button("仅自己屏蔽此作者", () => edit(key, "blocked")),
    button("始终显示此作者", () => edit(key, "allowed")),
  );
  if (Object.hasOwn(personal, key)) menu.append(button("恢复社区设置", () => edit(key, "auto")));
  document.body.append(menu);
  const pos = b.getBoundingClientRect();
  menu.style.left =
    Math.max(6, Math.min(pos.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 6)) + "px";
  menu.style.top =
    Math.max(6, Math.min(pos.bottom + 4, innerHeight - menu.offsetHeight - 6)) + "px";
}

const severity: Record<Level, number> = {
  normal: 0,
  warn: 1,
  fold: 2,
  hide: 3,
};

function rule(key: string): Level {
  const l = snapshot.rules[key];
  return Object.hasOwn(snapshot.rules, key) && Object.hasOwn(severity, l) ? l : "normal";
}

function apply(article: HTMLElement) {
  const old = article.querySelector<HTMLElement>(":scope > .xsf-bar");
  const author = resolveAuthor(article);
  if (!author) {
    old?.remove();
    article.classList.remove("xsf-off");
    return;
  }
  const { handle, post, uid } = author;
  const key = uid || "@" + handle,
    id = key + "/" + post;
  const state = Object.hasOwn(personal, key) ? personal[key] : "auto";
  const authorLevel = rule(key),
    single = rule(id);
  const byPost = severity[single] > severity[authorLevel];
  const l =
    state === "blocked" ? "hide" : state === "allowed" ? "normal" : byPost ? single : authorLevel;
  const collapsed = (l === "hide" || l === "fold") && !opened.has(id);
  const version = [id, handle, state, l, collapsed, byPost, votes[id]].join(":");
  article.classList.toggle("xsf-off", collapsed);
  if (old?.dataset.version === version) return;
  const bar = document.createElement("div");
  bar.className = "xsf-bar";
  bar.dataset.version = version;
  bar.addEventListener("click", (e) => e.stopPropagation());
  if (l !== "normal" || state === "allowed" || votes[id]) {
    bar.classList.add("xsf-note");
    const label = document.createElement("span");
    const reason =
      state === "blocked"
        ? "个人屏蔽"
        : state === "allowed"
          ? "个人白名单"
          : l === "normal"
            ? ""
            : (byPost ? "本条内容" : "作者") +
              { warn: " · 可疑", fold: " · 已标记", hide: " · 屏蔽名单" }[l];
    label.textContent = ["@" + handle, reason, votes[id] ? "已反馈 · " + votes[id] : ""]
      .filter(Boolean)
      .join("  ");
    bar.append(label);
  }
  if (l === "hide" || l === "fold")
    bar.append(
      button(collapsed ? "展开" : "收起", () => {
        if (collapsed) opened.add(id);
        else opened.delete(id);
        apply(article);
      }),
    );
  bar.append(button("Slop Filter · 反馈", (b) => feedback(b, handle, post, uid)));
  if (old) old.replaceWith(bar);
  else article.prepend(bar);
}

function scan() {
  unsafeWindow.document.querySelectorAll<HTMLElement>(selector).forEach(apply);
}

let pending = false;

new MutationObserver(() => {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    scan();
  });
}).observe(document.body, {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ["href", "data-testid", "data-href"],
});

GM_registerMenuCommand("Slop Filter · 立即同步名单", () => void sync(true));

GM_registerMenuCommand("Slop Filter · 管理个人名单", () => {
  const list = Object.entries(personal).map(([h, s]) => (s === "allowed" ? "显示 " : "屏蔽 ") + h);
  const value = prompt(
    (list.join("\n") || "当前没有个人规则") + "\n输入列表中的数字 ID 或 @用户名以恢复社区设置",
  );
  if (value) edit(value.trim().toLowerCase(), "auto");
});

window.addEventListener("focus", () => {
  personal = GM_getValue<Personal>("personal", {});
  scan();
  void sync();
});

scan();
void sync();
setInterval(() => void sync(), 60000);
