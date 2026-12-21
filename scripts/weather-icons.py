"""Build original 16x16 weather-chain stamps. Run with Pillow from any directory."""
from pathlib import Path
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[1] / 'miniprogram/images/stamps'
out.mkdir(exist_ok=True)

# 9x9 glyphs: a = main colour, b = shade, w = highlight
patterns = {
    'weather-storm_timefall': {
        'shape': '...aaa.../..aabaa../.aabbbaa./.aabbaaa./..aaawaa./.....ab../....ab.../...ab..../...a.....',
        'colors': ('#6fb7d9', '#3f7f9e', '#ffe082'),
    },
    'weather-ash_storm': {
        'shape': '....a..../..a.aa.a./.aabaaab./.aabbbab./aabwbbbaa/aabbbbbaa/.aabbbba./..aabaa../...aaa...',
        'colors': ('#e06c3a', '#b3401f', '#ffd54f'),
    },
    'weather-sand_storm': {
        'shape': '........./..aaaaa../.abbbbba./aabbbbbaa/aaabbbaaa/aaaaaaaa./..aaa..../...a...../.........',
        'colors': ('#e8c46a', '#b08b3e', '#fff3c4'),
    },
}

ink = '#242737'


def save(key, im):
    mask = im.getchannel('A')
    edge = Image.new('RGBA', im.size)
    for x, y in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
        edge.paste(ink, (x, y, x + 16, y + 16), mask)
    lock = edge.copy()
    lock.paste(ink, (0, 0, 16, 16), mask)
    edge.alpha_composite(im)
    for suffix, img in [('', edge), ('-lock', lock)]:
        img.resize((128, 128), Image.Resampling.NEAREST).save(out / (key + suffix + '.png'), optimize=True)


for key, spec in patterns.items():
    im = Image.new('RGBA', (16, 16))
    d = ImageDraw.Draw(im)
    color, shade, hi = spec['colors']
    for y, line in enumerate(spec['shape'].split('/')):
        for x, c in enumerate(line):
            if c in 'abw':
                d.point((3 + x, 3 + y), {'a': color, 'b': shade, 'w': hi}[c])
    save(key, im)
    print('built', key)
