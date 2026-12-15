"""In-container Codex bridge. No host tools, user files or shell access."""
import base64,json,os,sys,subprocess
from pathlib import Path
os.umask(0o077)
payload=json.load(sys.stdin)
home=Path('.codex')
home.mkdir()
(home/'auth.json').write_text(json.dumps(payload.pop('auth')))
Path('schema.json').write_text(json.dumps(payload['schema']))
cmd=['codex','exec','--ignore-user-config','--ignore-rules','--ephemeral','--skip-git-repo-check','--json',
     '--sandbox','read-only','--disable','shell_tool','--disable','unified_exec','--disable','shell_snapshot',
     '-c','web_search="'+('live' if payload['search'] else 'disabled')+'"',
     '--output-schema','schema.json','-o','result.json']
if payload['search']:
    cmd.insert(1,'--search')
for i,encoded in enumerate(payload.get('images',[])):
    name='frame%d.jpg'%i
    Path(name).write_bytes(base64.b64decode(encoded,validate=True))
    cmd.extend(['--image',name])
proc=subprocess.run(cmd+['-'],input=payload['prompt'].encode(),stdout=subprocess.PIPE,stderr=subprocess.PIPE)
events=[]
for line in proc.stdout.splitlines():
    try:obj=json.loads(line)
    except Exception:continue
    item=obj.get('item',{})
    if obj.get('type')=='error':events.append(str(obj.get('message',''))[:250])
    if 'search' in item.get('type','') and obj.get('type')=='item.completed':
        events.append(str(item.get('query',item.get('action','')))[:300])
if proc.returncode:
    msg=proc.stderr.decode(errors='replace')
    print('failure',proc.returncode,[w for w in ['quota','429','401','auth','schema','model','network','timeout','not supported','invalid'] if w in msg.lower()],file=sys.stderr)
    sys.exit(1)
print(json.dumps({'answer':json.loads(Path('result.json').read_text()),'searches':events}))
