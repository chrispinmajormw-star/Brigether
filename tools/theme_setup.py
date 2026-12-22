"""Turns on light/dark theme support. Run once from D:\\Brigether:
    python tools\\theme_setup.py

1. tailwind.config.ts: the colours white, ink, sand, cream and brand.soft read CSS variables.
2. app/layout.tsx: loads styles/theme.css and adds the early theme script (no white flash).
Backups are written next to each file as *.bak-theme. Safe to run twice.
"""
import re, sys, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
web = root / 'apps' / 'web'

def backup(p: pathlib.Path):
    b = p.with_name(p.name + '.bak-theme')
    if not b.exists():
        b.write_text(p.read_text(encoding='utf-8'), encoding='utf-8')

# 1. Tailwind colours
tw = next((p for p in [web / 'tailwind.config.ts', web / 'tailwind.config.js'] if p.exists()), None)
if not tw:
    sys.exit('Could not find apps/web/tailwind.config.ts. Nothing changed.')
s = tw.read_text(encoding='utf-8')
if 'var(--c-ink)' in s:
    print(f'{tw.name}: already set up')
else:
    m = re.search(r'colors\s*:\s*\{', s)
    if not m:
        sys.exit(f'{tw.name}: no "colors: {{" block found. Nothing changed; send me the file.')
    depth, i = 0, m.end() - 1
    while i < len(s):
        if s[i] == '{': depth += 1
        elif s[i] == '}':
            depth -= 1
            if depth == 0: break
        i += 1
    old = s[m.start():i + 1]
    for need in ('brand', 'ink', 'sand'):
        if need not in old:
            sys.exit(f'{tw.name}: the colours block has no "{need}". Nothing changed; send me the file.')
    new = """colors: {
        // white, ink, sand, cream and brand.soft switch with the theme (styles/theme.css).
        white: 'rgb(var(--c-white) / <alpha-value>)',
        brand: { DEFAULT: '#F4631E', dark: '#D94E0E', soft: 'rgb(var(--c-brand-soft) / <alpha-value>)' },
        forest: '#0E3B35',
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        cream: 'rgb(var(--c-cream) / <alpha-value>)',
        sand: 'rgb(var(--c-sand) / <alpha-value>)',
        danger: '#D7263D',
      }"""
    backup(tw)
    tw.write_text(s.replace(old, new, 1), encoding='utf-8')
    print(f'{tw.name}: colours now follow the theme')

# 2. Layout
lay = web / 'src' / 'app' / 'layout.tsx'
s = lay.read_text(encoding='utf-8')
if 'ThemeScript' in s:
    print('layout.tsx: already set up')
else:
    imports = list(re.finditer(r'^import .*?;\s*$', s, re.M))
    if not imports:
        sys.exit('layout.tsx: no import lines found. Tailwind done; layout not changed. Send me the file.')
    at = imports[-1].end()
    s = s[:at] + "\nimport '../styles/theme.css';\nimport { ThemeScript } from '@/components/ThemeScript';" + s[at:]
    body = list(re.finditer(r'<body\b[^>]*>', s))
    html = list(re.finditer(r'<html\b([^>]*)>', s))
    if len(body) != 1 or len(html) != 1:
        sys.exit('layout.tsx: expected one <html> and one <body> tag. Layout not changed; send me the file.')
    s = s[:body[0].end()] + '\n        <ThemeScript />' + s[body[0].end():]
    if 'suppressHydrationWarning' not in html[0].group(0):
        h = html[0]
        s = s[:h.start()] + '<html' + h.group(1) + ' suppressHydrationWarning>' + s[h.end():]
    backup(lay)
    lay.write_text(s, encoding='utf-8')
    print('layout.tsx: theme styles and early script added')
print('Done. Now run: npm run build')
