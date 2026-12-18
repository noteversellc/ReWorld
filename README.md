# ReWorld · 三维沙盘共建

[ReWorld 产品与技术设计方案](docs/ReWorld-design.md) · 公开能力、共建流程、历史复原和试点验收。

上海交通大学闵行校区主题实时三维沙盘。以[官方地图与湖畔摄影](tasks/references.md)为参考，手工编排闵行校区东西片区、主要道路、水系、运动场及教学生活组团。采用历史校图示意，楼宇位置、数量、尺度和外观有简化。阅览室是想象设计。请勿用作导航或建筑测量。

本项目默认执行[照片级复原验收](docs/photorealism.md)。当前闵行校区为共建验证版。在本机工作台顶部点击“提优化建议”，可以连续保存文字或语音转写，并导出 TXT 交给 AI。

[闵行校区](https://reworld.place/sjtu)默认进入浏览模式。点击“参与共建”可以纠错、上传照片和查阅版本，点击“返回浏览”继续参观。两种模式共用一个画布，未提交的说明在本页切换时保留。带有有效 spot 或审核编号的链接直接打开共建面板。旧站 sjtu-sandbox.pages.dev 仅发布 ops/pages-sjtu 中的跳转规则，模型及应用由 ReWorld 发布流程更新。

[学道街](https://reworld.place/xuedao)、地图生成的街区和独立 GLB 沙盘也默认进入浏览模式。可直接切换视角，具备地面数据的街区可进入漫游。“参与共建”打开当前项目的编辑功能，首次进入共建时才加载上传记录。“返回浏览”保留当前页面的表单内容。空白草稿会先显示地点，进入共建后可以描述场景或添加 GLB。专用离线编辑文件保留编辑入口。

## 获取代码与模型

使用 Node.js 22.17 或更高兼容版本。浏览器体验见 [地球仪](https://reworld.place/)、[闵行校区](https://reworld.place/sjtu) 和 [成都学道街](https://reworld.place/xuedao)。学道街默认显示街区全景，当前部件纠错限于 A01 的临街入口和屋顶。

```sh
npm ci
npm run studio:build
npm run studio
```

工作台地址为 http://127.0.0.1:5188/earth 。只构建交大独立站时执行 `npm run build`。首次运行 dev、build、studio:build 或 offline 会按 [模型清单](model/assets.json) 下载缺少的运行资源，逐项核对大小和 SHA-256。已校验的文件可离线复用。普通构建不运行 Blender，不需要原始校园 GLB。

- `npm run assets:check` 只验本地文件。默认下载地址为 `https://reworld.place/assets/<sha256>`。可用 `REWORLD_ASSET_BASE` 指定替代 HTTPS 镜像。
- 离线恢复时先把匹配版本的私有模型备份解压到独立目录，保留 public、studio 层级。运行 `REWORLD_ASSET_DIR=/path/to/backup npm run assets:fetch`。校验失败会停止，不会覆盖本地修改。请先另存不匹配的文件再重新获取。
- 生成新模型后用 `REWORLD_LOCAL_ASSETS=1 npm run build` 预览本地改动。正式发布前更新清单内变更文件的字节数和 SHA-256，运行 `npm run assets:check` 及 `npm run studio:build`。如替换学道街源模型，还要重新验证部件映射和 studio/trial.ts 的摘要。发布脚本将已校验的运行文件按内容哈希暂存并上传，保留旧哈希供历史版本使用。先验证新资产可读，再提交清单。避免将私有源文件、用户投稿、备份或凭据放进 public。
- 初始私有备份为 ReWorld-assets-v1-459df255.zip，包含 Blender 场景与 public/campus.glb.gz。要还原中间文件可运行 `gzip -dc /path/to/backup/public/campus.glb.gz > model/campus.glb`。原始模型、压缩副本和运行资源均不进 Git。

## 正式站更新

推送至 GitHub main 后执行 `sh ops/trial/update.sh`。服务器直接拉取最新 main，在容器内构建并验证后切换。详见[部署与回退](docs/ReWorld-xuedao-trial.md#运维)。

## 在本机体验

使用 Node 22.17 或更高兼容版本。首次安装运行 `npm ci`，之后运行 `npm run dev -- --host 127.0.0.1 --port 5186`。用启用 WebGL 2 硬件加速的浏览器打开 http://127.0.0.1:5186 。已有模型时不需要安装 Blender。执行 `npm run build` 会类型检查并输出 dist，需以 HTTP 从站点根路径提供服务。

- 左键拖动环绕，右键平移，滚轮向指针处缩放，双击向所选位置推近，触屏使用单指和双指。WASD 平移，Q/E 升降。相机限制在地面以上，有近远裁切，室外没有建筑碰撞检测。
- 底栏的“校园全景”支持点击地标，“片区导览”按区域列出目的地。点击全景中的“智能电网大楼”，或选择“片区导览 → 东区教学与科研 → 智能电网大楼”直达。所有入口仅移动相机。可按 WASD 从包图北门下台阶，沿走廊向西再向南穿过阅览室，走到湖边。室内拖动环顾，滚轮和右侧加减前后移动。Esc 回全景。地面层通道按漫游需要设计。
- 打开 [主图书馆](https://reworld.place/sjtu#main-library)，点击“进入中庭”，也可以直接打开[主馆中庭](https://reworld.place/sjtu#atrium)。拖动环顾，滚轮或 WASD 移动，点击“退出中庭”返回广场。目前只开放中庭中央通道。楼梯和上层供观赏，建筑尺度、室内陈设按照片估算。
- 点击开启音乐，Web Audio 按音符和弦表现场生成，有淡出包络和延迟回声。默认静音。

## 飞行模式（预览）

在室外点击底栏“飞行模式”，或[直接从思源湖起飞](https://reworld.place/sjtu#flight)。点“自动巡航”从最近的航段接入环校路线，点击“常速”切换高速。拖动或按移动键可接管。WASD 水平移动，Q/E 下降和上升，方向键调整朝向和俯仰，Shift 临时加速，空格悬停，Esc 原地退出。触屏长按方向及升降按钮，拖动画面转向。

采用第一人称航拍相机，起飞阶段自动调整高度，巡航范围为沙盘参考高度 48–650 米。无逐栋碰撞检测。航向以沙盘负 Z 轴为北。按既有模型范围限定活动边界。用 Node 22 运行 `node tasks/check_flight.mjs` 检查固定时间内不同帧率下的航程。运行 `node_modules/.bin/vite build --outDir output/v53/web` 后可用 `node tasks/verify_flight.mjs` 检查 Chrome 交互。

## 编辑和重新生成

项目使用独立 Python 3.11 环境中的 bpy 4.2.0 和 numpy 1.26.4。在项目根目录运行下列命令会重新生成模型，手动编辑过的文件请先另存。

```sh
uv venv --python 3.11 .venv
uv pip install 'numpy==1.26.4' bpy==4.2.0 shapely==2.1.2
.venv/bin/python model/campus.py
npm run pack
```

Blender 源场景为 model/Minhang.blend。model/campus.py 调用 library.py、districts.py、smart_grid.py、street.py、eaves.py，导出 model/campus.glb 和 public/trees.json。房间和楼体使用同一坐标系。npm run pack 会无损压缩生成 model/campus.glb.gz 并逐字节复核，再生成 public 中的运行分区。该命令只用于重新制作模型。预览使用支持 WebGL 2 和 DecompressionStream 的现代浏览器。

## 加载与画质

当前全部校园共用一份场景，首屏请求一次压缩模型，跨区不重新下载。原始 GLB 约 39.32 MB，压缩后约 5.42 MB。压缩只减少传输，运行内存还包括解压数据、GPU 缓冲、程序纹理、阴影、倒影和后处理目标。后续如果增加大量独立室内或精细楼宇，可继续按空间分块并按距离预取和释放。

src/grove.ts 根据距离分配树冠和枝干实例。src/daylight.ts、src/surface.ts、src/photography.ts、src/water.ts 分别处理天空日光、材质、接触阴影和反射。细节以网页输出为准。照片只用于视觉比较。

## 验证

- python3 tasks/check_model.py 检查导出模型、建筑关系与植树点。
- node tasks/check_navigation.mjs 以固定步长检查北门到南岸步行路径和中断逻辑。
- 开启本机预览后运行 node tasks/verify_navigation.mjs，使用 Chrome 检查全景推近、进出房间、跨区移动、竖屏及模型请求次数。
- node tasks/verify_photo.mjs 检查多个机位。output/photo-review 下的 round1 至 round3 为中间版本，travel 开头为连通布局验证。

## 离线使用

将 `output/offline/闵行校区沙盘.html` 复制到电脑本地，用新版 Chrome 或 Edge 打开即可。收到 `output/minhang-offline.zip` 时先解压。无需启动服务器、安装 Blender 或运行构建命令。音乐由浏览器在点击开启后合成。需要支持 WebGL 2 与 DecompressionStream 的浏览器，建议启用硬件加速。

离线文件是打包当时的版本。开发者修改场景后，先运行 `npm run pack` 更新模型压缩包，再运行 `npm run offline` 生成新的单文件 React 应用。用 `node tasks/verify_offline.mjs` 在 Chrome 离线环境验证。常规 dist/index.html 仍应通过 HTTP 打开。

## 门桥、能源演示与传输

站点根路径后加 `#siyuan` 可直达思源门，加 `#vpp` 打开虚拟电厂。除 19 个校园机位，另设电厂总览、光伏、车位和充电区四个机位。门桥和车队由 src/siyuan.ts、src/fleet.ts 在运行时替换 Blender 底图的旧占位体。因此单独打开旧 .blend 或 GLB 看不到这些细节。光伏与充电桩只在电厂图层显示。src/power.ts 模拟 15 分钟内的发电、负荷、充电调度和结算。点暂停、拖动时间轴或重演另一工况即可比较结果。设备、费率及收益为虚构演示，无外部接口。

联网版按 model/stream.mjs 输出的 lakeside.glb.gz 和 districts.glb.gz 分阶段加载，保持同一场景。网站发布目录应包含 index.html、assets、trees.json 和这两份模型。单文件离线版内嵌同样的两份压缩数据。修改基础模型后先执行 npm run pack，更新和验证清单后再执行 npm run build 与 npm run offline。

### 主动虚拟电厂 · 多楼联动

从「虚拟电厂」或 `#vpp` 进入。按 2026 年 3 月 19 日范帅 00:04–00:16 发言编排。镜像展示模拟快照，回放按分钟加速，互动默认显示期末，改变方案会从头重算。联动全景可复位，充电站演示保留原能量、信息与资金视图。楼间连线表示聚合关系，非实际配电线路。能源保障楼与巴黎卓越工程师学院为示意点，储能为虚拟资源。

- 光伏从 80 降到 20 kW。初始进线 490 kW，防线 500 kW。用演示期分钟峰值超限量乘 30 元/kW 估算损失，不对应实际计费周期。
- 检修时单台上限 500 kW，三车各 20 kW，第 1 分钟接入。可从超限 50 kW 切换到超限 25 kW 或压至上限。没有为过载风险虚构收益。
- 需求响应基线 500 kW，四段目标依次为 440、420、430、450 kW。各段功率恒定，四段偏差均在 ±5% 内才按响应电量奖励 1.50 元/度。
- 调节按储能、空调、电院约 5:3:2 分摊，按已结束分钟积分，补偿 0.35 元/度。净收益扣除补偿。上述均为教学算例，不代表学校实测、实际合同或上海市场规则。未接入设备控制。
- Node 22 下执行 `npm run offline` 后运行 `node tasks/verify_dispatch.mjs`，需本机 Chrome。
