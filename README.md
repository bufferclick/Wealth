# Wealth — Cash to Crystal

A pixel-art asset library for an incremental game. It includes 64 transparent **16×16 PNGs** across six collections: Cash & Banking, Coins & Tokens, Gold & Bullion, Gem Currencies, Crystal Drops, and Boosts & Rebirth.

Open `index.html` in a web browser to browse, search, preview, or download sprites. All artwork is embedded, so a downloaded copy of `index.html` also works offline. The original sprites are in `assets/icons/`, and the combined [Cash to Crystal atlas](assets/cash-to-crystal.png) is available separately.

After changing `index.html` or the art, run `python3 scripts/embed-library-assets.py` from the repository root to refresh the embedded sprites and regenerate the static `/upg` page. Use nearest-neighbor filtering when scaling the sprites in a game.

## Upgrade Tree

Open **Upgrade Tree** from the library or visit `/upg` on the hosted site. If you have only the downloaded `index.html`, use `index.html#skill-tree` to open the same tree offline. Spend 30 sample points across four branches, then unlock Rebirth. The perks are design examples, not connected to a game economy. Unlocks are saved locally when browser storage is available; **Reset** clears the sandbox progress.
