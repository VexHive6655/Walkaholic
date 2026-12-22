"""把像素世界底图从旧深色调色板重映射为 walkaholic_12.md 的明快像素调色板。

用法（在 Walkaholic-next 根目录）：
    python scripts/recolor-pixel-world.py

说明：
  * 读取 miniprogram/images/map/pixel-world.png（1440×720，旧调色板：深蓝海 + 暗绿陆地 + 灰色极地 + 暗黄沙漠）；
  * 按下方 MAP 精确重映射到新调色板：浅海蓝绿、鼠尾草绿、暖沙黄、灰蓝雪山、亮白雪；
  * 已是新调色板的像素不会命中 MAP，不会改动；脚本可重复运行。
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'miniprogram', 'images', 'map', 'pixel-world.png')

# (旧 RGB) -> 新 HEX
MAP = {
    # ---- 海洋（深→浅） ----
    (10, 27, 39): '#254b5c',
    (12, 32, 44): '#28505f',
    (14, 37, 50): '#2c5868',
    (16, 42, 55): '#2f606f',
    (19, 48, 62): '#346775',
    (24, 56, 70): '#386d7c',
    (29, 67, 80): '#3b7382',
    (28, 77, 92): '#3d7b8a',
    (36, 81, 89): '#43818d',
    (45, 95, 96): '#4b8a8e',
    (55, 113, 107): '#4f9a99',
    (58, 122, 128): '#58a3aa',
    (72, 120, 125): '#63a8ae',
    (107, 183, 179): '#b8e3e6',
    # ---- 极地 / 冰雪（灰→冰蓝白） ----
    (75, 98, 102): '#7f9296',
    (89, 116, 119): '#99aeb1',
    (106, 133, 133): '#b4c6c8',
    (134, 160, 157): '#cfdcde',
    (198, 215, 210): '#f2f5f7',
    # ---- 陆地（暗绿→鼠尾草绿） ----
    (31, 59, 49): '#4f7d4a',
    (39, 72, 60): '#5c8d52',
    (47, 85, 67): '#689a5a',
    (59, 99, 80): '#78a665',
    (72, 115, 90): '#84b070',
    (90, 126, 96): '#92bf78',
    (121, 148, 122): '#a1cc87',
    (165, 179, 140): '#b4d89b',
    # ---- 沙漠（暗黄→暖沙黄） ----
    (109, 96, 58): '#a98648',
    (122, 106, 62): '#b18d4d',
    (138, 121, 72): '#bd9650',
    (155, 134, 80): '#c9a35a',
    (201, 180, 107): '#d9b56c',
}


def hex_to_rgb(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def main():
    im = Image.open(SRC).convert('RGB')
    px = im.load()
    changed = 0
    for y in range(im.height):
        for x in range(im.width):
            c = px[x, y]
            n = MAP.get(c)
            if n is not None:
                px[x, y] = hex_to_rgb(n)
                changed += 1
    if changed:
        im.save(SRC)
    print('pixel-world recolored: %d pixels -> %s' % (changed, SRC))
    print('size: %s' % (im.size,))


if __name__ == '__main__':
    main()
