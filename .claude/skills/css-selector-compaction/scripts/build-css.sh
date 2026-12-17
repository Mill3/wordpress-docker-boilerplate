#!/usr/bin/env bash
# Production CSS build (cssnano + PurgeCSS) of every DISTRIBUTION into <out>/<distribution>, without touching dist/.
# usage (from the theme root): bash build-css.sh <out-dir> [distributions...]   default: theme admin
set -euo pipefail
OUT="$1"; shift
if [ $# -gt 0 ]; then DISTS=("$@"); else DISTS=(theme admin); fi
for d in "${DISTS[@]}"; do
  NODE_ENV=production DISTRIBUTION="$d" npx vite build --outDir "$OUT/$d" --emptyOutDir --logLevel error
done
find "$OUT" -name '*.css' -exec ls -l {} \; | awk '{print $5, $NF}'
