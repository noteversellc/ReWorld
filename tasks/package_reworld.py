from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256

out=Path('output/v61')
artifacts=['Minhang-v1.html','Minhang-v3.html','original.glb','edited.glb','merged.glb','arch.json','xuhui.glb','Siyuan-v3.blend','blender.json','result.json','origin.jpg','offline.jpg','merged.jpg','conflict.jpg','create.jpg','xuhui.jpg']
sources=['model/assets.json','model/assets.mjs','AGENTS.md','docs/photorealism.md','tasks/verify_ideas.mjs','docs/ReWorld-validation.md','model/highland.md','model/xuhui_demo.py','tasks/references.md','tasks/verify_spots.mjs','tasks/check_voice.mjs','tasks/verify_voice.mjs','tasks/check_choices.mjs','tasks/verify_choices.mjs','tasks/check_reworld.mjs','tasks/verify_reworld.mjs','tasks/check_reworld_blender.py','package.json','package-lock.json','tsconfig.json','index.html']
startup="""ReWorld 本机验证版

直接打开 output/v61/Minhang-v1.html 或 Minhang-v3.html，可断网修改思源门。点击“保存修改文件”后，回到在线工作台导入。Blender 可直接打开 output/v61/Siyuan-v3.blend。
运行协作工作台：解压到独立目录，在根目录使用 Node.js 22.17 运行 npm run studio，打开 http://127.0.0.1:5188/ 。已包含工作台构建产物，无需安装依赖。首次打开的浏览器是本机维护者。
拍照纠错 http://127.0.0.1:5188/#photo ，分歧练习 http://127.0.0.1:5188/#practice 。仅在本机使用。
重建工作台：运行 npm ci 后执行 npm run studio:build。使用说明和边界详见 docs/ReWorld-validation.md。本包供验证，未包含校区全量 Blender 创作工程。请保留 model/highland.md 的第三方来源和署名信息。
"""
with ZipFile(out/'ReWorld-editable.zip','w',ZIP_DEFLATED) as z:
    z.writestr('README.txt',startup)
    for name in artifacts:z.write(out/name)
    for name in sources:z.write(name)
    for folder in ['src','studio','output/reworld/build','public']:
        for f in sorted(Path(folder).glob('*')):
            if f.is_file() and not f.name.startswith('.') and f.name!='campus.glb.gz':z.write(f)
with ZipFile(out/'ReWorld-editable.zip') as z:
    assert z.testzip() is None
    assert 'output/reworld/data/db.json' not in z.namelist()
    for file in ['studio/server.mjs','studio/xuhui.glb','output/reworld/build/index.html','output/reworld/build/offline.html','public/districts.glb.gz']:
        assert sha256(z.read(file)).digest()==sha256(Path(file).read_bytes()).digest()
print('ReWorld-editable.zip', (out/'ReWorld-editable.zip').stat().st_size)
