#!/bin/sh
set -eu
host=root@172.245.250.66
opts="-o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=ops/reworld/known_hosts"
assets=$(node model/assets.mjs stage)
scp $opts "$assets"/asset-* studio/trial.ts output/reworld/build/trialServer.mjs output/reworld/build/index.html output/reworld/build/earth.html output/reworld/build/offline.html ops/trial/verify.mjs ops/trial/report.mjs output/reworld/build/trial.html "$host:/opt/reworld-trial/app/"
ssh $opts "$host" 'chmod 644 /opt/reworld-trial/app/* && docker restart reworld-trial && sleep 2'
awk 'END{print $NF}' output/v102/invites.txt |ssh $opts "$host" 'docker exec -i reworld-trial node --experimental-strip-types verify.mjs && docker exec reworld-trial node report.mjs'
