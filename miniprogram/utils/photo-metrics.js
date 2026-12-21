// utils/photo-metrics.js —— 读照片主色亮度/色相（用于「按明暗排序」）
//
// 小程序端用小尺寸离屏 canvas 采样，失败就退化成中性值（不阻塞拍照）。
const SIZE = 16
const TIMEOUT = 2500

function rgbToHue(r, g, b) {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return 0
  let h
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  h = h * 60
  return h < 0 ? h + 360 : h
}

function supported() {
  return typeof wx !== 'undefined' && typeof wx.createOffscreenCanvas === 'function'
}

function analyze(path) {
  return new Promise(function (resolve) {
    const fallback = { ok: false, lum: 128, hue: 0, sat: 0 }
    if (!path || !supported()) return resolve(fallback)

    let canvas
    try {
      canvas = wx.createOffscreenCanvas({ type: '2d', width: SIZE, height: SIZE })
    } catch (e) {
      return resolve(fallback)
    }
    if (!canvas || typeof canvas.createImage !== 'function') return resolve(fallback)

    let settled = false
    const done = function (v) {
      if (settled) return
      settled = true
      resolve(v)
    }

    const timer = setTimeout(function () { done(fallback) }, TIMEOUT)

    try {
      const ctx = canvas.getContext('2d')
      const img = canvas.createImage()
      img.onload = function () {
        try {
          ctx.clearRect(0, 0, SIZE, SIZE)
          ctx.drawImage(img, 0, 0, SIZE, SIZE)
          const data = ctx.getImageData(0, 0, SIZE, SIZE).data
          let r = 0
          let g = 0
          let b = 0
          let n = 0
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 8) continue
            r += data[i]
            g += data[i + 1]
            b += data[i + 2]
            n++
          }
          clearTimeout(timer)
          if (!n) return done(fallback)
          r /= n; g /= n; b /= n
          const lum = 0.299 * r + 0.587 * g + 0.114 * b
          const max = Math.max(r, g, b)
          const min = Math.min(r, g, b)
          const sat = max === 0 ? 0 : (max - min) / max
          done({ ok: true, lum: lum, hue: rgbToHue(r, g, b), sat: sat })
        } catch (e) {
          clearTimeout(timer)
          done(fallback)
        }
      }
      img.onerror = function () {
        clearTimeout(timer)
        done(fallback)
      }
      img.src = path
    } catch (e) {
      clearTimeout(timer)
      done(fallback)
    }
  })
}

module.exports = {
  analyze: analyze,
  supported: supported
}
