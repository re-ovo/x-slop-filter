CREATE TABLE accounts (
  uid TEXT PRIMARY KEY,
  handle TEXT NOT NULL DEFAULT '',
  manual TEXT NOT NULL DEFAULT 'auto' CHECK(manual IN ('auto','allowed','blocked')),
  updated INTEGER NOT NULL
);

-- Keep the original author as part of the key. An incorrect first report
-- must not claim a post ID and prevent the real author receiving votes.
CREATE TABLE votes (
  voter TEXT NOT NULL,
  uid TEXT NOT NULL REFERENCES accounts(uid),
  post TEXT NOT NULL,
  bad INTEGER NOT NULL CHECK(bad IN (0,1)),
  updated INTEGER NOT NULL,
  PRIMARY KEY (voter,uid,post)
);
CREATE INDEX votes_latest ON votes(uid,voter,updated DESC);
CREATE INDEX votes_expiry ON votes(updated);

CREATE TABLE daily (
  day INTEGER NOT NULL, voter TEXT NOT NULL, n INTEGER NOT NULL,
  PRIMARY KEY(day,voter)
);
CREATE TRIGGER enforce_quota BEFORE UPDATE ON daily WHEN NEW.n > 60
BEGIN
  SELECT RAISE(ABORT,'daily_quota');
END;

CREATE TABLE audit (
  id INTEGER PRIMARY KEY, actor TEXT NOT NULL, uid TEXT NOT NULL,
  manual TEXT NOT NULL, note TEXT NOT NULL, updated INTEGER NOT NULL
);
CREATE INDEX audit_uid ON audit(uid,id DESC);

-- A voter can evaluate many posts. Only their latest opinion per author
-- contributes to author-level scoring. Undo restores the previous opinion.
CREATE VIEW active AS
  SELECT rowid AS seq, * FROM votes WHERE updated > (unixepoch()-90*86400)*1000;
CREATE VIEW author_stats AS
  WITH ranked AS (
    SELECT *, row_number() OVER(PARTITION BY uid,voter ORDER BY updated DESC, seq DESC) AS rn
    FROM active
  )
  SELECT a.uid, a.handle, a.manual, a.updated,
    coalesce(sum(v.bad),0) AS bad, count(v.voter)-coalesce(sum(v.bad),0) AS good,
    count(DISTINCT CASE WHEN bad=1 THEN post END) AS posts,
    count(DISTINCT CASE WHEN bad=1 THEN v.updated / 86400000 END) AS days
  FROM accounts a LEFT JOIN ranked v ON a.uid=v.uid AND v.rn=1
  GROUP BY a.uid;

CREATE VIEW post_stats AS
  SELECT uid,post,sum(bad) AS bad,count(*)-sum(bad) AS good,max(updated) AS updated
  FROM active GROUP BY uid,post;
