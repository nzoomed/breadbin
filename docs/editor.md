# Level editor

The editor is a set of web pages in `editor\`. It runs in a browser straight from the folder: open
`editor\index.html` (double-click it). Nothing is installed and nothing goes online.

Run `.\build.ps1` once first. A normal build (without `-Debug` or `-Auto`) writes `editor\generated\`:
the prebuilt engine, which the editor puts in front of every game it exports, and the test level,
which it opens as the example. Rebuild after changing the engine so the editor uses the new one.

## Files

* **Open example** opens the test level. **Import level.bin** reads any level block made by the
  assembler build.
* **Save project** saves everything as a `.c64proj` file (JSON, readable, one map row per line);
  **Open project** opens one. Browsers save into the Downloads folder.
* **Export game.prg** makes a game file: drop it onto VICE to play. **Export level.bin** writes the
  level block alone.
* The overview on the left shows the colours (which can be changed), what the level contains, how
  much of the memory after the engine it uses, and any problems. A level with problems can't be
  exported; warnings (such as the player starting inside a wall) don't stop it.

## Map

| Tool | Key | What it does |
|---|---|---|
| Paint | B | paint the selected tile; drag to paint a line |
| Fill | F | fill the connected area of the same tile |
| Rectangle | R | drag to fill a rectangle |
| Pick | I | click a tile on the map to paint with it |
| Player start | P | click or drag to move where the player starts |
| Enemies | E | click to place the selected enemy type, drag one to move it, right-click to remove it |

* With the tile tools, right-click picks up the tile under the mouse.
* Pick a tile from the **Tiles** panel; the letters show what it does: S solid, P platform, C coin.
* **Undo / Redo** (Ctrl+Z, Ctrl+Y) cover every change, 200 steps back.
* **Screen size** shows a dashed frame of what fits on the C64 screen (38 x 22 characters) around
  the mouse.
* A level can have 16 enemies. The line above the map says what is under the mouse.

## Plan

1. Foundation: project files, import, export, checks - **done**
2. Map editor: paint tiles, place the player start and enemies - **done**
3. Tile and character editor, animations
4. Sprite editor
5. Enemy types, physics and colour panels
6. Autosave, help text, polish (undo/redo came with step 2)

## Code

| File | What it is |
|---|---|
| `editor/js/format.js` | the level block layout; mirrors `src/level_format.inc` |
| `editor/js/levelio.js` | project <-> level block, the checks, building the game file |
| `editor/js/project.js` | saving and opening project files |
| `editor/js/render.js` | drawing characters, tiles, the map and sprites in C64 colours |
| `editor/js/palette.js` | the 16 C64 colours (Colodore palette) |
| `editor/js/mapops.js` | map changes: paint, fill, rectangle, enemies, player start, placement warnings |
| `editor/js/app.js` | the page: files, undo, overview (the `Editor` object) |
| `editor/js/mapeditor.js` | the map view and its tools |

The project format is described at the top of `levelio.js`. Plain scripts, no modules, so the page
works when opened from disk.

## Test

```powershell
.\tests\editor_roundtrip.ps1
```

Runs the editor's code in headless Edge: the test level is imported and exported again (directly and
through a saved project file), and both must give the assembler's `level.bin` byte for byte, and
the engine plus the exported level must equal `build\engine.prg`. It also checks that problems are
caught, that a level too big for memory is refused, the map renders, and the map operations
(fill, rectangle, the enemy rules, placement warnings). Last, it writes `build\editor-edited.prg`:
the test level edited by the editor's code (a brick wall above the start, an extra walker), to
play in VICE.
