# Wealth Islands

A camera-driven incremental game about a chain of five islands. Drag the world map (or use arrow keys when it has focus), scroll/pinch to zoom, and select an island to open its upgrade tree. No character, controls for movement are camera-only. No rebirth mechanic.

## Play

Run `python3 -m http.server 5173 --bind 0.0.0.0` from this directory and open the root page. The game is static and does not require a backend or build step.

- Money Island starts with **$1/second**. Its upgrade tree increases income; each **$10,000** of the current balance can be traded for **1 Gold**. An exchange clears all of that island's balance and upgrades, including any remainder. Other islands keep their balances and upgrades.
- Exchange **100 Gold → 1 Emerald**, **50 Emerald → 1 Diamond**, and **30 Diamond → 1 Amethyst**. Discovering a later island permanently boosts earlier income; its tree unlocks further boosts and production.
- Progress saves locally where browser storage is available. Offline income is capped at eight hours per absence.

Run `node --test game/economy.test.mjs` for economy tests.
