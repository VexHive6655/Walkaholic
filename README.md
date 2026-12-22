# Walkaholic（走路记录旅程）1.0

微信小程序 + 微信云开发。个人主体，类目「工具-健康管理」。

- 小程序端只有一个「同步步数」按钮和一个虚拟路线地图页
- 步数来自 `wx.getWeRunData()`，在云函数里取明文，取今日步数
- 写入云数据库 `step_records`，并 POST 到你的网站 API（占位地址）
- 不做社交、不做实时 GPS、不做多路线

AppID：`wx1a3f6d942e9c260f`　云环境 ID：留空 = 默认环境（见 `miniprogram/utils/config.js`）

### 关于名字（暂定 Walkaholic）

品牌名只集中在一处：`miniprogram/utils/config.js` 的 `BRAND_NAME` / `BRAND_TAGLINE`，首页顶部的字样会跟着变。剩下 4 个是 JSON 字面量（导航栏标题读不了变量），定稿改名时一起改：

| 位置 | 当前值 |
|------|--------|
| `miniprogram/app.json` → `window.navigationBarTitleText` | `Walkaholic` |
| `miniprogram/pages/index/index.json` → `navigationBarTitleText` | `Walkaholic` |
| `miniprogram/pages/map/map.json` → `navigationBarTitleText` | `Walkaholic · 旅程` |
| `project.config.json` → `projectname` | `Walkaholic` |

公众平台上的**正式名称**是另一回事：mp 后台 → 设置 → 基本设置 → 小程序名称。名称有唯一性校验和修改次数限制（以后台提示为准），正式提交前建议先查一下有没有同名小程序、以及 `Walkaholic` 是否涉及他人商标。

---

## 1. 目录结构

```
F:\wechatapp project 01\
├─ project.config.json              # miniprogramRoot / cloudfunctionRoot / appid
├─ project.private.config.json      # 本地私有配置（不上传）
├─ README.md                        # 本文件
│
├─ miniprogram\                     # ← 小程序端根目录
│  ├─ app.js                        # wx.cloud.init
│  ├─ app.json                      # 路由 + 窗口配置（微信运动授权由代码里 wx.authorize 动态申请）
│  ├─ app.wxss                      # 全局重置
│  ├─ sitemap.json
│  ├─ images\
│  │  ├─ marker-done.png            # 已到达站点图标
│  │  ├─ marker-current.png         # 当前站点图标
│  │  └─ marker-todo.png            # 未到达站点图标
│  ├─ utils\
│  │  ├─ config.js                  # ★ 云环境 ID、云函数名、日目标、品牌名
│  │  ├─ route.js                   # 地理路线（真实里程 km）+ 里程→步数折算
│  │  └─ util.js                    # 日期/数字格式化
│  ├─ journey\                      # ★ 30 天剧情引擎（1 万步一个节点）
│  │  ├─ index.js                   # 对外唯一入口
│  │  ├─ constants.js               # 节奏/上限/枚举
│  │  ├─ themes.js                  # 三部作品元信息 + 数据封装
│  │  ├─ engine.js                  # 纯函数：步数→天数、加成、日结
│  │  ├─ rewards.js                 # 物品 / 队友 / 限时加成 / 景点
│  │  ├─ tasks.js                   # 深圳拍摄·打卡任务 + 校验策略
│  │  ├─ spots.js                   # ★ 15 个「背景景点」（各带一整套环境）
│  │  ├─ log.js                     # 日志条目工厂
│  │  ├─ store.js                   # 存储适配
│  │  └─ data/themes.gen.js         # 自动生成：90 节点 + 75 地标
│  └─ pages\
│     ├─ index\                     # 首页：同步步数 + 剧情进度
│     │  ├─ index.wxml / .wxss / .js / .json
│     ├─ map\                       # 地图页：polyline + markers
│     │  ├─ map.wxml / .wxss / .js / .json
│     ├─ log\                       # 旅程日志（剧情/任务/景点/加成）
│     │  ├─ log.wxml / .wxss / .js / .json
│     ├─ game\                      # 像素风主界面（Hi-Fi canvas 场景 + 槽位 + 调试）
│     │  ├─ game.wxml / .wxss / .js / .json
│     └─ tasks\                     # 行走任务列表（三个独立任务，选/换/重开）
│     │  ├─ tasks.wxml / .wxss / .js / .json
│     └─ spots\                     # 景点图鉴（25 个景点 / 15 个带背景 / 解说弹窗）
│        ├─ spots.wxml / .wxss / .js / .json
│
└─ cloudfunctions\                  # ← 云函数根目录
   ├─ getSteps\                     # 解密 + 写库 + 推送网站 API
   │  ├─ index.js
   │  ├─ config.js                  # ★ 网站 API 地址、Token、AppSecret
   │  └─ package.json               # wx-server-sdk
   └─ getProgress\                  # 只读：今日步数 + 累计步数
      ├─ index.js
      └─ package.json
```

---

## 2. 需要你手动替换的 3 个地方

| # | 文件 | 字段 | 改成什么 |
|---|------|------|----------|
| 1 | `miniprogram/utils/config.js` | `CLOUD_ENV_ID` | 云开发环境 ID；只有一个环境时可留空 |
| 2 | `cloudfunctions/getSteps/config.js` | `API_URL` | 你网站的接收地址，如 `https://your.site/api/walk/steps` |
| 3 | `cloudfunctions/getSteps/config.js` | `API_TOKEN` | 可选，接口鉴权用；不用就留空 |

AppID 已经写在 `project.config.json` 里，不用改。`APP_SECRET` 只在 crypto 兜底方案下才需要，且建议放在云函数环境变量 `WX_APP_SECRET`，不要写进代码。

---

## 3. 解密方案取舍：为什么默认走 cloudID

| | **A. cloudID（默认）** | **B. encryptedData + crypto（兜底）** |
|---|---|---|
| 要 AppSecret | 不要 | 要 |
| 要 wx.login 换 session_key | 不要 | 要（code2session） |
| 代码量 | 十几行 | 多一大段，还要处理 session_key 过期 |
| 排错 | 云端直接是明文 JSON | 解密失败只报 `bad decrypt`，难定位 |
| 限制 | 基础库 ≥ 2.7.0；单次调用 CloudID ≤ 5 个；只在 `wx.cloud.callFunction` 里生效 | 无额外限制，但 AppSecret 一旦泄漏风险高 |

所以 `pages/index/index.js` **同时**传了 `weRunData: wx.cloud.CloudID(res.cloudID)` 和 `encryptedData/iv/code`，云函数优先用前者，前者拿不到才走 crypto。你什么都不用改；哪天基础库不够低，它自己会退化到 B。

> 注意：`stepInfoList` 只给最近 30 天，`timestamp` 是当天 00:00（东八区）。云函数运行在 UTC，代码里已经手动 +8h 对齐北京日期。

---

## 4. 云函数接口契约

### getSteps（入参）

```js
{
  weRunData: wx.cloud.CloudID(cloudID),  // A 方案，优先
  encryptedData: '...',                  // B 方案兜底
  iv: '...',                             // B 方案兜底
  code: '...',                           // B 方案兜底（wx.login 拿的）
  clientDate: '2026-12-07'               // 仅日志排查用
}
```

### getSteps（返回值）

```js
{
  ok: true,
  date: '2026-12-07',
  todaySteps: 8231,
  totalSteps: 128400,
  record: { date: '2026-12-07', steps: 8231, updatedAt: '2026-12-07T14:31:00.000Z' },
  api: { ok: true, status: 200, response: '{"code":0}' },   // 或 {ok:false, skipped:true}
  via: 'cloudID',        // 或 'crypto'
  stepListDays: 30
}
```

失败：`{ ok: false, code: 'DECRYPT_FAILED' | 'NO_STEP_DATA' | 'DB_WRITE_FAILED' | 'NO_OPENID', message: '...' }`

### getProgress（入参无，返回值）

```js
{
  ok: true,
  date: '2026-12-07',
  todaySteps: 8231,
  totalSteps: 128400,
  todayRecord: { date, steps, updatedAt }
}
```

---

## 5. 网站 API：请求体结构

云函数 `pushToWebsite()` 发出的请求：

```
POST  {API_URL}
Content-Type: application/json; charset=utf-8
X-Api-Key: {API_TOKEN}        // 仅当 API_TOKEN 非空
User-Agent: walk-journey-cloudfn/1.0
```

```json
{
  "openid": "oXXXXXXXXXXXXXXXXXXXXXXXXXXX",
  "date": "2026-12-07",
  "steps": 8231,
  "totalSteps": 128400,
  "source": "wechat-miniprogram",
  "syncedAt": "2026-12-07T14:31:00.000Z"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| openid | string | 用户在本小程序的唯一标识，用来关联你网站上的账号 |
| date | string | 北京时间的 `YYYY-MM-DD`，**幂等键**建议用 `openid + date` |
| steps | number | 当天步数（覆盖式，不是增量） |
| totalSteps | number | 该用户历史累计步数 |
| source | string | 固定 `wechat-miniprogram`，方便你区分来源 |
| syncedAt | string | ISO 时间，UTC |

约定：

- HTTP 2xx 视为成功，其它都记失败，失败原因回写 `step_records.apiError`
- 云函数最多等 8 秒（`API_TIMEOUT_MS`），你的接口最好 3 秒内返回
- **推送失败不影响写库**：用户步数一定先落库，API 只是旁路，接口挂了不会让用户看到红字报错
- 同一个 `date` 可能被多次推送（用户多点几次同步），你的接口必须做幂等 upsert

---

## 6. 云数据库 step_records

### 字段设计

| 字段 | 类型 | 说明 |
|------|------|------|
| `_id` | String | 自动生成 |
| `openid` | String | 用户标识。**云函数是管理员权限，不会自动写 `_openid`**，所以这里显式存 |
| `date` | String | 北京日期 `YYYY-MM-DD`，一天一条 |
| `steps` | Number | 当日步数，同一天多次同步覆盖更新 |
| `source` | String | `werun` |
| `syncCount` | Number | 当天同步次数，用来判断是否是活跃用户 |
| `apiPushed` | Boolean | 最近一次推送到网站是否成功 |
| `apiStatus` | Number | 网站返回的 HTTP 状态码 |
| `apiError` | String | 失败原因，排查用 |
| `createdAt` | Date | 首次写入 |
| `updatedAt` | Date | 最近一次同步 |

一条示例：

```json
{
  "_id": "a1b2c3d4e5f6",
  "openid": "oXXXX",
  "date": "2026-12-07",
  "steps": 8231,
  "source": "werun",
  "syncCount": 3,
  "apiPushed": true,
  "apiStatus": 200,
  "apiError": "",
  "createdAt": "2026-12-07T00:12:00.000Z",
  "updatedAt": "2026-12-07T14:31:00.000Z"
}
```

### 索引建议

云开发控制台 → 数据库 → `step_records` → 索引管理 → 新建索引：

| 索引名 | 字段 | 唯一 | 用途 |
|--------|------|------|------|
| `uk_openid_date` | `openid` 升序 + `date` 升序 | **是** | 一人一天一条，`where({openid, date})` 走索引；并发下防重复 |
| `idx_openid_updated` | `openid` 升序 + `updatedAt` 降序 | 否 | 拉某个用户的历史时间线 |
| `idx_date` | `date` 降序 | 否 | 全站日报/清理脚本 |

> 唯一索引建好后，`getSteps` 里的并发插入会撞唯一键，代码已 catch 并退化为 update，不会报错给用户。

### 权限（安全规则）

设为 **「所有用户不可读写」**。理由：小程序端从不直连数据库，所有读写都经过云函数；云函数是管理员权限，不受安全规则限制。这样即使有人反编译前端也拿不到数据。

不要选「仅创建者可读写」——本项目的所有者字段是 `openid` 而不是系统自动注入的 `_openid`，选了会读不到。

---

## 7. 虚拟路线与步数折算（里程 → 步数）

站点只维护**真实里程 `km`**，`needSteps` 由 `utils/route.js` 顶部的 `STEPS_PER_KM` 在加载时派生。这样每段"每公里需要多少步"是恒等的，不会出现"100 km 的苏州→上海比 130 km 的北京→天津还费步数"这种怪事。

当前 `STEPS_PER_KM = 100`（1 步 ≈ 10 m）：

| 站 | 累计里程 | 本段 | 累计步数 | 本段步数 |
|---|---|---|---|---|
| 1 北京 | 0 km | — | 0 | — |
| 2 天津 | 130 km | 130 km | 13,000 | 13,000 |
| 3 济南 | 430 km | 300 km | 43,000 | 30,000 |
| 4 徐州 | 740 km | 310 km | 74,000 | 31,000 |
| 5 南京 | 1070 km | 330 km | 107,000 | 33,000 |
| 6 苏州 | 1280 km | 210 km | 128,000 | 21,000 |
| 7 上海 | 1380 km | 100 km | 138,000 | 10,000 |
| 8 杭州 | 1560 km | 180 km | 156,000 | 18,000 |

**节奏旋钮**（改 `STEPS_PER_KM` 一个数字，阈值和地图进度全部自动重算）：

| STEPS_PER_KM | 1 步 ≈ | 全程步数 | 每天 8000 步 | 适用 |
|---|---|---|---|---|
| **100（当前）** | 10 m | 15.6 万 | ~20 天 | 1.0 求留存，节奏明快 |
| 200 | 5 m | 31.2 万 | ~40 天 | 折中 |
| 1333 | 0.75 m（真实步幅） | 208 万 | ~260 天 | 当"年度旅程"做 |

⚠️ 100 步/km 是**虚拟折算**，所以界面上一律写"虚拟里程"，不要对外宣称是真实步行公里数。要严格真实，把常量改成 1333 即可。

---

## 8. 从零落地清单（微信开发者工具）

**Step 0　前置**
1. AppID `wx1a3f6d942e9c260f` 已在 mp 后台完成个人主体注册，类目选「工具 → 健康管理」
2. 手机上微信已开启「微信运动」（我 → 设置 → 通用 → 辅助功能 → 微信运动），并且今天有步数

**Step 1　导入项目**
3. 开发者工具 → 项目 → 导入项目 → 目录选 `F:\wechatapp project 01`
4. AppID 填 `wx1a3f6d942e9c260f`，后端服务选 **微信云开发**
5. 导入后左侧目录树应看到 `miniprogram` 和 `cloudfunctions` 两个根节点（已由 `project.config.json` 的 `miniprogramRoot` / `cloudfunctionRoot` 指定）

**Step 2　开通云环境**
6. 工具栏点「云开发」→ 开通 → 新建环境（名字随意，如 `walk-journey`），套餐按控制台提示选
7. 复制环境 ID（形如 `walk-journey-1g2h3i4j5k6l7m8n`）
8. 打开 `miniprogram/utils/config.js`，把 `CLOUD_ENV_ID` 改成它（只有一个环境时也可以留空）

**Step 3　建集合与索引**
9. 云开发控制台 → 数据库 → 新建集合 `step_records`
10. 该集合 → 权限设置 → **所有用户不可读写**
11. 索引管理 → 按第 6 节建 3 个索引（先建 `uk_openid_date` 唯一索引）

**Step 4　部署云函数**
12. 右键 `cloudfunctions/getSteps` → **上传并部署：云端安装依赖**（等 30~60 秒，日志出现 `部署成功`）
13. 右键 `cloudfunctions/getProgress` → 同样部署
14. 云开发控制台 → 云函数 → `getSteps` → 配置 → 超时时间改成 **10 秒**（默认 3 秒，POST 外部接口必超）
15. 同一页「环境变量」：如果打算用 crypto 兜底方案，加 `WX_APP_SECRET` = 你的 AppSecret；用 cloudID 方案不用加

**Step 5　配 API 占位**
16. 打开 `cloudfunctions/getSteps/config.js`，把 `API_URL` 换成你网站的真实地址（保持 `example.com` 时云函数会跳过推送，只写库，不会报错）
17. 需要鉴权就填 `API_TOKEN`
18. 改完**必须重新**右键 `getSteps` → 上传并部署，否则线上还是旧配置
19. 想先验证接口连通性：云开发控制台 → 云函数 → getSteps → 云端测试，`encryptedData` 传不合法值会返回 `DECRYPT_FAILED`（说明函数活着）；等真机同步一次后看「日志」里有没有 `推送失败`

**Step 6　编译与真机预览**
20. 点「编译」，首页显示今日步数 0、第 1 站 北京
21. 点「同步步数」→ 弹出「微信运动」授权 → 允许 → 按钮转圈 → 出现 `已同步 N 步`
22. 点「查看旅程地图」→ 应看到 8 个站点、绿色折线、橙色当前站、顶部「已到达第 1 站」
23. 点右上角「预览」生成二维码，用手机微信扫码（**必须用这个 AppID 的开发者/体验者微信号**）
24. 真机上再点一次同步；开发者工具「调试器 → Network / Console」看返回体，云开发控制台看数据库是否多了一行

**Step 7　隐私声明（不做这步真机会失败）**
25. mp 后台 → 设置 → 服务内容声明 → **用户隐私保护指引**
26. 勾选「微信运动数据」并说明用途（例如：用于生成你的虚拟旅程进度），提交
27. 等审核通过后再真机测 `wx.getWeRunData`，否则会返回隐私相关错误

**Step 8　发布**
28. mp 后台 → 设置 → 基本设置 → 小程序名称：填 `Walkaholic`（暂定名，正式提交前先确认唯一性/商标）
29. 工具右上角「上传」→ 填版本号 `1.0.0`
30. mp 后台 → 版本管理 → 提交审核（类目：工具 → 健康管理）
31. 审核通过 → 发布

---

## 9. 常见报错对照

| 现象 | 原因 | 处理 |
|------|------|------|
| `getWeRunData:fail auth deny` | 用户拒绝过 scope.werun | 代码会自动弹窗引导去设置页；确认手机微信运动已开启 |
| 云函数返回 `DECRYPT_FAILED` + “入参缺少 weRunData” | 基础库 < 2.7.0，`cloudID` 拿不到 | 详情 → 本地设置 → 调试基础库调到 2.7.0 以上 |
| `NO_STEP_DATA` | 微信运动没开 / 今天还没步数 | 手机上开启微信运动，走几百步再试 |
| `DB_WRITE_FAILED` + `collection not exists` | 没建 `step_records` 集合 | Step 3 |
| 云函数报 `Cannot find module 'wx-server-sdk'` | 用了「上传并部署：所有文件」 | 必须用「云端安装依赖」 |
| `api.ok=false`，`error: 请求网站 API 超时` | 云函数 3 秒超时 / 你的接口慢 | 云函数超时改 10s，接口优化到 3s 内 |
| 地图一片灰 / 没有站点 | `images/marker-*.png` 路径不对，或 map 高度为 0 | 图标已放在 `miniprogram/images/`；`map.wxss` 里 `.map` 有固定高度 |
| 首页一直“尚未同步” | `getProgress` 没部署 | 部署 `getProgress` |
| 真机同步成功但数据库没数据 | 真机登录的微信号不是该 AppID 的开发者/体验者 | mp 后台加体验成员 |

---

## 10. 1.0 的边界

- 只取「今日」步数，历史 30 天不落库；需要历史就在 `getSteps` 里把 `stepInfoList` 全量展开写入
- 站点到达用「累计步数 = 里程 × STEPS_PER_KM」判定；换路线只改 `utils/route.js` 的 `RAW_STATIONS`（里程 + 经纬度），阈值自动重算
- 没有用户体系，`openid` 就是用户 ID；网站上要关联账号，需要额外做一个绑定流程
- 网站 API 是旁路：失败不阻断主流程，重试靠用户再点一次同步

---

## 11. 剧情旅程引擎（30 天 · 1 万步一个节点）

三部作品（死亡搁浅 / 魔戒 / 西游记）是**三个互相独立的 30 天任务**：同一时间只走一个，走完 30 天（30 万步）才能开下一个。每个任务有自己的进度、物品、队友、景点和深圳任务记录，互不影响。

```
Day 1 = 0 步      Day 2 = 10,000 步   …   Day 30 = 290,000 步
30 万步 = 旅程完成
```

核心开关在 `miniprogram/journey/constants.js`：

| 常量 | 默认 | 说明 |
|---|---|---|
| `STEPS_PER_NODE` | `10000` | 一个节点要多少步 |
| `TOTAL_NODES` | `30` | 节点数（= 文档里的 Day 数） |
| `MAX_SPEED_PERCENT` | `0.5` | 所有加速加起来的上限 |

接入方式（首页已经这么写了）：

```js
const journey = require('../../journey/index')

const snap = journey.snapshot()          // 当前任务：第几天 / 节点文案 / 加成 / 任务
journey.syncSteps(todaySteps)            // 同步后喂步数：推进节点 + 写剧情日志
journey.completeTask('sz-photo-01', {    // 深圳拍摄/打卡：拿物品、队友、限时加成
  now: Date.now(), stepsToday: 9000,
  location: { latitude: 22.4791, longitude: 113.9451 }
})
journey.listJourneys()                   // 三个任务的状态：进行中 / 已完成 / 未开始
journey.selectJourney('xiyouji')         // 走完当前任务后才能切，否则返回 reason
```

- 剧情/景点文案**不手写**：`node scripts/parse-tex.js` 从 `docs/source/*.tex` 生成 `journey/data/themes.gen.js`（30×3 节点 + 25×3 地标），脚本会校验条数，缺一条直接报错
- 接口契约、数据结构、待办见 [docs/JOURNEY-API.md](docs/JOURNEY-API.md)
- 引擎自检：`node scripts/journey-sim.js`（26 项断言：阈值、不可跳关、加成生效、任务拒绝、换主题保进度、封顶）

### 景点背景（解锁即换景）

每个任务挑 **5 个「背景景点」**（`journey/spots.js`），各带一整套环境：天空起止色、山脉受光/背光双色、是否雪顶、丘陵双色、树型、地面、道路。到指定天数（1 / 6 / 12 / 18 / 25）自动解锁，解锁后**成为像素页背景**；在图鉴页也可以手动切回任意已解锁的背景。

- 图鉴：`pages/spots/spots`，25 个景点，未解锁显示 `？？？`，点开有解说（来自文档原文）
- 接口：`journey.listSpots()` / `journey.setBgSpot(id)`；快照里 `snap.bg` 是当前背景景点，`snap.spots` 是图鉴数据

### 打卡任务（计时散步 + 拍照）

第 1 天的景点免费解锁（保证开局有背景），**第 6 / 12 / 18 / 25 天各有一个打卡任务**，每部作品 4 个、共 12 个。天数到了只是"可以去做"，**做完才点亮景点并换背景**。

- 规则：计时散步（8–20 分钟）+ 现拍照片，**不设时段**
- **过期可补做**：错过的任务不会消失，之后任何时候都能补，状态显示「可补做」
- **不能提前做**：没到第 N 天，任务显示「未开启」且按钮禁用
- 计时用时间戳差，切后台/退出页面回来照样算
- 拍照强制走相机（`sourceType:['camera']`），不给相册入口

接口：`journey.startWalk(spotId)` / `attachWalkPhoto(path)` / `finishWalk({photoPath})` / `cancelWalk()` / `walkStatus()` / `pendingWalks()`

> 校验目前全在本地（自用定位）。要防改系统时间，把 start/finish 换成云函数即可，接口形状不用变。

### 「你走了多远」距离地图（pages/map）

累计步数按 **0.72 米/步** 换成真实距离，再和 12 条长线对照，可切换：

| 分类 | 路线 | 距离 |
|---|---|---|
| 环球 | 亚欧大陆桥 / 南方丝路 / 环中国边境 | 10,900 / 19,800 / 22,000 km |
| 国道 | G318 沪聂线 / G109 京拉线 / G30 连霍线 | 5,476 / 3,900 / 4,395 km |
| 穿越 | 横穿中国 / 纵穿中国 / 横穿美国 | 5,500 / 5,000 / 4,800 km |
| 登山 | 冈仁波齐转山 / 珠峰大本营徒步 / 环勃朗峰 | 52 / 130 / 170 km |

- 地图上绿线是已走部分、灰色虚线是剩下的路
- 面板显示进度、还差多少、以及「当前约在「X」之后」
- 首页同步显示已走公里数和「相当于 N 圈 400 米跑道」

> 30 万步 ≈ 216 km：能走完冈仁波齐（52km）、珠峰徒步（130km）、环勃朗峰（170km），但只占 G318 的 4%。这是真实换算，没有放大。

### 支线任务（pages/quest）：解锁本世界的同伴 / 装备

在**真实的深圳地标**拍照打卡，解锁**该任务所属世界**的同伴与装备（不跨 IP，避免出戏）：

| 世界 | 任务数 | 同伴 | 装备 |
|---|---|---|---|
| 死亡搁浅 | 4 | 芙拉吉尔+6% · 亡人+5% · 玛玛+4% · 心人+5% | 奥卓德克扫描仪+3% · 力量外骨骼+4% · 攀爬梯+3% · 悬浮载具+4% |
| 魔戒 | 5 | 山姆+5% · 甘道夫+7% · 阿拉贡+6% · 莱戈拉斯+5% · 金雳+4% | 精灵斗篷+3% · 精灵之戒+5% · 星光瓶+4% · 精灵干粮+4% |
| 西游记 | 4 | 孙悟空+8% · 猪八戒+5% · 沙悟净+5% · 白龙马+4% | 金箍棒+4% · 九齿钉耙+3% · 降妖宝杖+4% · 芭蕉扇+3% |

- 每个任务同时给 **1 名同伴 + 1 件装备**（《魔戒》第 5 个任务只给金雳，凑齐第 5 人）
- 单世界满配加成：魔戒 43% / 死搁 34% / 西游 36%（都低于 50% 上限）
- 完成条件：**当天走够 N 步 + 现拍一张照片**（不做地点校验、不设时段）
- 同伴/装备都提供**常驻百分比加成**，和限时 buff 一起封顶 +50%
- 主界面 HUD 有「支线 n/4」入口；完成后装备栏 / 伙伴栏会点亮对应格

> 坐标只用于「导航」按钮（wx.openLocation 不需要定位权限）。个人主体拿不到 wx.getLocation 精确位置权限，所以不做地理围栏；pp.json 已移除 equiredPrivateInfos。照片存本地用户目录，自用不审核。

### 步数来源（唯一入口）

**步数只来自「微信运动」同步**，没有任何手动加步数的入口：

```
首页「同步步数」→ wx.getWeRunData → 云函数 getSteps 解密 → journey.syncSteps(todaySteps)
```

游戏页、打卡页都只读不写。想验证进度就去首页同步一次。

### 微信用户注册（cloudfunctions/login）

**静默注册**：`openid` 由云函数 `getWXContext()` 直接给出，用户不需要点任何授权弹窗。

| action | 作用 |
|---|---|
| `login`（默认） | 首次调用即建档，之后每次更新 `lastSeenAt`、`loginCount+1` |
| `profile` | 更新昵称 / 头像 |
| `me` | 查询自己 |

- 昵称用 `<input type="nickname">`，头像用 `<button open-type="chooseAvatar">`，**不需要** `wx.getUserProfile`（该接口已废弃）
- 头像会上传到云存储 `avatars/`，失败则退回本地路径
- 云开发没开通时全部降级：资料只存本机，功能不受影响

**前置条件（必须做一次）**：云开发控制台 → 数据库 → 新建集合 `users`，权限选「仅创建者可读写」。
没建集合时云函数会返回 `NO_COLLECTION` 并提示，不会崩。

`users` 文档结构：

```js
{
  openid, unionid, appid,
  nickName: '', avatarUrl: '',
  createdAt, lastSeenAt, loginCount,
  registered: false,        // 是否完善过资料
  source: 'wx-miniprogram'
}
```

### 进度云存档（cloudfunctions/progress）

**进度不再只存本机**。换手机、清缓存、重装，登录后自动拉回。

| action | 作用 |
|---|---|
| `load` | 读自己的存档（含 revision / savedAt） |
| `save` | 写存档，带 `baseRevision` 做乐观并发 |

同步策略（`utils/progress-sync.js`）：

- **启动时先拉**：云端 `revision` 更新且步数不落后 → 采纳云端；本地更靠前 → 推上去
- **改动后防抖 4 秒自动上传**：`store.onSave` 钩子，任何一次 `syncSteps` / 完成任务 / 换背景都会触发，不需要手动点
- **切后台立刻 flush**：避免防抖窗口里丢改动
- **冲突（两端都改过）**：比「累计计入步数」，大的赢；持平则本地赢，然后以服务端 revision 为基线重推一次
- 云开发没开通 / 网络失败：全部静默降级，进度仍在本机，下次补推

**前置**：云开发控制台新建集合 `progress`（权限「仅创建者可读写」）。

```js
{
  openid, revision, savedAt, updatedAt, schema: 1,
  state: { version, active, journeys: {...} },   // 约 1.4 KB
  log: [ ... ]                                    // 封顶 300 条，约 100 KB
}
```

### 体验版启动页（可带参数）

后台「版本管理 → 体验版 → 启动页面」填的路径，必须和 `app.json` 里的 pages **完全一致**（带 `pages/` 前缀，不带开头的 `/`）。

这些页面支持参数，方便体验者直接跳到某个功能：

| 启动页配置 | 效果 |
|---|---|
| `pages/index/index` | 首页（默认） |
| `pages/game/game` | 直接进像素页 |
| `pages/map/map` | 距离地图，默认「环球」分类 |
| `pages/map/map?cat=highway` | 距离地图，切到「国道」 |
| `pages/map/map?route=g318` | 距离地图，直接定位到 G318（自动切分类） |
| `pages/spots/spots?id=lotr-13` | 图鉴，自动展开「阿苟纳斯」 |
| `pages/log/log?type=node` | 日志，只显示剧情类（`node`/`task`/`landmark`/`system`） |
| `pages/quest/quest?task=lotr-q2` | 支线页，高亮「南头古城城墙」 |
| `pages/walk/walk?spotId=lotr-13` | 打卡页，选中指定景点任务 |
| `pages/color/color` | 色彩挑战，默认当月推荐色 |
| `pages/color/color?color=5` | 色彩挑战，直接定位到「赤红」 |
| `pages/color-wall/color-wall?year=2026` | 年度色谱墙，指定年份 |
| `pages/profile/profile` | 账号 + 进度云存档 |

参数非法时一律忽略并回落默认值，不会白屏。

### 月度色彩挑战（pages/color + pages/color-wall）

**全局养成系统，与三部作品无关**——以后接新旅途也不用改它。

- **周期**：一轮 = 一个色系 × 30 天
- **张数**：集 9 张完成（3×3 九宫格），最多存 12 张
- **12 色**：霜白 / 墨黑 / 嫩绿 / 樱粉 / 天蓝 / 赤红 / 明黄 / 橙橘 / 大地棕 / 青碧 / 玄紫 / 银灰，按月份推荐，也可自选
- **每色四要素**：层次指向（拍什么质感）· 激活条件（当日步数，可机读）· 场景引导（去哪拍）· 回报
- **激活**：`gate.minSteps` / `afterHour` / `beforeHour`；不满足时弹窗给「先拍一张」的**降级通道**，永远卡不住
- **完成产物**：九宫格拼图（canvas 900×900，等比裁切居中）、整轮照片批量存相册、年度色谱墙点亮
- **年度墙**：12 块，可按月份或彩虹光谱排，点任意色块回到该色继续拍

数据与状态：`journey/spectrum.js`（纯数据）、`journey/color-challenge.js`（状态机，存储键 `walkaholic_color_v1`，**与旅程存储完全隔离**）。

### 12 色试炼（pages/trial）

集满某个色系的 9 张照片 → 点亮该色 → **解锁对应月份的地区打卡试炼**。

| 月 | 试炼 | 地点（深圳地铁可达） | 步数门槛 |
|---|---|---|---|
| 1 | 山顶俯瞰微挑战 | 莲花山 / 笔架山（少年宫站） | 3,000 |
| 2 | 湖畔咖啡漫步 | 香蜜公园 / 荔枝公园（农林站） | 3,500 |
| 3 | 春日绿意收集 | 洪湖公园 / 中心公园（洪湖站） | 4,000 |
| 4 | 花海与天桥漫游 | 流花山 / 园博园（后海站） | 5,000 |
| 5 | 海风日落散步 | 深圳湾公园（出站即达） | 4,000 |
| 6 | 夏夜晚风夜走 | 欢乐海岸 / 海上世界（海上世界站） | 3,000 · **19:00 后** |
| 7 | 绿荫避暑穿行 | 福田河绿道 / 华侨城生态广场（侨城东站） | 5,000 |
| 8 | 水库微风轻徒步 | 梅林水库绿道（下梅林站） | 4,000 |
| 9 | 天桥与街区探险 | 福田 CBD 连廊 / 南头古城（中山公园站） | 4,000 |
| 10 | 秋日草坪放空 | 人才公园 / 前海石公园（后海站） | 4,000 |
| 11 | 森林栈道轻体验 | 梅林山郊野径 / 塘朗山荔云谷 | **6,000** |
| 12 | 年度收官自由行 | 任意最喜欢的公园 | 5,000 |

- 完成条件：**出发 → 到达，用微信运动前后差值结算**（不做 GPS 围栏，照片即凭证）
- **不限时、不卡时段**：什么时候想去都行
- 解锁在**引擎层**也校验（`trials.complete` 会读色彩系统），不只是页面禁用按钮
- 存储：`walkaholic_trial_v1`，与色彩/旅程三方隔离


### 世界总结（pages/summary）

一个世界走完（30 天 / 30 万步）后自动冻结一份档案，之后随时可回看；**世界结束不是时间到，是走完**，结束后仍可切回去补支线、收同伴。

四大维度：

1. **步数与行进足迹**：累计步数、折合距离（步幅 0.7m）、平均日步数、单日最高 + 爆发时刻
2. **任务完成记录**：主线节点、支线 n/m、色彩点亮与照片数、降级令牌消耗
3. **景点与地标印记**：奇幻节点 + 现实打卡地标，带首次抵达日期与解锁天数
4. **照片打卡精选**：色彩照片（按色系标注）+ 支线打卡照，点击预览

展示：
- **历程卷轴**：按时间铺开的横向轴（步数 / 景点 / 支线 / 色彩 / 收尾），左右滑动
- **亮点锚点**：点击展开该时刻的说明、步数快照与关联照片

存储：walkaholic_archive_v1，按世界各存一份；随云存档 xtras.archive 一起备份。
数据来源：引擎新增 dayLog（按日流水，最多 60 天），保证日均与单日最高不受日志裁剪影响。
### 任务设计：按平台能力选验证方式

所有任务都建立在这张表上——**先问"平台能验证什么"，再设计玩法**。

| 任务类型 | 验证信号 | 平台限制 | 降级 / 兜底 |
|---|---|---|---|
| 步数任务 | `getWeRunData` 今日累计 | 有同步延迟、无实时、无分钟级明细 | 阈值打 8 折 + 待结算重算 |
| **行程任务**（出发→到达） | 前后步数差值 + 时长 + 照片 | 同上；**0 点重置**导致跨天不可算 | 差值 80% 认、30%～80% 挂 30 分钟重算、跨天直接判失败重来 |
| 地点打卡 | GPS 距离 | `getLocation` 需接口权限，个人主体可能不批 | 到场校准 + 纯照片放行 |
| 色彩收集 | 照片数量 + 当日步数 | 无图像识别能力 | 9 张约束 + 人工自觉 |
| 时长任务（散步 N 分钟） | 时间戳差 | 改系统时间可绕 | 必须叠加步数或照片 |
| 实时轨迹 | `onLocationChange` | **仅前台**，切后台即停 | 不做（改为行程差值） |
| 后台记录 | `startLocationUpdateBackground` | 需专门授权，个人主体基本拿不到 | 不做 |

行程结算参数（`journey/trip.js`）：`PASS_RATIO 0.8` · `PENDING_RATIO 0.3` · `SETTLE_DELAY 30min` · `MIN_MINUTES 3`。



