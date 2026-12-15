from pathlib import Path
import json,sys,unittest,hashlib
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'ops'/'reworld'/'restore'))
from survey import survey
from evidence import fetch
class Restoration(unittest.TestCase):
    def test_immutable_baseline(self):
        model=root/'output/v91/base.glb'
        self.assertEqual(hashlib.sha256(model.read_bytes()).hexdigest(),'bc4f03e0fc930bd926380413bcf3af8f999b7898160b3a9999565ba79e7d8f9a')
        stats=survey(model)
        self.assertEqual(sum(stats['triangles'].values()),2776)
        self.assertIn('road',stats['boxes'])
    def test_unverified(self):
        for f in (root/'output/v91').glob('v00[34]/report.json'):
            r=json.loads(f.read_text())
            self.assertFalse(r['ready'])
            self.assertEqual(r['matched'],0)
    def test_local_urls_blocked(self):
        for url in ['file:///etc/passwd','http://127.0.0.1','https://127.0.0.1/','https://192.168.1.2/','https://169.254.169.254/','https://test@localhost/']:
            with self.assertRaises(ValueError):fetch(url)
if __name__=='__main__':unittest.main()
