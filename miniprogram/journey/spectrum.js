// journey/spectrum.js —— 12 色色谱（全局通用，与具体旅途解耦）
//
// 每种颜色都带齐四要素，页面上直接展示：
//   layers  色系与层次指向（拍什么质感）
//   gate    激活条件（可机读：步数门槛 / 时段）
//   scene   场景与动作引导（去哪拍、怎么拍）
//   reward  阶段与最终回报（单张给什么、集齐给什么）
//
// 换一部新旅程只需沿用这套结构，不必改这里。

const TARGET_PHOTOS = 9      // 九宫格
const MAX_PHOTOS = 12        // 月度/全年满格节奏
const CYCLE_DAYS = 30        // 单轮周期

const SPECTRUM_12 = [
  {
    id: 0, month: 1, name: '霜白', fullName: '霜白 · 冰封之境', hex: '#ecf0f1',
    shades: ['#ffffff', '#f5f6fa', '#dcdde1', '#dfe6e9', '#b2bec3'],
    layers: '霜面、白墙、厚云、雪地的冷白层次',
    scene: '清晨出门，留意路面的薄霜、白墙上的反光、天上压得低的云',
    gate: { minSteps: 3000, afterHour: null, beforeHour: null },
    prompt: '寻找冬日晨霜、白墙光影、云朵或白色建筑，收集 9 张纯净冷白层次。'
  },
  {
    id: 1, month: 2, name: '墨黑', fullName: '墨黑 · 焦油深渊', hex: '#2f3640',
    shades: ['#353b48', '#2f3640', '#1e272e', '#192a56', '#0b0c10'],
    layers: '夜路柏油、铁艺剪影、深色岩石的哑光层次',
    scene: '黄昏或夜间的安全路段，拍路面纹理、栏杆剪影与建筑轮廓',
    gate: { minSteps: 2000, afterHour: null, beforeHour: null },
    prompt: '在黄昏或夜间安全散步时，捕捉柏油路面、铁艺剪影与深色岩石纹理。'
  },
  {
    id: 2, month: 3, name: '嫩绿', fullName: '嫩绿 · 翠林生机', hex: '#44bd32',
    shades: ['#badc58', '#6ab04c', '#44bd32', '#2ecc71', '#009432'],
    layers: '新叶、苔藓、树荫光斑，从嫩黄绿到深绿的过渡',
    scene: '公园绿地或林荫道，蹲下来拍叶片背面、苔痕和漏下来的光斑',
    gate: { minSteps: 3000, afterHour: null, beforeHour: null },
    prompt: '在公园绿地或林荫道步数达标后，拍摄新叶、苔藓或阳光穿透树叶的光斑。'
  },
  {
    id: 3, month: 4, name: '樱粉', fullName: '樱粉 · 仙境花雨', hex: '#ff9ff3',
    shades: ['#ffeaa7', '#fab1a0', '#ff9ff3', '#fd79a8', '#e84393'],
    layers: '花瓣、粉墙、暮色的柔粉过渡',
    scene: '周末踏青漫步，记录街头盛开的花、落英与温柔的粉色天光',
    gate: { minSteps: 3000, afterHour: null, beforeHour: null },
    prompt: '周末踏青漫步，记录街头盛开的花朵、落英花瓣或温柔的粉色暮光。'
  },
  {
    id: 4, month: 5, name: '天蓝', fullName: '天蓝 · 晴空幽谷', hex: '#00a8ff',
    shades: ['#82ccdd', '#74b9ff', '#00a8ff', '#0984e3', '#1e3799'],
    layers: '晴空、湖面倒影、蓝色标识的冷调层次',
    scene: '晴朗的长距离步行，仰拍天空、拍水面倒影或路牌',
    gate: { minSteps: 5000, afterHour: null, beforeHour: null },
    prompt: '晴朗户外长距离步行，收集湛蓝天空、湖水倒影或蓝色街头标识。'
  },
  {
    id: 5, month: 6, name: '赤红', fullName: '赤红 · 烈焰试炼', hex: '#e84118',
    shades: ['#ff7675', '#ff5252', '#e84118', '#c23616', '#641e16'],
    layers: '红砖、晚霞、鲜花的饱和红，注意不要过曝',
    scene: '快走、跑步或爬楼之后，找红砖墙、消防栓、晚霞',
    gate: { minSteps: 6000, afterHour: null, beforeHour: null },
    prompt: '完成快走、跑步或爬楼等高强度运动后，寻找红砖墙、晚霞或鲜红花卉打卡。'
  },
  {
    id: 6, month: 7, name: '明黄', fullName: '明黄 · 圣光金辉', hex: '#fbc531',
    shades: ['#fff200', '#f6e58d', '#fbc531', '#f9ca24', '#e1b12c'],
    layers: '晨光、黄线、路灯暖光的金黄层次',
    scene: '晨间起步时拍斜射的阳光、黄花、路面黄线',
    gate: { minSteps: 2000, afterHour: null, beforeHour: null },
    prompt: '晨光步行签到，捕捉金色阳光、黄色花朵、路灯暖光或城市黄线。'
  },
  {
    id: 7, month: 8, name: '橙橘', fullName: '橙橘 · 暮色远征', hex: '#e67e22',
    shades: ['#ffbe76', '#f0932b', '#e67e22', '#d35400', '#b33939'],
    layers: '落日、橙色单车、秋叶初黄的暖橙',
    scene: '傍晚健走，记录落日余晖与街头的暖光',
    gate: { minSteps: 3000, afterHour: null, beforeHour: null },
    prompt: '傍晚健走时刻，记录落日余晖、橙色单车、秋叶初黄或街头暖光。'
  },
  {
    id: 8, month: 9, name: '大地棕', fullName: '大地棕 · 古道行囊', hex: '#8c6239',
    shades: ['#d4a373', '#a38b71', '#8c6239', '#6f4e37', '#4a2c11'],
    layers: '树皮、木长椅、泥土石阶的粗糙棕',
    scene: '郊野徒步或台阶爬升，靠近拍纹理特写',
    gate: { minSteps: 5000, afterHour: null, beforeHour: null },
    prompt: '郊野徒步或台阶爬升挑战，拍摄古树树干、木质长椅或泥土石阶纹理。'
  },
  {
    id: 9, month: 10, name: '青碧', fullName: '青碧 · 幽谷秘境', hex: '#00cec9',
    shades: ['#81ecec', '#38ada9', '#00cec9', '#0097e6', '#079992'],
    layers: '青苔石阶、绿松石标牌、深潭水色',
    scene: '走一条平时不走的路线，找水色、青苔和旧标牌',
    gate: { minSteps: 4000, afterHour: null, beforeHour: null },
    prompt: '探索平时少走的冷门路线，寻找青苔石阶、绿松石色标牌或深潭水色。'
  },
  {
    id: 10, month: 11, name: '玄紫', fullName: '玄紫 · 冥滩幻梦', hex: '#8c7ae6',
    shades: ['#d980fa', '#9c88ff', '#8c7ae6', '#6c5ce7', '#4834d4'],
    layers: '紫调晚霞、紫花、霓虹的冷暖交界',
    scene: '晚间放松散步，拍黄昏最后一段天光与霓虹',
    gate: { minSteps: 1500, afterHour: null, beforeHour: null },
    prompt: '晚间放松散步，捕捉紫调晚霞、紫色花卉或城市黄昏的霓虹光影。'
  },
  {
    id: 11, month: 12, name: '银灰', fullName: '银灰 · 钢铁星辰', hex: '#7f8fa6',
    shades: ['#dcdde1', '#a4b0be', '#7f8fa6', '#576574', '#353b48'],
    layers: '金属桥、冬日薄雾、石板建筑的冷灰',
    scene: '年度收官，拍现代建筑、桥体结构与雾',
    gate: { minSteps: 3000, afterHour: null, beforeHour: null },
    prompt: '年度收官冲刺，拍摄现代金属桥梁、冬日薄雾或石板建筑，完成全年收集。'
  }
]

// 彩虹光谱顺序（红橙黄绿青蓝紫粉棕白灰黑）
const SPECTRUM_ORDER = [5, 7, 6, 2, 9, 4, 10, 3, 8, 0, 11, 1]

function byId(id) {
  const n = Number(id)
  for (let i = 0; i < SPECTRUM_12.length; i++) {
    if (SPECTRUM_12[i].id === n) return SPECTRUM_12[i]
  }
  return null
}

// 按当前月份推荐（1月→霜白 … 12月→银灰）
function recommendFor(now) {
  const d = new Date(Number(now) || Date.now())
  const m = d.getMonth() + 1
  for (let i = 0; i < SPECTRUM_12.length; i++) {
    if (SPECTRUM_12[i].month === m) return SPECTRUM_12[i]
  }
  return SPECTRUM_12[0]
}

// 激活条件文案（给界面直接用）
function gateText(color) {
  const g = color.gate || {}
  const parts = []
  if (g.minSteps) parts.push('当日步数 ≥ ' + g.minSteps)
  // 不设时段限制，只保留步数门槛
  return parts.length ? parts.join(' · ') : '随时可拍'
}

module.exports = {
  TARGET_PHOTOS: TARGET_PHOTOS,
  MAX_PHOTOS: MAX_PHOTOS,
  CYCLE_DAYS: CYCLE_DAYS,
  SPECTRUM_12: SPECTRUM_12,
  SPECTRUM_ORDER: SPECTRUM_ORDER,
  byId: byId,
  recommendFor: recommendFor,
  gateText: gateText
}


