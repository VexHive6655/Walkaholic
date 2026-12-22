# 任务板
待办 → 进行中 → 待验收 → 完成；阻塞时注明解除条件。主控维护，每张卡一行。

|ID|目标|依赖|角色与实际模型|写入范围|状态|证据或阻塞|
|---|---|---|---|---|---|---|
|T01|项目检查及工具接入|无|主控 Astra|本地项目|完成|CLI open 与新版首页文案|
|T02|散步手记与分类限额|T01|主控 Astra|journey、pages、scripts|待验收|19 组模拟通过，待独立复核和真机验证|
|T03|行动力和委托链|T02|主控 Astra|候选版客户端、commissions、scripts|待验收|21 组模拟通过，待隔离环境验证与独立审查|
|T04|剪影、徽章、分阶段文案与回执|T03|主控 Astra|board、roster、images/stamps、scripts|待验收|22 组模拟通过，待真机检查中文排版与弹窗|
|T05|旅人动作、世界光源与同伴对白|T04|主控 Astra|game、utils、scripts|待验收|24 组模拟通过，待真机复核昼夜光照与对白显示|
|T06|旅程页世界行装与差分步态|T05|主控 Astra|game、traveler、scripts|待验收|25 组模拟通过，待真机检查换装、夜灯和窄屏双人遮挡|
|T07|同行身高行装、双人交流、四足与天气互动|T06|主控 Astra|party、game、traveler、scripts|待验收|26 组模拟通过，待真机复核头顶气泡、雨雪和四足动作|
|T08|独立 HTML 演示场|T07|主控 Astra|scripts、工作区 HTML|本地演示可用|Edge 无头测试通过，待人工视觉验收|
|T09|奥卓德克十字灯管与昼夜预览|T08|主控 Astra|roadlight、game、scripts、HTML|待验收|27 组模拟及 Edge 96 组合通过，待真机检查|
|T10|云端取数、存档并发、旧权益和环境隔离|T09|主控 Astra|五函数、客户端、模拟与联调清单|已还原|加固方案存 archive/T10-加固备选，本轮不部署；四函数与线上字节一致|
|T11|前台自动同步微信运动与刷新可见页面|T10|主控 Astra|客户端与模拟测试|本地通过|29 组模拟；未改云函数及存档结构|
|T12|增量更新包整合：底层还原+交付清单|T11|主控 Astra(v4-pro 接手)|cloudfunctions、客户端协议、scripts、三份清单|本地通过|29 组模拟+63 份语法+六文件 MD5 一致；待独立审查、隔离真机验收与发布|
|T13|云函数协议不变安全加固包|T12|主控 v4-pro|getSteps、getProgress、login、commissions、scripts|本地通过|30 组模拟；水印校验/只升不降/按天去重/防重建档/审计日志；待测试环境实测与独立审查|
|T16|bg2d v7 背景接入 + 可解锁天象（任务/任务链）|T15|主控 v4-pro|bg2d、weather、game、board、quest、tasks、commissions、scripts、stamps|本地通过|32 组模拟 + lint/audit/full-run 通过；需重新部署 commissions 云函数；待真机复核渲染帧率与天象切换|
|T17|bgAssets 扩展素材库接入（地面物件/天空彩蛋/扩展地标/FX）|T16|主控 v4-pro|bgAssets、bg2d、game、scripts|本地通过|33 组模拟全通过；扩展地标支持显式 shape 与每世界中景；待真机复核画面密度与帧率|
|T18|登录欢迎页 + 头像云存储持久化 + 旅途统计像素地图 + 按钮适配|T17|主控|welcome、user、profile、step-sync、map、pixel-map、game/index 样式|本地通过|34 组 sim 全绿（新增 welcome-sim）；待开发者工具真机验收|
|T19|多城市景点映射（首期：深圳 / 北京 / 重庆）：支线任务与色彩试炼按城市解析地点|T17（可并行）|主控|journey/cities、journey/index、journey/trials、pages/quest、pages/trial、app、scripts|本地通过|新增 journey/cities.js：3 城 × 12 地点（名称+坐标）、16 个支线拍照提示与 3 个标题按城市覆盖、试炼 0–10 的地点/地铁/目标/灵感覆盖（11 通用）；quest/trial 页新增手动城市选择（不申请定位）并本地记忆；35 组模拟通过（新增 cities-sim.js），lint-decl/audit 通过；待真机复核选择器样式与北京/重庆坐标（人工近似）；未部署|
|T20|主界面与欢迎页按钮多机型排列适配|T19|主控|game.wxss、welcome.wxss、scripts/layout-sim.js|本地通过|game 操作区两列由 CSS Grid 改为 Flex；用 `button.btn` 标签+类选择器 + `!important` 覆盖 style:v2 的 button 默认 184px 宽度（老 WebView 兼容）；game 页补底部安全区；欢迎页 avatar/mini/enter 按钮宽度与 margin 覆盖；新增 layout-sim.js（10 种机型宽度测算 + 静态守卫），36 组模拟全过；待开发者工具多机型真机目检|
|T21|旅途统计页像素手账风改造（对齐旅途委托板 / walkaholic.md）|T20|主控|app.wxss、pages/index/*、scripts/stats-sim.js|本地通过|导航栏 #183630 白字 + 下拉 light；app.wxss 新增 15 个墨绿/羊皮纸令牌；index 页改为 stats-page + 暗底金字 hero-panel + 3 张羊皮纸卡片（4rpx 深描边 + 6rpx 硬边阴影 + 双层内框 + 虚线分隔）+ ◆/▸ 字符；主按钮琥珀金直角、次按钮暗绿底，带按压位移；旧白/绿/圆角样式全部移除；27 个数据绑定与 11 个事件保留；新增 stats-sim，37 组模拟全过；待开发者工具目检|
|T22|「我走了多远」像素地图艺术升级（walkaholic_12.md）：明快调色板 + 缩放相机 + LOD 地形 + 动效|T21|主控|pixel-map、images/map/pixel-world.png、pages/map/*、scripts/map-style-sim.js、scripts/recolor-pixel-world.py|本地通过|pixel-world.png 32 色重映射为浅海/鼠尾草绿/暖沙黄/冰蓝雪山；pixel-map 新增 PALETTE / createMapCamera(1.0–3.5x、包围盒 clamp) / TERRAIN_DRAWERS（树/山/仙人掌/浪花/风车）/ scatterTerrain（12 条真实路线各 10–21 个 LOD 地形）/ 雪顶(s>=1.8) / 云(s<2.4) / 呼吸光标；map 页 canvas 接入双指缩放、单指拖动、重置视角、130ms 动效循环（onHide 停）；页面整体改墨绿+羊皮纸手账风（导航、hero、atlas、progress 卡）；新增 map-style-sim（相机/地形/绘制 mock/静态守卫），38 组模拟全过、lint/audit/语法通过；待真机验证手势手感与帧率|
|T23|像素-矢量混合 LOD：放大时精细度递增（矢量路线 / 矢量地形 / 矢量海岸线 / 登山加密采样）|T22|主控|pixel-map、utils/map-coast.js、scripts/extract-coast.py、scripts/map-style-sim.js|本地通过|新增 getDetailLevel(1.3→2.8)；≤1.3x 纯像素点阵，2.8x+ 完全矢量；路线 Catmull-Rom→贝塞尔平滑（未走虚线 / 已走深色路基+金线，1.3–2.8x 交叉淡化）；地形图标 detail≥0.5 切矢量线稿（山体受光面+雪线、圆树冠+高光、风车梯形塔+旋转叶片、仙人掌/浪花）；矢量海岸线从底图 marching squares 提取（191 环 / 3900 点，scripts/extract-coast.py → utils/map-coast.js），高倍描边+浅海光晕；高倍位图开双线性平滑；登山线按屏幕逻辑像素恒定重新采样高程(放大细节变密) + marching squares 矢量等高线；mock/静态守卫扩到 38+ 组全过；lint/audit/语法通过；待真机验证放大观感与帧率|
|T24|登山地图崩溃排查 + 渲染健壮性加固|T23|主控|pages/map/map.js、utils/pixel-map.js、scripts/map-style-sim.js|本地通过|开发者工具实测：进入地图→切「登山」1.0x 正常；临时把相机设在 2.6x 测登山/环球也正常，Console 无报错；未能复现崩溃。加固：paintMap 外层 try/catch（报错只 console.error + stopAnim，不崩页面）；topo 纹理 屏幕逻辑像素 2px→3px（fillRect ~25k→~11k）、Float32Array 网格缓存复用；paintWorld/paintTopo 尺寸/相机 NaN 兜底 safeCam + 尺寸上限；触摸事件 clientX→pageX 兜底 + NaN 防护；scale clamp 0.2–4；38 组模拟全过|
|T25|真机调试无法启动排查 + 启动期 no-cloud 修复|T24|主控|utils/cloud-ready.js、app.js、scripts/cloud-ready-sim.js|本地通过|① 日志显示基础库 3.18.2 是灰度中的调试基础库（开发者工具本身提示去 详情→本地设置 更改基础库版本）→ 建议换正式版后重新编译再真机调试；② 日志 [walk-journey] 进度同步: 跳过（no-cloud） 确认为代码 bug：cloud-ready 在 App.onLaunch 早期调 getApp() 可能拿不到实例 → cloudOk 读不到 → 误判 no-cloud，启动时云端拉取被跳过。修复：cloud-ready 增加模块级 appFlag（app.js 在 cloud.init 成功/失败时 setReady(true/false)）；getApp() 可用但 cloudOk=false 时仍判不可用；无 getApp 的测试场景保持原语义。新增 cloud-ready-sim；39 组模拟全过，lint/语法通过|
|T26|登山地图放大卡死修复：手势重绘节流 + 动画自适应降速 + 降低等高线采样成本|T25|主控|pages/map/map.js、utils/pixel-map.js、scripts/map-style-sim.js|本地通过|病根：捏合/拖动时 touchmove 每秒几十次、每次直接全量重绘 paintTopo（网格采样 + fillRect + 5 级 marching squares 等高线），主线程被连续占满导致卡死/崩溃；放大档位越高越重（矢量与等高线层启用）。修复：① 新增 requestPaint()（80ms 合并多次手势，松手 flushPaint 立即补一帧），onTouchMove 改用它；② startAnim 由 setInterval(130ms) 改为 setTimeout 链，间隔随 detail 放大 130→约 240ms，登山不跑动效；③ 等高线逻辑像素 3px→4px（fillRect/等高线扫描约再减半），contourAtLevel 去掉每格数组分配改为直接 moveTo/lineTo；④ onUnload 清理 _paintTimer。桩测：20 次捏合 touchmove 同步重绘 0 次、80ms 后台 1 次、松手补 1 次；scale 可达 3.5。39 组模拟全过，lint/语法通过|
|T27|地图拖动卡顿优化：手势快速帧 + 首次移动 0 延迟 + 填色批优化|T26|主控|pages/map/map.js、utils/pixel-map.js、scripts/map-style-sim.js|本地通过|手势中（_gesturing）paintMap 传 fast：世界图跳过海岸线/矢量地形/云/文字标签，登山图格点放大(4px→6px)并跳过矢量等高线/地形/标签/云；松手立即 flushPaint 全细节帧。requestPaint 改「首次移动立即画 + 之后 60ms 节流」（原先首次延迟 80ms）。登山色块 fillStyle 仅在颜色变化时重设。模拟验证：世界快速帧 stroke 3<8、fill 0、fillText 0；登山快速帧 fillRect 3067<6613、moveTo 1<262；桩测 20 次捏合 → 同步 1 帧 + 定时 1 帧，松手补 1 帧。39 组模拟、lint、语法通过|
|T28|登山地图拖动/缩放崩溃防御：等高线分档、松手延时补帧、NaN 三重防护|T27|主控|pages/map/map.js、utils/pixel-map.js、scripts/map-style-sim.js|本地通过|JS 层 40 轮随机捏合/拖动严格仿真（每个 canvas 参数校验有限性）全过，无 NaN、无异常 → 推断崩溃在原生渲染层：① 矢量等高线原先把 4 档 marching squares 全塞进一条超长 path，改为逐档独立 beginPath/stroke，且 detail>0.45 才画、网格 ≤25000 格才画（防设备原生渲染器崩）；② 松手不再同步连画「尾帧+完整帧」，改为 120ms 延时补完整帧；③ NaN 三重防护：camera.pan/zoomAt 入口校验、startAnim 间隔 NaN 兜底（防 setTimeout(0) 忙循环）、paintMap 前相机状态复位。39 组模拟、lint、audit、语法通过；调试中临时改的 app.json 已还原|
