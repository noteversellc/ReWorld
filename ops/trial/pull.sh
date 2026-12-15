#!/bin/bash
# Installed on the host. Only the isolated builder runs scripts from the fetched tree.
set -euo pipefail
cd /opt/reworld-trial
exec 9>deploy.lock
flock -n 9 || { echo "Deployment already running" >&2; exit 1; }
url=https://github.com/noteversellc/ReWorld.git
image=node:22-alpine
service=reworld-trial
repo=$PWD/source.git
export GIT_TERMINAL_PROMPT=0
if [[ ! -d $repo ]]; then git init -q --bare "$repo"; fi
git --git-dir="$repo" fetch --no-tags "$url" refs/heads/main
revision=$(git --git-dir="$repo" rev-parse 'FETCH_HEAD^{commit}')
if [[ -n ${1:-} && $1 != "$revision" ]]; then
 echo "GitHub main is $revision, expected $1. Live release unchanged." >&2
 exit 1
fi
echo "Building GitHub main $revision"
job=$(mktemp -d "$PWD/release.XXXXXX")
pending=0
cleanup(){
 local status=$?
 trap - EXIT
 if [[ $pending = 1 ]]; then
  echo "Restoring previous release" >&2
  if [[ -d $job/previous ]]; then
   if [[ -d app ]]; then mv app "$job/failed"; fi
   mv "$job/previous" app
   docker restart -t 3 "$service" >/dev/null
  fi
 fi
 exit "$status"
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP
mkdir "$job/out" "$job/assets" "$job/next"
chmod 755 "$job/assets"
chown 1000:1000 "$job/out"
for f in app/asset-*; do
 [[ -f "$f" && ! -L "$f" && ${f#app/asset-} =~ ^[a-f0-9]{64}$ ]] || continue
 ln "$f" "$job/assets/"
done
# No production data, keys or Docker socket in the build container.
git --git-dir="$repo" archive "$revision" | docker run --rm -i --user 1000:1000 \
 --cap-drop ALL --security-opt no-new-privileges --memory 1536m --pids-limit 160 \
 -v "$job/assets:/cache:ro" -v "$job/out:/out" "$image" sh -ec '
  mkdir /tmp/source
  cd /tmp/source
  tar -xf -
  sh ops/trial/build-release.sh
 '
for name in index.html offline.html earth.html trial.html trialServer.mjs trial.ts verify.mjs report.mjs \
 lakeside.glb.gz districts.glb.gz highland.glb.gz pavers.jpg pavers-normal.jpg trees.json earth.jpg xuedao.glb; do
 file=$job/out/$name
 [[ -f $file && -s $file && ! -L $file ]]
 install -m 644 "$file" "$job/next/$name"
done
for file in "$job"/assets/asset-* "$job"/out/asset-*; do
 [[ -e $file ]] || continue
 name=${file##*/}
 [[ -f $file && ! -L $file && $name =~ ^asset-[a-f0-9]{64}$ ]]
 [[ $(sha256sum "$file" | cut -d' ' -f1) = "${name#asset-}" ]]
 if [[ ! -e $job/next/$name ]]; then install -m 644 "$file" "$job/next/$name"; fi
done
# All release files have been copied out of the unprivileged build directory.
rm -rf -- "$job/out" "$job/assets"
printf '%s\n' "$revision" >"$job/next/REVISION"
chmod 755 "$job/next"
chmod 644 "$job/next/REVISION"
health(){
 docker exec "$1" node -e '
 const assert=require("node:assert/strict")
 assert.equal(require("fs").readFileSync("REVISION","utf8").trim(),process.argv[1])
 const http=require("node:http")
 async function check(path){
  const res=await new Promise((resolve,reject)=>http.get("http://127.0.0.1:5189"+path,{headers:{host:new URL(process.env.TRIAL_ORIGIN).host},signal:AbortSignal.timeout(5000)},resolve).on("error",reject))
  assert.equal(res.statusCode,200,path)
  let body=""
  for await(const part of res)body+=part
  if(path.startsWith("/api/"))assert.equal(JSON.parse(body).guest,true)
  else assert(body.includes("<html"),path)
 }
 Promise.all(["/","/sjtu","/xuedao","/api/state","/api/campus/state"].map(check)).catch(e=>{console.error(e);process.exitCode=1})
 ' "$revision"
}
ready(){
 for attempt in {1..10}; do
  if health "$1" >"$job/probe.log" 2>&1; then return 0; fi
  sleep 1
 done
 cat "$job/probe.log" >&2
 return 1
}
probe=$(docker run -d --rm --network none --read-only --user 1000:1000 --memory 512m \
 --cap-drop ALL --security-opt no-new-privileges --tmpfs /data:uid=1000,gid=1000,mode=0700 \
 -e TRIAL_ORIGIN=https://reworld.place -v "$job/next:/app:ro" -w /app "$image" \
 sh -ec 'echo "[\"probe\"]" >/data/access.json; exec node --experimental-strip-types trialServer.mjs')
if ! ready "$probe"; then docker stop -t 1 "$probe" || true; exit 1; fi
docker stop -t 1 "$probe" >/dev/null
[[ $(git ls-remote "$url" refs/heads/main | cut -f1) = "$revision" ]] || { echo "main changed, retry deployment"; exit 1; }
if [[ -n ${REWORLD_INIT_HOST:-} ]]; then
 if docker container inspect "$service" >/dev/null 2>&1; then echo "Already installed" >&2; exit 1; fi
 mv app "$job/previous"
 mv "$job/next" app
 sh ./deploy.sh "$REWORLD_INIT_HOST"
 ready "$service"
 echo "Initial release $revision"
 exit 0
fi
pending=1
mv app "$job/previous"
mv "$job/next" app
docker restart -t 3 "$service" >/dev/null
ready "$service"
pending=0
echo "Live revision $revision; backup $job/previous"
