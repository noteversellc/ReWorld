"""Reproduce public/highland.glb.gz from the credited file in highland.md."""
from pathlib import Path
import gzip, hashlib, sys, struct, json
raw=Path(sys.argv[1]).read_bytes()
expected='9809b6b784bfae7bd2dbe14e9dcf7ea6a2277485'
if hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()!=expected:
    raise ValueError('Source GLB does not match the credited revision')
size=struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+size])
print(doc['asset']['extras'])
packed=gzip.compress(raw,compresslevel=9,mtime=0)
assert gzip.decompress(packed)==raw
Path('public/highland.glb.gz').write_bytes(packed)
print(len(packed),'compressed bytes')
