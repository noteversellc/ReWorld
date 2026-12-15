set -eu
node_modules/.bin/tsc --noEmit
OFFLINE_DIR=output/v30 node model/offline.mjs
node_modules/.bin/vite build --outDir output/v30/web
