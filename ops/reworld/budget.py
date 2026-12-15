"""Serialize quota checks under the worker lock. Never infer a task cost from tokens."""
import json, subprocess, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
import http.client,urllib.parse

def validate_url(value):
    url=urllib.parse.urlsplit(value)
    if url.scheme!='https' or url.netloc!='qyapi.weixin.qq.com' or url.path!='/cgi-bin/webhook/send' or not urllib.parse.parse_qs(url.query).get('key'):
        raise ValueError('invalid webhook')
    return url

def wecom(send=False):
    try:
        path=Path('/etc/reworld/wecom.url')
        if path.is_symlink() or path.stat().st_uid!=0 or path.stat().st_mode&0o077:return False
        url=validate_url(path.read_text(encoding='utf-8').strip())
        if not send:return True
        msg='ReWorld 已暂停新任务。Codex 周期第 %d 天，账号累计已用 %s%%，保护线 %d%%。下一进度窗口重新检查。'%(send['day'],send['used'],send['limit'])
        payload=json.dumps({'msgtype':'text','text':{'content':msg}}).encode('utf-8')
        conn=http.client.HTTPSConnection(url.hostname,timeout=10)
        try:
            conn.request('POST',url.path+'?'+url.query,payload,{'Content-Type':'application/json'})
            r=conn.getresponse()
            return r.status==200 and json.loads(r.read().decode('utf-8')).get('errcode')==0
        finally:conn.close()
    except Exception:return False

def read():
    return json.loads(subprocess.check_output([sys.executable,'-B',str(ROOT/'quota.py')],timeout=30).decode('utf-8'))

def evaluate(state,window,now):
    reset=window['resetsAt']
    used=window['usedPercent']
    if state and now<state['time']:
        raise ValueError('stale window')
    if state and abs(reset-state['reset'])<=600 and 0<state['reset']-now<=604800:
        reset=state['reset']
    left=reset-now
    if not 0<left<=604800 or not 0<=used<=100:raise ValueError('invalid week')
    day=1+(604800-left)//86400
    limit=min(100,day*16)
    if state and (reset<state['reset'] or (reset>state['reset'] and now<state['reset'])):
        raise ValueError('stale window')
    if state and reset==state['reset']:
        used=max(used,state['used'])
    same=state and state['day']==day and state['reset']==reset
    return dict(reset=reset,used=used,day=day,limit=limit,time=now,stopped=used>=limit,notified=state['notified'] if same else False)

def checkpoint(root=ROOT,reader=read,notify=wecom,clock=None):
    import time,fcntl
    with (root/'budget.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        file=root/'progress.json'
        prior=json.loads(file.read_text(encoding='utf-8')) if file.exists() else None
        window=reader()
        state=evaluate(prior,window,int(time.time()) if clock is None else clock())
        def persist():
            tmp=file.with_suffix('.new')
            tmp.write_text(json.dumps(state),encoding='utf-8')
            tmp.replace(file)
        persist()
        if state['stopped'] and not state['notified']:
            state['notified']=notify(state)
            persist()
        return state

def authorize():
    if checkpoint()['stopped']:raise ValueError('paused: cumulative usage')
    if not wecom():raise ValueError('notification unavailable')

if __name__=='__main__':
    import os
    os.umask(0o077)
    print(json.dumps(checkpoint()))
