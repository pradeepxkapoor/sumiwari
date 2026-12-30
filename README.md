# Sumiwari

Cut the supports of a temple, catch a falling roof and hurl it through the next gate.
Sumiwari is a third-person destruction sandbox with three weapons and five powers.
Explore Hollow Temple, Quiet Grove, Emptied City and Obsidian Waste.

## Play offline

Download **Play Sumiwari.html** and open it in a current desktop version of Chrome
or Edge with hardware acceleration and WebGPU available. Choose **Enter the temple**.
Click the scene to aim. Press **Esc** to open the book.

## Catch your first roof

1. Walk toward the temple steps with **W**. Aim at the front posts and right-click to send a katana slash through the timber.
2. Tap **Q** to slow time. Press **5** and left-click a falling roof section to catch it.
3. Turn toward a gate and press **F** to throw. Tap **Q** again to return to normal speed.
4. Use **U** to repair a structure or **R** to restore the world.

## Controls

Use **W A S D** to move, the mouse to aim, **Space** to jump and **Shift** to dash.
Hold **E** for the equipment wheel. The Field guide in the book contains eight experiments.

| Slot | Tool | Primary | Secondary |
| --- | --- | --- | --- |
| 1 | Katana | Cut along the blade's path | Send a travelling energy slash |
| 2 | Greatsword | Sweep | Whirl |
| 3 | Bell hammer | Ground slam | Falling bell |
| 4 | Fire | Fireball | Wall of flame |
| 5 | Gravity grip | Seize, then throw | Lift loose objects in an area |
| 6 | Black hole | Open a well | Implode early |
| 7 | Lightning | Strike | Storm |
| 8 | Eruption | Line of spikes | Ring of spikes |

## Comfort

The game contains rapid movement and bright flashes. Open Settings
before play to reduce motion, switch off impact flashes or lower camera shake.

## Build from source

Use Node.js 24 or later and npm. The development server listens on the local computer.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. To make the hosted files and the offline copy, run the following commands from the repository root.

```sh
npm run build
npm run portable
```

Serve the contents of **dist_v2** at a secure origin for WebGPU. For a local preview, run **npm run preview**. The single-file version embeds the models, textures, fonts, audio and licence notices. Rebuild it after editing the game.

## Check a build

After both build commands, run **npm test** with Chrome installed and WebGPU available. The checks load the portable page with the network disabled. They exercise movement, the player camera, structures, gravity grip, placed objects and repairs. To build an optional guided playthrough, run **npm run lesson** and open **A bridge of tiles.html**.

## Source map

- **src/engine** contains the Three.js renderer, shaders, collisions and breakable structures.
- **src/game** controls the warrior, camera, equipment, sound and sandbox rules.
- **src/worlds** builds the four environments.
- **src/ui** handles menus, input and the field guide.
- **public** holds the assets that ship with the game.

## Licence

Sumiwari’s original source code is available under the [MIT License](LICENSE).
You can use it as a starting point for your own game. Keep the copyright
and permission notice with copies or substantial portions of the code.

The MIT licence covers the original code only. Models, artwork, textures,
animation data, fonts, music and sound effects have separate terms, including
when embedded in **Play Sumiwari.html**. Third-party code retains its own
licences. See [Credits and licences](CREDITS.md) before sharing a build.
Replace any assets you lack permission to redistribute.
