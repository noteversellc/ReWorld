"""Verify the ReWorld Drive identity and read back a small application-owned probe."""
import hashlib, http.client, json, os, secrets, sys
from pathlib import Path
from urllib.parse import urlencode
from check_drive_client import validate

SCOPE='https://www.googleapis.com/auth/drive.file'
FOLDER='application/vnd.google-apps.folder'
BASE='/drive/v3/files'
FIELDS='id,name,shared,ownedByMe,mimeType,parents,trashed'
def check(value,message):
    if not value:raise ValueError(message)

def private_file(folder,name):
    p=folder/name
    check(not p.is_symlink() and p.stat().st_uid==os.getuid() and not p.stat().st_mode&0o077,'unsafe config permissions')
    return json.loads(p.read_bytes())

def request(host,path,body=None,headers=None,raw=False):
    conn=http.client.HTTPSConnection(host,timeout=30)
    try:
        conn.request('GET' if body is None else 'POST',path,body,headers or {})
        r=conn.getresponse()
        data=r.read(256*1024)
        if r.status not in (200,201):
            code='unknown'
            try:
                err=json.loads(data)['error']
                code=err if isinstance(err,str) else err.get('status','unknown')
            except (ValueError,KeyError,TypeError):pass
            raise ValueError('HTTP %s %s on %s'%(r.status,code,host))
        return data if raw else json.loads(data)
    finally:conn.close()

def token(folder):
    doc=private_file(folder,'drive-desktop.json')
    validate(doc)
    app=doc['installed']
    refresh=private_file(folder,'drive-refresh.json')
    check(refresh['client_id']==app['client_id'] and refresh['scope']==SCOPE,'wrong client or scope')
    payload=urlencode(dict(client_id=app['client_id'],client_secret=app['client_secret'],
        refresh_token=refresh['refresh_token'],grant_type='refresh_token')).encode()
    result=request('oauth2.googleapis.com','/token',payload,{'Content-Type':'application/x-www-form-urlencoded'})
    check(result['scope'].split()==[SCOPE],'unexpected grant')
    return result['access_token']

def main(folder,create):
    auth={'Authorization':'Bearer '+token(folder)}
    def api(path,body=None,ctype='application/json',raw=False):
        return request('www.googleapis.com',path,body,dict(auth,**{'Content-Type':ctype}),raw)
    account=api('/drive/v3/about?fields=user(emailAddress),storageQuota')
    check(account['user']['emailAddress'].lower()=='noteversellc@gmail.com','different Google account; no files written')
    quota=account.get('storageQuota',{})
    print('account verified, scope drive.file, quota bytes',quota.get('limit'),'used bytes',quota.get('usage'),flush=True)
    def find(tag,parent,name,mime,contents=None):
        query="trashed = false and '%s' in parents and appProperties has { key='reworld' and value='%s' }"%(parent,tag)
        matches=api(BASE+'?'+urlencode(dict(q=query,fields='nextPageToken,files('+FIELDS+')',spaces='drive')))
        rows=matches['files']
        check(len(rows)<=1 and not matches.get('nextPageToken'),'ambiguous target')
        if not rows:
            check(create,'missing expected item')
            meta=json.dumps(dict(name=name,parents=[parent],mimeType=mime,appProperties={'reworld':tag})).encode()
            if contents is None:
                row=api(BASE+'?fields='+FIELDS,meta)
            else:
                boundary=secrets.token_hex(16)
                sep=b'--'+boundary.encode()
                body=sep+b'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+meta+b'\r\n'+sep+b'\r\nContent-Type: text/plain\r\n\r\n'+contents+b'\r\n'+sep+b'--\r\n'
                row=api('/upload'+BASE+'?uploadType=multipart&fields='+FIELDS,body,'multipart/related; boundary='+boundary)
        else:row=rows[0]
        check(row['ownedByMe'] and row['shared'] is False and not row['trashed'] and row['mimeType']==mime and row['name']==name,'unexpected item or sharing state')
        return row['id']
    root=find('archive-v1','root','ReWorld',FOLDER)
    print('private folder https://drive.google.com/drive/folders/'+root,flush=True)
    payload=b'ReWorld Drive storage verification v1\n'
    item=find('probe-v1',root,'ReWorld-connection-check.txt','text/plain',payload)
    downloaded=api(BASE+'/'+item+'?alt=media',raw=True)
    check(downloaded==payload,'probe mismatch')
    print('PASS',len(downloaded),'bytes, SHA256',hashlib.sha256(downloaded).hexdigest())

if __name__=='__main__':
    try:
        if sys.argv[1:]==['--server-probe']:main(Path('/etc/reworld/drive'),True)
        elif not sys.argv[1:]:main(Path.home()/'.config'/'reworld',False)
        else:raise SystemExit('unknown mode')
    except Exception as e:
        sys.exit(str(e) if type(e) is ValueError else type(e).__name__)
