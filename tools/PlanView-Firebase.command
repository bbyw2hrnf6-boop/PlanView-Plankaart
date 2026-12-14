#!/bin/zsh
# Publish only the reviewed audit snapshot from the canonical repository.
set -euo pipefail
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
cd "${0:A:h}/.."
if (( $# > 1 )) || [[ "${1:-}" != "" && "$1" != "--check" ]]; then
  echo 'Zulässig ist nur der optionale Prüfmodus --check.'
  exit 2
fi
project=planview-ecf9b
snapshot=refs/heads/planview-audit-20261214
commit=$(git rev-parse --verify "$snapshot^{commit}")
if ! git merge-base --is-ancestor HEAD "$commit"; then
  echo 'Neuerer oder abweichender Quellstand. Für die Veröffentlichung den regulären Workflow nutzen.'
  exit 1
fi
mkdir -p .firebase-build
stage=$(mktemp -d "$PWD/.firebase-build/audit.XXXXXXXX")
trap 'cd "${0:A:h}/.."; rm -rf -- "$stage"' EXIT
echo "PlanView · Prüfung des gesicherten Quellstands $commit"
git archive --format=tar "$commit" | tar -xf - -C "$stage"
python3 -B tools/firebase_release.py audit
cd "$stage"
node --test tests/*.test.cjs tests/*.test.mjs > tests.log 2>&1 || { tail -100 tests.log; exit 1; }
tail -9 tests.log
python3 -B -m unittest discover -s tests -p 'test_*.py'
# Use the same defaults as CI. Offline installs skip native downloads but
# still need the SDK's deterministic no-config module for identical bundles.
unset FIREBASE_WEBAPP_CONFIG
opts=(--no-audit --no-fund)
if [[ "${1:-}" = '--check' ]]; then opts+=(--offline --ignore-scripts); fi
npm ci --prefix firebase "${opts[@]}"
if [[ "${1:-}" = '--check' ]]; then node firebase/node_modules/@firebase/util/postinstall.js; fi
npm ci --prefix tests/browser "${opts[@]}"
python3 -B tools/firebase_release.py prepare
release=$(python3 -B tools/firebase_release.py verify)
export PLANVIEW_EXPECTED_RELEASE="$release"
node tests/browser/smoke.cjs --bundle-only
if [[ "${1:-}" = '--check' ]]; then
  echo "Paket $release geprüft. Kein Upload und kein Browsertest."
  exit 0
fi
npm ci --prefix firebase/functions "${opts[@]}"
GCLOUD_PROJECT="$project" node -e "import('./firebase/functions/index.mjs')"
tests/browser/node_modules/.bin/playwright install chromium
npm test --prefix tests/browser
# Check the separate read-only rules verification login before publishing.
gcloud auth print-access-token >/dev/null
cli=./firebase/node_modules/firebase-tools/lib/bin/firebase.js
node "$cli" login
export FIREBASE_HOSTING_UPLOAD_CONCURRENCY=20
node --require ./firebase/buffered-uploads.cjs "$cli" deploy --project "$project" --only functions:planview,firestore:rules,firestore:indexes,hosting --non-interactive
python3 -B tools/verify_firebase_live.py > receipt.json
npm test --prefix tests/browser -- --hosted
cp receipt.json "../verified-$commit.json"
echo "Geprüft und veröffentlicht auf https://planview-ecf9b.web.app/ · $release"
