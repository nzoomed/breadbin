# Sundown Gulch

![Sundown Gulch's title picture](../../docs/images/sundown-gulch-1-title.png)

A western for the Commodore 64, made with Breadbin to show what the engine can do.

The Gallows Gang has taken over the town of Sundown Gulch. You're the new sheriff. Ride in,
clear them out, and free the people they've locked up. Each level ends with an ambush.

1. **Main Street**: free the deputy from the jail at the far end of town. It's locked: the key is upstairs in the saloon.
2. **Red Rock Canyon**: cross the chasms and cliffs to the stolen stagecoach and its driver.
3. **The Silver Mine**: go down into the mine, over its shafts, and free the miners. Their gate's key is in a side tunnel, through the opening in the lantern hall.
4. **The Hideout**: the gang's camp in the hills at nightfall, where they hold the town's banker. His cabin is locked: the key is in the one with the open door, guarded.

*Over the Border:* the gang's boss got away, and the trail goes south.

5. **The Border Town**: at sunset the gang is in the bank. The key is up in the hotel.
6. **Badlands**: over a river and its cliffs at noon.
7. **The Copper Mine**: flooded shafts, low tunnels, and a timber lift up a cliff. The gate's key is in a side tunnel.
8. **Pine Ridge**: a camp in the pines at dawn, and a key in the cabin with the open door.

*Winter:* north after him, over the mountains.

9. **Frost Creek**: a town cut off by the snow, its people locked in the stables. The key is on top of the water tower.
10. **The Frozen Pass**: a climb over snow bridges, 20 tiles high.
11. **The Ice Caverns**: through the mountain, over black water. The key is in a side tunnel.
12. **Snowbound**: the gang's winter camp.

*Night:* the boss's own country.

13. **The Ghost Town**: the key to the jail is in the house behind the saloon.
14. **Moonlit Canyon**: over the river after the stolen coach.
15. **The Furnace**: down to a sea of fire, and up to the key.
16. **The Last Stand**: the boss's camp, with every gun he has left.

**Work in progress.** All 16 levels can be played, with music, sounds and a title picture. The sheriff has 3 hearts a
life and counts his shots: 20 to start each life, at most 99, 15 more from each box of cartridges.
With every heart, or as many shots as he can carry, he leaves hearts and cartridges where they are;
after a life lost, those taken since the last lamp post are there again.
After a game over from level 2 on, press fire while the status bar counts down to start that level again, with new
lives but no score: 5 times a game.
A heart lying about gives one back. Gunmen shoot back when they face the sheriff at his height:
jump over their bullets. Cacti, campfires and the spikes in the mines cost a heart too: jump over those as well.
The ore cart in the Silver Mine and the lift in the Copper Mine carry him: just stand on them.

Each level ends at the place under the yellow arrow sign: the jail's door, the stagecoach, the mine's
gate, the cabin's door. The doors you can go through have the sign too (the saloon's, a side tunnel's, an open cabin's): press up in front of it to go in, and
again to come out. (The other doors are only painted on.) The way out is locked until the gang waiting
there is beaten: touch it to see how many are left, and once they are, walk into it to finish the
level. Lamp posts along the way are checkpoints (blue, and lit yellow once reached or jumped over): after a life lost the sheriff starts again at the
last one, and whoever was beaten before it stays gone. A star in a strongbox gives rapid fire (hold fire) until a life is lost.

It was made in six steps, each adding to the engine what the game needed: Main Street; the other
levels, music and a title picture; hearts and ammunition; enemies that shoot back; locked rescues
and checkpoints; rapid fire and release 0.2.0. Tested in VICE on PAL and NTSC.

**Known issue:** the game slows down a little in the ambushes, where the most enemies are on the screen
at once (the music keeps its speed).

## Play it

Run `make.bat` in this folder (double-click it, or `games\sundown-gulch\make.bat -Run` to play
it in VICE straight away). It writes `build\sundown-gulch\sundown-gulch.d64`: drop it onto
VICE. Run `build.bat` first if you have never built the engine.

`build\sundown-gulch\level-2.prg` (and the others) is one level as a game of its own: drop it
onto VICE to try that level.

Controls: joystick in port 2. Left and right to walk, up to jump, fire to shoot.

## Change it

Making the game also checks that the sheriff can get to every coin, pickup, box, gunman and bandit
(`reach.js`), and stops with a list of what is out of reach, and of any place he could get to but not away from. It stops as well at a building that isn't whole (a hole in its wall, a
barn's roof narrower than the barn, a chimney or a sign off the roof), scenery that hangs in the air, and enemies boxed in where there is no room to shoot them. It also stops where an outlaw who comes back would find
no way in from either side of the screen.

Open `sundown-gulch.c64proj` in the editor (`editor.bat`, then Open). Everything can be
changed there. But that file is made from the sources here, so the next `make.bat` overwrites
it: change the sources instead, or keep your edited copy under another name.

| File | What it holds |
|---|---|
| `art.js` | the sprites (drawn as text) and their colours, enemy types, shooting, hearts and shots, sounds, the title's song: shared by every level |
| `common.js` | tile pictures every tile set uses (coins, strongboxes, pickups: a canteen, a star, a money bag, a heart, cartridges; cacti, which hurt, the letters of signs) and helpers |
| `town.js`, `canyon.js`, `mine.js`, `hideout.js` | the four sets of tiles (drawn as text), their colours, and the symbols for the maps |
| `variants.js` | the tile sets of levels 5 to 16: those four in other colours, with tiles of their own |
| `level1.js` ... `level4.js` | each level's map, drawn as text, with its enemies and the player's start, its tile set and its song |
| `chapter2.js`, `chapter3.js`, `chapter4.js` | the same for levels 5-8, 9-12 and 13-16 |
| `tune.s` | the music: three songs (the title, a gallop, a tense theme) for the player in `music\player.inc` |
| `title.js` | the title picture, as Koala data; made from `title-source.png`, the author's own picture in the C64's colours |
| `make.js`, `make.html`, `make.ps1` | turn the sources into the project and the game, with the editor's own code (in Microsoft Edge, without a window) |

Each level has a tile set of its own, so each has the full room after the engine for its
tiles: `make.bat` says how much of it each level uses.

`make.bat` also draws `build\sundown-gulch\map.png` (every level, with its enemies),
`sheet.png` (the tiles and sprites) and `title.png` (the title picture). Look at them after
changing the art. `tune.sid` is the music, to listen to in a SID player (VICE's VSID).

`tests\sundown.ps1` plays the game in VICE: the title picture and its song, the hearts and shots, the gunmen's guns, a jump in each
level onto what it is built around (an awning, a cliff, a beam, a roof), a chasm, and the goal
of each of the first four; `tests\levels.ps1` plays the ends of levels 5 to 16, and `tests\through.ps1` the disk from the title to THE END. They save screenshots in `build\sundown-gulch`.
