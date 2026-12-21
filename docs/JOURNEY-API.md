# 旅程引擎接口说明（journey）

> 30 天剧情旅程的映射层。**只做接口与规则**，剧情文案、景点数据全部来自 `docs/source/30-landmarks.tex`，由脚本生成，不手写。

---

## 1. 目录与职责

```
miniprogram/journey/
├─ index.js          ← 唯一对外入口（页面只 require 这个）
├─ constants.js      ← 节奏/上限/枚举（改这里就能调系统）
├─ themes.js         ← 三部作品的元信息 + 对生成数据的只读封装
├─ engine.js         ← 纯函数：步数→天数、加成汇总、日结（不碰 wx / 不碰存储）
├─ rewards.js        ← 奖励结算：物品 / 队友 / 限时加成 / 景点
├─ tasks.js          ← 深圳拍摄·打卡任务 + 可插拔校验策略
├─ log.js            ← 日志条目工厂 + 查询
├─ store.js          ← 存储适配（小程序用 wx.storage，Node 里自动退化成内存）
└─ data/themes.gen.js ← 自动生成，90 个节点 + 75 个地标
```

数据来源与再生成：

```
docs/source/30.tex             （30 天节点文案）
docs/source/30-landmarks.tex   （+ 75 个可解锁地标）
        │
        └─ node scripts/parse-tex.js  →  miniprogram/journey/data/themes.gen.js
```

改文案只改 `.tex` 然后重跑脚本，**不要手改 `themes.gen.js`**（文件头有标注，脚本还会校验 30/25 条数，缺一条直接报错）。

---

## 2. 三条硬规则

| 规则 | 实现 | 后果 |
|---|---|---|
| 1 万步一个节点 | `day = floor(累计计入步数 / 10000) + 1` | Day1 = 0 步，Day2 = 1 万，… Day30 = 29 万；30 万步 = 旅程完成 |
| 达不到无法推进 | 天数只由步数推导，没有任何"手动跳关"入口 | 天然不可跳关，也不可倒退（`creditSteps` 单调） |
| 加成不改写真实步数 | `计入 = round(真实步数 × (1 + 加成%))` | 数据库里的 `steps` 永远是微信运动的原值，旅程用的是换算值 |

加成封顶 `MAX_SPEED_PERCENT = 0.5`：所有限时 buff + 队友常驻百分比加起来不超过 +50%。

---

## 3. 数据结构

### 3.1 节点（Node）

```js
{
  day: 1,                 // 1..30
  index: 0,               // day - 1
  name: '中央节点城',      // 来自文档
  en: 'Central Knot City',
  scene: '阴沉的铅灰色云层…'  // 情节与场景（原文）
}
```

### 3.2 主题（Theme）

```js
{
  id: 'death_stranding' | 'lotr' | 'xiyouji',
  name: '死亡搁浅', en: 'Death Stranding',
  color: '#184169', line: '从破碎的东海岸横跨前美国大陆…',
  nodes: [Node × 30],
  landmarks: [Landmark × 25]
}
```

### 3.3 地标（Landmark）

```js
{ id: 'ds-07', index: 7, name: '中部大裂谷天然石拱', desc: '横跨深邃地壳裂缝的天然岩石拱门…' }
```

> 文档原意是"完成额外步数 / 特定时段 / 拍照挑战"解锁。当前 1.0 只提供 `unlockLandmark()` 通道（任务奖励、调试都走它），**具体解锁规则留空待接**——规则加在 `tasks.js` 或新的 `landmarks.js`，不要散在页面里。

### 3.4 任务（Task）

```js
{
  id: 'sz-photo-01', city: '深圳',
  type: 'photo' | 'checkin',
  title: '拍摄：深圳湾大桥日落',
  spot: '深圳湾公园 · 日出剧场',
  geo: { latitude: 22.479, longitude: 113.945 },
  radiusM: 400,
  window: { from: '17:00', to: '19:30' } | null,
  requires: { stepsToday: 3000, geoCheck: true },
  oneShot: true,
  rewards: [Reward, …]
}
```

### 3.5 奖励（Reward）

```js
{ kind: 'buff',      buff: { id, label, percent, durationHours } }
{ kind: 'item',      item: { id, name, count } }
{ kind: 'companion', companion: { id, name, bonusPercent, note } }
{ kind: 'landmark',  landmarkIndex: 7 }        // 当前主题第 7 个；也可用 landmarkId
```

- `buff`：限时百分比加速，**同一个 id 只续期不叠加**
- `companion`：常驻百分比，永久生效
- `item`：只记账，效果后续接（例如"攀爬梯"允许一次跨节点保底，目前未实现）
- `landmark`：把景点点亮并写一条日志

### 3.6 状态（State，存在本地 Storage）

v2 起根状态是「一个 active 指针 + 三条独立旅程」：

```js
// 根状态
{
  version: 2,
  active: 'lotr',            // 当前在走的任务
  journeys: {
    death_stranding: Journey,
    lotr: Journey,
    xiyouji: Journey
  },
  createdAt: 1765…
}

// 单条 Journey（每部作品各一份，互不影响）
{
  themeId: 'lotr',
  startedAt: 1765…,
  completedAt: 0,            // 走完 30 天的时间戳，0=未完成
  bootstrapped: true,        // 第 1 天日志是否已写
  day: 7,                    // 已解锁到第几天（只增）
  creditSteps: 63210,        // 计入旅程的累计步数（含加成）
  rawSteps: 61000,           // 真实累计步数
  daily: { date: '2026-12-14', raw: 9876, credit: 12345 },
  buffs: [ { id, kind:'speed', label, percent, expiresAt } ],
  items: { 'i-ladder': 1 },
  companions: { 'c-sam': { id, name:'山姆', bonusPercent: 0.05, at } },
  benched: {},               // 队友 id -> true = 已请下场，不提供加成
  landmarks: { 'ds-07': { at } },
  tasks: { 'sz-photo-01': { doneAt, status:'done' } },
  stats: { syncedDays, lastDate, lastSyncAt, completedAt }
}
```

存储键：`walkaholic_journey_v1` / 日志 `walkaholic_journey_log_v1`（最多 300 条，超出丢最旧的）。
键名没变，靠 `version` 字段做原地迁移：v1（单旅程 + themeId）第一次读取时会自动拆成三条，旧进度、物品、队友全部落在对应作品那一条上。

### 3.7 日志（LogEntry）

```js
{
  id: 'lg_…', ts: 1765…,
  type: 'node' | 'task' | 'landmark' | 'buff' | 'system',
  title: '第 7 天 · 长老的居所',
  text: '一座孤零零的岩石平顶山…',
  meta: { themeId, themeName, day, nodeName, steps, … }
}
```

---

## 4. API 契约（`require('../../journey/index')`）

| 方法 | 入参 | 返回 | 说明 |
|---|---|---|---|
| `snapshot(now?)` | 时间戳 | `{theme, progress, node, nextNode, speed, items, companions, landmarks, tasks, …}` | 只读快照，页面渲染用这一个就够 |
| `syncSteps(todaySteps, opts?)` | 今日累计步数（**覆盖式，不是增量**）<br>`opts: { now, date }` | `{credited, multiplier, progress, unlocked:[day], entries}` | 日结 + 推进节点 + 写剧情日志 |
| `completeTask(taskId, ctx)` | `ctx: { now, stepsToday, location, photo }` | `{ok, reason?, rewards, entries, snapshot}` | 校验不过返回 `ok:false` + 中文原因 |
| `listTasks(now?)` | — | `Task[] + {done, rewardsText}` | 带完成状态 |
| `listLandmarks()` | — | `Landmark[] + {unlocked, unlockedAt}` | 当前主题 25 个 |
| `unlockLandmark(indexOrId, now?)` | 1-based 序号或 id | `{ok, landmark, entries}` | 幂等 |
| `setCompanionActive(id, active, now?)` | 队友 id + 是否上场 | `{ok, snapshot}` | 上下场只改加成，不删队友 |
| `listJourneys(root?)` | — | 三个任务的状态数组 | `status: active/done/idle/paused` |
| `setBgSpot(landmarkId, now?)` | 景点 id | `{ok, bg, snapshot}` | 切换背景景点（必须已解锁且是背景景点） |
| `startWalk(spotId, now?)` | 景点 id | `{ok, status}` | 开始计时；未到天数 / 已解锁 / 已有任务会拒绝 |
| `attachWalkPhoto(path, now?)` | 本地路径 | `{ok}` | 记录照片 |
| `finishWalk({photoPath}, now?)` | — | `{ok, result, snapshot}` | 校验时长 + 时段 + 照片，通过则解锁景点 |
| `cancelWalk(now?)` | — | `{ok}` | 放弃本次计时 |
| `walkStatus(now?)` | — | `{active, elapsedText, remainText, canFinish…}` | 当前计时状态 |
| `pendingWalks(now?)` | — | 任务数组 + `state` | `done/available/overdue/locked`，`canStart` 表示能否开始 |
| `listSpots(themeId?)` | — | 5 个背景景点定义（含 bg/shape） | 静态表 |
| `selectJourney(themeId, now?)` | 任务 id | `{ok, reason?, snapshot}` | **当前任务没走完会被拒绝** |
| `restartJourney(themeId, now?)` | 任务 id | `{ok, snapshot}` | 只清这一个任务，其它不动 |
| `getLog({limit, type, since})` | — | `LogEntry[]`（时间倒序） | — |
| `logCount()` | — | number | 首页角标 |
| `previewAt(steps)` | 步数 | `progress` | 不落库，查询用 |
| `reset(themeId?, now?)` | — | `snapshot` | 清空重来 |

`progress` 结构：

```js
{
  steps, day, nextDay,
  requireSteps, nextRequireSteps,
  intoNode,            // 当前节点内已走多少
  toNext,              // 距下一节点还差多少
  nodePercent, journeyPercent, completed
}
```

---

## 5. 和现有云函数的关系

`getSteps` 云函数返回的 `todaySteps` 是**微信运动原值**。前端拿到后：

```js
const r = await wx.cloud.callFunction({ name: 'getSteps' })
journey.syncSteps(r.result.todaySteps)     // 引擎内部自己乘加成、自己日结
```

- 云端 `step_records.steps` 保持原值，不动
- 旅程状态目前存在**本机 Storage**；要跨设备，需要新增 `journey_state` 集合（结构同 3.6，`openid` 为 key），并让 `syncSteps` 改成先拉后算、再写回
- 幂等：同一天反复同步，`creditSteps` 只增不减，多点几次不会重复加分

---

## 6. 校验策略（可插拔）

`tasks.verify(task, ctx)` 现在做四件事，按顺序：

1. `requires.stepsToday`：今天步数不够 → `"今天还差 N 步"`
2. `window`：不在时段（如日落 17:00–19:30）→ 拒绝
3. `requires.geoCheck`：用球面距离算 `ctx.location` 到 `task.geo`，超过 `radiusM` → 拒绝
4. `photo.verified === false` → 拒绝

要换成"后台人工审核 / 照片识别 / 蓝牙打卡"，只改这一个函数，页面不用动。

> 1.0 约束是"不做实时 GPS"，这里的定位只是**单点校验**（`wx.getLocation` 取一次），不记录轨迹。

---

## 7. 还没做（故意留空）

- 任务选择页已有（`pages/tasks/tasks`），主题切换已取消，改为「一次只走一个任务」
- 景点的细化解锁规则（现在只能通过任务奖励点亮）
- `item` 的实际效果（攀爬梯 / 旧相机目前只记账）
- 跨设备持久化（`journey_state` 集合）
- 30 天节点与地图坐标的绑定（`utils/route.js` 现在的 8 站是地理占位，和 30 天剧情是两套东西，后续应合并）
