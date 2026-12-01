#!/usr/bin/env bash
# Build the public landing page as plain static files, into web/out.
# Used by the Vercel project (see web/vercel.json); works on any static host.
#
# The console and sign-in need the Python backend, which GitHub Pages can't run,
# so this script deletes those routes before building. That's why it refuses to
# run outside a build server: run it on Vercel/CI, or in a throwaway copy with CI=1.
#
# Env: NEXT_PUBLIC_WAITLIST_EMAIL, and NEXT_PUBLIC_BASE_PATH if the site is served
# under a sub-path (e.g. /repo-name on GitHub Pages).
set -euo pipefail
if [ -z "${CI:-}${VERCEL:-}" ]; then
  echo "build-pages.sh deletes the console routes. Run it in CI, or in a copy with CI=1." >&2
  exit 1
fi
cd "$(dirname "$0")/.."
export NEXT_PUBLIC_WAITLIST_EMAIL="${NEXT_PUBLIC_WAITLIST_EMAIL:-amercha1@stevens.edu}"

rm -rf "src/app/(console)" src/app/sign-in
MEMPACT_STATIC=1 NEXT_PUBLIC_STATIC_SITE=1 npx next build

# The interactive walkthrough (docs/mempact-overview.html) becomes /how-it-works/.
mkdir -p out/how-it-works
{
  cat <<'HEAD'
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>:root{color-scheme:light;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>
</head>
<body>
HEAD
  cat ../docs/mempact-overview.html
  printf '\n</body>\n</html>\n'
} > out/how-it-works/index.html

touch out/.nojekyll
echo "Static site ready in web/out"
