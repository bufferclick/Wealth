# Forge

**Forge** is a 2D mining tycoon prototype. The game opens directly on your baseplate. Tap a machine to interact with it, then close the menu to return to the yard.

Run `python3 -m http.server 8000` from the repository root and open `http://localhost:8000/`. No accounts, backend, or build step are required.

## Controls

- **Move:** tap or click the floor to walk. On desktop, use WASD or the arrow keys.
- **Interact:** tap a machine or its label to open its menu. Press **E** near a machine, or **I** for inventory.
- **Camera:** drag to pan, pinch or scroll to zoom, and use the on-screen buttons to zoom or reset the view.
- **Tutorial:** the first shift guides you through moving, generating power, mining, inspecting inventory, and selling ore. Open **?** to replay it.

The Dynamo produces 20 energy per crank. The drill uses 5 energy every three seconds to mine one ore, and waits when it runs out of power. Use the Ore Exchange to sell your stockpile, or sell individual items from Inventory. Progress is stored in your browser. Mining does not progress while the page is closed or hidden.

Original artwork is retained in `assets/` for use in the game.
