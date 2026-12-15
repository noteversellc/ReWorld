"""Return bounded, non-executable metadata to the owner's local studio."""
from pipeline import HERE,load,TARGET
import json,sys,re
state=load(HERE/'state.json') if (HERE/'state.json').exists() else dict(best='v003',number=4)
status=load(HERE/'status.json')
versions=sorted([p.parent.name for p in HERE.glob('v*/report.json') if re.fullmatch(r'v[0-9]{3,9}',p.parent.name) and int(p.parent.name[1:])<state['number']],key=lambda name:int(name[1:]),reverse=True)
selected=sys.argv[1] if len(sys.argv)>1 else state['best']
if selected not in versions:raise ValueError('unknown revision')
folder=HERE/selected
report=load(folder/'report.json')
evidence=[dict(title=r['title'][:140],url=r['page'],date=r['date'][:80]) for r in report['references'] if r['page'].startswith('https://') and len(r['page'])<=900]
data=dict(project=TARGET['id'],original=TARGET['asset'],version=selected,best=state['best'],versions=versions[:12],phase=status['phase'],updated=status['updated'],after=state.get('after'),rounds=state.get('builds',state['number']-3),hash=report['geometry']['sha256'],matched=report['matched'],ready=report['ready'],changes=report['changes'][:650],assumptions=report['assumptions'][:650],issues=report['review']['differences'][:800],next=report['review']['next'][:520],sources=evidence)
print(json.dumps(data))
