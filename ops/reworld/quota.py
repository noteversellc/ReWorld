"""Read-only Codex account usage. No thread, turn or completion request."""
import json, subprocess, signal, time
def weekly():
    proc=subprocess.Popen(['/root/.local/bin/codex','app-server','--listen','stdio://'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
    def send(data):
        proc.stdin.write((json.dumps(data)+'\n').encode())
        proc.stdin.flush()
    def read(i):
        for line in proc.stdout:
            obj=json.loads(line)
            if obj.get('id')==i:
                if 'error' in obj:raise RuntimeError('quota RPC unavailable')
                return obj['result']
        raise RuntimeError('no RPC response')
    try:
        send({'id':1,'method':'initialize','params':{'clientInfo':{'name':'reworld_quota','title':'ReWorld usage','version':'1.0'}}})
        read(1)
        send({'method':'initialized','params':{}})
        send({'method':'account/rateLimits/read','id':2})
        result=read(2)
        limits=(result.get('rateLimitsByLimitId') or {}).get('codex') or result['rateLimits']
        for key in ('primary','secondary'):
            w=limits.get(key) or {}
            if w.get('windowDurationMins')==10080 and type(w.get('usedPercent')) in (int,float) and 0<=w['usedPercent']<=100 and (w.get('resetsAt') or 0)>time.time():
                return {k:w[k] for k in ('usedPercent','resetsAt','windowDurationMins')}
        raise RuntimeError('weekly window unavailable')
    finally:
        proc.terminate()
        try:proc.wait(timeout=2)
        except subprocess.TimeoutExpired:proc.kill();proc.wait()
if __name__=='__main__':
    signal.alarm(25)
    print(json.dumps(weekly()))
