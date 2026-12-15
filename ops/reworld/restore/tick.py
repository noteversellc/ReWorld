"""One resumable step for the private Xuedao Street pilot."""
from pipeline import *

def tick():
    lock=(HERE/'run.lock').open('a')
    try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError:return
    if (HERE/'paused').exists():return
    statefile=HERE/'state.json'
    state=load(statefile) if statefile.exists() else dict(best='v003',number=4,after=0,stalled=0)
    now=int(time.time())
    if state.get('ready') or (now<state['after'] and '--now' not in sys.argv):return
    prior=HERE/state['best']
    last=load(prior/'report.json')
    number=state['number']
    folder=HERE/('v%03d'%number)
    folder.mkdir(exist_ok=True)
    latest=HERE/('v%03d'%(number-1))
    previous=load(latest/'report.json') if (latest/'report.json').exists() else last
    constraints=previous['review']['missing']+' '+previous['review']['next']
    queries=['学道街沿街商铺 南北两侧 照片 步行实拍 街树 街巷 老古巷','学道街 锦江区 走马街路口 青石桥 路边建筑 视频 门牌 外立面 成都街拍','学道街 四川科技厅 家属院 街道立面 改造 实景 四川省科技厅 老院子','成都学道街 航拍 城市更新 道路整治 街景 锦江区']
    oldrefs=load(HERE/'references.json')
    seed=load(HERE/'v003/research.json')['answer']
    oldrefs+=load(HERE/'v003/evidence.json')
    if (latest/'evidence.json').exists():oldrefs+=load(latest/'evidence.json')
    seen=set()
    oldrefs=[r for r in oldrefs if r.get('sha256') and not (r['sha256'] in seen or seen.add(r['sha256']))]
    if number==4:
        research=seed
    else:
        research=discover(folder,queries[number%len(queries)]+' '+constraints[:700]+' 已有图片的网址，优先寻找其他来源：'+clean([r['page'] for r in oldrefs[:8]]))
    if not (folder/'evidence.json').exists():
        sources=[s for s in research['sources'] if s['image'] and not any(s['image']==r['image'] for r in oldrefs)]
        refs=collect(sources)+oldrefs
        save(folder/'evidence.json',refs)
    refs=load(folder/'evidence.json')
    fresh=any(r.get('sha256') and r['sha256'] not in seen for r in refs)
    skip=number>5 and not fresh and (state['stalled']>=2 or now-state.get('last_build',0)<21600)
    if skip:
        save(folder/'gap.json',dict(reason='no additional verified photo files',missing=constraints[:900]))
        state['after']=now+21600
        phase='awaiting_sources'
    else:
        try:
            report=iteration(folder,prior,refs,research)
        except Exception as exc:
            if (folder/'repair.json').exists() and not (folder/'geometry.json').exists():
                save(folder/'rejected.json',dict(reason=str(exc)[-500:]))
                state.update(number=number+1,after=now+3600)
                save(statefile,state)
            raise
        state['builds']=state.get('builds',2)+1
        changed=report['geometry']['sha256']!=last['geometry']['sha256']
        if report['review']['improved'] and changed:
            state['best']=folder.name
            state['stalled']=0
        else:
            state['stalled']+=1
        state['ready']=report['ready'] and state['best']==folder.name
        state['after']=now+(1800 if number<5 else 21600)
        state['last_build']=now
        phase='review_required' if state['ready'] else 'iterating'
    state['number']=number+1
    state['updated']=int(time.time())
    save(statefile,state)
    status(phase,**state)

if __name__=='__main__':
    try:tick()
    except Exception as e:
        status('retry',problem=type(e).__name__)
        raise
