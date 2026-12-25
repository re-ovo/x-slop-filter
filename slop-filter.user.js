// ==UserScript==
// @name         Slop Filter
// @namespace    https://github.com/re-ovo/x-slop-filter
// @version      0.2.0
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
// @connect      x-slop-filter.1609403959129.workers.dev
// @run-at       document-idle
// @noframes
// ==/UserScript==
"use strict";
(() => {
  // userscript/author.ts
  var selector = '[role="article"][data-href]';
  function authorId(root, handle, post) {
    const links = root.querySelectorAll("a[href]");
    for (const link of links) {
      if (link.origin !== location.origin || link.pathname.toLowerCase() !== "/" + handle || link.closest(selector) !== root || link.closest('[data-testid="quoteTweet"]'))
        continue;
      const key = Object.keys(link).find((k) => k.startsWith("__reactFiber$"));
      if (!key) continue;
      let f = Reflect.get(link, key);
      for (let i = 0; f && i < 15; i++, f = f.return) {
        if (f.stateNode === root) break;
        const user = f.memoizedProps?.user;
        const id = user?.rest_id;
        if (user?.core?.screen_name && user.core.screen_name.toLowerCase() !== handle) continue;
        if (typeof id === "string" && /^[1-9]\d{0,19}$/.test(id) && id !== post) return id;
      }
    }
  }
  function resolveAuthor(root) {
    const path = root.getAttribute("data-href");
    const match = path?.match(/^\/([a-z0-9_]{1,15})\/status\/([1-9]\d{0,19})\/?$/i);
    if (!match) return;
    const handle = match[1].toLowerCase(), post = match[2];
    let uid;
    try {
      uid = authorId(root, handle, post);
    } catch {
    }
    return { uid, handle, post };
  }

  // userscript/index.ts
  var origin = "https://x-slop-filter.1609403959129.workers.dev";
  var interval = 30 * 60 * 1e3;
  var install = GM_getValue("token") || crypto.randomUUID();
  GM_setValue("token", install);
  var personal = GM_getValue("personal", {});
  var snapshot = GM_getValue("snapshot", { rules: {}, synced: 0 });
  var opened = /* @__PURE__ */ new Set();
  var votes = /* @__PURE__ */ Object.create(null);
  function request(path, data) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: data ? "POST" : "GET",
        url: origin + path,
        anonymous: true,
        timeout: 12e3,
        headers: data ? { "Content-Type": "application/json", "X-Filter-Token": install } : {},
        data: data ? JSON.stringify(data) : void 0,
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
        onerror: () => reject(Error("连接失败，请检查 Slop Filter 服务"))
      });
    });
  }
  function toast(message) {
    document.querySelector("#xsf-toast")?.remove();
    const t = document.createElement("div");
    t.id = "xsf-toast";
    t.textContent = message;
    t.setAttribute("role", "status");
    document.body.append(t);
    setTimeout(() => t.remove(), 3200);
  }
  var syncing = false;
  async function sync(force = false) {
    if (syncing) return;
    const persisted = GM_getValue("snapshot", snapshot);
    if (persisted.synced > snapshot.synced) {
      snapshot = persisted;
      scan();
    }
    if (!force && Date.now() - snapshot.synced < interval) return;
    syncing = true;
    try {
      const body = await request(
        force ? "/api/list?sync=" + Date.now() : "/api/list"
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
  var css = document.createElement("style");
  css.textContent = `
.xsf-off > :not(.xsf-placeholder),.xsf-gone{display:none!important}
.xsf-placeholder,#xsf-menu,#xsf-toast{font:15px/20px "TwitterChirp",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-sizing:border-box}
.xsf-placeholder{position:relative;z-index:2;display:flex;align-items:center;gap:10px;padding:10px 16px;color:#71767b;font-size:14px}
.xsf-placeholder span{margin-right:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xsf-placeholder button,#xsf-menu button,button.xsf-icon{appearance:none;border:0;background:transparent;font:inherit;cursor:pointer;color:inherit}
.xsf-placeholder .xsf-expand,.xsf-placeholder .xsf-appeal{white-space:nowrap;font-weight:600}
.xsf-placeholder .xsf-expand{color:#1d9bf0}
.xsf-placeholder button:disabled{opacity:.5;cursor:default}
button.xsf-icon{display:inline-flex;position:relative;align-items:center;justify-content:center;z-index:2;flex:none;box-sizing:border-box;padding:0;border-radius:50%;width:32px;height:32px;margin:-8px 0;color:var(--xsf-muted,#71767b);transition:background .16s,color .16s}
button.xsf-icon[data-status="warn"]{color:#e19500}
button.xsf-icon[data-status="active"]{color:#1d9bf0}
button.xsf-icon:hover,button.xsf-icon:focus-visible{background:rgba(29,155,240,.1);color:#1d9bf0}
.xsf-icon svg{display:block;width:16px;height:16px;pointer-events:none}
#xsf-menu,#xsf-toast{position:fixed;z-index:2147483646}
#xsf-menu{width:min(258px,calc(100vw - 12px));max-height:calc(100dvh - 12px);overflow:auto;background:#fff;color:#0f1419;display:flex;flex-direction:column;border-radius:16px;box-shadow:0 0 15px #65778633,0 0 3px 1px #65778626}
#xsf-menu[data-theme=dark]{background:#000;color:#e7e9ea;box-shadow:0 0 15px #ffffff28,0 0 3px 1px #ffffff24}
#xsf-menu[data-theme=dim]{background:#15202b;color:#f7f9f9;box-shadow:0 0 15px #8899aa42,0 0 3px 1px #8899aa33}
#xsf-menu button{padding:12px 16px;text-align:left;font-size:15px;font-weight:650;display:flex;align-items:center;gap:12px;flex:none}
#xsf-menu button:hover,#xsf-menu button:focus-visible{background:color-mix(in srgb,currentColor 6%,transparent)}
#xsf-menu strong{padding:14px 16px 0;overflow-wrap:anywhere}
#xsf-menu small{padding:1px 16px 10px;opacity:.7;font-size:13px;border-bottom:1px solid #8899aa40}
#xsf-menu svg{flex:none;width:19px;height:19px}
#xsf-toast{background:#1d9bf0;color:#fff;left:50%;transform:translateX(-50%);bottom:64px;padding:12px 18px;border-radius:6px}
`;
  document.head.append(css);
  var paths = {
    filter: "M2.5 4h19L14 13v5.5L10 21v-8Z",
    "复制作者 ID": "M9 9h12v12H9zM15 6V3H3v12h3",
    "AI 垃圾内容": "M5 21V4q4-3 8 0t8 0v10q-4 3-8 0t-8 0",
    正常内容: "M3 12l6 6L21 6",
    撤销本条反馈: "M9 4 3 10l6 6M4 10h10a7 7 0 0 1 7 7v2",
    仅自己屏蔽此作者: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM5.5 5.5l13 13",
    始终显示此作者: "M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
    恢复社区设置: "M4 4v6h6M4 10a8.5 8.5 0 1 1 0 5",
    收起内容: "M5 15l7-7 7 7"
  };
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", paths[name]);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.append(path);
    return svg;
  }
  function moreButton(article) {
    const candidates = article.querySelectorAll(
      'use[href="#icon-more-dots-hor"],button[aria-label="更多"],button[aria-label="More"]'
    );
    for (const node of candidates) {
      const more = node.closest("button");
      if (more?.closest(selector) === article && !more.closest('[data-testid="quoteTweet"],[role="group"]'))
        return more;
    }
  }
  function button(label, click) {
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
  var menu;
  function close() {
    menu?.remove();
    menu = void 0;
  }
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!menu?.contains(e.target)) close();
    },
    true
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  window.addEventListener(
    "scroll",
    (e) => {
      if (e.target !== menu) close();
    },
    true
  );
  function edit(handle, state) {
    personal = GM_getValue("personal", {});
    if (state === "auto") delete personal[handle];
    else personal[handle] = state;
    GM_setValue("personal", personal);
    for (const id of opened) if (id.startsWith(handle + "/")) opened.delete(id);
    close();
    scan();
    if (state === "blocked") toast("已屏蔽 · 可在作者主页或油猴菜单中恢复");
  }
  var voteLabels = {
    bad: "AI 垃圾内容",
    good: "正常内容",
    undo: "撤销本条反馈"
  };
  async function submit(uid, handle, post, vote) {
    const id = uid + "/" + post, label = voteLabels[vote];
    try {
      await request("/api/vote", { uid, handle, post, vote });
      votes[id] = vote === "undo" ? "" : label;
      if (vote === "good") opened.add(id);
      scan();
      toast(vote === "undo" ? "已撤销反馈" : "反馈已记录 · " + label);
    } catch (e) {
      toast(e instanceof Error ? e.message : "提交失败");
    }
  }
  function feedback(b, handle, post, uid, collapse) {
    close();
    menu = document.createElement("div");
    menu.id = "xsf-menu";
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-label", "Slop Filter");
    const bg = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number);
    if (bg && bg[0] < 125 && bg[3] !== 0) menu.dataset.theme = bg[2] > bg[0] + 8 ? "dim" : "dark";
    const h = document.createElement("strong");
    h.textContent = "@" + handle;
    menu.append(h);
    const key = uid || "@" + handle, id = key + "/" + post;
    const info = document.createElement("small");
    info.textContent = uid ? "ID " + uid : "未识别数字 ID，仅限本地过滤";
    if (opened.has(id)) menu.append(button("收起内容", collapse));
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
        })
      );
    if (uid)
      for (const vote of ["bad", "good", "undo"]) {
        menu.append(
          button(voteLabels[vote], () => {
            close();
            void submit(uid, handle, post, vote);
          })
        );
      }
    menu.append(
      button("仅自己屏蔽此作者", () => edit(key, "blocked")),
      button("始终显示此作者", () => edit(key, "allowed"))
    );
    if (Object.hasOwn(personal, key)) menu.append(button("恢复社区设置", () => edit(key, "auto")));
    for (const item of menu.querySelectorAll("button"))
      item.prepend(icon(item.textContent || "filter"));
    document.body.append(menu);
    const pos = b.getBoundingClientRect();
    menu.style.left = Math.max(6, Math.min(pos.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 6)) + "px";
    const top = pos.bottom + 4 + menu.offsetHeight <= innerHeight ? pos.bottom + 4 : pos.top - menu.offsetHeight - 4;
    menu.style.top = Math.max(6, Math.min(top, innerHeight - menu.offsetHeight - 6)) + "px";
  }
  var severity = {
    normal: 0,
    warn: 1,
    fold: 2,
    hide: 3
  };
  function rule(key) {
    const l = snapshot.rules[key];
    return Object.hasOwn(snapshot.rules, key) && Object.hasOwn(severity, l) ? l : "normal";
  }
  function onAuthorPage(handle) {
    return location.pathname.split("/")[1].toLowerCase() === handle;
  }
  function apply(article) {
    const old = article.querySelector(
      ":scope > .xsf-placeholder, .xsf-icon[data-version]"
    );
    const author = resolveAuthor(article);
    if (!author) {
      old?.remove();
      article.classList.remove("xsf-off", "xsf-gone");
      return;
    }
    const { handle, post, uid } = author;
    const key = uid || "@" + handle, id = key + "/" + post;
    const state = Object.hasOwn(personal, key) ? personal[key] : "auto";
    const authorLevel = rule(key), single = rule(id);
    const byPost = severity[single] > severity[authorLevel];
    const l = state === "blocked" ? "hide" : state === "allowed" ? "normal" : byPost ? single : authorLevel;
    const collapsed = (l === "hide" || l === "fold") && !opened.has(id);
    article.classList.toggle("xsf-gone", l === "hide" && collapsed && !onAuthorPage(handle));
    const version = [id, handle, state, l, collapsed, byPost, votes[id]].join(":");
    const more = moreButton(article);
    article.classList.toggle("xsf-off", collapsed);
    if (old?.dataset.version === version && (collapsed || old.nextElementSibling === more)) return;
    old?.remove();
    if (!collapsed && !more?.parentElement) return;
    const reason = state === "blocked" ? "个人屏蔽" : state === "allowed" ? "个人白名单" : l === "normal" ? "" : (byPost ? "本条内容" : "作者") + { warn: "可疑", fold: "已标记", hide: "已屏蔽" }[l];
    const label = ["Slop Filter · 反馈", reason, votes[id]].filter(Boolean).join(" · ");
    const trigger = button(
      label,
      (b) => feedback(b, handle, post, uid, () => {
        opened.delete(id);
        close();
        apply(article);
      })
    );
    trigger.setAttribute("aria-label", label);
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.title = label;
    trigger.className = "xsf-icon";
    trigger.dataset.status = l === "warn" ? "warn" : reason || votes[id] ? "active" : "";
    trigger.replaceChildren(icon("filter"));
    if (!collapsed && more) {
      trigger.dataset.version = version;
      const styles = getComputedStyle(more);
      trigger.style.setProperty("--xsf-muted", styles.color);
      const height = more.offsetHeight;
      if (height > 0 && height < 32) {
        trigger.style.marginBlock = (height - 32) / 2 + "px";
      }
      more.before(trigger);
      return;
    }
    const placeholder = document.createElement("div");
    placeholder.dataset.version = version;
    placeholder.className = "xsf-placeholder";
    placeholder.addEventListener("click", (e) => e.stopPropagation());
    const summary = document.createElement("span");
    summary.textContent = "@" + handle + " · " + reason;
    const expand = button("展开", () => {
      opened.add(id);
      apply(article);
    });
    expand.className = "xsf-expand";
    placeholder.append(summary, expand);
    if (uid && l === "fold" && votes[id] !== voteLabels.good) {
      const appeal = button("误判", (b) => {
        b.disabled = true;
        void submit(uid, handle, post, "good").finally(() => b.disabled = false);
      });
      appeal.className = "xsf-appeal";
      appeal.title = "反馈为正常内容并展开";
      placeholder.append(appeal);
    }
    placeholder.append(trigger);
    article.append(placeholder);
  }
  function scan() {
    unsafeWindow.document.querySelectorAll(selector).forEach(apply);
  }
  var pending = false;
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
    attributeFilter: ["href", "data-testid", "data-href"]
  });
  GM_registerMenuCommand("Slop Filter · 立即同步名单", () => void sync(true));
  GM_registerMenuCommand("Slop Filter · 管理个人名单", () => {
    const list = Object.entries(personal).map(([h, s]) => (s === "allowed" ? "显示 " : "屏蔽 ") + h);
    const value = prompt(
      (list.join("\n") || "当前没有个人规则") + "\n输入列表中的数字 ID 或 @用户名以恢复社区设置"
    );
    if (value) edit(value.trim().toLowerCase(), "auto");
  });
  window.addEventListener("focus", () => {
    personal = GM_getValue("personal", {});
    scan();
    void sync();
  });
  scan();
  void sync();
  setInterval(() => void sync(), 6e4);
})();
