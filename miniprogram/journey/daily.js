// journey/daily.js —— 每日任务（正向日常 / 人物简介共鸣 / 随机危机）
//
// 三条线：
//   1. 每天按当前世界抽 3 个正向日常（完成给固定步数）
//   2. 从已解锁的同伴/装备里抽 1-2 个「简介共鸣」（也是固定步数）
//   3. 25%~35% 概率刷一个危机事件：当日 24:00 前化解则平安 + 小奖励，
//      否则次日结算扣固定步数（保底不扣成负数）
//
// 存储：walkaholic_daily_v1（只保留最近 7 天）
// 随机：按「世界+日期」做种子，同一天同一世界抽到的任务固定，换设备也一致。
const journey = require('./index')
const themes = require('./themes')

const KEY = 'walkaholic_daily_v1'
const VERSION = 1
const KEEP_DAYS = 7

/* ============================ 文本库 ============================ */

// 条件类型：sync 今日同步过 / steps:N 当日步数 / photo 今日拍过照 / visit 打开过小程序
const LIB = {
  lotr: {
    name: '魔戒',
    positive: [
      { id: 'lotr-p1', title: '晨雾离开袋底洞', reward: 400, cond: { type: 'sync' }, desc: '清晨或上午完成一次微信步数同步，弗罗多正迎着夏尔的微风迈出今天的第一步。' },
      { id: 'lotr-p2', title: '收集林间色彩印记', reward: 500, cond: { type: 'photo' }, desc: '从相册选取或随手拍下一张照片，为远征行囊添一抹鲜活色彩。' },
      { id: 'lotr-p3', title: '傍晚的跃马客栈灯火', reward: 350, cond: { type: 'evening' }, desc: '在天色渐暗后打开小程序查看队伍状态，让温暖的炉火驱散赶路的疲惫。' },
      { id: 'lotr-p4', title: '绿龙酒馆的片刻小憩', reward: 300, cond: { type: 'steps', n: 3000 }, desc: '今日累计步数达到 3,000 步，霍比特人最懂得在稳健前行与惬意休息之间找平衡。' },
      { id: 'lotr-p5', title: '跨越白兰地河渡口', reward: 600, cond: { type: 'steps', n: 6000 }, desc: '今日累计步数达到 6,000 步，远征队顺利渡过河岸，将熟悉的田园甩在身后。' },
      { id: 'lotr-p6', title: '瑞文戴尔的黄昏低语', reward: 450, cond: { type: 'photo' }, desc: '上传一张包含植物、天空或建筑光影的照片，如同在幽谷露台上静观暮色流转。' }
    ],
    intro: {
      'c-sam': { title: '园丁的行囊清点', reward: 400, cond: { type: 'sync' }, desc: '山姆总把平底锅与干粮收拾得井井有条，他常说只要脚下还在走，再远的路也总有尽头。' },
      'c-gandalf': { title: '灰袍巫师的烟斗时光', reward: 500, cond: { type: 'visit' }, desc: '灰袍向导吐出一个完美的烟圈，目光越过重重山峦，为你指明今日最从容的前行节奏。' },
      'c-aragorn': { title: '游侠的足迹辨识', reward: 450, cond: { type: 'sync' }, desc: '大步佬蹲下身轻触草叶露水，即便在最幽深的荒野小径上，他也从不会迷失方向。' },
      'c-legolas': { title: '精灵的踏雪步频', reward: 400, cond: { type: 'steps', n: 4000 }, desc: '密林精灵几乎不在草地上留下脚印，他提醒你保持呼吸平稳，让每一步都轻盈自在。' },
      'c-gimli': { title: '矮人的山地耐力', reward: 450, cond: { type: 'steps', n: 2000 }, desc: '孤山矮人拍了拍重战斧大笑一声，稳扎稳打的耐力才是翻越迷雾山脉的真正底气。' },
      'i-elvenring': { title: '希望微光共鸣', reward: 350, cond: { type: 'visit' }, desc: '指环上流转着柔和的守护之光，在漫长旅途中默默抚平焦躁，维系着前行的信念。' },
      'i-phial': { title: '暗夜中的埃兰迪尔之光', reward: 500, cond: { type: 'evening' }, desc: '琉璃瓶中封存着星辰清辉，当四周暮色四合时，它便为你照亮脚下最后一段归途。' },
      'i-cloak': { title: '林叶隐匿术', reward: 300, cond: { type: 'photo' }, desc: '罗斯洛立安织就的斗篷随风轻扬，仿佛与林间草木融为一体，替你挡去沿途风尘。' },
      'i-lembas': { title: '兰巴斯的续航能量', reward: 350, cond: { type: 'sync' }, desc: '一小口裹在树叶里的烤饼便能支撑整日行军，恰如每天一点点积累的步数。' }
    },
    crisis: [
      { id: 'lotr-c1', title: '戒灵的黑影巡视', penalty: 600, cond: { type: 'photo' }, desc: '黑骑士的嘶鸣在林间回荡！请在今日 24:00 前完成一次步数同步或上传 1 张照片，否则队伍被迫绕路退回 600 步。' },
      { id: 'lotr-c2', title: '迷雾山脉暴风雪', penalty: 700, cond: { type: 'steps', n: 4500 }, desc: '凛冽寒风封锁了山口小径！今日累计步数需达到 4,500 步方可顶风突围，否则暴雪将使全队受阻倒退 700 步。' },
      { id: 'lotr-c3', title: '蜘蛛巢穴的粘稠蛛网', penalty: 500, cond: { type: 'quest' }, desc: '幽暗密林的蛛丝缠住了行囊！今日需完成任意 1 项日常任务或消耗降级令牌斩断蛛网，否则将被困原地损失 500 步。' },
      { id: 'lotr-c4', title: '沼泽鬼火的迷幻低语', penalty: 400, cond: { type: 'visit' }, desc: '死亡沼泽的水雾让人分不清方向！今日需打开小程序确认一次队伍坐标，否则容易走入泥潭扣除 400 步。' },
      { id: 'lotr-c5', title: '咕噜的深夜尾随', penalty: 350, cond: { type: 'intro' }, desc: '暗处传来了窸窣的脚步声！今日需查看一次随身装备或干粮状态以防补给失窃，否则将被摸走 350 步进度。' }
    ]
  },
  death_stranding: {
    name: '死亡搁浅',
    positive: [
      { id: 'ds-p1', title: '晨间派送终端自检', reward: 400, cond: { type: 'sync' }, desc: '完成今日首次微信步数同步，布里吉斯终端已成功接入你的实时体能信号。' },
      { id: 'ds-p2', title: '开罗尔环境光谱采样', reward: 500, cond: { type: 'photo' }, desc: '从相册选取或拍摄一张照片，为沿途地貌数据库补充一份视觉样本。' },
      { id: 'ds-p3', title: '安全屋短暂休整', reward: 300, cond: { type: 'steps', n: 3000 }, desc: '今日步数达到 3,000 步，进入地下安全屋喝一罐功能饮料，体能槽恢复满格。' },
      { id: 'ds-p4', title: '横跨开罗尔焦油带', reward: 600, cond: { type: 'steps', n: 6500 }, desc: '今日累计步数达到 6,500 步，山姆稳稳踩过崎岖岩滩，将高优先级货箱准时送达。' },
      { id: 'ds-p5', title: '修建一段全息路标', reward: 450, cond: { type: 'photo' }, desc: '上传一张户外街景或公园照片，为后来经过这片区域的派送员留下一盏指引灯。' },
      { id: 'ds-p6', title: '冥滩黄昏信号校准', reward: 350, cond: { type: 'evening' }, desc: '傍晚时段打开小程序同步数据，在倒悬彩虹消失前完成今日连接校准。' }
    ],
    intro: {
      'c-fragile': { title: '速运航线复盘', reward: 450, cond: { type: 'sync' }, desc: '她收起透明蓝光雨伞微笑点头，只要选对路线，再遥远的节点也能在日落前顺利连上。' },
      'c-deadman': { title: '体征与负重评估', reward: 400, cond: { type: 'visit' }, desc: '亡人推了推方框眼镜盯着监测屏幕，提醒你注意步频节奏，别让疲惫透支了明天的路程。' },
      'c-mama': { title: '网络链路加固', reward: 400, cond: { type: 'sync' }, desc: '玛玛把开罗尔网络的节点一个个接稳，轻声说：路修好了，你只管往前走。' },
      'c-heartman': { title: '二十一分钟节律', reward: 500, cond: { type: 'steps', n: 2000 }, desc: '除颤仪发出规律的滴答声，心人记录下你稳定的每日步履，这是跨越荒原最可靠的节拍。' },
      'i-odradek': { title: '地形脉冲探测', reward: 350, cond: { type: 'photo' }, desc: '肩头机械臂展开五叶扇面快速旋转，将前方的未知路况转化为清晰的蓝色全息网格。' },
      'i-exo': { title: '液压辅助校准', reward: 400, cond: { type: 'sync' }, desc: '腿部外骨骼发出轻微的机械咬合声，默默替你分担了地形起伏带来的双腿压力。' },
      'i-ladder': { title: '折叠梯展开演练', reward: 300, cond: { type: 'steps', n: 1500 }, desc: '一段轻便的折叠梯，能让最陡的岩壁也变成可通行的阶梯。' },
      'i-carrier': { title: '悬浮载具平衡测试', reward: 350, cond: { type: 'visit' }, desc: '悬浮板托起货箱轻轻浮起，重心始终稳在半空，走再远也不歪。' }
    },
    crisis: [
      { id: 'ds-c1', title: '突发性时间雨侵蚀', penalty: 600, cond: { type: 'steps', n: 4000 }, desc: '天空突然降下灰暗时间雨，货箱外壳正在加速老化！请在今日 24:00 前完成 4,000 步冲刺穿过雨区，否则货损修复将扣除 600 步。' },
      { id: 'ds-c2', title: 'BT 搁浅体高能预警', penalty: 750, cond: { type: 'photo' }, desc: '奥卓德克扫描仪疯狂闪烁橙红光芒！今日需屏息潜行（上传 1 张照片），否则遭遇围困将损失 750 步。' },
      { id: 'ds-c3', title: '米尔人营地信号干扰', penalty: 500, cond: { type: 'sync' }, desc: '货箱追踪器遭到周边米尔人扫描锁定！今日需完成一次步数同步甩开追击，否则部分货箱被劫扣除 500 步。' },
      { id: 'ds-c4', title: 'BB 育婴舱情绪波动', penalty: 400, cond: { type: 'visit' }, desc: '连续颠簸让 BB 感到不安！今日需打开小程序安抚查看状态，否则扫描仪暂时失灵导致迷航扣除 400 步。' },
      { id: 'ds-c5', title: '焦油带地貌沉降', penalty: 350, cond: { type: 'quest' }, desc: '前方既定路线被黑色焦油淹没！今日需完成任意 1 项日常任务重新规划路径，否则被迫折返扣除 350 步。' }
    ]
  },
  xiyouji: {
    name: '西游记',
    positive: [
      { id: 'xy-p1', title: '晨钟暮鼓启程', reward: 400, cond: { type: 'sync' }, desc: '清晨或上午同步一次微信步数，唐僧整肃袈裟，带着师徒踏上今日的西行古道。' },
      { id: 'xy-p2', title: '采风沿途山川色', reward: 500, cond: { type: 'photo' }, desc: '从相册选取或随手拍摄一张照片，把人间四季收入取经见闻录。' },
      { id: 'xy-p3', title: '古刹借宿晚课', reward: 350, cond: { type: 'evening' }, desc: '傍晚打开小程序查看队伍进度，在暮鼓声中清点今日走过的每一里路。' },
      { id: 'xy-p4', title: '化斋得果暂歇脚', reward: 300, cond: { type: 'steps', n: 3000 }, desc: '今日累计步数达到 3,000 步，寻得一处清泉树荫稍作歇息，不急不躁亦是修行。' },
      { id: 'xy-p5', title: '日行百里过关隘', reward: 600, cond: { type: 'steps', n: 6000 }, desc: '今日累计步数达到 6,000 步，师徒齐心翻过重重山岭，西行里程大幅推进。' },
      { id: 'xy-p6', title: '题诗留墨记风物', reward: 450, cond: { type: 'photo' }, desc: '上传一张带有云霞、草木或古建意象的照片，为今日途经的山水留下一笔注脚。' }
    ],
    intro: {
      'c-sun': { title: '筋斗云探路', reward: 500, cond: { type: 'steps', n: 5000 }, desc: '大圣手搭凉棚跃上云端四下一望，回头笑道前方道路通畅，只管放开脚步往前走。' },
      'c-bajie': { title: '高老庄式惬意漫步', reward: 350, cond: { type: 'steps', n: 3000 }, desc: '八戒扛着钉耙哼起小调，在他看来，能吃饱睡好、顺带溜达几步便是顶好的日子。' },
      'c-shaseng': { title: '挑担稳步随行', reward: 400, cond: { type: 'sync' }, desc: '沙僧默默换了个肩膀挑起行囊，从不抱怨路途遥远，用最踏实的步频稳住全队节奏。' },
      'c-bailongma': { title: '古道踏蹄行', reward: 450, cond: { type: 'sync' }, desc: '玉白龙驹甩了甩鬃毛清嘶一声，四蹄生风稳稳驮起行装，陪你走过漫长山道。' },
      'i-staff': { title: '金光开道', reward: 450, cond: { type: 'sync' }, desc: '碗口粗细的定海神针隐隐泛起金芒，扫去沿途荆棘乱石，让脚下之路愈发平坦。' },
      'i-rake': { title: '稳阵破障', reward: 300, cond: { type: 'photo' }, desc: '上宝沁金耙沉稳厚重，不求花哨招式，只凭实打实的力道护住队伍安稳前行。' },
      'i-spade': { title: '禅杖镇途', reward: 350, cond: { type: 'visit' }, desc: '降妖宝杖往地上一顿，山道两侧的碎石便安静下来，队伍得以安然前行。' },
      'i-fan': { title: '清风解暑意', reward: 350, cond: { type: 'sync' }, desc: '翠绿扇面轻轻一摇，便唤来一阵穿林清风，吹散了长途跋涉后的燥热与疲惫。' }
    },
    crisis: [
      { id: 'xy-c1', title: '火焰山热浪阻路', penalty: 650, cond: { type: 'steps', n: 4500 }, desc: '前方八百里热浪滚滚、寸步难行！今日需完成 4,500 步或上传 1 张照片方可穿过，否则暑气逼人退回 650 步。' },
      { id: 'xy-c2', title: '盘丝洞妖雾迷眼', penalty: 550, cond: { type: 'quest' }, desc: '山谷间突然涌起浓重白雾遮蔽古道！今日需完成任意 1 项日常任务驱散妖雾，否则迷失方向扣除 550 步。' },
      { id: 'xy-c3', title: '狮驼岭小妖拦路', penalty: 700, cond: { type: 'steps', n: 5000 }, desc: '前方险峰传来锣鼓喧天、巡山小妖设下关卡！今日需步数突破 5,000 步方可通过，否则受阻延迟 700 步。' },
      { id: 'xy-c4', title: '流沙河水势暴涨', penalty: 450, cond: { type: 'photo' }, desc: '八百里弱水突然起浪无法渡河！今日需上传 1 张照片寻得渡船，否则耽搁行程扣除 450 步。' },
      { id: 'xy-c5', title: '金兜洞法宝失落', penalty: 350, cond: { type: 'intro' }, desc: '行囊中的随身法器险些被套走！今日需查看一次已解锁装备清点行装，否则折返寻找扣除 350 步。' }
    ]
  }
}

/* ============================ 工具 ============================ */

function nowMs(t) { return Number(t) || Date.now() }

function dayKey(t) {
  const d = new Date(nowMs(t))
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate())
}

function p2(n) { return n < 10 ? '0' + n : String(n) }

// 32 位字符串哈希 → 作为当天随机种子
function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// 确定性伪随机：同一天同一世界结果固定
function makeRng(seed) {
  let s = seed >>> 0 || 1
  return function () {
    s ^= s << 13; s >>>= 0
    s ^= s >> 17
    s ^= s << 5; s >>>= 0
    return s / 4294967296
  }
}

function pickN(list, n, rng) {
  const pool = list.slice()
  const out = []
  while (out.length < n && pool.length) {
    const i = Math.floor(rng() * pool.length)
    out.push(pool.splice(i, 1)[0])
  }
  return out
}

/* ============================ 存储 ============================ */

function blank() { return { version: VERSION, days: {} } }

function load() {
  let raw = null
  try { raw = wx.getStorageSync(KEY) } catch (e) { raw = null }
  if (!raw || typeof raw !== 'object' || !raw.days) return blank()
  if (Number(raw.version) !== VERSION) return blank()
  return raw
}

function save(state) {
  try { wx.setStorageSync(KEY, state) } catch (e) {}
  return state
}

// 只留最近 7 天
function prune(state) {
  const keys = Object.keys(state.days).sort()
  while (keys.length > KEEP_DAYS) {
    delete state.days[keys.shift()]
  }
  return state
}

/* ============================ 条件判定 ============================ */

// ctx = { todaySteps, syncedToday, photoToday, visited, questDone, introDone, token }
function condMet(cond, ctx) {
  const c = cond || {}
  const x = ctx || {}
  switch (c.type) {
    case 'sync': return !!x.syncedToday
    case 'steps': return (Number(x.todaySteps) || 0) >= (Number(c.n) || 0)
    case 'photo': return !!x.photoToday
    case 'visit': return !!x.visited
    case 'evening': return !!x.syncedToday && (Number(x.hour) || 0) >= 19
    case 'quest': return (Number(x.questDone) || 0) >= 1
    case 'intro': return (Number(x.introDone) || 0) >= 1
    default: return false
  }
}

function condText(cond) {
  const c = cond || {}
  switch (c.type) {
    case 'sync': return '今日同步一次微信步数'
    case 'steps': return '今日步数达到 ' + (c.n || 0) + ' 步'
    case 'photo': return '今日拍一张（或从相册选一张）照片'
    case 'visit': return '打开小程序看一眼'
    case 'evening': return '19:00 之后同步一次步数'
    case 'quest': return '完成任意 1 项日常任务'
    case 'intro': return '查看任意 1 个已解锁的人物/装备'
    default: return '完成指定动作'
  }
}

/* ============================ 抽取与完成 ============================ */

// 生成/取回今天的任务单
function ensure(ctx, now) {
  const t = nowMs(now)
  const key = dayKey(t)
  const themeId = (ctx && ctx.themeId) || journey.activeThemeId()
  const state = load()
  const exist = state.days[key]

  if (exist && exist.themeId === themeId) return { day: exist, state: state, fresh: false }

  // 已解锁的人物/装备（用于简介共鸣）
  let snap = null
  try { snap = journey.snapshot(t) } catch (e) { snap = null }
  const ownedComps = Object.keys((snap && snap.companions) || {})
  const ownedItems = Object.keys((snap && snap.items) || {})

  const lib = LIB[themeId] || LIB.lotr
  const rng = makeRng(hash(themeId + '|' + key))

  const positive = pickN(lib.positive, 3, rng).map(function (x) { return { id: x.id, done: false, doneAt: 0 } })

  // 简介共鸣：从已解锁池抽 1-2 个；一个都没解锁时为空
  const pool = []
  ;(lib.intro ? Object.keys(lib.intro) : []).forEach(function (id) {
    const isItem = id.charAt(0) === 'i'
    const owned = isItem ? ownedItems.indexOf(id) >= 0 : ownedComps.indexOf(id) >= 0
    if (owned) pool.push(id)
  })
  const introPick = pickN(pool, Math.min(pool.length, 1 + Math.floor(rng() * 2)), rng)
  const intro = introPick.map(function (id) { return { id: id, done: false, doneAt: 0 } })

  // 危机：25%~35% 概率
  const crisisChance = 0.25 + rng() * 0.10
  const hasCrisis = rng() < crisisChance
  const crisis = hasCrisis
    ? Object.assign({ resolved: false, resolvedAt: 0, settled: false, dismissedByToken: false }, lib.crisis[Math.floor(rng() * lib.crisis.length)])
    : null

  const day = {
    date: key,
    themeId: themeId,
    rolledAt: t,
    positive: positive,
    intro: intro,
    crisis: crisis,
    rewardTotal: 0
  }

  state.days[key] = day
  prune(state)
  save(state)
  return { day: day, state: state, fresh: true }
}

// 展开成可渲染的任务列表
function list(ctx, now) {
  const t = nowMs(now)
  const res = ensure(ctx, t)
  const day = res.day
  const lib = LIB[day.themeId] || LIB.lotr
  const x = Object.assign({ hour: new Date(t).getHours() }, ctx || {})

  const rows = []

  day.positive.forEach(function (p) {
    const def = lib.positive.filter(function (d) { return d.id === p.id })[0]
    if (!def) return
    rows.push({
      id: p.id, kind: 'daily', title: def.title, desc: def.desc,
      reward: def.reward, done: !!p.done,
      condText: condText(def.cond), met: condMet(def.cond, x)
    })
  })

  day.intro.forEach(function (p) {
    const def = lib.intro[p.id]
    if (!def) return
    const snap = safeSnap(t)
    const isItem = p.id.charAt(0) === 'i'
    const holder = isItem ? (snap.items || {})[p.id] : (snap.companions || {})[p.id]
    const name = (isItem ? (snap.itemMeta || {})[p.id] : holder) || null
    const label = name && name.name ? name.name : (holder && holder.name) || p.id
    rows.push({
      id: p.id, kind: 'intro', title: label + ' · ' + def.title, desc: def.desc,
      reward: def.reward, done: !!p.done,
      condText: condText(def.cond), met: condMet(def.cond, x)
    })
  })

  let crisis = null
  if (day.crisis) {
    crisis = {
      id: day.crisis.id, title: day.crisis.title, desc: day.crisis.desc,
      penalty: day.crisis.penalty, resolved: !!day.crisis.resolved,
      condText: condText(day.crisis.cond), met: condMet(day.crisis.cond, x)
    }
  }

  return {
    date: day.date, themeId: day.themeId, themeName: lib.name,
    rows: rows, crisis: crisis,
    rewardTotal: day.rewardTotal || 0
  }
}

function safeSnap(t) {
  try { return journey.snapshot(t) } catch (e) { return {} }
}

// 完成任务 → 发放固定步数
function complete(id, ctx, now) {
  const t = nowMs(now)
  const res = ensure(ctx, t)
  const day = res.day
  const lib = LIB[day.themeId] || LIB.lotr
  const x = Object.assign({ hour: new Date(t).getHours() }, ctx || {})

  let def = null
  let slot = null

  const p = day.positive.filter(function (a) { return a.id === id })[0]
  if (p) { def = lib.positive.filter(function (d) { return d.id === id })[0]; slot = p }
  if (!def) {
    const q = day.intro.filter(function (a) { return a.id === id })[0]
    if (q) { def = lib.intro[id]; slot = q }
  }
  if (!def || !slot) return { ok: false, reason: '没有这个任务' }
  if (slot.done) return { ok: false, reason: '今天已经做过了' }
  if (!condMet(def.cond, x)) return { ok: false, reason: '还没满足：' + condText(def.cond) }

  slot.done = true
  slot.doneAt = t
  day.rewardTotal = (day.rewardTotal || 0) + def.reward
  save(res.state)

  // 发步数（走 journey 的加分通道）
  let granted = 0
  try {
    const g = journey.grantSteps(def.reward, { now: t, reason: '每日任务 · ' + def.title })
    granted = g.granted
  } catch (e) {}

  return { ok: true, reward: def.reward, granted: granted, title: def.title }
}

// 用降级令牌驱散危机
function dismissCrisis(ctx, now) {
  const t = nowMs(now)
  const res = ensure(ctx, t)
  const day = res.day
  if (!day.crisis) return { ok: false, reason: '今天没有危机事件' }
  if (day.crisis.resolved) return { ok: false, reason: '已经化解了' }

  const cosmetics = require('./cosmetics')
  const spend = cosmetics.spendToken('驱散危机 · ' + day.crisis.title)
  if (!spend.ok) return { ok: false, reason: spend.reason }

  day.crisis.resolved = true
  day.crisis.resolvedAt = t
  day.crisis.dismissedByToken = true
  save(res.state)
  try { journey.grantSteps(200, { now: t, reason: '化解危机 · ' + day.crisis.title }) } catch (e) {}
  return { ok: true, left: spend.left }
}

// 化解危机（满足条件）
function resolveCrisis(ctx, now) {
  const t = nowMs(now)
  const res = ensure(ctx, t)
  const day = res.day
  if (!day.crisis) return { ok: false, reason: '今天没有危机事件' }
  if (day.crisis.resolved) return { ok: false, reason: '已经化解了' }

  const x = Object.assign({ hour: new Date(t).getHours() }, ctx || {})
  if (!condMet(day.crisis.cond, x)) return { ok: false, reason: '还没满足：' + condText(day.crisis.cond) }

  day.crisis.resolved = true
  day.crisis.resolvedAt = t
  save(res.state)
  let granted = 0
  try { granted = journey.grantSteps(200, { now: t, reason: '化解危机 · ' + day.crisis.title }).granted } catch (e) {}
  return { ok: true, granted: granted }
}

// 结算：把过去几天没化解的危机扣步数
function settle(ctx, now) {
  const t = nowMs(now)
  const state = load()
  const today = dayKey(t)
  const results = []

  Object.keys(state.days).forEach(function (key) {
    if (key >= today) return
    const day = state.days[key]
    if (!day.crisis || day.crisis.resolved || day.crisis.settled) return

    const penalty = Number(day.crisis.penalty) || 0
    let deducted = 0
    try {
      const g = journey.grantSteps(-penalty, { now: t, reason: '未化解危机 · ' + day.crisis.title })
      deducted = g.deducted
    } catch (e) {}

    day.crisis.settled = true
    day.crisis.settledAt = t
    day.crisis.settledPenalty = deducted
    results.push({ date: key, title: day.crisis.title, penalty: penalty, deducted: deducted })
  })

  if (results.length) save(state)
  return { ok: true, results: results }
}

function stats(now) {
  const t = nowMs(now)
  const state = load()
  const key = dayKey(t)
  const day = state.days[key]
  if (!day) return { date: key, done: 0, total: 0, reward: 0 }
  const done = day.positive.filter(function (x) { return x.done }).length +
    day.intro.filter(function (x) { return x.done }).length
  return { date: key, done: done, total: day.positive.length + day.intro.length, reward: day.rewardTotal || 0 }
}

function resetAll() {
  save(blank())
  return { ok: true }
}

module.exports = {
  KEY: KEY,
  LIB: LIB,
  ensure: ensure,
  list: list,
  complete: complete,
  resolveCrisis: resolveCrisis,
  dismissCrisis: dismissCrisis,
  settle: settle,
  stats: stats,
  resetAll: resetAll,
  condMet: condMet,
  condText: condText,
  dayKey: dayKey
}
