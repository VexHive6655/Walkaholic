// miniprogram/utils/bgAssets.js
// Walkaholic 2D 像素扩展素材库（对齐 bg2d.js v7 规范）
// 规范：PX=1 整数对齐 | 统一描边 #231f34 | 无模糊缩放

const OUTLINE = '#231f34';

/** 整数像素矩形绘制 */
function r(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// ============================================================================
// 一、地面稀疏小物件 (Props) — 签名: (ctx, x, y, tick, opts)
//     y 为采样后的路面/草地基线 floorAt(x)
// ============================================================================

const PROPS_BY_WORLD = {
  // ---------------- 死亡搁浅 ----------------
  ds: {
    // 遗失货物箱
    cargo_box(ctx, x, y, tick) {
      const bx = Math.round(x - 6);
      const by = Math.round(y - 7);
      r(ctx, bx - 1, by - 1, 14, 9, OUTLINE);
      r(ctx, bx, by, 12, 7, '#a7b0b8');
      r(ctx, bx, by + 2, 12, 2, '#d49a3a'); // 警示黄带
      r(ctx, bx + 2, by, 2, 7, '#5c6670');
      // 间歇性蓝色扫描微光
      if (Math.sin(tick * 0.08 + x) > 0.65) {
        r(ctx, bx + 5, by - 3, 2, 2, '#7ce8ff');
      }
    },

    // 全息警示牌（带轻微扫描线错位）
    holo_sign(ctx, x, y, tick) {
      const bx = Math.round(x - 1);
      r(ctx, bx, y - 6, 3, 6, OUTLINE);
      r(ctx, bx + 1, y - 5, 1, 5, '#68737d');
      const jitter = Math.sin(tick * 0.25) > 0.9 ? 1 : 0;
      ctx.globalAlpha = 0.72;
      r(ctx, bx - 4 + jitter, y - 18, 10, 11, '#4cd9e6');
      r(ctx, bx - 2 + jitter, y - 16, 6, 2, '#c9f8ff'); // 顶部图标点
      r(ctx, bx - 3 + jitter, y - 12, 8, 2, '#2b9ea8');
      ctx.globalAlpha = 1;
    },

    // 苔藓玄武岩柱
    basalt_rock(ctx, x, y) {
      const bx = Math.round(x - 8);
      r(ctx, bx, y - 10, 6, 10, OUTLINE);
      r(ctx, bx + 1, y - 9, 4, 9, '#464d59');
      r(ctx, bx + 1, y - 9, 4, 2, '#5e734c'); // 顶部苔藓

      r(ctx, bx + 5, y - 14, 7, 14, OUTLINE);
      r(ctx, bx + 6, y - 13, 5, 13, '#525a68');
      r(ctx, bx + 6, y - 13, 5, 3, '#6e8758');
      r(ctx, bx + 9, y - 10, 2, 10, '#3a404a'); // 暗面
    },
  },

  // ---------------- 魔戒 ----------------
  lotr: {
    // 断裂的精灵石碑
    elf_stele(ctx, x, y, tick) {
      const bx = Math.round(x - 4);
      r(ctx, bx - 1, y - 15, 9, 15, OUTLINE);
      r(ctx, bx, y - 14, 7, 14, '#c2c9cc');
      r(ctx, bx + 4, y - 12, 3, 12, '#8b9499'); // 阴影面
      r(ctx, bx + 1, y - 15, 4, 2, '#c2c9cc'); // 断口
      // 符文微光呼吸
      ctx.globalAlpha = 0.45 + Math.sin(tick * 0.05) * 0.25;
      r(ctx, bx + 2, y - 11, 1, 2, '#ffe082');
      r(ctx, bx + 2, y - 7, 2, 1, '#ffe082');
      r(ctx, bx + 2, y - 4, 1, 2, '#ffe082');
      ctx.globalAlpha = 1;
    },

    // 木质路标桩（偶尔停着小乌鸦）
    signpost(ctx, x, y, tick) {
      const bx = Math.round(x);
      r(ctx, bx - 1, y - 18, 3, 18, OUTLINE);
      r(ctx, bx, y - 17, 1, 17, '#755336');
      // 指向牌
      r(ctx, bx - 7, y - 16, 11, 4, OUTLINE);
      r(ctx, bx - 6, y - 15, 9, 2, '#9c7149');
      r(ctx, bx - 1, y - 12, 9, 4, OUTLINE);
      r(ctx, bx, y - 11, 7, 2, '#875f3b');
      // 顶端停歇的 2px 小乌鸦（轻微歪头动作）
      const headShift = Math.sin(tick * 0.06) > 0.7 ? 1 : 0;
      r(ctx, bx - 1, y - 20, 3, 2, OUTLINE);
      r(ctx, bx + headShift, y - 21, 2, 1, '#37314a');
    },

    // 营地残灰与石圈
    camp_ashes(ctx, x, y) {
      const bx = Math.round(x - 6);
      r(ctx, bx, y - 2, 3, 2, '#697078');
      r(ctx, bx + 9, y - 2, 3, 2, '#697078');
      r(ctx, bx + 3, y - 3, 6, 3, '#3c3b47'); // 灰堆
      r(ctx, bx + 4, y - 4, 4, 1, '#5e432c'); // 枯木
      r(ctx, bx + 5, y - 2, 2, 1, '#a64d29'); // 余烬
    },
  },

  // ---------------- 西游记 ----------------
  xyj: {
    // 青石灯笼
    stone_lantern(ctx, x, y, tick, opts = {}) {
      const bx = Math.round(x);
      const night = opts.nightAlpha || 0;
      r(ctx, bx - 3, y - 14, 7, 14, OUTLINE);
      r(ctx, bx - 2, y - 6, 5, 6, '#878e91'); // 底座
      r(ctx, bx - 2, y - 11, 5, 5, '#6d7478'); // 灯室
      r(ctx, bx - 4, y - 14, 9, 3, '#7b8285'); // 檐帽
      r(ctx, bx - 1, y - 16, 3, 2, '#99a1a3'); // 宝顶
      // 夜晚内芯烛光
      if (night > 0.2) {
        ctx.globalAlpha = 0.7 + Math.sin(tick * 0.12) * 0.25;
        r(ctx, bx - 1, y - 10, 3, 3, '#ffd275');
        ctx.globalAlpha = 1;
      }
    },

    // 路边土地庙（微型红墙灰瓦）
    earth_shrine(ctx, x, y, tick) {
      const bx = Math.round(x - 6);
      r(ctx, bx - 1, y - 13, 14, 13, OUTLINE);
      r(ctx, bx, y - 9, 12, 9, '#9e382e'); // 红墙
      r(ctx, bx + 4, y - 5, 4, 5, '#3b2421'); // 庙门洞
      r(ctx, bx - 2, y - 12, 16, 3, '#4c525c'); // 灰瓦顶
      r(ctx, bx + 1, y - 14, 10, 2, '#626975');
      // 门前慢飘青烟
      const sy = Math.round(y - 7 - (tick * 0.25) % 10);
      const sx = Math.round(bx + 5 + Math.sin(tick * 0.08) * 1.5);
      ctx.globalAlpha = 0.45;
      r(ctx, sx, sy, 1, 2, '#d9dee0');
      ctx.globalAlpha = 1;
    },

    // 倒伏酒坛
    wine_jar(ctx, x, y) {
      const bx = Math.round(x - 3);
      r(ctx, bx - 1, y - 5, 7, 5, OUTLINE);
      r(ctx, bx, y - 4, 5, 4, '#7d4d32');
      r(ctx, bx + 1, y - 5, 3, 1, '#b57b52');
    },
  },
};

// ============================================================================
// 二、天空与远景彩蛋素材 (Sky Eggs) — 签名: (ctx, x, y, tick)
// ============================================================================

const SKY_EGGS_EXTRA = {
  // 死亡搁浅：高空浮空 BT 轮廓（带细垂丝）
  ds_floating_bt(ctx, x, y, tick) {
    const bx = Math.round(x);
    const by = Math.round(y + Math.sin(tick * 0.03) * 2);
    ctx.globalAlpha = 0.28;
    r(ctx, bx - 1, by - 48, 1, 40, '#231f34'); // 垂丝
    r(ctx, bx - 3, by - 8, 5, 4, '#231f34');   // 头部
    r(ctx, bx - 4, by - 4, 7, 10, '#231f34');  // 躯干
    r(ctx, bx - 6, by - 2, 2, 6, '#231f34');   // 手臂
    r(ctx, bx + 3, by - 2, 2, 6, '#231f34');
    r(ctx, bx - 3, by + 6, 2, 5, '#231f34');   // 腿
    r(ctx, bx, by + 6, 2, 5, '#231f34');
    ctx.globalAlpha = 1;
  },

  // 死亡搁浅：低空货运无人机（双旋翼+绿色航迹灯）
  ds_drone(ctx, x, y, tick) {
    const bx = Math.round(x);
    const by = Math.round(y);
    r(ctx, bx - 5, by - 1, 10, 3, OUTLINE);
    r(ctx, bx - 4, by, 8, 2, '#5c6670');
    const prop = tick % 4 < 2 ? 4 : 2;
    r(ctx, bx - 6, by - 3, prop, 1, '#98a3ad');
    r(ctx, bx + 3, by - 3, prop, 1, '#98a3ad');
    if (tick % 16 < 8) r(ctx, bx - 5, by + 1, 2, 1, '#5effa1'); // 尾灯
  },

  // 魔戒：夜晚限定 甘道夫烟火（远处爆开星火）
  lotr_firework(ctx, x, y, tick) {
    const cycle = tick % 180;
    if (cycle > 45) return;
    const bx = Math.round(x);
    const by = Math.round(y);
    const spread = Math.round(cycle * 0.45);
    const alpha = Math.max(0, 1 - cycle / 45);
    ctx.globalAlpha = alpha;
    const colors = ['#ffda66', '#ff8552', '#70e894'];
    const c = colors[Math.floor(tick / 180) % colors.length];
    r(ctx, bx - spread, by - spread, 2, 2, c);
    r(ctx, bx + spread, by - spread, 2, 2, c);
    r(ctx, bx - spread, by + spread, 2, 2, c);
    r(ctx, bx + spread, by + spread, 2, 2, c);
    r(ctx, bx, by - spread - 2, 2, 2, '#fff5cc');
    r(ctx, bx - spread - 2, by, 2, 2, c);
    r(ctx, bx + spread + 2, by, 2, 2, c);
    ctx.globalAlpha = 1;
  },

  // 西游记：远山仙鹤（修长双翼舒缓扇动）
  xyj_crane(ctx, x, y, tick) {
    const bx = Math.round(x);
    const by = Math.round(y + Math.sin(tick * 0.05) * 2);
    const wingUp = Math.sin(tick * 0.08) > 0;
    r(ctx, bx - 5, by, 10, 2, '#f5f2eb'); // 身体与长颈
    r(ctx, bx + 5, by, 3, 1, '#231f34');  // 尖喙
    r(ctx, bx - 8, by + 1, 3, 1, '#d9cfc5'); // 拖后长腿
    if (wingUp) {
      r(ctx, bx - 2, by - 5, 5, 5, '#ffffff');
      r(ctx, bx - 3, by - 6, 3, 2, '#231f34'); // 翼尖黑羽
    } else {
      r(ctx, bx - 2, by + 2, 5, 4, '#e6e0d5');
      r(ctx, bx - 3, by + 5, 3, 2, '#231f34');
    }
  },
};

// ============================================================================
// 三、扩展中远景地标 (Landmarks Extra) — 签名: (ctx, cx, gy, tick, opts)
// ============================================================================

const LANDMARKS_EXTRA = {
  // 死亡搁浅：时间雨避难所 (Timefall Shelter)
  timefall_shelter(ctx, cx, gy, tick, opts = {}) {
    const x = Math.round(cx);
    const y = Math.round(gy);
    // 支撑柱
    r(ctx, x - 3, y - 34, 6, 34, OUTLINE);
    r(ctx, x - 2, y - 33, 4, 33, '#58626e');
    // 顶部通信细杆
    r(ctx, x - 1, y - 54, 2, 14, OUTLINE);
    if (Math.sin(tick * 0.09) > 0.6) r(ctx, x - 1, y - 56, 2, 2, '#ff9c42');
    // 蘑菇状拱顶伞盖
    r(ctx, x - 28, y - 38, 56, 8, OUTLINE);
    r(ctx, x - 26, y - 37, 52, 6, '#7a848f');
    r(ctx, x - 20, y - 42, 40, 5, OUTLINE);
    r(ctx, x - 18, y - 41, 36, 4, '#929ca8');
    // 伞底暖橙安全灯
    ctx.globalAlpha = 0.25;
    r(ctx, x - 12, y - 30, 24, 26, '#ffb35c');
    ctx.globalAlpha = 1;
    r(ctx, x - 4, y - 30, 8, 2, '#ffd48f');
    // 雨天时伞缘垂下白色雨帘（含时间雨/雷暴）
    if (opts.weather === 'rain' || opts.weather === 'timefall' || opts.weather === 'storm_timefall') {
      ctx.globalAlpha = 0.4;
      for (let i = -24; i <= 24; i += 6) {
        const drop = (tick * 2 + Math.abs(i)) % 28;
        r(ctx, x + i, y - 30 + drop, 1, 5, '#dceeff');
      }
      ctx.globalAlpha = 1;
    }
  },

  // 魔戒：风云顶 (Weathertop 残破孤峰堡垒)
  weathertop(ctx, cx, gy, tick, opts = {}) {
    const x = Math.round(cx);
    const y = Math.round(gy);
    // 陡峭孤峰岩体
    for (let row = 0; row < 48; row += 6) {
      const rw = Math.round(64 - row * 0.55);
      r(ctx, x - rw / 2 - 1, y - row - 6, rw + 2, 6, OUTLINE);
      r(ctx, x - rw / 2, y - row - 6, rw, 6, row > 30 ? '#5c6166' : '#4a4f54');
    }
    // 顶部锯齿残破石墙
    r(ctx, x - 18, y - 58, 36, 10, OUTLINE);
    r(ctx, x - 16, y - 56, 32, 8, '#798087');
    r(ctx, x - 16, y - 61, 6, 5, '#798087');
    r(ctx, x - 4, y - 59, 8, 3, '#4a4f54'); // 缺口
    r(ctx, x + 10, y - 62, 6, 6, '#798087');
    // 夜晚缺口处篝火微光
    if ((opts.nightAlpha || 0) > 0.3) {
      const fl = Math.sin(tick * 0.2) > 0 ? 1 : 0;
      r(ctx, x - 1, y - 56 - fl, 3, 3 + fl, '#ff8e38');
      r(ctx, x, y - 55, 1, 2, '#ffeb99');
    }
  },

  // 西游记：五指山（两界山 + 山顶金色符咒）
  wuzhi_mountain(ctx, cx, gy, tick) {
    const x = Math.round(cx);
    const y = Math.round(gy);
    const fingers = [
      { dx: -26, w: 11, h: 36, c: '#5c6066' },
      { dx: -14, w: 12, h: 48, c: '#686d73' },
      { dx: -1,  w: 14, h: 62, c: '#757b82' }, // 中指主峰
      { dx: 13,  w: 12, h: 46, c: '#61666b' },
      { dx: 25,  w: 10, h: 34, c: '#53575c' },
    ];
    fingers.forEach((f) => {
      r(ctx, x + f.dx - 1, y - f.h - 1, f.w + 2, f.h + 1, OUTLINE);
      r(ctx, x + f.dx, y - f.h, f.w, f.h, f.c);
      r(ctx, x + f.dx + Math.round(f.w * 0.6), y - f.h, Math.round(f.w * 0.4), f.h, '#41444a');
    });
    // 中峰顶端随风微摆的金色符咒布条
    const sway = Math.round(Math.sin(tick * 0.05) * 1.5);
    r(ctx, x + 4, y - 62, 4, 3, '#ffd257');
    r(ctx, x + 4 + sway, y - 59, 4, 8, '#f0ba3c');
    r(ctx, x + 5 + sway, y - 57, 2, 1, '#9e322a'); // 朱砂符文点
    // 山腰缠绕云带
    ctx.globalAlpha = 0.55;
    r(ctx, x - 34, y - 24, 68, 5, '#e8e6e1');
    r(ctx, x - 24, y - 28, 42, 4, '#f5f4f0');
    ctx.globalAlpha = 1;
  },
};

// ============================================================================
// 四、通用微氛围特效 (FX) — 增强画面呼吸感
// ============================================================================

const FX_DRAWERS = {
  /** 夜晚萤火虫 / 灵光微粒 */
  fireflies(ctx, vw, gy, tick, color = '#dfff78') {
    for (let i = 0; i < 6; i++) {
      const fx = Math.round(((i * 73 + tick * 0.12) % (vw + 20)) - 10);
      const fy = Math.round(gy - 10 - (i % 3) * 14 + Math.sin(tick * 0.04 + i * 2) * 5);
      const alpha = Math.max(0.1, (Math.sin(tick * 0.06 + i * 1.7) + 1) * 0.4);
      ctx.globalAlpha = alpha;
      r(ctx, fx, fy, 2, 2, color);
    }
    ctx.globalAlpha = 1;
  },

  /** 飘落粒子（ash 灰烬 / leaf 树叶 / petal 花瓣） */
  fallingParticles(ctx, vw, vh, tick, type = 'leaf') {
    const palette = {
      ash: '#4b4d57',
      leaf: '#8eb85c',
      petal: '#f2b8c6',
    };
    const color = palette[type] || palette.leaf;
    ctx.globalAlpha = type === 'ash' ? 0.55 : 0.8;
    for (let i = 0; i < 10; i++) {
      const px = Math.round(((i * 53 - tick * (0.4 + (i % 3) * 0.15)) % vw + vw) % vw);
      const py = Math.round((i * 31 + tick * (0.35 + (i % 2) * 0.2)) % vh);
      r(ctx, px, py, 2, 1, color);
    }
    ctx.globalAlpha = 1;
  },
};

module.exports = {
  PROPS_BY_WORLD,
  SKY_EGGS_EXTRA,
  LANDMARKS_EXTRA,
  FX_DRAWERS,
};
