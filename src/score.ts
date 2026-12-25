export type Manual = "auto" | "blocked" | "allowed";

export type Level = "normal" | "warn" | "fold" | "hide";

export type Stats = { bad: number; good: number };

export type Account = Stats & {
  uid: string;
  handle: string;
  manual: Manual;
  posts: number;
  days: number;
  updated: number;
};

export type Post = Stats & { uid: string; post: string; updated: number };

export type Review = Account & { score: number; level: Level };

export function score({ bad, good }: Stats) {
  const n = bad + good;
  if (!bad) return 0;
  const p = bad / n,
    z = 1.96;
  return (
    (100 * (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n))) /
    (1 + (z * z) / n)
  );
}

export function level(s: number): Level {
  return s >= 75 ? "hide" : s >= 60 ? "fold" : s >= 40 ? "warn" : "normal";
}

export function review(a: Account): Review {
  const s = score(a);
  let l = level(s);
  if (l === "hide" && (a.bad + a.good < 15 || a.posts < 5 || a.days < 3)) l = "fold";
  if (a.manual === "allowed") l = "normal";
  if (a.manual === "blocked") l = "hide";
  return { ...a, score: s, level: l };
}
