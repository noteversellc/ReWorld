# 闵行校区水系复核 VST-155

2026-12-18，基于 2c5e98e 的本地模型。保留原来的图面坐标系，图上向右为模型 X 正向，向下为 Three.js Z 正向。单位比例沿用原模型，不可当作测绘值。

## 依据和取舍

- [交大船建学院校图](https://oce.sjtu.edu.cn/upload/image/20191030/20191030160121.jpg)用于人工比对思源湖、两处中部水塘、东部圆环、南侧横河折点和过河道路。校图缩到 1520 像素宽后与 districts.py 的图面坐标相符。[农生学院材料第 14 页](https://www.agri.sjtu.edu.cn/storage/agri/web/cn/article/2025/03/4ad87133d393a2681163de8964637194.pdf#page=14)沿用旧底图，标有 2007 年日期，不能按上传年份当成第二份独立现状测绘。
- [校方园林报道](https://news.sjtu.edu.cn/hlxy/20181023/85777.html)确认内河布局及主图北侧植物园的水道。[交大报](https://news.sjtu.edu.cn/jdyw/20180404/8530.html)记录淡水浜及思源湖与水网的关系。
- 目视交叉检查 OpenFreeMap 20261214_190122_pt 的 14/13718–13719/6705 水域、道路和楼宇图层。© [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL。发布批次不等于实地调查日期。仅供核对方位、形状和缺漏，未将底图、瓦片、照片或现成模型装入沙盘。

## 修订与复验

1. 将五段等宽线带和两处规则椭圆换为手绘两岸、河汊和植物园曲水。扩大思源湖南岸，延长北汊，保留包图和燕云亭机位。水体单独导出，UV 第一分量记录到岸距离。旧模型按高度识别水面，无法安全混用新旧脚本和模型包。
2. 补四处淡水浜跨河道路和思源湖北汊跨水路段的桥面起伏与栏杆。近景需实拍核对，桥型、栏杆和拱高均为估算。
3. 初次导出回读发现南段在图面 v=763 附近因负缓冲断开，已加宽窄口并校正 v=748 的桥心。共用的水体投影连通，不代表水下构造已核实。思源湖与外河保留原有两个水位，接缝位于桥下。

依次运行 .venv/bin/python model/campus.py、python3 tasks/check_model.py、.venv/bin/python tasks/check_hydrology.py、npm run pack。用生成物更新 model/assets.json 后运行 npm run assets:check、npm run build、node tasks/check_water155.mjs、node tasks/check_navigation.mjs、npm run offline、node tasks/verify_offline.mjs。Shapely 仅在建模和几何检查时使用。压缩采用 Meshopt 和 gzip。

本机留存 [原版](../output/water155/before/plan.png)、[首轮](../output/water155/v1/plan.png)、[复验](../output/water155/plan.png)、[桥位](../output/water155/bridge.png)、[北汊](../output/water155/inlet.png)、[植物园](../output/water155/garden.png)。首轮与末轮的桥位机位不同，其余同名俯视图可逐一对照。

## 2026-12-18 湖心岛复核

[交大 2021 年 5 月 31 日修缮报道](https://news.sjtu.edu.cn/hlxy/20210531/150403.html)明确燕云亭在思源湖湖心岛上。[2024 年 6 月 5 日交大转载报道](https://news.sjtu.edu.cn/mtjj/20240605/198536.html)提到岛上鸡爪槭。两者支持岛体与植被的存在，报道日期不能代替拍摄时间，未找到可标定尺寸和方位的近期俯拍。

原水面只有外圈，湖水穿过亭基，树木和环石之间露水。现按既有八角台、置石和树带拟合内岸，生成土台和入水坡，重新烘焙到最近岸线的距离。未移动桥或树，未据文字推断树种分布。岛形、坡高仍为估计。待补正上方含全桥的俯视照及东岸沿桥向西的低机位照。

隔离目录 output/water155/island/sandbox 内重导 campus.py，check_model.py、check_hydrology.py、stream.mjs 和 Vite 构建通过。湖面 2520 面、河网 4876 面。导出后回读验证湖面单一连通且仅有一孔、亭基及种植弧无水、环岛和桥下有水，原河网桥高及 9034 个种植点检查通过。在项目根运行 node tasks/check_water155.mjs --island（旧版加 --before），桌面俯视、东桥、南北侧与模拟手机俯视均通过，无控制台错误或着色器告警。对照 [手机原图](../output/water155/island/before/mobile-overview.png)、[手机修订](../output/water155/island/mobile-overview.png)、[桥面原图](../output/water155/island/before/pier.png)、[桥面修订](../output/water155/island/pier.png)。未替换主目录资源及清单，发布前需重新打包并更新哈希。

## 2026-12-19 北汊与环湖步道

[交大设计总院二期项目，2023-05-08 发布](https://qyjt.sjtu.edu.cn/Data/View/472)确认 2023 年校庆前完成木质环线。[改造前](https://qyjt.sjtu.edu.cn/Assets/userfiles/images/meiti/%E5%9B%BE%E7%89%8716.jpg)、[沿岸面向白色建筑](https://qyjt.sjtu.edu.cn/Assets/userfiles/images/meiti/%E5%9B%BE%E7%89%8717.jpg)、[长椅平台向岸线转角](https://qyjt.sjtu.edu.cn/Assets/userfiles/images/meiti/%E5%9B%BE%E7%89%8718.jpg)可辨红棕横板、浅色边带和邻接草地。未确认拍摄坐标与精确日期。沿原岸带重建木步道，止于北汊步桥两头，桥位与北侧河道保持原样。步道宽度、桥头铺装转换处均为估计，照片不能确定具体平台位置、桥型及桥下水位。

在 output/water155/loop/sandbox 隔离导出，check_model、check_hydrology、stream 和 Vite 通过。首次检查误将全湖步道限制在桥头纬向范围，报 AssertionError，回读最北点 X=-12.40、Z=-55.03，改为限定桥区检查。全环木板顶点未落水，桥端在岸、桥下通水，湖心岛、河网和 9034 处植树点通过。湖滨压缩包从 995809 增至 1084528 字节。node tasks/check_water155.mjs --loop 加或不加 --before 各验五个机位，桌面与模拟手机无页面错误和着色器告警。对照 [桥头原图](../output/water155/loop/before/approach.png)、[桥头修订](../output/water155/loop/approach.png)、[西岸原图](../output/water155/loop/before/westbank.png)、[西岸修订](../output/water155/loop/westbank.png)。手机近景只覆盖桥中段。主目录资产与清单未变。

## 2026-12-19 植物园北侧交慧桥

[设计学院 2023 年 3 月 9 日说明及选址图](https://designschool.sjtu.edu.cn/dynamic/news/detail/6409af417619dae7aa53ac83)确认当年二月竣工，跨三号河，连接智慧能源创新学院一侧主路与南洋北路步行道。按图中 20 米跨度、两端 6 米和中间 4 米净宽建模，根据结构图与夜间侧面近照设计三角斜撑。按校园图估计中心 (795,290)，非实测坐标。仅补桥和两端引道，北侧学院路网尚未完整复原。拱高、杆件截面、路口长度和材质是近似值，未模拟镜面反射及灯光。不能据此确定园内其他步桥位置。

在 output/water155/jh/sandbox 隔离导出。首轮俯视发现南端与人行道间留有草带，二次修正为连续坡道。回读验证桥面尺寸、引道端点、桥台在岸、桥下水系连通和植被避让。9034 个树点减至 9031 个。check_model、check_hydrology、stream、Vite 及 node tasks/check_water155.mjs --jh 通过，四个桌面机位和一个模拟手机机位均无渲染报错。湖滨包 1268118 字节。主目录资源未替换。

[侧面原图](../output/water155/jh/before/side.png)、[侧面复验](../output/water155/jh/side.png)、[俯视原图](../output/water155/jh/before/overhead.png)、[俯视复验](../output/water155/jh/overhead.png)。待补南洋北路向北的桥头全景及沿三号河向西的白天侧照。

## 2026-12-19 淡水浜南段分叉

[船建学院校图](https://oce.sjtu.edu.cn/upload/image/20191030/20191030160121.jpg)中南侧横河汇入口以北有校内道路横跨淡水浜。复查前述 OpenFreeMap 的 14/13718/6705 瓦片，汇入口北侧道路标记 service、brunnel=bridge，与下游东川路的 secondary 桥分开。[交大交通指南](https://bcmi.sjtu.edu.cn/dragon-star/traffic.html)所称淡水河桥站在东川路，不能据此命名校内桥。未找到可核准桥型和高程的近期侧拍。

原模型在图面 (905.5,841) 只有贯穿两岸的平路。拆开旧路，沿原轴加入带缓坡、人行道和护栏的过桥段，不改河岸及分叉。沿用现有桥参数，桥面弧度和栏杆为估计。待补汇入口朝北低机位及西侧桥头沿道路向东实拍。

output/water155/south/sandbox 隔离导出。旧版桥心无顶点，旧测试报 ValueError: zero-size array to reduction operation maximum which has no identity，改用存在性检查。首轮桥底检查 AssertionError 误计水下地基，排除完全低于水面的面后复验。回读桥心及左右 7 个模型单位的桥底均高于 1.5，水面为 0.6，桥端在岸，支流连通，9031 个种植点通过。check_model、check_hydrology、stream、Vite 及 node tasks/check_water155.mjs --south 通过。四个桌面机位、一个模拟手机机位无页面错误和着色器告警。湖滨包 1289102 字节。主目录资产未替换。

[南望北原图](../output/water155/south/before/channel.png)、[修订](../output/water155/south/channel.png)、[俯视原图](../output/water155/south/before/fork.png)、[俯视修订](../output/water155/south/fork.png)、[桥头](../output/water155/south/road.png)。

## 待核实

优先找包图北侧向西南俯视入水口、淡水浜南段向北俯视分叉、主图向北俯视植物园以及致远湖南岸朝环岛的近期实拍。继续核对岸线宽度、园内步桥、水位高差、湖心亭岛形和实际桥跨。不能由夜景、单张远景或旧图判定水闸和暗涵。尚未通过照片级实景验收。
