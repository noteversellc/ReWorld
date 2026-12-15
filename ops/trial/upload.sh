#!/bin/sh
set -eu
host=root@172.245.250.66
opts="-o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=ops/reworld/known_hosts"
assets=$(node model/assets.mjs stage)
scp $opts "$assets"/asset-* studio/trial.ts output/reworld/build/trialServer.mjs output/reworld/build/index.html output/reworld/build/earth.html output/reworld/build/offline.html public/lakeside.glb.gz public/districts.glb.gz public/highland.glb.gz public/pavers.jpg public/pavers-normal.jpg public/trees.json studio/earth.jpg studio/xuedao.glb output/reworld/build/trial.html "$host:/opt/reworld-trial/app/"
scp $opts ops/trial/deploy.sh "$host:/opt/reworld-trial/"
if [ "${2:-}" = init ]; then
 scp $opts output/v102/access.json "$host:/opt/reworld-trial/data/"
 scp $opts output/v102/tunnel.json "$host:/opt/reworld-trial/"
fi
ssh $opts "$host" "sh /opt/reworld-trial/deploy.sh $1"
