# -*- coding: utf-8 -*-
"""Собирает всё в один файл dist/qr-poster-builder.html: скрипты, шрифты и стили внутри.
Запуск: python3 build.py"""
import base64, io, os, re

ROOT = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(ROOT, 'public')
MIME = {'png': 'image/png', 'woff2': 'font/woff2', 'ttf': 'font/ttf'}
cache = {}


def data_uri(rel):
    if rel not in cache:
        ext = rel.rsplit('.', 1)[1].lower()
        with open(os.path.join(PUB, rel), 'rb') as f:
            cache[rel] = 'data:%s;base64,%s' % (MIME[ext], base64.b64encode(f.read()).decode('ascii'))
    return cache[rel]


ASSET = re.compile(r'fonts/[A-Za-z0-9._-]+\.(?:png|woff2|ttf)')
SCRIPT = re.compile(r'<script src="([^"]+)"></script>')


def read(rel):
    return io.open(os.path.join(PUB, rel), encoding='utf-8').read()


def inline_script(m):
    js = read(m.group(1))
    assert '</script' not in js.lower(), m.group(1)
    if not m.group(1).startswith('vendor/'):
        js = ASSET.sub(lambda a: data_uri(a.group(0)), js)
    return '<script>\n%s\n</script>' % js


html = read('index.html')
html = SCRIPT.sub(inline_script, html)
html = ASSET.sub(lambda a: data_uri(a.group(0)), html)
assert not SCRIPT.search(html) and 'url(fonts/' not in html

os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
out = os.path.join(ROOT, 'dist', 'qr-poster-builder.html')
io.open(out, 'w', encoding='utf-8').write(html)
print('%s: %.2f МБ, встроено файлов: %d' % (out, os.path.getsize(out) / 1048576, len(cache)))
