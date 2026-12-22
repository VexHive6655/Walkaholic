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
    this.initPixelMap()
  },

  onUnload() {
    if (wx.offWindowResize && this._onWindowResize) wx.offWindowResize(this._onWindowResize)
  },

  onWindowResize() {
    this.initPixelMap()
  },

  onShow() {
    this.refresh()
  },

  // ---------- 高精细度像素地图 canvas ----------
  initPixelMap() {
    const that = this
    wx.createSelectorQuery().in(this).select('#pixelmap').fields({ node: true, size: true }).exec(function (res) {
      if (!res || !res[0] || !res[0].node) return
      const canvas = res[0].node
      const ctx = canvas.getContext('2d')
      const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync()
      const dpr = Math.min(3, (info && info.pixelRatio) || 2)
      canvas.width = Math.max(1, Math.floor(res[0].width * dpr))
      canvas.height = Math.max(1, Math.floor(res[0].height * dpr))
      that.mapCanvas = canvas
      that.mapCtx = ctx
      that.mapDpr = dpr
      that.mapW = res[0].width
      that.mapH = res[0].height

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
    ctx.setTransform(this.mapDpr, 0, 0, this.mapDpr, 0, 0)
    ctx.clearRect(0, 0, this.mapW, this.mapH)
    const opts = {
      W: this.mapW,
      H: this.mapH,
      route: st.route,
      split: st.split,
      done: st.done,
      passedIndex: st.passedIndex,
      image: this.mapImage
    }
    if (st.route.cat === 'mountain') pixelMap.paintTopo(ctx, opts)
    else pixelMap.paintWorld(ctx, opts)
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

  onBack() {
    wx.navigateBack()
  }
})
