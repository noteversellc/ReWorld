from budget import authorize
from worker import DEFAULT,ROOT
import subprocess,sys,json,os
os.umask(0o077)
authorize()
job=dict(base=1,parts=DEFAULT,note='思源门首轮核查。已有校档案馆文字证据为南向北双梁汇合、白色混凝土外观和横向铜牌，无实测尺寸。对照代码检查主拱颜色和铭牌。只在有充分证据时提修改，否则返回 needs_evidence 并说明最值得补拍的具体机位。')
subprocess.run([sys.executable,'-B',str(ROOT/'submit.py'),'siyuan-review-01','--approve-once'],input=json.dumps(job).encode(),check=True)
