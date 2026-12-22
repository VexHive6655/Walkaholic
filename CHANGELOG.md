# 更新记录

每次更新后在这里追加一节，写清「上一版 → 本版」的差异；GitHub Release 使用同名标签，正文与本节保持一致。
标签约定：`vYYYY.MM.DD`（同一天多次更新用 `vYYYY.MM.DD.2`、`.3`）。

---

## v2026.12.22 — 登录欢迎页 · 头像持久化 · 像素地图

**对比**：[`4f63a33...338450e`](https://github.com/VexHive6655/Walkaholic/compare/4f63a33...338450e)　（33 个文件，+1715 / −217）

### 新增

- **登录/欢迎页** `pages/welcome/welcome` 设为 `app.json` 第一页：像素旅人走路封面、头像/昵称、唯一主按钮「进入旅途」。
- 进入旅途的完整流程：微信登录 → 等待该 openid 的云端存档拉取 → 微信运动授权/同步今日步数 → 续排自动同步 → 进入 `pages/game/game` 旅途界面。
- **头像持久化**：支持微信原生头像（`chooseAvatar`）与「从相册选」；选完立即上传云存储，`users.avatarUrl` 只存 `cloud://` fileID；新增默认像素头像 `images/avatar-default.png`。
- **像素地图**：「你走了多远」由原生 `<map>` 改为 Canvas 2D 像素地图。长线使用 Natural Earth 50m 陆地边界生成的 1440×720 像素世界底图；登山线使用像素等高线/雪峰地形；金色点阵=已走、米色点线=未走、方块=站点、菱形=当前位置。
- 新增 `utils/step-sync.js`（共享步数同步）、`utils/pixel-map.js`（像素地图绘制）、`scripts/welcome-sim.js`（新增自检）。

### 变更

- 旧首页保留为内页并改名 **「旅途统计」**；旅途页新增全宽入口「旅途统计 · 路线地图」（替换原「去同步步数」按钮）。原统计页的「我走了多远」进入新的像素地图。
- 欢迎页副标题定为「运动步数-跨越世界的旅途」。
- 同步顺序修正：先拉取当前用户的云端进度，再应用今日步数，进入前 `flush` 云存档。
- 云函数无新增、无改动（仍为 `login` / `progress` / `getSteps` / `getProgress` / `commissions`）。

### 修复

- 修复头像选了微信头像/相册照片后路径失效：临时路径不再落库，上传失败也不把 `http://tmp/...` 存进档案；本地旧临时路径不再覆盖云端有效头像。
- 修复欢迎页封面 canvas 重新初始化后盖住文字和「进入旅途」按钮（只能盲点）：canvas 改为普通文档流的 `.stage` 区域，明确高度 42vh。
- 修复首帧封面高度为 0、部分屏宽下按钮固定行高/百分比列错位的问题：按钮改两列 Grid + 内容驱动高度；欢迎页/旅途页监听 `wx.onWindowResize` 重算 canvas；补安全区与矮屏 media query。
- 更新旧「首页」相关文案到「旅途统计 / 旅途页」。

### 验证

- 34 组 `scripts/*-sim.js` 全部通过（含新增 `welcome-sim.js`）；`lint-decl.js`、`audit.js`、`full-run.js` 通过。
- 微信开发者工具编译通过；真机验收正常；5 个云函数已部署，运行时暂时保持 Nodejs16.13（commissions 为 Nodejs20.19）。

---

## 基线 — 2026-12-21

- 仓库起点：`4f63a33`（`init: Walkaholic 微信小程序（Walkaholic-next）`），对应 `Walkaholic-main.zip` 快照。
