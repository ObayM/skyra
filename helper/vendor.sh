#!/bin/sh
set -e
cd "$(dirname "$0")/.."
magic flush
magic run bash -c 'cd helper && bun install --omit optional && bun build vendor.ts --target=bun --format=esm --minify --outfile=dist/agent.js'
mkdir -p helper/vendor
magic run bash -c 'cd helper && base64 -w0 dist/agent.js' | base64 -d > helper/vendor/agent.js
for f in sdk.d.ts sdk-tools.d.ts; do
  magic run bash -c "cd helper && base64 -w0 node_modules/@anthropic-ai/claude-agent-sdk/$f" | base64 -d > "helper/vendor/$f"
done
