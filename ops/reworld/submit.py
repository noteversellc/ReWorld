import json,hashlib,sys,os,re
from worker import ROOT,prepare,fixture
os.umask(0o077)
key=sys.argv[1]
if not re.fullmatch('[a-z0-9-]{1,64}',key):sys.exit('invalid id')
if key=='offline-check':
    job=fixture()
else:
    if sys.argv[2:]!=['--approve-once']:sys.exit('approval required')
    job=json.loads(sys.stdin.buffer.read(2200000))
prepare(job)
path=ROOT/'inbox'/(key+'.json')
if (ROOT/'deferred'/path.name).exists() or path.exists() or (ROOT/'jobs'/key).exists():sys.exit('duplicate')
data=json.dumps(job,ensure_ascii=False).encode()
temp=path.with_suffix('.pending')
with temp.open('xb') as f:f.write(data)
if key!='offline-check':
    with (ROOT/'approved'/key).open('x') as f:f.write(hashlib.sha256(data).hexdigest())
temp.replace(path)
print(key)
