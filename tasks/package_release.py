from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile, ZIP_DEFLATED
import re
dist=Path('dist')
assets=re.findall(r'"/(assets/[^"]+)"',(dist/'index.html').read_text())
assert len(assets)==2 and 'lakeside.glb.gz' in (dist/'index.html').read_text()
pages=Path('output/pages')/Path(next(a for a in assets if a.endswith('.js'))).stem
(pages/'assets').mkdir(parents=True,exist_ok=True)
with ZipFile('output/minhang-campus-web.zip','w',ZIP_DEFLATED) as web:
    for name in ['index.html','trees.json','highland.glb.gz','pavers.jpg','pavers-normal.jpg','lakeside.glb.gz','districts.glb.gz',*assets]:
        copyfile(dist/name,pages/name)
        web.write(dist/name,name)
html=Path('output/offline/闵行校区沙盘.html')
assert 'SiyuanBridge' in html.read_text()
with ZipFile('output/minhang-offline.zip','w',ZIP_DEFLATED) as offline:
    offline.write(html,html.name)
for path in ['output/minhang-offline.zip','output/minhang-campus-web.zip']:
    with ZipFile(path) as archive:
        assert archive.testzip() is None
        print(path,archive.namelist())
