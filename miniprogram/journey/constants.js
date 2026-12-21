// journey/constants.js —— 全局常量，改这里就能调整整个系统的节奏
module.exports = {
  // ===== 核心规则：1 万步一个节点 =====
  STEPS_PER_NODE: 10000,

  // 节点数 = 文档里的 Day 数
  TOTAL_NODES: 30,

  // 走完全程（30 天 × 1 万步）。Day1 在 0 步解锁（起点），Day30 在 29 万步解锁，
  // 再走满 1 万步视为"旅程完成"，所以总有 = 30 万。
  get JOURNEY_TOTAL_STEPS() {
    return this.TOTAL_NODES * this.STEPS_PER_NODE
  },

  // ===== 存储键 =====
  STATE_KEY: 'walkaholic_journey_v1', // 键名不变，靠 version 字段做原地迁移
  LOG_KEY: 'walkaholic_journey_log_v1',
  LOG_MAX: 300,

  // 根状态版本：v2 = 三部作品各一份独立旅程
  JOURNEY_STATE_VERSION: 2,

  // ===== 加成上限：所有百分比加速加起来不超过 50%，防止数值失控 =====
  MAX_SPEED_PERCENT: 0.5,

  // ===== 枚举 =====
  THEME_IDS: ['death_stranding', 'lotr', 'xiyouji'],
  REWARD_KINDS: { ITEM: 'item', COMPANION: 'companion', BUFF: 'buff', LANDMARK: 'landmark', WEATHER: 'weather' },
  BUFF_KINDS: { SPEED: 'speed' },
  LOG_TYPES: { NODE: 'node', TASK: 'task', LANDMARK: 'landmark', BUFF: 'buff', SYSTEM: 'system' },
  TASK_TYPES: { PHOTO: 'photo', CHECKIN: 'checkin' }
}
