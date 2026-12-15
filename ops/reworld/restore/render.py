import os,io,tarfile,subprocess,json,base64
from pathlib import Path
ROOT=Path(__file__).resolve().parent
VIEWS=[[[80,275,180],[0,0,0],30],[[-25,2,-16],[20,3,13],23],[[0,2,0],[14,3,-7],24],[[48,2,32],[-5,3,-3],24]]
def render(folder,code=None,views=VIEWS):
    files={'input.glb':(ROOT/'base.glb').read_bytes(),'views.json':json.dumps(views).encode(),'job.py':(ROOT/'blender_job.py').read_bytes()}
    if code:files['edit.py']=code.encode()
    data=io.BytesIO()
    with tarfile.open(fileobj=data,mode='w') as t:
        for name,body in files.items():
            info=tarfile.TarInfo(name);info.size=len(body);t.addfile(info,io.BytesIO(body))
    cmd=['docker','run','--rm','-i','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--user','65534:65534','--cpus','2','--pids-limit','128','--memory','2500m','--tmpfs','/tmp:size=384m,rw,noexec,nosuid,nodev,mode=1777','-e','HOME=/tmp','--log-driver','none','reworld-render:91','sh','-ec','tar xf -; timeout 180 blender --background -t 2 --factory-startup --disable-autoexec --python-exit-code 2 --python job.py >&2; tar cf - view*.jpg'+(' model.glb' if code else '')]
    r=subprocess.run(cmd,input=data.getvalue(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=220)
    if r.returncode:
        raise RuntimeError(r.stderr.decode(errors='replace')[-1200:])
    required={'view%d.jpg'%i for i in range(len(views))}
    if code:required.add('model.glb')
    with tarfile.open(fileobj=io.BytesIO(r.stdout),mode='r:') as t:
        for m in t:
            if m.name not in required or not m.isfile() or m.size>12582912:raise ValueError('render artifact')
            body=t.extractfile(m).read()
            if not body.startswith(b'glTF' if m.name.endswith('.glb') else b'\xff\xd8'):raise ValueError('format')
            (folder/m.name).write_bytes(body)
            required.remove(m.name)
    if required:raise ValueError('incomplete output')
    (folder/'views.json').write_text(json.dumps(views))
if __name__=='__main__':
    folder=ROOT/'original'
    folder.mkdir(exist_ok=True)
    render(folder)
