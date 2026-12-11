# Names for the engine

**Chosen on 11 December 2026: Breadbin.** The rest of this page is the list it was picked from,
kept for the record. The project was called "C64 side-scroller engine" before; these were the
candidates for a real name: one for the engine and editor together, used for the GitHub repository,
the editor's title bar and the README.

What a good name needs here:

* says "C64" or "platform game" without sounding like a clone of an existing game;
* easy to say, spell and search for;
* not already used by another C64 tool. Taken or too close: **C64 Game Maker** (AGPX),
  **GameForge C64**, **SEUCK** (Shoot-'Em-Up Construction Kit), anything called a
  "Construction Kit", **C64 Studio**, **TileMeDo**.

A quick web search on 11 December 2026 found no C64 tool using the shortlisted names. That isn't a
trademark search: check GitHub, itch.io and the usual C64 sites (CSDb, Lemon64) again before you
choose.

## Shortlist

| Name | Why it fits | Repository |
|---|---|---|
| **Breadbin** | The C64's nickname, from its shape. Warm, memorable, clearly about the C64, and unclaimed by any C64 tool found. "Made with Breadbin" reads well on a title screen. | `breadbin` |
| **Port Two** | Where every C64 player plugs in the joystick: "joystick in port 2" is on every game's instructions. A little in-joke that fans will get. | `port-two` |
| **Scrollsmith** | Says what it does (smooth scrolling) and that you craft games with it. No other tool found by that name. | `scrollsmith` |

## Other ideas

| Name | Notes |
|---|---|
| Tilewright | Like Scrollsmith but about tiles. A bit harder to say. |
| Sidestep 64 | Side-scrolling plus movement. "64" makes the platform clear. |
| Bump & Run | From the new blocks and the running; playful. Might sound like a single game rather than a tool. |
| Flipside | From how the engine flips its two screens. Common word, so harder to search for. |
| Leapwork | Jumping, and making things. Check: a software company uses "Leapwork". |
| Coyote 64 | From "coyote time", the jump-forgiveness trick the engine uses. The game-feel crowd will like it; others may not get it. |
| Brickworks 64 | Bricks and blocks, a workshop. Several unrelated companies use "Brickworks". |
| Pixel Platform Kit | Plain and descriptive. Plain is also forgettable. |

## Recommendation

**Breadbin**: short, friendly, unmistakably C64, and unused as far as the search found. If you
want something that says what the tool does, take **Scrollsmith**.

Once you pick one, renaming means changing:

* the README's title and first paragraph;
* the editor's page title and heading (`editor/index.html`, "C64 Level Editor");
* the helper's window title (`editor.bat`: `title C64 level editor`) and its state folder
  (`%LOCALAPPDATA%\c64-level-editor` in `editor/helper.ps1`; renaming it only means a running
  editor isn't found by a newly started one once);
* the GitHub repository name, chosen when it is created.

The project file extension (`.c64proj`) can stay: it describes the file, not the product.
