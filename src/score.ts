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

export type Review = Account & { level: Level; disputed: boolean };

// Readers report slop but rarely confirm that a post is fine, so a bad/good
// ratio carries no signal. Count independent reporters instead. "Good" votes
// mostly come from people contesting a fold, and only ever lower the level.
export const limits = {
  warn: 3,
  post: 10,
  author: { voters: 15, posts: 5, days: 3 },
  dispute: { votes: 3, share: 0.25 },
};

export function disputed({ bad, good }: Stats) {
  const { votes, share } = limits.dispute;
  return bad >= limits.warn && good >= votes && good / (bad + good) >= share;
}

function community(stats: Stats, enough: boolean): Level {
  if (stats.bad < limits.warn || stats.good >= stats.bad) return "normal";
  if (disputed(stats)) return enough ? "warn" : "normal";
  return enough ? "fold" : "warn";
}

export function postLevel(p: Stats): Level {
  return community(p, p.bad >= limits.post);
}

// Votes alone never reach "hide". That takes an administrator's decision.
export function review(a: Account): Review {
  const { voters, posts, days } = limits.author;
  const auto = community(a, a.bad >= voters && a.posts >= posts && a.days >= days);
  const level = a.manual === "blocked" ? "hide" : a.manual === "allowed" ? "normal" : auto;
  return { ...a, level, disputed: disputed(a) };
}
