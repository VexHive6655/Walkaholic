// journey/spots.js —— 「背景景点」表
//
// 每个主题挑 5 个最有画面感的景点，各配一整套环境（天空 / 山脉明暗面 / 雪顶 / 丘陵 / 树型 / 地面 / 道路），
// 到达指定天数自动解锁；解锁后它就成为像素页的背景（也可以在图鉴里手动切回）。
//
// index 对应 data/themes.gen.js 里该主题地标的 1-based 序号，名字和简介直接从生成数据取，不重复写。
const DAYS = [1, 6, 12, 18, 25]

const HERO = {
  death_stranding: [
    {
      index: 1, day: 1, shape: 'knot_city',
      bg: {
        startSky: ['#3d4b56', '#8d9aa6'], skyEnd: ['#1a2229', '#3b4a55'],
        mtnLight: '#5c6b73', mtnDark: '#39464e', snowCap: false,
        hillLight: '#6d7b84', hillDark: '#2b3339', treeType: 'dead',
        ground: '#232b30', groundTop: '#7f8f99', road: '#4a555d'
      }
    },
    {
      index: 2, day: 6, shape: 'wind_farm',
      task: {
        id: 'walk-ds-02',
        title: '在雾里走 8 分钟',
        desc: '风机叶片在雾里转，走到听不见自己脚步为止。',
        durationMin: 8,
        window: null,
        photo: { required: true, hint: '拍自然：树、雾、远处的塔都行' }
      },
      bg: {
        startSky: ['#4a5a5f', '#9fb0a8'], skyEnd: ['#22302c', '#40564c'],
        mtnLight: '#4d6157', mtnDark: '#2c3a33', snowCap: false,
        hillLight: '#3f5748', hillDark: '#22322a', treeType: 'pine',
        ground: '#1e2a24', groundTop: '#6d8a74', road: '#33443a'
      }
    },
    {
      index: 6, day: 12, shape: 'mesa',
      // 示例任务：这个景点不再"到天数自动解锁"，要完成打卡任务
      task: {
        id: 'walk-ds-03',
        title: '在长老孤峰下走满 10 分钟',
        desc: '峰顶的风很大，走够时间再抬头拍一张。',
        durationMin: 10,
        window: null,
        photo: { required: true, hint: '拍自然或建筑：岩壁、天空、路牌都可以' }
      },
      bg: {
        startSky: ['#6d8290', '#c3d0d8'], skyEnd: ['#8a6a4a', '#dcb98d'],
        mtnLight: '#8d9aa3', mtnDark: '#5c6b73', snowCap: false,
        hillLight: '#7d8b93', hillDark: '#4a585f', treeType: 'dead',
        ground: '#3a444a', groundTop: '#9aa7b0', road: '#5c6b73'
      }
    },
    {
      index: 14, day: 18, shape: 'radar',
      task: {
        id: 'walk-ds-04',
        title: '清晨走 15 分钟，看看云海',
        desc: '雷达站在山脊上，云在脚下走。',
        durationMin: 15,
        window: null,
        photo: { required: true, hint: '拍建筑或自然：穹顶、云海、山脊' }
      },
      bg: {
        startSky: ['#5b6f7a', '#9fb3bd'], skyEnd: ['#2c3e50', '#5d7a8c'],
        mtnLight: '#8fa3b0', mtnDark: '#5c7484', snowCap: true,
        hillLight: '#9db3c0', hillDark: '#5f7787', treeType: 'none',
        ground: '#41525b', groundTop: '#a9c0cd', road: '#6f8593'
      }
    },
    {
      index: 25, day: 25, shape: 'incinerator',
      // 示例任务（终章）：更长计时 + 时段限制
      task: {
        id: 'walk-ds-05',
        title: '向着晴空走满 20 分钟',
        desc: '雨停之后的第一段路，走完再拍。',
        durationMin: 20,
        window: null,
        photo: { required: true, hint: '拍一张天空或彩虹' }
      },
      bg: {
        startSky: ['#7f8f99', '#dfe9ef'], skyEnd: ['#f2b880', '#ffe0b2'],
        mtnLight: '#a9b6bf', mtnDark: '#6d7b84', snowCap: false,
        hillLight: '#8fa0aa', hillDark: '#5c6b73', treeType: 'broadleaf',
        ground: '#5c6b73', groundTop: '#c9d6de', road: '#8d9aa3'
      }
    }
  ],

  lotr: [
    {
      index: 1, day: 1, shape: 'hobbit_holes',
      bg: {
        startSky: ['#4ea8de', '#caf0f8'], skyEnd: ['#eb984e', '#fad7a0'],
        mtnLight: '#6a994e', mtnDark: '#386641', snowCap: false,
        hillLight: '#52b788', hillDark: '#2d6a4f', treeType: 'broadleaf',
        ground: '#386641', groundTop: '#80ed99', road: '#d4a373'
      }
    },
    {
      index: 8, day: 6, shape: 'rivendell',
      task: {
        id: 'walk-lotr-02',
        title: '沿着瀑布走 8 分钟',
        desc: '水声很大，走到能听清风声的地方。',
        durationMin: 8,
        window: null,
        photo: { required: true, hint: '拍建筑或自然：塔、瀑布、桥都行' }
      },
      bg: {
        startSky: ['#48cae4', '#ade8f4'], skyEnd: ['#5499c7', '#a9cce3'],
        mtnLight: '#5e6472', mtnDark: '#3d405b', snowCap: true,
        hillLight: '#43aa8b', hillDark: '#277da1', treeType: 'pine',
        ground: '#277da1', groundTop: '#90be6d', road: '#e9ecef'
      }
    },
    {
      index: 13, day: 12, shape: 'argonath',
      // 示例任务：计时 + 拍照
      task: {
        id: 'walk-lotr-03',
        title: '沿河走满 15 分钟',
        desc: '两尊王像守着河谷，走够时间再拍。',
        durationMin: 15,
        window: null,
        photo: { required: true, hint: '拍自然：江河、桥、两岸的树都可以' }
      },
      bg: {
        startSky: ['#219ebc', '#8ecae6'], skyEnd: ['#1d3557', '#457b9d'],
        mtnLight: '#457b9d', mtnDark: '#1d3557', snowCap: true,
        hillLight: '#2a9d8f', hillDark: '#264653', treeType: 'pine',
        ground: '#1d3557', groundTop: '#48cae4', road: '#a8dadc'
      }
    },
    {
      index: 21, day: 18, shape: 'white_city',
      task: {
        id: 'walk-lotr-04',
        title: '在白色城墙下走 15 分钟',
        desc: '七层城墙，一层一层往上走。',
        durationMin: 15,
        window: null,
        photo: { required: true, hint: '拍建筑：城墙、塔、台阶、白色立面' }
      },
      bg: {
        startSky: ['#4ea8de', '#fde4cf'], skyEnd: ['#e9c46a', '#f4a261'],
        mtnLight: '#6c757d', mtnDark: '#343a40', snowCap: true,
        hillLight: '#52b788', hillDark: '#2d6a4f', treeType: 'broadleaf',
        ground: '#495057', groundTop: '#e9ecef', road: '#f8f9fa'
      }
    },
    {
      index: 24, day: 25, shape: 'barad_dur',
      // 示例任务（终章）
      task: {
        id: 'walk-lotr-05',
        title: '最后一段路，走满 20 分钟',
        desc: '走到裂隙边缘，把这一程拍下来。',
        durationMin: 20,
        window: null,
        photo: { required: true, hint: '拍自然或建筑，收尾用' }
      },
      bg: {
        startSky: ['#370617', '#9d0208'], skyEnd: ['#0b0000', '#dc2f02'],
        mtnLight: '#370617', mtnDark: '#03071e', snowCap: false,
        hillLight: '#6a040f', hillDark: '#1b0000', treeType: 'none',
        ground: '#140707', groundTop: '#dc2f02', road: '#370617'
      }
    }
  ],

  xiyouji: [
    {
      index: 1, day: 1, shape: 'pagoda',
      bg: {
        startSky: ['#f0b27a', '#f9e79f'], skyEnd: ['#c0392b', '#e67e22'],
        mtnLight: '#b9770e', mtnDark: '#7e5109', snowCap: false,
        hillLight: '#a04000', hillDark: '#5d3a1a', treeType: 'broadleaf',
        ground: '#4d3b1a', groundTop: '#d4ac0d', road: '#8d6e63'
      }
    },
    {
      index: 2, day: 6, shape: 'waterfall_cave',
      task: {
        id: 'walk-xyj-02',
        title: '走到水帘后面再走 8 分钟',
        desc: '水声盖过一切，走进去就安静了。',
        durationMin: 8,
        window: null,
        photo: { required: true, hint: '拍自然：瀑布、洞口、岩壁' }
      },
      bg: {
        startSky: ['#58d68d', '#d5f5e3'], skyEnd: ['#1e8449', '#52be80'],
        mtnLight: '#1e8449', mtnDark: '#145a32', snowCap: false,
        hillLight: '#239b56', hillDark: '#0e5c33', treeType: 'broadleaf',
        ground: '#145a32', groundTop: '#7dcea0', road: '#a9dfbf'
      }
    },
    {
      index: 8, day: 12, shape: 'taoist_temple',
      // 示例任务：带时间窗的计时 + 拍照
      task: {
        id: 'walk-xyj-03',
        title: '清晨走满 10 分钟',
        desc: '人参果园只在清晨最清亮。',
        durationMin: 10,
        window: null,
        photo: { required: true, hint: '拍建筑或自然：屋檐、树、晨光都可以' }
      },
      bg: {
        startSky: ['#85c1e9', '#f9e79f'], skyEnd: ['#5499c7', '#f5b041'],
        mtnLight: '#7d6608', mtnDark: '#4d4d00', snowCap: false,
        hillLight: '#6e8b3d', hillDark: '#3f5b25', treeType: 'pine',
        ground: '#3b4a24', groundTop: '#b8c97a', road: '#c9b37e'
      }
    },
    {
      index: 16, day: 18, shape: 'flame_mountain',
      task: {
        id: 'walk-xyj-04',
        title: '在热风里走 15 分钟',
        desc: '八百里火焰山，走一段是一段。',
        durationMin: 15,
        window: null,
        photo: { required: true, hint: '拍自然：山脊、热气、赤色岩层' }
      },
      bg: {
        startSky: ['#2b0b0b', '#c0392b'], skyEnd: ['#1a0000', '#ff6d00'],
        mtnLight: '#5b1a0f', mtnDark: '#2b0b07', snowCap: false,
        hillLight: '#7e2e0f', hillDark: '#3a1008', treeType: 'none',
        ground: '#1b0a07', groundTop: '#ff6d00', road: '#5b1a0f'
      }
    },
    {
      index: 25, day: 25, shape: 'lingshan',
      // 示例任务（终章）
      task: {
        id: 'walk-xyj-05',
        title: '灵山脚下走满 20 分钟',
        desc: '最后一段路，慢慢走完。',
        durationMin: 20,
        window: null,
        photo: { required: true, hint: '拍建筑（塔、殿、台阶）' }
      },
      bg: {
        startSky: ['#2c3e50', '#f7dc6f'], skyEnd: ['#1b2631', '#f1c40f'],
        mtnLight: '#9a7d0a', mtnDark: '#5d4b12', snowCap: true,
        hillLight: '#c9a227', hillDark: '#7d6608', treeType: 'pine',
        ground: '#5d4b12', groundTop: '#ffe082', road: '#d4ac0d'
      }
    }
  ]
}

const themes = require('./themes')

// 带上生成数据里的名字/简介
function list(themeId) {
  const defs = HERO[themeId] || []
  const all = themes.landmarks(themeId)
  return defs.map(function (d, i) {
    const lm = all[d.index - 1]
    return {
      id: lm ? lm.id : themeId + '-hero-' + i,
      index: d.index,
      day: d.day || DAYS[i] || 1,
      shape: d.shape,
      bg: d.bg,
      task: d.task || null,
      hasTask: !!d.task,
      name: lm ? lm.name : '',
      desc: lm ? lm.desc : ''
    }
  })
}

function byId(themeId, landmarkId) {
  const arr = list(themeId)
  for (let i = 0; i < arr.length; i++) if (arr[i].id === landmarkId) return arr[i]
  return null
}

// 到达第 day 天时应该解锁的景点
function dueFor(themeId, day) {
  const d = Math.max(1, Math.floor(day) || 1)
  return list(themeId).filter(function (s) { return s.day <= d })
}

module.exports = {
  DAYS: DAYS,
  HERO: HERO,
  list: list,
  byId: byId,
  dueFor: dueFor
}

