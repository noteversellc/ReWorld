"""In-container entry point. All writable state is on tmpfs."""
import base64, json, os, subprocess, sys
from pathlib import Path
os.umask(0o077)
payload=json.load(sys.stdin)
home=Path('.codex')
home.mkdir()
(home/'auth.json').write_text(json.dumps(payload.pop('auth')))
def obj(props):
    return dict(type='object',properties=props,required=list(props),additionalProperties=False)
part=obj({'width':{'type':'number'},'color':{'type':'string'}})
schema=obj({'status':{'type':'string','enum':['candidate','needs_evidence']},
            'reason':{'type':'string'},'parts':obj({'arch':part,'plaque':part})})
if payload.get('build'):
    def array(item):return dict(type='array',items=item)
    item=obj(dict(id={'type':'string'},kind={'type':'string','enum':['building','gate','tree','water','road','ground','solar','box','column','roof','lamp','bench','wall']},color={'type':'string'},floors={'type':'integer'},**{k:{'type':'number'} for k in ['x','z','base','width','depth','height','yaw']}))
    schema=obj(dict(status={'type':'string','enum':['built','needs_evidence']},reason={'type':'string'},upsert=array(item),remove=array({'type':'string'}),paint=array(obj(dict(index={'type':'integer'},color={'type':'string'})))))
if payload.get('request'):
    schema=obj({'status':{'type':'string','enum':['answered','needs_evidence']},'reason':{'type':'string'}})
Path('schema.json').write_text(json.dumps(schema))
cmd=['codex','exec','--ignore-user-config','--ignore-rules','--ephemeral','--skip-git-repo-check',
     '--sandbox','read-only','--disable','shell_tool','--disable','unified_exec','--disable','shell_snapshot',
     '-c','web_search="disabled"','--output-schema','schema.json','-o','result.json']
if payload['photo']:
    img=base64.b64decode(payload['photo'],validate=True)
    if not (img.startswith(b'\xff\xd8') and img.endswith(b'\xff\xd9') and len(img)<=1500000):
        raise ValueError('invalid photo')
    Path('photo.jpg').write_bytes(img)
    cmd.extend(['--image','photo.jpg'])
proc=subprocess.run(cmd+['-'],input=payload['prompt'].encode(),stdout=subprocess.DEVNULL)
if proc.returncode:sys.exit(proc.returncode)
print(Path('result.json').read_text())
