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

## 待核实

优先找包图北侧向西南俯视入水口、淡水浜南段向北俯视分叉、主图向北俯视植物园以及致远湖南岸朝环岛的近期实拍。继续核对岸线宽度、园内步桥、水位高差、湖心亭岛形和实际桥跨。不能由夜景、单张远景或旧图判定水闸和暗涵。尚未通过照片级实景验收。
