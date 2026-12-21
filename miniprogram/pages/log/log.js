// pages/log/log.js —— 旅程日志（剧情 / 任务 / 景点 / 加成）
// 首屏只渲染 PAGE_SIZE 条：日志最多 300 条，一次性 setData 会到 40KB 级别，
// 真机上那是几十毫秒的桥接开销。分页后首屏约 1/3。
const journey = require('../../journey/index')
const { formatDateTime, formatNumber } = require('../../utils/util')

const PAGE_SIZE = 30

const TYPE_TEXT = {
  node: '剧情',
  task: '任务',
  landmark: '景点',
  buff: '加成',
  system: '系统'
}

const FILTERS = [
  { key: '', label: '全部' },
  { key: 'node', label: '剧情' },
  { key: 'task', label: '任务' },
  { key: 'landmark', label: '景点' },
  { key: 'system', label: '系统' }
]

Page({
  data: {
    filters: FILTERS,
    active: '',
    entries: [],
    shown: 0,
    matched: 0,
    total: 0,
    hasMore: false,
    head: null
  },

  onLoad(query) {
    // 体验版启动页可以带参数：pages/log/log?type=node 直接看某一类日志
    const type = query && query.type
    const valid = FILTERS.some(function (f) { return f.key === type })
    if (valid && type) this.setData({ active: type })
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    let snap = null
    try {
      snap = journey.snapshot()
    } catch (err) {
      console.warn('[log] snapshot 失败：', err)
    }

    const opts = { limit: 0 }
    if (this.data.active) opts.type = this.data.active
    // 读一次全量，之后翻页只在内存里切，不再重复读存储
    this._all = journey.getLog(opts)
    this.renderPage()

    this.setData({
      total: journey.logCount(),
      head: snap
        ? {
            themeName: snap.theme ? snap.theme.name : '',
            day: snap.progress.day,
            nodeName: snap.node ? snap.node.name : '',
            creditText: formatNumber(snap.creditSteps),
            toNext: snap.progress.toNext,
            nextDay: snap.progress.nextDay || 0,
            speedText: snap.speed.percent > 0 ? '+' + Math.round(snap.speed.percent * 100) + '%' : '无',
            landmarkCount: snap.landmarkCount,
            landmarkTotal: snap.landmarkTotal
          }
        : null
    })
  },

  // 只渲染前 shown 条
  renderPage() {
    const all = this._all || []
    const shown = Math.min(this.data.shown || PAGE_SIZE, all.length)
    const rows = all.slice(0, shown).map(function (e) {
      return Object.assign({}, e, {
        timeText: formatDateTime(e.ts),
        typeText: TYPE_TEXT[e.type] || e.type
      })
    })

    this.setData({
      entries: rows,
      shown: shown,
      matched: all.length,
      hasMore: shown < all.length
    })
  },

  onMore() {
    // 回调必须绑定 this：setData 的 callback 不保证以页面为 this
    this.setData({ shown: (this.data.shown || PAGE_SIZE) + PAGE_SIZE }, this.renderPage.bind(this))
  },

  goSummary() {
    wx.navigateTo({ url: '/pages/summary/summary' })
  },

  onFilter(e) {
    // 换筛选条件时重置分页
    this.setData({ active: e.currentTarget.dataset.key || '', shown: PAGE_SIZE }, this.refresh.bind(this))
  },

  onBack() {
    wx.navigateBack()
  }
})

