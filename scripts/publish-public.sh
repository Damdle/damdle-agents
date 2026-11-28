#!/usr/bin/env bash
# Copy the committed files of this repository into a checkout of the public one, without any history.
# It stages the result and scans it. It never commits or pushes: read the changes, then do that yourself.
#
#   bash scripts/publish-public.sh path/to/public-checkout
set -euo pipefail

source_dir="$(git rev-parse --show-toplevel)"
target="${1:?Give the path of the public checkout}"
target="$(cd "$target" && pwd)"

[ -d "$target/.git" ] || { echo "Not a git checkout: $target" >&2; exit 1; }
[ "$target" != "$(cd "$source_dir" && pwd)" ] || { echo "The target is this repository" >&2; exit 1; }
[ -z "$(git -C "$source_dir" status --porcelain --untracked-files=no)" ] || { echo "Commit your changes here first" >&2; exit 1; }
[ -z "$(git -C "$target" status --porcelain --untracked-files=no)" ] || { echo "The target has uncommitted changes" >&2; exit 1; }

# Replace every tracked file. Untracked folders in the target (node_modules, builds) are left alone and not staged.
git -C "$target" rm -r -q --ignore-unmatch .
git -C "$source_dir" -c core.autocrlf=false archive HEAD | tar -x -C "$target"
git -C "$source_dir" ls-files -z | git -C "$target" add -f --pathspec-from-file=- --pathspec-file-nul

echo "Staged from $(git -C "$source_dir" rev-parse --short HEAD): $(git -C "$target" diff --cached --shortstat)"

# Known token formats and personal mail addresses. A match stops here; a pass is not proof, so still read the changes.
pattern='sbp_[a-f0-9]{30}|sb_secret_[A-Za-z0-9_-]{16}|eyJhbGciOi[A-Za-z0-9_-]{30}|sk-ant-[A-Za-z0-9-]{20}|ghp_[A-Za-z0-9]{30}|vck_[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|[A-Za-z0-9._%+-]+@(gmail|yahoo|outlook|hotmail)\.com'
if git -C "$target" grep --cached -nIE -e "$pattern" -- . ':!scripts/publish-public.sh'; then
  echo "STOP: the lines above look private. Do not publish." >&2
  exit 1
fi
echo "Scan found nothing. Review with: git -C \"$target\" diff --cached --stat"
