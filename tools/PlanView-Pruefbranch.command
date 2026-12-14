#!/bin/zsh
# Publish only the already reviewed local audit branch, never main.
set -euo pipefail
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
cd "${0:A:h}/.."
branch=planview-audit-20261214
ref="refs/heads/$branch"
commit=$(git rev-parse --verify "$ref^{commit}")
origin=$(git remote get-url --push origin)
case "$origin" in
  https://github.com/bbyw2hrnf6-boop/PlanView-Plankaart.git|git@github.com:bbyw2hrnf6-boop/PlanView-Plankaart.git) ;;
  *) echo 'Unbekanntes Ziel. Kein Upload.'; exit 1 ;;
esac
reviewed=cedf239f237888d49f57b06d1248c98f57470402
git merge-base --is-ancestor "$reviewed" "$commit"
digest=$(git ls-tree -r "$commit" | grep -v 'tools/PlanView-Pruefbranch.command$' | shasum -a 256 | cut -d' ' -f1)
test "$digest" = "19b4e83d9c3d7a7bf247a368352ac4aea14a9dcd86b550c9718f7a901675631f"
test "$(git show "${commit}:tools/PlanView-Pruefbranch.command" | git hash-object --stdin)" = "$(git hash-object tools/PlanView-Pruefbranch.command)" || exit 1
echo "PlanView · $branch · $commit"
if [[ "${1:-}" = '--check' ]]; then echo 'Lokaler Prüfbranch bestätigt. Kein Upload.'; exit 0; fi
if (( $# != 0 )); then exit 2; fi
git push --no-follow-tags origin "${commit}:$ref"
test "$(git ls-remote --heads origin "$ref" | cut -f1)" = "$commit"
echo "Der Prüfbranch ist auf GitHub verfügbar. main und Firebase sind unverändert."
echo "https://github.com/bbyw2hrnf6-boop/PlanView-Plankaart/actions?query=branch%3A$branch"
