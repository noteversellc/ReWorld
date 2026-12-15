#!/bin/sh
set -eu
# Existing installations always pull the GitHub release.
if [ "${2:-}" != init ]; then exec sh "$(dirname "$0")/update.sh"; fi
host=root@172.245.250.66
opts="-o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=ops/reworld/known_hosts"
case "${1:-}" in *[!A-Za-z0-9.-]*|'') exit 1;; esac
ssh $opts "$host" 'set -e; cd /opt/reworld-trial; test ! -e data/access.json; test ! -e tunnel.json; ! docker container inspect reworld-trial >/dev/null 2>&1 || exit 1; mkdir -p app data'
assets=$(node model/assets.mjs stage)
scp $opts "$assets"/asset-* "$host:/opt/reworld-trial/app/"
scp $opts ops/trial/pull.sh ops/trial/deploy.sh "$host:/opt/reworld-trial/"
scp $opts output/v102/access.json "$host:/opt/reworld-trial/data/"
scp $opts output/v102/tunnel.json "$host:/opt/reworld-trial/"
ssh $opts "$host" "REWORLD_INIT_HOST=$1 bash /opt/reworld-trial/pull.sh"
