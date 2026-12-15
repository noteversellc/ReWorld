"""Verify the public assets against the immutable directory that was uploaded."""
import concurrent.futures
import subprocess
import sys
from pathlib import Path

folder=Path('output/pages')/sys.argv[1]
assert folder.parent==Path('output/pages') and folder.name.startswith('index-')
assets=['index.html','trees.json','highland.glb.gz','pavers.jpg','pavers-normal.jpg','districts.glb.gz','lakeside.glb.gz',*[str(f.relative_to(folder)) for f in (folder/'assets').glob('index-*')]]
assert len(assets)==9
def check(asset):
    url='https://sjtu-sandbox.pages.dev/'+('' if asset=='index.html' else asset)
    raw=subprocess.check_output(['curl','-fsSL','--compressed','--max-time','28','--retry','2','--retry-all-errors',url])
    assert raw==(folder/asset).read_bytes(),asset
    print(asset,len(raw),'verified',flush=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    list(pool.map(check,assets))
