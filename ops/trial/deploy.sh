#!/bin/sh
set -eu
cd /opt/reworld-trial
host=$1
case "$host" in *[!A-Za-z0-9.-]*|'') exit 1;; esac
chown 1000:1000 data/access.json
chmod 600 data/access.json
chmod 755 app
chmod 644 app/*
if docker container inspect reworld-trial >/dev/null 2>&1; then
 docker stop reworld-trial >/dev/null
 docker rm reworld-trial >/dev/null
fi
docker run -d --name reworld-trial --restart unless-stopped --network reworld-trial-net \
 --read-only --cap-drop ALL --security-opt no-new-privileges --pids-limit 80 --memory 512m --user 1000:1000 \
 -e TRIAL_ORIGIN="https://$host" -v "$PWD/app:/app:ro" -v "$PWD/data:/data" -w /app node:22-alpine node --experimental-strip-types trialServer.mjs
cat > config.yml <<CONFIG
tunnel: 8a1878e9-7bb7-4dbb-bc6e-61f981c3afd0
credentials-file: /etc/cloudflared/tunnel.json
ingress:
  - hostname: $host
    service: http://reworld-trial:5189
  - service: http_status:404
CONFIG
chown 65532:65532 tunnel.json
chmod 400 tunnel.json
if docker container inspect reworld-trial-tunnel >/dev/null 2>&1; then
 docker stop reworld-trial-tunnel >/dev/null
 docker rm reworld-trial-tunnel >/dev/null
fi
docker run -d --name reworld-trial-tunnel --restart unless-stopped --network reworld-trial-net \
 --read-only --cap-drop ALL --security-opt no-new-privileges --user 65532:65532 --memory 192m \
 -v "$PWD/tunnel.json:/etc/cloudflared/tunnel.json:ro" -v "$PWD/config.yml:/etc/cloudflared/config.yml:ro" \
 cloudflare/cloudflared:latest tunnel --config /etc/cloudflared/config.yml --no-autoupdate run
