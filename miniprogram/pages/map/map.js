// pages/map/map.js —— 「你走了多远」距离地图
// 把累计步数按 0.72 米/步换成真实距离，再和 12 条长线对照（环球 / 国道 / 穿越 / 登山）
const journey = require('../../journey/index')
const D = require('../../journey/distances')
const pixelMap = require('../../utils/pixel-map')
const { formatNumber } = require('../../utils/util')

// 把折线按比例切成「已走 / 未走」两段，并算出已经路过哪一站
function splitPoints(route, fraction) {
  const pts = route.points || []
  const f = Math.max(0, Math.min(1, Number(fraction) || 0))
  if (pts.length < 2) return { done: pts.slice(), todo: pts.slice(), passedIndex: 0 }

  const segs = []
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const d = D.distanceKm(pts[i - 1], pts[i])
    segs.push(d)
    total += d
  }
  if (total <= 0) return { done: pts.slice(), todo: pts.slice(), passedIndex: 0 }

  const target = total * f
  let acc = 0
  const done = [pts[0]]

  for (let i = 0; i < segs.length; i++) {
    if (acc + segs[i] >= target) {
      const t = segs[i] > 0 ? (target - acc) / segs[i] : 0
      const cur = {
        lat: pts[i].lat + (pts[i + 1].lat - pts[i].lat) * t,
        lng: pts[i].lng + (pts[i + 1].lng - pts[i].lng) * t
      }
      done.push(cur)
      return { done: done, todo: [cur].concat(pts.slice(i + 1)), cur: cur, passedIndex: i }
    }
    acc += segs[i]
    done.push(pts[i + 1])
  }
  return { done: done, todo: [pts[pts.length - 1]], cur: pts[pts.length - 1], passedIndex: segs.length }
}

Page({
  data: {
    steps: 0,
    stepsText: '0',
    kmText: '0.0',
    lapText: '0',
    categories: D.CATEGORIES,
    catId: 'world',
    catName: '环球',
    routes: [],
    routeId: '',
    routeName: '',
    routeNote: '',
    fromTo: '',
    routeKmText: '',
    percent: 0,
    percentText: '0%',
    remainText: '',
    done: false,
    times: '',
    nearText: '',
    latitude: 35,
    longitude: 110,
    scale: 4,
    markers: [],
    polyline: [],
    includePoints: []
  },

  onLoad(query) {
    // 体验版启动页可以带参数：
    //   pages/map/map?cat=highway          切到某个分类
    //   pages/map/map?route=g318           直接定位到某条路线（会自动切分类）
    const q = query || {}
    const route = q.route ? D.routeById(String(q.route)) : null
    if (route) {
      this.setData({ catId: route.cat, routeId: route.id })
      return
    }
    const cat = q.cat ? String(q.cat) : ''
    if (cat && D.byCategory(cat).length) {
      this.setData({ catId: cat, routeId: '' })
    }
  },

  onReady() {
    this._onWindowResize = this.onWindowResize.bind(this)
    if (wx.onWindowResize) wx.onWindowResize(this._onWindowResize)
    this._tick = 0
    this._mapCache = {}
    this.initPixelMap()
  },

  onUnload() {
    this.stopAnim()
    if (this._paintTimer) {
      clearTimeout(this._paintTimer)
      this._paintTimer = null
    }
    if (wx.offWindowResize && this._onWindowResize) wx.offWindowResize(this._onWindowResize)
  },

  onHide() {
    this.stopAnim()
  },

  onWindowResize() {
    this.initPixelMap()
  },

  onShow() {
    this.refresh()
    this.startAnim()
  },

  // 画面动效：浪花 / 风车 / 呼吸光标 / 白云（登山等高线底图保持静态）
  // 用 setTimeout 链而不是固定 setInterval：放大（矢量细节多）时自动放慢，避免长时间占用主线程
  startAnim() {
    if (this._animTimer) return
    const that = this
    const tick = function () {
      that._animTimer = null
      const st = that._mapData
      if (!st || !st.route) return
      if (st.route.cat !== 'mountain') {
        that._tick = (that._tick || 0) + 1
        that.paintMap()
      }
      const s = (that.mapCam && isFinite(that.mapCam.scale)) ? that.mapCam.scale : 1
      const d = isFinite(pixelMap.getDetailLevel(s)) ? pixelMap.getDetailLevel(s) : 0
      const interval = st.route.cat === 'mountain' ? 260 : (130 + Math.round(110 * d))
      that._animTimer = setTimeout(tick, interval)
    }
    this._animTimer = setTimeout(tick, 130)
  },

  stopAnim() {
    if (this._animTimer) {
      clearTimeout(this._animTimer)
      this._animTimer = null
    }
  },

  // 手势重绘节流：触摸移动很密（每秒几十次），每次重绘都做等高线采样会卡住主线程。
  // 第一次移动立即画（0 延迟反馈），之后合并到至少 60ms 一次；松手时 flushPaint 立即补完整细节帧。
  requestPaint() {
    if (this._paintTimer) return
    const now = Date.now()
    const gap = 60
    const last = this._lastPaintAt || 0
    if (now - last >= gap) {
      this._lastPaintAt = now
      this.paintMap()
      return
    }
    const that = this
    this._paintTimer = setTimeout(function () {
      that._paintTimer = null
      that._lastPaintAt = Date.now()
      that.paintMap()
    }, gap - (now - last))
  },

  flushPaint() {
    if (this._paintTimer) {
      clearTimeout(this._paintTimer)
      this._paintTimer = null
    }
    this._lastPaintAt = Date.now()
    this.paintMap()
  },

  // ---------- 高精细度像素地图 canvas ----------
  initPixelMap() {
    const that = this
    wx.createSelectorQuery().in(this).select('#pixelmap').fields({ node: true, size: true, rect: true }).exec(function (res) {
      if (!res || !res[0] || !res[0].node) return
      const canvas = res[0].node
      const ctx = canvas.getContext('2d')
      const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync()
      // DPR 上限 2：DPR=3 时画布像素是 2x 的 2.25 倍，拖动/重绘明显更慢；像素风地图 2x 已足够清晰
      const dpr = Math.min(2, (info && info.pixelRatio) || 2)
      canvas.width = Math.max(1, Math.floor(res[0].width * dpr))
      canvas.height = Math.max(1, Math.floor(res[0].height * dpr))
      that.mapCanvas = canvas
      that.mapCtx = ctx
      that.mapDpr = dpr
      that.mapW = res[0].width
      that.mapH = res[0].height
      that.mapRect = { left: res[0].left || 0, top: res[0].top || 0 }
      // 相机（缩放 / 拖动）在画布尺寸变化时重建（回到 1.0x 居中）
      if (!that.mapCam) that.mapCam = pixelMap.createMapCamera(that.mapW, that.mapH)
      else that.mapCam.resize(that.mapW, that.mapH)

      if (!that.mapImage && !that.mapImageFailed) {
        try {
          const img = canvas.createImage()
          img.onload = function () { that.mapImage = img; that.paintMap() }
          img.onerror = function () { that.mapImageFailed = true; that.paintMap() }
          img.src = '/images/map/pixel-world.png'
        } catch (e) { that.mapImageFailed = true }
      }
      that.paintMap()
    })
  },

  paintMap() {
    const ctx = this.mapCtx
    const st = this._mapData
    if (!ctx || !st || !this.mapW) return
    // 相机状态异常（NaN 等）时直接复位，防止异常值进入任何绘制调用
    if (this.mapCam && (!isFinite(this.mapCam.scale) || !isFinite(this.mapCam.cx) || !isFinite(this.mapCam.cy))) {
      this.mapCam.reset()
    }
    ctx.setTransform(this.mapDpr, 0, 0, this.mapDpr, 0, 0)
    ctx.clearRect(0, 0, this.mapW, this.mapH)
    const opts = {
      W: this.mapW,
      H: this.mapH,
      route: st.route,
      split: st.split,
      done: st.done,
      passedIndex: st.passedIndex,
      image: this.mapImage,
      cam: this.mapCam,
      tick: this._tick || 0,
      cache: this._mapCache || (this._mapCache = {}),
      // 手势中（拖动/捏合）只画「快速帧」：跳过海岸线/矢量地形/等高线/文字标签，松手后再补全细节
      fast: !!this._gesturing
    }
    try {
      if (st.route.cat === 'mountain') pixelMap.paintTopo(ctx, opts)
      else pixelMap.paintWorld(ctx, opts)
    } catch (err) {
      // 兜底：任何绘制异常都不应让整页崩掉；停掉动效并记录
      console.error('[map] 绘制失败:', err && (err.stack || err.message || err))
      this.stopAnim()
    }
  },

  refresh() {
    let snap
    try {
      snap = journey.snapshot()
    } catch (err) {
      console.error('[map] snapshot 失败', err)
      return
    }

    const steps = Number(snap.totalRawSteps) || 0
    const km = D.walkedKm(steps)

    // 当前分类下如果还没有选过路线，默认第一条
    const currentId = this.data.routeId
    const catRoutes = D.byCategory(this.data.catId)
    const valid = catRoutes.some(function (r) { return r.id === currentId })
    const routeId = valid ? currentId : (catRoutes[0] ? catRoutes[0].id : '')

    const catMeta = D.CATEGORIES.filter(function (c) { return c.id === this.data.catId }, this)[0]
    this.setData({
      steps: steps,
      stepsText: formatNumber(steps),
      kmText: km >= 100 ? Math.round(km).toString() : km.toFixed(1),
      lapText: formatNumber(Math.round((km * 1000) / 400)),
      catName: (catMeta && catMeta.name) || '',
      routes: catRoutes.map(function (r) {
        return { id: r.id, name: r.name, kmText: formatNumber(r.km) + ' km' }
      }),
      routeId: routeId
    })
    this.renderRoute(routeId, km)
  },

  renderRoute(routeId, km) {
    const route = D.routeById(routeId)
    if (!route) return

    const walked = Number(km) || 0
    const rawProgress = route.km > 0 ? walked / route.km : 0
    const fraction = Math.min(1, rawProgress)
    const done = rawProgress >= 1

    const split = splitPoints(route, fraction)
    // 地图组件要的是 {latitude, longitude}，不是 {lat, lng}
    const toLatLng = function (p) { return { latitude: p.lat, longitude: p.lng } }
    const splitDone = split.done.map(toLatLng)
    const splitTodo = split.todo.map(toLatLng)

    // 已经路过哪一站（比地图标记可靠：标记在部分环境会被地图重绘吞掉）
    const passed = route.points[Math.min(split.passedIndex, route.points.length - 1)]
    const nearName = done ? route.to : (passed ? passed.name : route.from)
    const nearText = done ? '已抵达终点' : '当前约在「' + nearName + '」之后'

    const markers = []

    const polyline = [
      {
        points: splitDone,
        color: '#07C160',
        width: 6,
        dottedLine: false,
        arrowLine: true,
        borderColor: '#FFFFFF',
        borderWidth: 1
      },
      {
        points: splitTodo,
        color: '#8A94A6',
        width: 4,
        dottedLine: true,
        arrowLine: false
      }
    ]

    // 包围盒（先算，后面算视野和留白都要用）
    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180
    route.points.forEach(function (p) {
      if (p.lat < minLat) minLat = p.lat
      if (p.lat > maxLat) maxLat = p.lat
      if (p.lng < minLng) minLng = p.lng
      if (p.lng > maxLng) maxLng = p.lng
    })

    // 视野：include-points 不带内边距，自己补两个角点，避免起点/终点被裁在边缘
    const includePoints = route.points.map(function (p) {
      return { latitude: p.lat, longitude: p.lng }
    })
    const padLat = (maxLat - minLat) * 0.18 + 1.5
    const padLng = (maxLng - minLng) * 0.10 + 1.5
    includePoints.push({ latitude: maxLat + padLat, longitude: minLng - padLng })
    includePoints.push({ latitude: minLat - padLat, longitude: maxLng + padLng })

    const self = this
    const view = {
      routeName: route.name,
      routeNote: route.note,
      fromTo: route.from + ' → ' + route.to,
      routeKmText: formatNumber(route.km) + ' km',
      percent: Math.round(fraction * 100),
      percentText: Math.round(fraction * 100) + '%',
      done: done,
      times: done ? (rawProgress).toFixed(1) : '',
      remainText: done
        ? ''
        : '还差 ' + formatNumber(Math.round(Math.max(0, route.km - walked))) + ' km',
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2
    }

    // 旧的 map 组件数据仍保留（有测试/调用依赖）；真正显示的是上面的 canvas 像素地图
    this.setData(Object.assign({}, view, {
      nearText: nearText,
      markers: [],
      polyline: polyline
    }))
    const applyView = function () {
      if (!wx.nextTick) return self.setData({ includePoints: includePoints })
      wx.nextTick(function () {
        self.setData({ includePoints: includePoints })
      })
    }
    applyView()

    // 换路线：相机回到 1.0x 居中
    if (this.mapCam && this._mapRouteId !== route.id) {
      this.mapCam.reset()
      this._mapRouteId = route.id
    }
    // 像素地图：缓存这条线的拆分结果，等 canvas ready / 图片加载好 / 切换路线时重绘
    this._mapData = { route: route, split: split, done: done, passedIndex: split.passedIndex || 0 }
    this.paintMap()
  },

  onPickCat(e) {
    const id = e.currentTarget.dataset.id
    if (id === this.data.catId) return
    const routes = D.byCategory(id)
    this.setData({ catId: id, routeId: routes[0] ? routes[0].id : '' })
    this.refresh()
  },

  onPickRoute(e) {
    const id = e.currentTarget.dataset.id
    const km = D.walkedKm(journey.snapshot().totalRawSteps)
    this.setData({ routeId: id })
    this.renderRoute(id, km)
  },

  onMarkerTap(e) {
    const id = e.detail.markerId
    const m = this.data.markers.filter(function (x) { return x.id === id })[0]
    if (m && m.callout) wx.showToast({ title: m.callout.content, icon: 'none' })
  },

  /* ---------- 像素地图手势：双指缩放 1.0x~3.5x / 单指拖动 / 重置视角 ---------- */
  txOf(t) { return t && t.clientX != null ? t.clientX : (t && t.pageX != null ? t.pageX : 0) },
  tyOf(t) { return t && t.clientY != null ? t.clientY : (t && t.pageY != null ? t.pageY : 0) },

  touchDist(t) {
    const dx = this.txOf(t[0]) - this.txOf(t[1])
    const dy = this.tyOf(t[0]) - this.tyOf(t[1])
    return Math.sqrt(dx * dx + dy * dy)
  },

  onTouchStart(e) {
    const that = this
    try {
      wx.createSelectorQuery().in(this).select('#pixelmap').boundingClientRect(function (rect) {
        if (rect) that.mapRect = { left: rect.left, top: rect.top }
      }).exec()
    } catch (err) { /* ignore */ }
    const t = (e && e.touches) || []
    this._gesturing = t.length > 0
    if (t.length === 1) {
      this._lastTouch = { x: this.txOf(t[0]), y: this.tyOf(t[0]) }
      this._lastPinch = 0
    } else if (t.length >= 2) {
      this._lastPinch = this.touchDist(t)
      this._lastTouch = null
    }
  },

  onTouchMove(e) {
    const cam = this.mapCam
    const t = (e && e.touches) || []
    if (!cam || !t.length) return
    if (t.length === 1 && this._lastTouch) {
      const x = this.txOf(t[0]), y = this.tyOf(t[0])
      if (!isFinite(x) || !isFinite(y)) return
      cam.pan(x - this._lastTouch.x, y - this._lastTouch.y)
      this._lastTouch = { x: x, y: y }
      this.requestPaint()
    } else if (t.length >= 2) {
      const dist = this.touchDist(t)
      if (this._lastPinch > 0 && dist > 0 && isFinite(dist)) {
        const rect = this.mapRect || { left: 0, top: 0 }
        const midX = ((this.txOf(t[0]) + this.txOf(t[1])) / 2) - rect.left
        const midY = ((this.tyOf(t[0]) + this.tyOf(t[1])) / 2) - rect.top
        if (isFinite(midX) && isFinite(midY)) cam.zoomAt(dist / this._lastPinch, midX, midY)
        this.requestPaint()
      }
      this._lastPinch = dist
      this._lastTouch = null
    }
  },

  onTouchEnd(e) {
    const t = (e && e.touches) || []
    if (t.length === 1) {
      this._lastTouch = { x: this.txOf(t[0]), y: this.tyOf(t[0]) }
      this._lastPinch = 0
    } else if (t.length === 0) {
      this._lastTouch = null
      this._lastPinch = 0
      this._gesturing = false
    } else {
      this._lastTouch = null
      this._lastPinch = 0
    }
    // 松手 / 抬手：延时 120ms 再补「完整细节」帧（手势中画的是快速帧），
    // 避免与手势尾帧在同一个事件循环里连画两帧，减少渲染器瞬时压力
    if (t.length === 0) {
      const that = this
      if (this._paintTimer) {
        clearTimeout(this._paintTimer)
        this._paintTimer = null
      }
      setTimeout(function () {
        that._lastPaintAt = 0
        that.flushPaint()
      }, 120)
    }
  },

  onResetView() {
    if (this.mapCam) {
      this.mapCam.reset()
      this.paintMap()
    }
  },

  onBack() {
    wx.navigateBack()
  }
})
