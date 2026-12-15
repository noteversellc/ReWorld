#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
revision=${1:-}
case "$revision" in
  '') ;;
  *[!0-9a-f]*) echo "Expected a full Git commit ID" >&2; exit 2 ;;
  *) test "${#revision}" -eq 40 || exit 2 ;;
esac
exec ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=ops/reworld/known_hosts \
  root@172.245.250.66 "bash /opt/reworld-trial/pull.sh $revision"
