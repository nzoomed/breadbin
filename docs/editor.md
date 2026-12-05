# Level editor

The editor is a set of web pages in `editor\`. It runs in a browser straight from the folder: open
`editor\index.html` (double-click it). Nothing is installed and nothing goes online.

Run `.\build.ps1` once first. A normal build (without `-Debug` or `-Auto`) writes `editor\generated\`:
the prebuilt engine, which the editor puts in front of every game it exports, and the test level,
which it opens as the example. Rebuild after changing the engine so the editor uses the new one.

## What it does so far (step 1 of 6)

* **Open example** opens the test level. **Import level.bin** reads any level block made by the
  assembler build.
* **Save project** saves everything as a `.c64proj` file (JSON, readable, one map row per line);
  **Open project** opens one. Browsers save into the Downloads folder.
* **Export game.prg** makes a game file: drop it onto VICE to play. **Export level.bin** writes the
  level block alone.
* The overview shows the colours (which can be changed), what the level contains, how much of the
  memory after the engine it uses, and any problems. A level with problems can't be exported.
* The map is drawn the way the C64 shows it, with the player, the enemies and the size of one screen.

## Plan

1. Foundation: project files, import, export, checks - **done**
2. Map editor: paint tiles, place the player start and enemies
3. Tile and character editor, animations
4. Sprite editor
5. Enemy types, physics and colour panels
6. Undo/redo, autosave, help text

## Code

| File | What it is |
|---|---|
| `editor/js/format.js` | the level block layout; mirrors `src/level_format.inc` |
| `editor/js/levelio.js` | project <-> level block, the checks, building the game file |
| `editor/js/project.js` | saving and opening project files |
| `editor/js/render.js` | drawing characters, tiles, the map and sprites in C64 colours |
| `editor/js/palette.js` | the 16 C64 colours (Colodore palette) |
| `editor/js/app.js` | the page |

The project format is described at the top of `levelio.js`. Plain scripts, no modules, so the page
works when opened from disk.

## Test

```powershell
.\tests\editor_roundtrip.ps1
```

Runs the editor's code in headless Edge: the test level is imported and exported again (directly and
through a saved project file), and both must give the assembler's `level.bin` byte for byte, and
the engine plus the exported level must equal `build\engine.prg`. It also checks that problems are
caught, that a level too big for memory is refused, and that the map renders.
