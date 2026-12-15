"""Verify the remote trial over TLS. Uses only the reserved test identity."""
import hashlib, http.client, json, pathlib, socket, sys
host='reworld.place'
origin='https://'+host
root=pathlib.Path(__file__).resolve().parents[2]
model=hashlib.sha256((root/'studio/xuedao.glb').read_bytes()).hexdigest()
cookie=''
def request(path,status,body=None):
    global cookie
    c=http.client.HTTPSConnection(host,timeout=18)
    if len(sys.argv)>1:
        c.sock=c._context.wrap_socket(socket.create_connection((sys.argv[1],443),timeout=15),server_hostname=host)
    try:
        c.request('GET' if body is None else 'POST', path, None if body is None else json.dumps(body),{'Origin':origin,'Cookie':cookie,'Content-Type':'application/json','User-Agent':'ReWorld-Trial-Check/1.0'})
        r=c.getresponse()
        data=r.read()
        print(path[:14],r.status,len(data),r.getheader('cf-cache-status',''),flush=True)
        assert r.status==status
        if r.getheader('set-cookie') and path=='/login':
            token=next(x for x in r.headers.get_all('set-cookie') if x.startswith('__Host-rw='))
            assert 'Secure' in token and 'HttpOnly' in token
            cookie=token.split(';')[0]
        return data
    finally:
        c.close()
assert b'id="earth"' in request('/',200)
page=request('/xuedao',200)
assert b'id="trial"' in page and b'id="personal">null' in page
assert json.loads(request('/api/state',200))['guest'] is True
assert hashlib.sha256(request('/models/'+model+'.glb',200)).hexdigest()==model
for path in ['/earth','/sjtu']:
    assert b'data-community="true"' in request(path,200)
assert json.loads(request('/api/campus/state',200))['guest'] is True
request('/api/photo/0',403)
request('/api/trial-photo?id=0',403)
request('/api/model',404,{})
code=(root/'output/v102/invites.txt').read_text().splitlines()[-1].split()[-1]
request('/login',200,{'code':code})
try:
    assert json.loads(request('/api/state',200))['me']==11
    assert json.loads(request('/api/trial',200,{'action':'read'}))['owner'] is False
    assert hashlib.sha256(request('/models/'+model+'.glb',200)).hexdigest()==model
    request('/api/model',404,{})
finally:
    request('/logout',200,{})
assert json.loads(request('/api/state',200))['guest'] is True
print('PASS HTTPS, access isolation, GLB checksum, logout')
