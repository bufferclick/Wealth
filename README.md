# Wealth Island

One fullscreen pixel-art island with five currency stations. Drag to move the camera (no avatar), scroll or pinch to zoom, and select a station to open its upgrade tree. Map and tree cameras also support arrow keys, `+`/`-` and `0` to recenter when focused.

- Cash begins at **$1/sec**. Exchange **$10,000 → 1 Gold**, **100 Gold → 1 Emerald**, **50 Emerald → 1 Diamond**, and **30 Diamond → 1 Amethyst**. Exchanges reset the source currency's balance and upgrades only; there is no rebirth.
- Every station opens, even before its currency is discovered. Buying a prerequisite's first level reveals the upgrades that depend on it. Select a node to see its level cap, next price, and **Buy 1** and **Buy Max** options. Buy Max quotes the affordable levels and their combined price.
- Progress is saved locally when storage is available. Offline income is capped at eight hours per absence.

Serve the project with `python3 -m http.server 5173 --bind 0.0.0.0`. The game is static and needs no backend or build step. Run `node --test game/economy.test.mjs` to test the economy. The island texture is drawn by `scripts/draw-island.py` (Python + Pillow), without any input images.
