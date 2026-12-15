# 闵行两片区实景对照与多角度验收

**VST-144 · advancing VST-022 / VST-138 · SJTU Minhang District Photorealistic Restoration & 4-Angle Audit**
2026-12-15，基线 `main@ff7eee6`，修订版 `model/vst-138-minhang-photorealism`。本页是本次任务的独立记录。原始要求为复查思源湖核心区、东川路 600 号南大门和东区智能电网中心，修复模型接触与反面缺陷，保留步行通道和网格，重新打包并在桌面和移动视口执行四角度、侧移和连续缩放检查。仅本地提交，不推送、不部署。

**范围**　闵行全校仍是共建验证版。以下“实景已核对”仅指列出的可见特征。反面、屋顶、室内和水下没有成套同向实拍，截图及程序检查只能说明模型表现。两片区均未通过完整照片级验收。

## 证据登记

方向按模型图面，非测量方位。图像仅供目视比较，未进入运行包。资料索引见 [取景笔记](../tasks/references.md)。

|对象与资料|时间、方向|实景已核对与取用边界|
|---|---|---|
|[包图湖岸照片](https://commons.wikimedia.org/wiki/File:Baoyugang_Library@SJTU.jpg)|2010，湖上向北看南立面|对照 `pao-street`。红砖退台、连续横窗、东端楼梯、岸墙、树列和倒影。历史照不能证明重开后的开间和植被。|
|[重开现场图](https://static.zhoudaosh.com/files//himages/2021/20210408/84e2f7c803df0c5a4e03bdf1b9698093.jpg) · [校方报道](https://news.sjtu.edu.cn/mtjj/20210408/145175.html)|2021 年 4 月报道，入口朝门厅，按模型推定北向南|对照 `pao-entry`、`pao-back`。圆砖柱、格梁、台阶、玻璃门及金字。不能据此还原湖畔阅览室。|
|[环湖航拍](https://jjc.sjtu.edu.cn/__local/0/E1/13/D78285891808D74B85E878315FB_51A9924E_95875.png) · [路线](https://jjc.sjtu.edu.cn/info/1028/9051.htm) · [旧校图](https://oce.sjtu.edu.cn/upload/image/20191030/20191030160121.jpg)|航拍日期不详，斜俯视，包图居左。旧图路径标 2019，平面示意|对照 `pao-overview`、`pao-bridge`。核对包图与水湾、小桥及湖岸的关系，路线辅助辨认燕云亭。无法从航拍读取亭柱和瓦口。|
|[校门管理说明](https://xygl.sjtu.edu.cn/info/1016/7004.htm) · [落成报道](https://news.sjtu.edu.cn/jdyw/20180404/1567.html) · [南门照片](https://www.sjtu.edu.cn/resource/assets/img/building/new-door.png)|2006 年落成报道，正照拍摄年份不详，东川路朝北仰看|对照 `gate-front`、`gate-zoom`。600 号南大门，区别于 800 号思源门。18.96 m、石材、对称柱廊、凹槽、雀替、石狮与题字石。排除临时庆典布置。|
|[基建处工程说明](https://jjc.sjtu.edu.cn/info/1042/1286.htm) · [学院街角照片](https://see.sjtu.edu.cn/upload/ueditor/image/20251017/1760682368243235.png)|2017 年工程介绍，2012 年底土建完成。图片路径为 2025 年 10 月，拍摄时间未知，推定东北望西南|对照 `grid-front`。思源南路南侧、元培路与叔同路之间，东五层办公、西两层实验。端墙、楼梯框、阳台与绿篱可辨，屋顶和实验楼背面不可辨。|

## 修订和差异

### 思源湖核心区

- **模型已核查**　包图退台楼板改为实体，窗台伸入墙体，东翼侧面和背面补窗带、压顶与外梯支承。北台阶下落至地面，入口补双圆砖柱、格梁与雨棚边梁。收回重复窗片和越界书架，保留通道、阅览室两端门洞。岸墙压顶随转角拼接，补步道外边、长椅靠背支架和灯座。桥面与三道扶栏共用拱线，墩顶接桥底。
- **模型已核查**　燕云亭的台基层叠合，柱脚与柱头接续，檐口内外封边，檐下支承和上层八角筒加高。栈道补承梁、桩、贴合八角台的木面和岸端台阶，移开占道灯杆。
- **结构推断与待核实**　补拍东翼、北门正侧、通道转角、桥下、亭背与仰视檐底。窗距、柱径、桥拱、亭顶曲率、栈道长度和常水位均为估计。室内是可通行的虚构场景。
- **待修复**　入口照片右侧竖排馆名与前端横排馆名有差异，门侧雕塑、侧翼、雨棚也未完全匹配。历史湖照的树冠遮挡更密。亭旁程序柳枝在部分方向遮檐，需结合实拍校正。标牌与部分植被归前端，本次未修改。

### 南大门与智能电网中心

- **模型已核查**　前场板落地，石狮与题字石坐在圆台上，补栏杆端柱、门框双面错缝、岗亭背窗与侧窗、题字石背面边框。柱廊三层梁按同一径向截面拼接，纠正雀替侧面绕序。题字仅在朝东川路一侧。以广场 0.96 m 为基准，顶标高 19.92 m。
- **模型已核查**　办公楼东侧补玻璃侧返、竖框、入口平台，西侧高于实验楼处补窗，实验楼西侧补百叶横档。两楼加女儿墙和压顶，设备补格栅，广场板下接地面，补缘石与灯脚。两楼起点均为 0.73 m，含设备顶标高分别为 23.55 m 和 12.21 m。
- **结构推断与待核实**　补拍校内向南全幅、柱头仰视、岗亭四面和碑背。核实石狮细刻、柱距、分缝及广场边界。电网楼需补拍西南侧、实验区、屋顶及出入口铺装。设备、楼高、楼梯玻璃深度和背窗排列均按比例推断。
- **待修复**　石狮卷毛和碑文字体仍简化。校外街景在门后远处缺失。电网楼街角的车辆遮住部分台阶，与照片的树列、车位和标线不完全一致，背面阳台与百叶重复明显。

## 交互版留证

在项目根使用 Node 22.22.0。先用 `.venv/bin/python model/campus.py`、`python3 tasks/check_model.py`、`npm run pack` 生成并检查本地包，按实际字节更新清单，再执行 `npm run assets:check`、`npm run build`、`node tasks/check_navigation.mjs`、`node tasks/check_minhang_photorealism.mjs`。Node 系命令均在 `PATH="/Users/mac/.nvm/versions/node/v22.22.0/bin:$PATH"` 下执行。

审计脚本在 127.0.0.1 随机端口提供 dist，使用 Chrome 及 `--enable-unsafe-swiftshader`。仅在测试响应中暴露现有 OrbitControls 以定位相机，隐藏界面控件，未替换场景、光照、材质或渲染器。等待 canvas 可见、片区解析完成且加载层消失。两种视口各对四个对象执行右键侧移和连续五步滚轮靠近，逐步检查距离变小。亭子另以 15° 间隔绕行一圈，每 90° 取图。移动端为触屏视口模拟，侧移和滚轮仍由鼠标事件驱动，未实测真机双指操作和帧率。

下表文件名均相对于 [output/vst138/](../output/vst138/)，扩展名为 `.png`。该目录按项目规则忽略，需在本地打开。每行最后一列分别加 `-shift.png`、`-zoom.png`。基线目录 `before/` 来自修改前构建加 `--before`，可直接对比同名的 `pao-east`、`pao-bridge`、`pavilion-street`、`gate-back`、`gate-closeup` 和 `grid-front`。调整过遮挡的机位不作同机位对比。

|视口与地点|全景|街道视角|近景|反面|侧移、缩放前缀|
|---|---|---|---|---|---|
|1280×800 包图|pao-overview|pao-street|pao-closeup|pao-back|pao|
|1280×800 亭|pavilion-overview|pavilion-street|pavilion-closeup|pavilion-back|pavilion|
|1280×800 门|gate-overview|gate-front|gate-closeup|gate-back|gate|
|1280×800 电网|grid-overview|grid-front|grid-closeup|grid-back|grid|
|390×844 包图|mobile-lake|mobile-pao-street|mobile-pao-closeup|mobile-pao-back|mobile-pao|
|390×844 亭|mobile-pavilion-overview|mobile-pavilion-street|mobile-pavilion-closeup|mobile-pavilion-back|mobile-pavilion|
|390×844 门|mobile-gate-overview|mobile-gate|mobile-gate-closeup|mobile-gate-back|mobile-gate|
|390×844 电网|mobile-grid-overview|mobile-grid|mobile-grid-closeup|mobile-grid-back|mobile-grid|

**补充近检**　`pao-entry.png`、`pao-east.png`、`pao-bridge.png`、`pao-passage.png`、`pao-room.png` 检查入口、侧翼、桥和室内通行。斜看 `pavilion-pier.png` 检查水边桩梁。两种视口分别查 `pavilion-orbit-{90,180,270,360}.png` 和同名加 `mobile-` 前缀的照片。门内外补 `gate-arc.png`、`gate-guard.png`、`gate-inscription.png`、`gate-stele.png`。电网楼补 `grid-roof.png`、`grid-west.png`、`grid-plaza.png`。

**复查经过**　首轮机位从阅览室切向亭子时高度被室内控制限制，全景只拍到水面。将室内放到末尾并增加相机位置断言。南门反面仰视发现雀替缺面，修复侧面绕序后重新导出、打包。移动环绕曾触发 `AssertionError [ERR_ASSERTION]: mobile-pavilion-orbit-90.png range 33`，原图在 `before/occluded-orbit.png`。相机处于树冠内，改用 18 m 环绕半径，在北侧升高，保留原亮度检查。PNG 逐张检查视口尺寸、文件大于 15000 字节、64×64 降采样亮度极差大于 35。非空断言不能判断主体和结构，须结合人眼复查。

**使用体验**　够用按“从北门进馆、穿阅览室到湖畔、沿桥看亭、回望南门、转到电网楼”逐段核查，含中途接管。易用以门洞、台阶、连续栏杆和无遮挡的栈道辨认路径，验证偏心聚焦不改变朝向。乐用检查侧移时窗沿、廊底、倒影、阴影和近景接缝的稳定性，保留自然遮挡。远景树冠、反射和材质随相机与光照变化，有限机位无法排除所有穿插和细节跳变。

整盘优化继续走工作台“提优化建议”，局部纠错用选点、方向和照片。保留原始反馈、版本、同机位前后截图，再分别登记归档与实景核验结论。

## VST-144 验收状态

- [x] 本轮代码修订、本地导出和交互版审计完成。36 个网格组，9,015 个种植点。9 项资产校验通过，树文件重建后哈希未变。导航通过北门至湖边、接管中断和偏心聚焦测试。Blender 报告可选 Draco 动态库缺失，本项目使用 Meshopt 与 gzip，解码回读校验通过。Vite 提示主包超过 500 kB。
- [x] [最终运行日志](../output/vst138/full.log)记录桌面 41 张、手机模拟 28 张，共 69 张。亮度极差取整后 129 至 234。页面异常、控制台错误与着色器警告均为零。已逐图查看，复查机位能看到连贯桥栏、露出的亭基与栈道、门后完整雀替和办公楼背窗。手机竖屏环绕为局部特写，亭顶全貌见俯视图。侧移与缩放样本未见新的明显悬浮、闪面或空白帧。
- [ ] 保留上表所限的实景核验范围，继续补拍并处理各片区已列差异。本地提交包含本页、模型代码、资产清单和测试。未合并、推送、发布资产或部署。
