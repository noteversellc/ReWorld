set -eu
umask 077
cd /opt/reworld
mkdir -p deferred jobs approved duplicates inbox
chmod 644 run.py
install -m 644 reworld.service reworld.path reworld-quota.timer reworld-quota.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now reworld.path reworld-quota.timer
if ! test -d jobs/offline-check; then python3 -B submit.py offline-check; fi
for n in 1 2 3 4 5; do test -s jobs/offline-check/result.json && break; sleep 1; done
systemctl is-active reworld.path
cat jobs/offline-check/result.json
