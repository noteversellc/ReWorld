import json, re, sys
from worker import ROOT

def status(key):
    if not re.fullmatch('studio-[0-9a-f]{32}',key):
        raise ValueError('invalid key')
    if (ROOT/'cancelled'/key).exists():
        return {'status':'stopped'}
    job=ROOT/'jobs'/key
    result=job/'result.json'
    if result.exists():
        data=json.loads(result.read_text(encoding='utf-8'))
        if data['status'] in ('built','review'):
            return data
        if data['status'] in ('answered','needs_evidence'):
            return {'status':data['status'],'reason':data['reason']}
        return {'status':'failed'}
    if job.exists():
        return {'status':'running'}
    for folder,state in [('deferred','deferred'),('inbox','queued')]:
        if (ROOT/folder/(key+'.json')).exists():
            return {'status':state}
    return {'status':'missing'}

if __name__=='__main__':
    key=sys.argv[1]
    current=status(key)
    if sys.argv[2:]==['--stop']:
        import subprocess
        (ROOT/'cancelled').mkdir(mode=0o700,exist_ok=True)
        (ROOT/'cancelled'/key).touch(mode=0o600)
        if current['status']=='running':
            subprocess.run(['docker','stop','-t','2','reworld-'+key],timeout=12,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        current={'status':'stopped'}
    print(json.dumps(current))
