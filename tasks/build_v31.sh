set -eu
node_modules/.bin/tsc --noEmit
OFFLINE_DIR=output/v31 node model/offline.mjs
node_modules/.bin/vite build --outDir output/v31/web
