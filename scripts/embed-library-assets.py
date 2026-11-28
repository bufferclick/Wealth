#!/usr/bin/env python3
"""Refresh the offline PNG payload in index.html from its asset manifest."""

import base64
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
library = root / 'index.html'
html = library.read_text(encoding='utf-8')
manifest = json.loads(re.search(r'<script id="manifest"[^>]*>(.*?)</script>', html, re.S)[1])
folders = {'loot': 'assets/icons', 'world': 'assets/sprites/mining', 'atlases': 'assets'}
folders.update({group: f'assets/textures/{group}' for group in ('terrain', 'plot', 'ui')})
payload = {}
for group, names in manifest.items():
    folder = folders.get(group, f'assets/icons/{group}')
    for name in names:
        path = f'{folder}/{name}.png'
        payload[path] = base64.b64encode((root / path).read_bytes()).decode('ascii')

expected = {path.relative_to(root).as_posix() for path in (root / 'assets').rglob('*.png')}
if expected != payload.keys():
    raise SystemExit(f'Update the library manifest for: {sorted(expected ^ payload.keys())}')

updated, sections = re.subn(
    r'(<script id="embedded-pngs" type="application/json">).*?(</script>)',
    lambda match: f'{match[1]}\n{json.dumps(payload, indent=2, sort_keys=True)}\n{match[2]}',
    html,
    flags=re.S,
)
if sections != 1:
    raise SystemExit('Expected exactly one embedded PNG section in index.html')
library.write_text(updated, encoding='utf-8')
print(f'Embedded {len(payload)} PNGs in {library.name}')
