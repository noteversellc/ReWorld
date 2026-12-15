from budget import checkpoint
from pathlib import Path
from tempfile import TemporaryDirectory
from worker import result,fixture,sample
with TemporaryDirectory() as d:
    calls=[]
    def step(used,t,reset=604800):
        return checkpoint(Path(d),lambda:dict(usedPercent=used,resetsAt=reset),lambda s:calls.append(s['limit']) or True,lambda:t)
    for i,limit in enumerate([16,32,48,64,80,96,100]):
        assert not step(limit-1,i*86400)['stopped']
        assert step(limit,i*86400+1)['stopped']
        assert step(limit,i*86400+2)['notified']
    assert calls==[16,32,48,64,80,96,100]
    assert not step(0,604800,1209600)['stopped']
    try:step(19,604799)
    except ValueError:pass
    else:raise AssertionError('stale counter')
assert result(fixture(),sample())['patch']['changes']['arch']['width']==1.02
bad=sample()
bad['parts']['arch']['width']=88
try:result(fixture(),bad)
except ValueError:pass
else:raise AssertionError('unchecked model output')
print('PASS 7 cumulative thresholds, deduplication, reset, stale data, patch limits')
from resume import resume
with TemporaryDirectory() as d:
    root=Path(d)
    (root/'deferred').mkdir()
    (root/'inbox').mkdir()
    queued=root/'deferred'/'test.json'
    queued.write_text('{}',encoding='utf-8')
    resume(root,lambda:dict(stopped=True,notified=True),lambda:True)
    assert queued.exists()
    resume(root,lambda:dict(stopped=False),lambda:True)
    assert (root/'inbox'/'test.json').exists()
print('PASS deferred queue and automatic resumption')
with TemporaryDirectory() as d:
    calls=[]
    def step(used,t,reset):
        return checkpoint(Path(d),lambda:dict(usedPercent=used,resetsAt=reset),lambda s:calls.append(s['limit']) or True,lambda:t)
    s0=step(16,1000,604800)
    assert s0['stopped'] and s0['notified'] and s0['reset']==604800
    assert calls==[16]
    # ±5s resetsAt jitter within the same week must normalize reset, keep used monotonic and notified=True
    s1=step(15,1010,604800-5)
    assert s1['reset']==604800 and s1['used']==16 and s1['stopped'] and s1['notified']
    s2=step(18,1020,604800+5)
    assert s2['reset']==604800 and s2['used']==18 and s2['stopped'] and s2['notified']
    assert calls==[16]
    # Real time regression (now < state['time']) must raise ValueError
    try:step(18,1019,604800)
    except ValueError:pass
    else:raise AssertionError('time regression accepted')
    # Illegal ±7200s window jumps must still raise ValueError
    try:step(18,1030,604800-7200)
    except ValueError:pass
    else:raise AssertionError('backward 7200s reset jump accepted')
    try:step(18,1030,604800+7200)
    except ValueError:pass
    else:raise AssertionError('forward 7200s reset jump accepted')
    # Valid mid-week upstream window re-anchor (reset > state['reset'] and 0 < reset - now <= 604800)
    re=checkpoint(Path(d),lambda:dict(usedPercent=7,resetsAt=300000+571921),lambda s:calls.append(s['limit']) or True,lambda:300000)
    assert re['reset']==300000+571921 and re['day']==1 and re['limit']==16 and re['used']==7 and not re['stopped'] and not re['notified']
print('PASS resetsAt jitter tolerance, upstream re-anchor, and stale/jump rejections')
