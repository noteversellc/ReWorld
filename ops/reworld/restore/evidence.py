import socket,ipaddress,json,hashlib,subprocess,ssl,http.client,re,concurrent.futures,os
from urllib.parse import urlsplit,quote,urljoin
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def fetch(url):
    u=urlsplit(url)
    if u.scheme!='https' or u.port not in (443,None) or u.username or not u.hostname or len(url)>1600:raise ValueError('https')
    host=u.hostname.encode('idna').decode()
    addresses=[s[4][0] for s in socket.getaddrinfo(host,443,socket.AF_INET,socket.SOCK_STREAM)]
    if not addresses or not all(ipaddress.ip_address(a).is_global for a in addresses):raise ValueError('hostname')
    connection=http.client.HTTPSConnection(host,timeout=12,context=ssl.create_default_context())
    connection._create_connection=lambda *a,**k:socket.create_connection((addresses[0],443),timeout=12)
    path=quote(u.path or '/',safe='/%~.-_')+('?' +quote(u.query,safe='=&%+/:') if u.query else '')
    try:
        connection.request('GET',path,headers={'User-Agent':'ReWorld/1.0 public-research (+https://reworld-archive.pages.dev/)'})
        response=connection.getresponse()
        if response.status!=200:raise ValueError('http '+str(response.status))
        body=response.read(8000001)
        if len(body)>8000000:raise ValueError('too large')
        return body
    finally:connection.close()
def normalize(raw):
    code="""import io,sys
from PIL import Image,ImageOps
Image.MAX_IMAGE_PIXELS=20000000
im=Image.open(io.BytesIO(sys.stdin.buffer.read()))
if im.format not in ('JPEG','PNG','WEBP') or min(im.size)<160:raise ValueError('resolution')
im=ImageOps.exif_transpose(im).convert('RGB')
im.thumbnail((1280,960))
im.save(sys.stdout.buffer,'JPEG',quality=92)"""
    p=subprocess.run(['docker','run','--rm','-i','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','384m','--pids-limit','32','reworld-render:91','/usr/bin/python3','-B','-c',code],input=raw,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=20)
    if p.returncode:raise ValueError('decode')
    return p.stdout
def acquire(row):
    row=dict(row)
    try:
        page=row['page']
        image=row.get('image','')
        if not image:return row
        body=fetch(page).decode('utf8',errors='replace')
        if urlsplit(image).path.split('/')[-1] not in body or not urlsplit(image).path.split('/')[-1]:raise ValueError('image not linked')
        raw=fetch(image)
        data=normalize(raw)
        digest=hashlib.sha256(data).hexdigest()
        (ROOT/'evidence'/(digest+'.jpg')).write_bytes(data)
        row.update(sha256=digest,sourceHash=hashlib.sha256(raw).hexdigest())
    except Exception as e:row['error']=str(e)[:80]
    return row
def collect(sources):
    (ROOT/'evidence').mkdir(exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(3) as pool:return list(pool.map(acquire,sources[:12]))
if __name__=='__main__':
    os.umask(0o077)
    r=collect(json.loads((ROOT/'seeds.json').read_text(encoding='utf8')))
    (ROOT/'references.json').write_text(json.dumps(r))
    print([(row.get('sha256','')[:10],row.get('error')) for row in r])
