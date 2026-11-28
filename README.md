# Wealth

Download [index.html](https://raw.githubusercontent.com/bufferclick/Wealth/main/index.html) and open it in a browser to browse the asset catalog offline. The PNGs are embedded in the HTML, so there is no separate folder to download. The original PNGs are in `assets/`.

## Foundry Groundwork

See the [texture atlas and example plot](assets/foundry-groundwork.png).

- `assets/textures/terrain/`: nine **16×16** textures for repeatable floors, from packed earth and basalt to riveted steel and workshop brick.
- `assets/textures/plot/`: nine **16×16** building tiles. Plot and hazard edges face north and their matching corners face northwest. Rotate them for other sides. The conveyor points right.
- `assets/textures/ui/`: twelve UI textures. Use a **4 px** inset for nine-slicing panels and buttons and a **3 px** inset for meters. Inventory slots are **16×16**. Use nearest-neighbor filtering when scaling any of these textures.

When PNGs change, update the manifest in `index.html` if filenames or dimensions changed, then run `python3 scripts/embed-library-assets.py` to refresh the offline copy.
