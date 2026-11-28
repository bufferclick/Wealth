#!/usr/bin/env python3
"""Refresh embedded artwork and build the static /upg entry point."""

import base64
import json
import re
import struct
from pathlib import Path

root = Path(__file__).resolve().parents[1]
page = root / 'index.html'
manifest = {}
embedded = {}

for path in sorted((root / 'assets').rglob('*.png')):
    relative = path.relative_to(root)
    if relative.parent == Path('assets'):
        group = 'atlas'
    elif relative.parent.parent == Path('assets/icons'):
        group = relative.parent.name
    else:
        raise SystemExit(f'Unexpected sprite folder: {relative}')
    raw = path.read_bytes()
    if raw[:8] != b'\x89PNG\r\n\x1a\n':
        raise SystemExit(f'Not a PNG: {relative}')
    width, height = struct.unpack('>II', raw[16:24])
    if group != 'atlas' and (width, height) != (16, 16):
        raise SystemExit(f'Expected a 16×16 sprite: {relative}')
    key = relative.as_posix()
    manifest.setdefault(group, []).append([path.stem, key, width, height])
    embedded[key] = base64.b64encode(raw).decode('ascii')

html = page.read_text(encoding='utf-8')
for block, payload in [('manifest', manifest), ('embedded-pngs', embedded)]:
    pattern = rf'(<script id="{block}" type="application/json">).*?(</script>)'
    text = '\n{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in payload.items()) + '\n}\n'
    html, updated = re.subn(pattern, lambda m: f'{m[1]}{text}{m[2]}', html, flags=re.S)
    if updated != 1:
        raise SystemExit(f'Expected one {block} section')
page.write_text(html, encoding='utf-8')
print(f'Embedded {len(embedded)} PNG files in {page.name}')

# The published tree shares its markup, behaviour, and offline artwork with the
# library. Track this generated entry so no build step is needed on the host.
upgrade = root / 'upg' / 'index.html'
upgrade.parent.mkdir(parents=True, exist_ok=True)
upgrade_html = html.replace('<body>', '<body data-view="upg">', 1)
upgrade_html = upgrade_html.replace(
    '<title>Wealth — Cash to Crystal</title>',
    '<title>Upgrade Tree — Wealth Labs</title>',
    1,
)
upgrade_html = upgrade_html.replace('<div id="library-view">', '<div id="library-view" hidden>', 1)
upgrade_html = upgrade_html.replace('<section id="skill-tree" class="skill-tree" hidden', '<section id="skill-tree" class="skill-tree"', 1)
upgrade.write_text(upgrade_html.replace('<!doctype html>', '<!doctype html>\n<!-- Generated from index.html by scripts/embed-library-assets.py. -->', 1), encoding='utf-8')
print(f'Built {upgrade.relative_to(root)}')
