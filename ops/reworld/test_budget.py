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
    queued.write_text('{}')
    resume(root,lambda:dict(stopped=True,notified=True),lambda:True)
    assert queued.exists()
    resume(root,lambda:dict(stopped=False),lambda:True)
    assert (root/'inbox'/'test.json').exists()
print('PASS deferred queue and automatic resumption')
