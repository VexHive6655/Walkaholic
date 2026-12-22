"""从 pixel-world.png 提取矢量海岸线，生成 miniprogram/utils/map-coast.js。

用法（在 Walkaholic-next 根目录）：
    python scripts/extract-coast.py

思路：
  1. 把底图每个像素按颜色分为「海」（新调色板里的 14 个蓝色/青色）与「陆」；
  2. 对陆地掩膜做 marching squares（0.5 等值线）得到闭合海岸线环；
  3. 闭合环用 Douglas-Peucker 简化（容差 1.0px，保持海岸轮廓又控制体积）；
  4. 输出为紧凑整数数组：rings = [[x2,y2, x2,y2, ...], ...]，坐标为原图像素×2（保留半像素精度）。
运行时 pixel-map.js 会把像素坐标按 4px/度 的等距圆柱投影换回经纬度，
再与底图共用同一个 worldView 投影 → 放大时矢量海岸线与位图海岸完全对齐。
"""
import json
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'miniprogram', 'images', 'map', 'pixel-world.png')
OUT = os.path.join(ROOT, 'miniprogram', 'utils', 'map-coast.js')

SEA = {
    (37, 75, 92), (40, 80, 95), (44, 88, 104), (47, 96, 111), (52, 103, 117), (56, 109, 124), (59, 115, 130),
    (61, 123, 138), (67, 129, 141), (75, 138, 142), (79, 154, 153), (88, 163, 170), (99, 168, 174), (184, 227, 230),
}
TOL = 1.0


def dp_open(pts, tol):
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        ax, ay = pts[i]
        bx, by = pts[j]
        dx, dy = bx - ax, by - ay
        l2 = dx * dx + dy * dy
        md, mi = 0.0, -1
        if l2 < 1e-12:
            for k in range(i + 1, j):
                d = (pts[k][0] - ax) ** 2 + (pts[k][1] - ay) ** 2
                if d > md:
                    md, mi = d, k
            md = md ** 0.5
        else:
            for k in range(i + 1, j):
                px, py = pts[k]
                d = abs(dx * (ay - py) - dy * (ax - px)) / (l2 ** 0.5)
                if d > md:
                    md, mi = d, k
        if md > tol:
            keep[mi] = True
            stack.append((i, mi))
            stack.append((mi, j))
    return [p for k, p in enumerate(pts) if keep[k]]


def dp_closed(pts, tol):
    if len(pts) < 4:
        return pts
    if pts[0] != pts[-1]:
        return dp_open(pts, tol)
    x0, y0 = pts[0]
    md, mi = -1.0, 0
    for i in range(1, len(pts) - 1):
        d = (pts[i][0] - x0) ** 2 + (pts[i][1] - y0) ** 2
        if d > md:
            md, mi = d, i
    a1 = dp_open(pts[:mi + 1], tol)
    a2 = dp_open(pts[mi:], tol)
    return a1[:-1] + a2


def main():
    im = Image.open(SRC).convert('RGB')
    w, h = im.size
    px = im.load()
    land = [[px[x, y] not in SEA for x in range(w)] for y in range(h)]
    # 一周补一圈「海」，让海岸线在图像边缘也闭合
    H, W = h + 2, w + 2
    v = [[0] * W for _ in range(H)]
    for y in range(h):
        row = land[y]
        for x in range(w):
            v[y + 1][x + 1] = 1 if row[x] else 0

    def edges(case, x, y):
        T = (x + 0.5, y)
        R = (x + 1, y + 0.5)
        B = (x + 0.5, y + 1)
        L = (x, y + 0.5)
        return {
            1: [(L, T)], 2: [(T, R)], 3: [(L, R)], 4: [(R, B)], 5: [(L, T), (R, B)], 6: [(T, B)], 7: [(L, B)],
            8: [(B, L)], 9: [(T, B)], 10: [(T, R), (B, L)], 11: [(R, B)], 12: [(L, R)], 13: [(T, R)], 14: [(L, T)],
            15: [],
        }[case]

    adj = {}
    for y in range(H - 1):
        for x in range(W - 1):
            case = v[y][x] + v[y][x + 1] * 2 + v[y + 1][x + 1] * 4 + v[y + 1][x] * 8
            if case == 0 or case == 15:
                continue
            for p, q in edges(case, x, y):
                kp = (int(round(p[0] * 2)), int(round(p[1] * 2)))
                kq = (int(round(q[0] * 2)), int(round(q[1] * 2)))
                adj.setdefault(kp, []).append(kq)
                adj.setdefault(kq, []).append(kp)

    used = set()

    def ekey(a, b):
        return (a, b) if a < b else (b, a)

    rings = []
    for start in list(adj.keys()):
        for nxt in adj[start]:
            if ekey(start, nxt) in used:
                continue
            chain = [start]
            cur, nb = start, nxt
            while True:
                used.add(ekey(cur, nb))
                chain.append(nb)
                if nb == start:
                    break
                cand = [x for x in adj[nb] if ekey(nb, x) not in used]
                if not cand:
                    break
                cur, nb = nb, cand[0]
            if len(chain) < 6:
                continue
            pts = [((c[0] / 2.0) - 1, (c[1] / 2.0) - 1) for c in chain]  # 去掉 padding 的 1px
            pts = dp_closed(pts, TOL)
            if len(pts) < 5:
                continue
            # 过滤整宽细长条（底图自带的纬度色带边界，不是海岸线）
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            if (max(xs) - min(xs)) > 900 and (max(ys) - min(ys)) < 14:
                continue
            flat = []
            for (x, y) in pts:
                flat.append(int(round(x * 2)))
                flat.append(int(round(y * 2)))
            rings.append(flat)

    body = ',\n'.join('[' + ','.join(str(n) for n in r) + ']' for r in rings)
    js = (
        '// utils/map-coast.js —— 自动生成（scripts/extract-coast.py），勿手改\n'
        '// 矢量海岸线（来自 pixel-world.png 的陆地掩膜，marching squares + 简化）。\n'
        '// rings: 每个环是 [x2,y2, x2,y2, ...]；x2/y2 = 底图像素坐标 × 2（保留半像素精度）。\n'
        '// 底图 4px/度：lng = px/4 - 180，lat = 90 - py/4。\n'
        'module.exports = {\n  rings: [\n' + body + '\n  ]\n}\n'
    )
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(js)
    print('rings: %d, points: %d, file: %d bytes' % (len(rings), sum(len(r) // 2 for r in rings), len(js)))


if __name__ == '__main__':
    main()
