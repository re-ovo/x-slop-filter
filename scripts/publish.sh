#!/usr/bin/env bash
# Run only in a disposable checkout. Keep the dist history for push webhooks.
set -euo pipefail
file=$1
name=slop-filter.user.js
tag=${GITHUB_REF_NAME:?Missing release tag}
[[ "$tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || exit 1
version=${tag#v}
read_version() { awk '$2 == "@version" {print $3; exit}' "$1"; }
[[ "$(read_version "$file")" == "$version" ]] || exit 1

# A separate worktree keeps the checked-out sources and credentials intact.
target=$(mktemp -d)
git worktree add --detach "$target" HEAD
trap 'git worktree remove --force "$target"' EXIT
remote=$(git ls-remote --heads origin refs/heads/dist)
if [[ -n "$remote" ]]; then
  git fetch --no-tags origin refs/heads/dist
  git -C "$target" checkout --detach "$(git rev-parse FETCH_HEAD)"
  previous=$(read_version "$target/$name")
  [[ -n "$previous" ]] || exit 1
  if [[ "$previous" == "$version" ]]; then
    cmp "$file" "$target/$name"
    echo "Already published $tag"
    exit 0
  fi
  if [[ "$(printf '%s\n' "$version" "$previous" | sort -V | tail -1)" != "$version" ]]; then
    echo "Refusing to replace $previous with $version" >&2
    exit 1
  fi
else
  git -C "$target" switch --orphan dist
fi

cp "$file" "$target/$name"
git -C "$target" add -- "$name"
git -C "$target" -c user.name='github-actions[bot]' \
  -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
  commit -m "Publish Slop Filter $tag"
git push origin "$(git -C "$target" rev-parse HEAD):refs/heads/dist"
