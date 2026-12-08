#!/usr/bin/env python3
"""Inline css/ and js/ into one self-contained HTML file: dist/tenori-on-emulator.html"""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text(encoding='utf-8')
def css(m):
    return '<style>\n' + (root / m.group(1)).read_text(encoding='utf-8') + '\n</style>'
def js(m):
    src = (root / m.group(1)).read_text(encoding='utf-8')
    assert '</script' not in src.lower()
    return '<script>\n' + src + '\n</script>'
html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, html)
html = re.sub(r'<script src="([^"]+)"></script>', js, html)
out = root / 'dist' / 'tenori-on-emulator.html'
out.parent.mkdir(exist_ok=True)
out.write_text(html, encoding='utf-8')
print(out, len(html.encode('utf-8')), 'bytes')
