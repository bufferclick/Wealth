# Wealth

Download [index.html](https://raw.githubusercontent.com/bufferclick/Wealth/main/index.html) and open it in a browser to browse the asset catalog offline. The PNGs are embedded in the HTML, so there is no separate folder to download. The original PNGs are in `assets/`.

## Blackstone Yard — V1 prototype

Open `game.html` from a static server, or select **Play tycoon** from the library. For example, run `python3 -m http.server 8000` from the repo root, then open `/game.html` on that server. The game does not need accounts or a backend.

- **Power:** press **Generate energy** on the Crank Dynamo to add 20 energy, up to 100.
- **Mine:** start the Deepcore Drill. It collects one ore every three seconds for 5 energy. The drill waits and resumes after you recharge it.
- **Trade:** open Inventory to see all six ore types, or sell stock in the Ore Exchange. Sell one unit or the whole stockpile.
- **Camera:** drag to pan, scroll or pinch to zoom, or use the map buttons. With the map focused, use arrows/WASD, `+`/`−`, and `0` to recenter.
- Progress is stored in the current browser. Mining does not progress while the page is closed or hidden.

## Foundry Groundwork

See the [texture atlas and example plot](assets/foundry-groundwork.png).

- `assets/textures/terrain/`: nine **16×16** textures for repeatable floors, from packed earth and basalt to riveted steel and workshop brick.
- `assets/textures/plot/`: nine **16×16** building tiles. Plot and hazard edges face north and their matching corners face northwest. Rotate them for other sides. The conveyor points right.
- `assets/textures/ui/`: twelve UI textures. Use a **4 px** inset for nine-slicing panels and buttons and a **3 px** inset for meters. Inventory slots are **16×16**. Use nearest-neighbor filtering when scaling any of these textures.

When PNGs change, update the manifest in `index.html` if filenames or dimensions changed, then run `python3 scripts/embed-library-assets.py` to refresh the offline copy.
