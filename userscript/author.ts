// The outer status link identifies the author. Never use a quoted tweet's
// profile, a reply target, image filenames, or a numeric status ID as user ID.
export const selector = '[role="article"][data-href], article[data-testid="tweet"]';

type Fiber = {
  stateNode?: unknown;
  memoizedProps?: {
    user?: { rest_id?: unknown; core?: { screen_name?: string } };
  };
  return?: Fiber;
};

function authorId(root: HTMLElement, handle: string, post: string) {
  const links = root.querySelectorAll<HTMLAnchorElement>("a[href]");
  for (const link of links) {
    if (
      link.origin !== location.origin ||
      link.pathname.toLowerCase() !== "/" + handle ||
      link.closest(selector) !== root ||
      link.closest('[data-testid="quoteTweet"]')
    )
      continue;
    const key = Object.keys(link).find((k) => k.startsWith("__reactFiber$"));
    if (!key) continue;
    let f: Fiber | undefined = Reflect.get(link, key);
    for (let i = 0; f && i < 15; i++, f = f.return) {
      if (f.stateNode === root) break;
      const user = f.memoizedProps?.user;
      const id = user?.rest_id;
      if (user?.core?.screen_name && user.core.screen_name.toLowerCase() !== handle) continue;
      if (typeof id === "string" && /^[1-9]\d{0,19}$/.test(id) && id !== post) return id;
    }
  }
}

export function resolveAuthor(root: HTMLElement) {
  const link = root.querySelector("time")?.closest<HTMLAnchorElement>("a[href]");
  const path =
    root.getAttribute("data-href") ??
    (link?.origin === location.origin &&
    link.closest(selector) === root &&
    !link.closest('[data-testid="quoteTweet"]')
      ? link.pathname
      : "");
  const match = path.match(/^\/([a-z0-9_]{1,15})\/status\/([1-9]\d{0,19})\/?$/i);
  if (!match) return;
  const handle = match[1].toLowerCase(),
    post = match[2];
  let uid: string | undefined;
  try {
    uid = authorId(root, handle, post);
  } catch {
    /* X may change its component structure. */
  }
  return { uid, handle, post };
}
