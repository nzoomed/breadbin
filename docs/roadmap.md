# Roadmap

What to work on next: bugs first, then the things that make the project easier to pick up, then
new features. Phases 1-10 are done (the README lists them). The sizes are rough: **S** is a day or
less, **M** a few days, **L** a phase of its own (about four steps, like phases 9 and 10).

Written 11 December 2026, after phase 10 (blocks and pickups). Every test passed at that point.

## Next, after 0.7.0 (December 2026)

In no fixed order yet; feedback from players may change it.

1. **A faster engine**, making more of the hardware: F18.
2. **More to do in Sundown Gulch**, now that it has 16 levels: S1.

Released in 0.4.0: the flickering line in the Hideout's sky (B6), the shake on diagonal jumps (B7), enemies that keep coming
(F19), and the first speed work in F18.

Released in 0.4.1: the enemy stuck at the edge of the saloon (B8), more speed (F18), and the title picture's bitmap in a
file of its own on a disk or cartridge.

Released in 0.7.0: rides, waterfalls and dripping water (F3), and bandits that no longer wait where the player lands.

Released in 0.6.0: hazards (F1), and fewer missed frames when the view moves up or down (F18).

Released in 0.5.0: 12 more levels in Sundown Gulch (S1), continues, checkpoints that light up, ambushes that keep coming at once (F19),
a steady view on diagonal jumps and falls (B7), and the fixes B9 and B10.

## Bugs

### B9. The game goes wrong after a level is loaded from the disk - fixed in 0.5.0

A level's file is loaded where the game file's level was, and may reach past `$5900`, where the tune is: its first bytes were
overwritten, and the music player could hang the game. In 0.4.1 only level 1's file reached that far
(to `$59CE`; in older releases none did), so it could happen in Sundown Gulch after a game over in levels 2 to 4, when level 1 is loaded again
(tried in VICE: no music, and the next game starts in the wrong level with a broken picture). As the engine
grew the files moved up, and after 0.4.1 level 2 did it too. Now the tune's memory is set aside before a level loads and put back once
the map has moved (`tune_keep`, `tune_back`, `src/music.inc`; 36 bytes). The tests started each level from a game file of its own,
which brings the tune along; `tests\through.ps1` plays the disk itself from the title to THE END.

### B10. Stuck on top of a room's ceiling - fixed in 0.5.0

Sundown Gulch, level 5's hotel, and both rooms of level 13 (neither level was in a release): a jump from upstairs caught the ceiling, a platform from wall
to wall, and there was no way down. A platform is caught by a jump up to 7 pixels short (`collide_y`, `@probe`, `src/player.inc`: kept, as it feels
forgiving), which the build's check of the maps didn't know. It is solid above those ceilings now, and `reach.js` lands
as the engine does and also lists every place there is no way on from.

### B1. A sprite glitch when an interrupt lands inside a decimal sum - fixed

The score is added in decimal mode, and `flip_irq` (`src/mux.inc`) added without switching it off, so
about 1 in 2,000 coins or stomps could show stale sprites for a frame. `flip_irq` now starts with
`cld` (needed too since it may play the music). `mux_irq` and `hud_irq` don't add.

### B2. The score wraps from 999,999 to 0 (S, engine)

`add_score` and the bonus add without checking the top digit, so a very long game rolls the score
over. Stop at 999,999 instead (a carry out of the third byte sets all three bytes to `$99`).

### B3. Colour RAM during a respawn redraw is not proven by the tests (S, tests)

`tests\check_colour.ps1` now skips a sample taken during the full redraw after losing a life, which
fixed a false failure. None of the samples taken since have landed on a respawn, so the redraw's
colour RAM is checked only by eye. Add a check that stops just after a respawn redraw finishes and
compares every cell.

### B4. The NTSC "crowd" measurement swings with code layout (M, engine)

With 16 enemies on one screen, NTSC misses 15%-19% of frames depending only on where code sits in
memory (README, Measured). That level sits right at the frame limit, so a few cycles tip many
frames. It isn't a bug in an ordinary level, but it makes the measurement noisy. Either find the
page-crossing branches or table reads that move with the layout, or report the crowd over a longer
run (110 s gives a steadier number).

### B5. The game slows down in a crowd (M, engine)

Seen in a play-through of Sundown Gulch: in the last level's ambush the game slows, though it stays
playable. `tests\speed.ps1` fights in each ambush: with 6-9 enemies near, the game misses about 1% of
frames on PAL and 1.5-4% on NTSC, in bursts (22 December 2026; 2-3% and 3-8% before).

* Done: the music slowed with it; the flip interrupt now plays it in frames the game misses
  (`music_miss`), so it keeps its speed. Each shot redrew the whole status bar (about 45 raster lines);
  now only the digits that change.
* Tried, not worth it: putting off the enemies' second move after a scroll (2.9% instead of 3.1%).
* Left: those frames are the sum of everything (the player, shots, enemies, drawing and sorting 10 or
  more sprites, a scroll). Fewer of the ambush's enemies moving at a time would help most.

### B6. A pink line flickers above the Hideout's pines - fixed in 0.4.0

Seen in play in 0.3.0 (Sundown Gulch, level 4), mostly while walking: a horizontal line in the purple band above
the pine trees. It had two causes:

* On a frame shown twice, the timer for the sky's colour changes started from the wrong value, so the changes
  came too early (fixed in 0.3.0).
* The band's changes came one line too late: `sky_one` (`src/sky.inc`) added with the carry still set. That put the
  first one at the very end of the mountains' row. The next line is a bad line, where the VIC-II takes the
  processor's time, so a change a few cycles later still waited a whole line, and the line showed the sky's red. Measured
  while walking: 1 in 400 frames on PAL.

The carry is cleared now, and the Hideout's band starts a line higher, in the middle of the lines that hide
the change. In 800 frames of walking on PAL, and as many on NTSC, every change stayed about two lines clear of
the end. `tests\sky.ps1` checks where the beam is at a band's changes.

### B7. The screen shakes on diagonal jumps - fixed in 0.4.0

Reported on Lemon64 for 0.3.0 (Sundown Gulch, Main Street): jumping up and across past the corners of the
first buildings, the screen shook as it scrolled, on the way down too. Measured in VICE, the picture always
matched the camera, but the camera moved in a stair-step: a new screen takes about three frames to prepare and
only one was prepared at a time, so when a jump scrolled both ways the two axes took turns. The view climbed
3 pixels a frame for three frames with no sideways movement, then moved 4 pixels sideways with no climbing,
and so on. Both 0.3.0 and the build after the speed work did it.

Now the engine prepares one diagonal step when both axes will get to the edge of a character at most a frame
apart (`diag_pick`), and when one gets there first, takes the other along if it is moving that way and at
most 4 pixels short (`diag_pull`): it moves up to 4 pixels more in that frame (`DIAG_NEAR`, `DIAG_PULL` in
`src/engine.inc`). In the same jump the view now moves across 1-2 pixels a frame while it climbs 2-3. The code is
in COLCODE (`$BD5E`, 128 bytes more of it: a map has 9,726 bytes for 14 tiles tall).

To make room for it, the title picture's colour RAM is packed two cells a byte in the block (format version
11): a game file with a title picture is 500 bytes shorter, and Sundown Gulch's then loaded 331 bytes below the
most. The editor reads older blocks; a game must be built again for this engine.

Second round, after playing it: jumping straight up with the screen scrolling, the sheriff still zig-zagged on
the screen. The camera only started preparing its first step up once it had started moving, so it stood at the
edge of a character for two frames while he rose: he went 5 pixels up the screen and then slid 4 back as the
camera caught up, and sideways 2 out and 2 back. Elsewhere a camera behind on both axes took turns for 40
frames: 4, 4, 0 across, then 3, 3, 0 up. Three changes in `src/main.s`:
* `y_soon`: a player rising or falling faster than a pixel a frame within `SOON_PX` (12) pixels of the dead
  zone's edge starts the camera moving that way at 1 pixel a frame, so its step is prepared in time and its
  speed grows from 1 instead of jumping to 3.
* `cam_limit`: on an axis whose next step is not ready, the camera shares the pixels left to the edge over the
  frames until it is (3, 3, 2) instead of running to the edge and stopping (4, 4, 0). The sideways top speed
  `CAM_MAX` is 3, like the vertical one: the same average, as fast as the screens are prepared.
* `predict` keeps a finished step that the camera, moving that way, will take, instead of trading it for
  another; and `DIAG_PULL` is 2.

In the same jump to the right, he now stays within 2 pixels of his place on the screen (within 1 jumping left).
`cam_limit` and `y_soon` are in COLCODE, now `$BC9E`-`$BF1D` (192 bytes more: a map has 9,534 bytes for 14
tiles tall, 4,942 for 25); it is copied as its first 512 bytes and its last 256. That moves code from the
part of the engine before the level block to after it, so a game file with a title picture must end below
`PIC_END` `$8C04` once the block is in place; Sundown Gulch's game file loads 96 bytes below `$A000`.

On the way: the engine had grown so that Main Street's tune data started 6 bytes above `$5900` where the block
put it (its 9-byte header was below). The tune is copied from its end down, so it overwrote itself and the title
music crashed the game. The editor's check (`fit`, levelio.js) looked at the tune's header, not its data; it now
counts the header. The tune's data now starts at `$587D`.

Third round: still a jerk, but only while the view scrolled up or down. Captured frame by frame in VICE, the
picture followed the camera exactly, colour RAM was rewritten ahead of the beam on every step, and no frame was
shown twice; what jerked was the view's own speed. Starting early at 1 pixel a frame, it was soon left behind by
a sheriff rising 3-4, stalled a frame, then went 3 a frame (-1, -1, -1, 0, -3, -3); landing, it went from 3 to
0 at once. Now `camera_follow` changes the speed up or down by at most 1 pixel a frame from the last move
(`cmy`, from `store_cam`; a stall counts as 0): the jump to the left above climbs -1 x6, -2 x5, -1 x6. A
single frame still stands still now and then when both axes need steps at once: three frames a screen is the
limit, and faster screen preparation (F13) is what would lift it.

Fourth round (0.5.0), reported again on Lemon64: jumping up diagonally past a roof's corner, or dropping off a roof. Measured
frame by frame (`tests\camera.ps1`), the view still stood still sideways for up to 4 frames and then caught up at 3 pixels a
frame: joining the two axes' steps only when they happened to be near each other wasn't enough. Now `cam_y` steers: while the view moves
sideways, it moves up or down at the same speed, a little faster or slower to get in step, and only ever goes over the edge
of a character together with the sideways step, so one screen always does for both. (A player more than `MATCH_PX` off
the middle, falling far, still gets the full speed.) In ten jumps and falls on Main Street the sheriff was pushed off his place on
the screen by 144 pixels in all on PAL, 111 on NTSC; now 0 and 7. `diag_pull` is gone. COLCODE is now at `$BC1E`: a map has
9,406 bytes for 14 tiles tall, 4,814 for 25; `PIC_END` is `$8B70`.

### B8. An enemy stuck just off the screen in the saloon - fixed in 0.4.1

Reported on Lemon64 for 0.4.0 (Sundown Gulch, Main Street), and seen here too: going into the saloon, an
enemy stood just past the left edge of the view, a few pixels of it showing, and never walked in. It wasn't
in the saloon: the street's last two bandits stand at columns 169 and 171, just behind the room's left wall
(column 172). Enemies wake up by their distance from the camera (`stream_active`: 64 pixels left of the
screen to 368 right of its left edge), and that window knew nothing of rooms, so with the camera at the
saloon's wall they woke up behind it; two enemies of the street near its door were still awake too.

Now the window is also clipped to the room the player is in (`camx_min` to `camx_max` + the screen's
width, doors.inc), so nothing outside the room wakes up, in any game: no level needed changing.
`tests\sundown.ps1` checks that no enemy outside the saloon is awake once the sheriff is inside (it found
4 before the fix). 53 bytes of engine.

### Fixed while writing this

* PowerShell refused to run `.\build.ps1` on a PC with default settings ("running scripts is
  disabled"). There is now `build.bat` (double-click it, or `build.bat -Run`) and `tests\run.bat`
  (`tests\run.bat shoot`).
* The editor's tile legend didn't mention B (block).
* The README's known limits still said the `?` blocks "don't react yet".

## Getting started and sharing

### G1. A fresh copy from GitHub can't build (M, tooling)

`tools\` (cc65 and VICE, about 200 MB) and `editor\generated\` are not in git, so whoever clones the
repository needs both tools before `editor.bat` works. The README says where to get them, and since
0.1.0 the release zip has `editor\generated\` built in, so making games needs only VICE. For people
who clone the repository, better:

* `setup.bat`: downloads the cc65 snapshot and VICE 3.10 into `tools\` and checks they run (with a
  checksum for each zip).
* Or commit `editor\generated\` (the prebuilt engine, about 60 KB), so the editor works without
  cc65. Only people changing the engine would then need the assembler. The risk is a generated copy
  that doesn't match the source; a test can check that.

### G2. Put the project on GitHub (S)

A public repository named `breadbin`. The licence is zlib (`LICENSE`): games made with Breadbin
need no notice, and the README says they belong to their makers. Left: create the repository on
GitHub, add it as `origin`, and push `main`.

### G3. A name - done

**Breadbin** ([names.md](names.md)): the README, the editor's title, `editor.bat` and the helper's
messages use it. The browser storage keys and the helper's state folder keep their old
names (`c64-level-editor`), so work saved in the browser isn't lost. The GitHub repository: `breadbin`.

### G4. Screenshots in the docs (S) - partly done

The README shows the editor and Sundown Gulch (`docs/images`). The tutorial has no pictures yet: the
Map tab, the Tiles tab.

### G5. The editor on Mac and Linux (M)

The editor is a web page and works anywhere, but its helper (Play starts VICE) is a PowerShell
script for Windows. A small helper for macOS and Linux, or a Play that runs the game in the browser
(see F10), would open it up.

## Features

Ordered by how much they add to the games people can make, against their cost.

### F1. Hazards: spikes, lava, water (M)

**Done (0.6.0).** `ATTR_HURT`: the block bit without the solid one, so the format stays as it is. Looked at with the coins, at two points on the player's
centre line (`coin_at`, then `hz_check`), so it costs next to no time, 10 bytes of each level's room after the engine, and the last 18 of EXCODE. In Sundown Gulch
the cacti and campfires, which were only scenery, and spikes in the mines; `reach.js` proves each level can be finished without touching any. Not done: water
to swim in, hazards that move or go on and off, and enemies that mind them.

The plan was: a cell behaviour "hurts", so the player loses a life on touching it, as with an enemy. Nearly every
platform game needs one, and today a pit is the only hazard. Cheap in the engine (one more
behaviour bit in the collision check).

### F2. Checkpoints (M)

**Done** (step 5 of Sundown Gulch, with goals locked until the enemies near them are beaten:
`src/goals.inc`). A tile that, once touched, becomes where the player starts again after losing a life. Long levels
(up to 1000 tiles) badly need it. The taken list already remembers cells, so a used checkpoint can
stay used.

**In 0.5.0:** a checkpoint shows that it was reached: its tile's colour turns yellow (`cp_light`), kept in the taken list
(`TK_LIT`), so it is still lit after scrolling away or losing a life. The format hasn't changed. The lit colour could be the
level's choice, if someone asks for it.

### F3. Moving platforms (L)

**Done (0.7.0): an ore cart in the Silver Mine** (`src/rides.inc`, `tests/rides.ps1`). A fifth enemy behaviour, *ride*, goes to and fro over a set distance and
carries the player. Riding, with the view moving, loses no frame on PAL or NTSC. One sprite each. The code is in FARCODE, whose room
grew by moving variables to `$0398`; it costs each level 31 bytes after the engine (level 7 has 21 left). A level can have enemy types of its own in the
project (`types`, `LevelIO.ownTypes`): the cart takes the vulture's place in the mines, which have none.

**Done (0.7.0): a timber lift in the Copper Mine** (`tests/lift.ps1`). The same code moves a ride up and down if its type falls: the tables for y
are as far after those for x in both places it looks (`RD_UP`). It hangs on a chain and goes a tile higher than the cliff beside it, so there is
time to step off. FARCODE (`$CE4C`), LOWCODE and the zero page are now full to within 2 bytes; `PIC_END` is `$8A00`. A level gained a byte.

**Chasers and landings:** a bandit no longer waits right under a player who is well above him (`beh_chase`, `tests/chase.ps1`). Chasers now
share the walkers' step (`e_stride`), which gave every level 100 bytes more after the engine: 951.

Not done: wider ones (2 sprites: a raft, a hanging plank), and placing them in the editor (it shows
them; distance and a level's own types come from `make.js`).
To suit a western: planks on ropes over the canyons, log rafts, a crate on a hoist in the towns.
With them, animated scenery (the engine has it, 8 animations a level): a windmill.

**Waterfalls (0.7.0):** two pour from the cliffs into the Badlands' river, under the long bridge, and two in the Moonlit Canyon (`fall` in `variants.js`). Only
drawing, no engine code: 168 bytes of the level's 951 (114 left in the Badlands, 86 in the canyon) and 7 characters, however many falls it has. A tile can share an
animated tile's characters (`share`, `make.js`), so the foam and the bridge over the water cost little.

**Dripping water (0.7.0):** four drips in the Ice Caverns, a screen or more apart (`drips` in `chapter3.js`, `drip` in `variants.js`, `an_drop` in
`anim.inc`, `tests/drips.ps1`). A long pause between quick falls would have taken several thousand bytes as ordinary frames; as a new kind of
animation it is 20 bytes of the level and 10 characters. Its code is at `$02A7` (TOPCODE, 83 of 89 bytes used), but copying and calling it takes 33 bytes from every
level (918 after the engine; the Moonlit Canyon has 53 left), and `PIC_END` is `$89A0`. The Silver Mine and the Copper Mine have no
characters free for it.

### F4. Springs and one-time breakable bricks (M)

A spring cell throws the player up high; a brick bumped from below while powered up breaks (the
block code already turns a tile into another and remembers it).

### F5. Keys and doors (M)

**Partly done** (with F16): a key opens a goal. Not done: a key that opens a door.

A key pickup opens a door tile somewhere else in the level. The pickup code and the taken list
already do most of the work.

### F6. A power-up that wears off, and more kinds (M)

Rapid fire is done (0.2.0: the power-up can give it, `BKF_POWER_RAPID`). Today the power-up lasts until a life is lost. Options: a timer (the player blinks when it is about
to run out), a speed boost, invincibility, a higher jump. Each is a pickup kind plus a few bytes.

### F7. Enemy shots and a boss (L)

Enemy shots are done (0.2.0, step 4 of Sundown Gulch: `src/shots.inc`); a boss is not. Enemies that shoot back (a behaviour that fires every so often), and a boss: a big enemy made of
several sprites with a hit count, at the end of a level. The shots code can be shared.

### F8. A high-score table (M)

The top 5 scores with three-letter names, shown on the title screen, kept while the C64 is on, and
saved to the disk or cartridge if possible (EasyFlash can write its own flash, with care).

### F9. The title picture after every game (M)

The picture shows only when the game loads, because its 10 KB of memory is used by the game later.
Keeping a packed copy and unpacking it at the title (1-2 s) would bring it back every time.

### F10. Play in the browser (L)

Run the game inside the editor with a C64 emulator compiled for the web, instead of starting VICE.
No helper, no Windows-only part, and the editor could be put online. This is the biggest change on
the list. Check the emulator's licence (VICE is GPL).

### F11. More room for levels (L)

A new game from the example leaves about 1,000 bytes free after the engine. Moving more of the
engine's set-up code under the ROMs (as phase 9 did), or loading the music and title picture
elsewhere, gives every level more tiles, enemies and characters. F14 (a modular engine) is the
other way to the same goal.

Already done: each level can have a tile set of its own (the editor's **Own copy**), so a game
of several levels no longer has to fit all its tiles into one level's room.

Three leads, found on 14 December 2026:

1. **Don't keep what is copied away** - **done** (level format 10, released in 0.3.0). The characters,
   their behaviour and the sprites are copied elsewhere when a level starts, but also stayed between
   the engine and `$4000` all through it. Now they go to `$A980` with the map first. Room left in
   Sundown Gulch's levels: from 162, 278, 342 and 54 bytes to 2,002, 2,094, 2,102 and 1,982. The map,
   characters and sprites now share 5,760 bytes (Sundown Gulch uses 2,570-2,981). Games must be
   exported again; the engine doesn't play older level files.
2. **One colour for each character** instead of a colour map (see
   [study-sams-journey.md](study-sams-journey.md), the second look): about 5 KB at `$9500`, for a small
   cost in speed.
3. **Room for the level's real height.** The unpacked strips (`$8000` and `$9500`) are laid out for the
   tallest map, 50 character rows of 104 bytes each, 10,400 bytes in all. A level 12 tiles tall uses
   4,992 of them and one 14 tall 5,824, so a limit of 14 tiles (Sundown Gulch's tallest) would free
   4,576 bytes. Dropping up and down scrolling altogether would add little to that: the routine that
   moves the colours down is the same one that moves them right. Width is cheap: a map is packed by
   columns, up to 1,000 tiles, and the strips hold 64 columns of it however wide it is.
   **Decided: a choice for each game, not a limit for all.** **Done** (15 December 2026, released in 0.3.0),
   without a second engine: the engine lays the strips out for each level's own height when it starts
   (`strip_layout`), and the packed map follows them, so a lower map has more room, up to `$BF50` (the
   status bar's setup moved there from `$9450`). The tiles moved after the map too. Sundown Gulch's
   levels (14 tiles tall at most) have 10,224 bytes for map, tiles, characters and sprites (they use
   6,598-7,217), and the room after the engine went from 5, 517, 581 and 133 bytes to 1,416, 1,376,
   1,344 and 1,416. A map 25 tiles tall has 128 bytes less than before (5,632).

Not a saving for today's levels: 32 x 32 blocks. With 16-byte blocks the four levels of Sundown Gulch
would take 1,355-1,844 bytes for blocks and map, against 1,076-1,557 for tiles and packed map now.
They pay off only in levels rich enough to repeat big pieces of scenery.

### F12. Two-sprite player (M)

A hires outline sprite over the multicolour one (the trick noted in
[study-sams-journey.md](study-sams-journey.md)), for a sharper player. It costs one hardware sprite
from the 8, so the multiplexer has less to share.

### F13. Faster screen preparation (L, engine)

The camera holds still for a frame about 10% of the time on PAL and 19% on NTSC while the next screen
is prepared. Generated copy code would cut that, but it needs memory rearranged (README, Known
limits).

**Studied (19 December 2026): where the time and the memory go.** Cycle counts from the code, PAL lines of 63 cycles.

* **Preparing a screen today** (`prep_next`; `prep_step` when this was written): each of the 23 rows is copied from the character strip with `copy40`,
  `lda (src),y / sta (dst),y / dey`, 13 cycles a cell, plus about 60 cycles to set the row up: about 590 cycles a row,
  13,600 for a screen (about 216 lines). It is spread over the frames' spare time, so a step takes about 3 frames.
* **The colour RAM shifts** are unrolled already, `lda $d800+i,x / sta $d800+i`, about 8.5 cycles a cell, one
  routine for each row (so the rows can be split around the flip): right and down (`COLSHIFT_ASC`, `$E000-$F6BA`,
  5,819 bytes) and left (`COLSHIFT_LEFT`, `$6700-$7D30`, 5,681). 11.5 KB, the biggest single use of memory after
  the map strips. They are near the fastest the 6502 allows.
* **Free memory:** a few gaps of under 60 bytes, the room a level leaves after the engine (about 1.3-1.5 KB), and
  **the 4 KB of RAM under the I/O chips (`$D000-$DFFF`), unused**. Code can run there only with the I/O switched
  out (`$01` = `$34`), so the three interrupt handlers (`flip_irq`, `mux_irq`, `hud_irq`) would switch it in and
  back (about 15 cycles each, under 60 a frame). Code there can't touch the VIC-II, SID or colour RAM itself,
  but a screen copy doesn't.
* **A faster screen copy:** copy the shown screen to the other one shifted by the step, as the colours are
  (Sam's Journey does this too), and take only the new row or column from the strips. Two screens, so no
  order to keep and one routine for any step: X = the step's offset + 41.
  * Unrolled in full, `lda SCREEN+i,x / sta OTHER+i`: about 8.5 cycles a cell, about 9,200 cycles a screen with
    the new edge (146 lines, a third less). But 5.5 KB for each way (A to B, B to A): 11 KB, more than there is.
  * **In bands of rows:** `lda SRC+c,y / sta DST+c,x`, X the row's place in its band (0-160: 5 rows of 40),
    Y = X + the offset + 41 (at most 242): one 40-cell routine for each band, 5 bands each way, about 2.4 KB, so it fits
    under the I/O. About 9.5 cycles a cell (a store with X costs one more), about 10,400 cycles a screen with
    the new edge (165 lines, a quarter less).
    **Built and measured (19 December 2026): no faster; shelved.** The band routines were generated under the
    I/O (the three IRQs and `sky_nmi` switched it in and back; the sky's timer allowed for the 11 cycles), the
    new row and column taken from the strips, a whole screen (a level's start, a jump) and a still sky from the
    strips as before. Every cell of the shown screen matched the map, PAL and NTSC, and `tests\sky.ps1` passed.
    But a row took 10.3 lines against 10.1 (NTSC 10.7 against 10.4), timed on the test level's autopilot: the
    copy is faster (about 10 cycles a cell, most loads crossing a page, against 13.5), but finding the band,
    switching the I/O and the edge column cost about as much again (about 160 cycles a row; the estimate above
    left them out). Tidied, perhaps 10-15% better, for about 300 bytes more engine. Only the copy unrolled in
    full for each row (no setup to speak of, about 40% faster) is worth it, and that needs 11 KB.
    Memory, not code, is what stops these: any engine growth breaks Main Street with its title picture.
    **Done since:** on a disk and a cartridge the title picture's bitmap is a file of its own, `TITLE`, which the
    viewer loads straight to `$A000` where it is shown (the cartridge: directory entry 100, at the start of bank 1).
    The game file's block holds only the rest of the picture, so it is 8,000 bytes shorter and `$8C04` is far off.
    The engine grew 24 bytes for it (the viewer, outside the engine, 150). A game file alone (Export game) still
    carries the whole picture when it fits: Sundown Gulch's no longer does, so its `sundown-gulch.prg` has none.
    The tune's limit (it had to start below `$5900` where the block put it) is gone too: the tune is copied
    from its start up when it lies higher, and with a title picture the map's bytes in its way (at most the
    tune's length) are set aside at `$E000`, free until the colour shifts are made, and put back after the
    map has moved (`tune_aside`, `tune_back`). It cost 193 bytes, and Main Street's tune now lies 120 bytes
    above its place, so both paths are in use; the moved map matched the level byte for byte, from the disk
    (with the picture) and from the single file. Engine growth is now limited only by each level's room
    after the engine (625-713 bytes left in Sundown Gulch's levels) and the title picture's `$8C04`.
  * Either keeps the rows apart, so the work can still be spread over the frames as now.
  * To check: cells that change on the shown screen while the next is prepared (coins, blocks, the far
    scenery, animated characters) must be the same in both or written again; a sky that stands still
    moves with its own rule (`sky_lim`).
* **The colour shifts in bands too** would free about 9.5 KB (two sets of 4 band routines, about 1.9 KB),
  but cost about one cycle a cell, about 14 lines on each step, in the frame that is already the tightest.
  Not worth it for speed; only if the memory is needed for something else.
* **A smaller play area** (Sam's Journey has about 19 rows, this engine 23): every row less saves about 1/23
  of both the screen and the colour work, at the cost of a lower view. A choice for each game.

### F14. A modular engine: leave out what a game doesn't use (L, engine and editor) - open for discussion

Today every game carries the whole engine (13,730 bytes), whatever it uses: a game without shooting
still holds the shooting code (about 830 bytes), one without blocks and pickups still holds theirs
(about 550 bytes). A modular engine would build only the parts a game uses, and give the memory saved
to its levels. Players would see no difference.

Candidate modules, each switched on by what the game uses (the sizes to be measured first):

* shooting (`src/shots.inc`);
* blocks and pickups (`src/blocks.inc`);
* music (`src/music.inc`), and the title picture's 127 bytes in the engine (its viewer already
  comes only with a picture);
* animated characters (`src/anim.inc`);
* enemy behaviours one by one (walk, hop, fly, chase), and enemies altogether;
* games of several levels: loading from disk or cartridge (`src/game.inc`);
* NTSC support, for a game that will only ever be played on PAL (or the other way round): probably
  not worth it, since the same file then fails on the other kind of machine.

The engine source already suits this: ca65 can leave out code with `.ifdef`, as the debug and
autopilot builds do. The harder question is how the editor gets the right build, since it can't
assemble anything itself:

1. **A few prebuilt variants** (for example: everything; no shooting; no blocks; neither), each
   built by `build.ps1` into `editor\generated\`, and the editor picks the smallest that has
   everything the game uses. Simple and safe, but the number of variants doubles with every
   module, so only the biggest modules get one.
2. **Modules laid out last, cut off by the editor.** Optional code goes at the end of the engine in
   a fixed order, with its entry points called through a small table. The editor cuts off the
   modules a game doesn't use and points their entries at a "do nothing" routine. One build covers
   every combination, but only the modules at the end can be cut, and the layout must be planned
   carefully.
3. **The assembler in the browser** (cc65 compiled to WebAssembly): the editor assembles exactly
   the engine each game needs. The most flexible way, and the most work. It also opens the door to
   other engine options set per game.

Whichever way, the tests must build and run every variant, and the level format needs a field
saying which modules a level expects, so that a level is never loaded by an engine without its
code.

Worth asking other developers once they've tried Breadbin: which limits they hit first (memory,
CPU time, sprites), and whether they'd rather have room or features.

### F15. More weapons: a sword and others (L, engine and editor)

Today the only weapon is the shot (phase 9). Other weapons, each chosen in Settings (and perhaps
picked up during a level, like the power-up):

* **A sword** (or whip, axe, punch): a short swing in front of the player. It has its own sprite
  frames, drawn in the Sprites tab (a swing of 2-3 frames, mirrored when facing left, as the
  player is), shown as a second sprite next to the player for a few frames. Its hit area is
  checked against the enemies on the screen with the code the shots already use. Settings: reach,
  how long the swing lasts, the wait before the next swing, and hits to beat each enemy type (as
  for shots).
* **Thrown weapons** that are shots with a different path: an axe that flies in an arc and falls
  (a shot with gravity), a boomerang that comes back, a spread of three shots.
* **A bomb** that explodes after a moment: it beats the enemies near it and could break brick
  tiles (with F4).

What it costs:

* **Sprites:** the swing is one more sprite next to the player. The frame already has room for
  20 (the player, 16 enemies, 3 shots); a sword and shots in the same game should share the 3
  shot places, so the limit stays.
* **Memory:** a few hundred bytes of code per weapon, plus its sprite frames (64 bytes each). With
  F14, a game carries only the weapons it uses.
* **The level format:** a new version, with the weapon settings and the new sprite frames; older
  levels keep the shot only.
* **Controls:** the C64 joystick has one button. With a sword, fire swings and up jumps, as with
  shooting. A game with two weapons needs a way to switch (pickups that swap the weapon, or down
  plus fire).

### F16. Doors to other places (L, engine and editor)

**Done** for rooms of the same level, with a key that opens the goal (level format 10: `src/doors.inc`,
the editor's Doors and Rooms tools; Sundown Gulch's saloon). Not done: a door that opens as the player goes
through, the dark screen in between, and doors to another level.

A door the player opens (up, in front of it) that leads inside: a saloon, a cave, a shop. Asked for
Sundown Gulch: go into buildings to beat whoever is there, or to get something the level can't be
finished without.

Two kinds, the first one first:

1. **A room of the same level.** The room is drawn in the level's own map, after its end, where the
   player can't walk to. The door moves the player there and back.
   * No loading, even from a disk. Width is cheap: a map is packed, and can be 1,000 tiles wide.
   * What was taken or beaten stays so, going in and out: the engine already remembers it for a level.
   * Needs: a list of doors (from tile, to tile) in the level block; the screen dark for a moment while
     the map strips are filled around the new place (as at a level's start); the camera kept inside the
     room (a left and right limit for each room, instead of the map's ends).
   * The room shares the level's characters and colours, so a saloon fits a town level.
2. **Another level.** For places with a look of their own. It loads from the disk (at once from a
   cartridge), and the engine would have to keep what was taken and beaten in each.

**Needed to finish:** the level's way out stays locked until something is done. The locked goal (beat
everyone near it) is there already; new would be an item to fetch (a key, the sheriff's badge), which
is F5.

**The look:** the door opens (a tile animation), the screen goes dark, and the new place appears.

### F17. Scenery that moves slower than the foreground (L, engine and editor) - on trial

Sundown Gulch's Hideout has it (`src/far.inc`): the stars and the moon stand still, purple mountains move at a quarter of
the camera's speed and a ridge of pines at half, against a band of purple background. The still sky need not be redrawn at each step, which pays for most of the rest: its
last fight misses 5.9% of the frames instead of 3.6% on PAL, 11.5% instead of 8.9% on NTSC.

The VIC-II has one character layer, so the far scenery has to be moved by hand. Three ways, cheapest first:

1. **Things that stand still in the sky as sprites** (a moon, a sun). At the top of the screen, above the
   action, the multiplexer can reuse the sprite further down, so it costs little.
2. **Redrawn characters.** The far hills are made of a short pattern that repeats (8 tiles in the Hideout), and
   their characters' pixels are rotated as the camera moves, so they seem to move at half its speed.
   Needs characters of their own (about 32 for a ridge one tile high) and time to rotate them. Characters that mix
   the hills with something in front (a post, a tree) can't move with them, so in those rows what
   stands in front must have straight edges, or a black gap around it.
3. **A band of the screen with its own scrolling** (a raster split). Only for rows where nothing stands in
   front: good for clouds high up, not for hills behind buildings. Its colours must be moved too.

Time is what limits it: in the biggest fights the game already misses up to 9% of the frames on NTSC.

### F18. Make more of the hardware (L, engine)

The aim: no slowdown in Sundown Gulch's ambushes (B5), and time to spare for more on the screen. Today the
worst miss 4.5% of their frames on PAL (the Silver Mine) and 7.6% on NTSC (Red Rock Canyon). Each step is measured with `tests\speed.ps1`
before and after, on PAL and NTSC, and kept only if it is worth its memory.

* **Measured (18 December 2026, `tests\where.ps1`):** where the time goes in the four ambushes, 400 frames each on PAL and
  NTSC. 164 late frames in all. **155 of them come in the two or so frames round a scroll step** (the screen moving on by a character),
  9 (all NTSC) don't. Enemies alone never make a frame late on PAL.
  * *98 are the frame right after a step.* The colours can't be prepared on a hidden screen, so they are rewritten then:
    110-175 lines of a frame's 312 (NTSC: 263). In a quiet frame most rows are done before the flip (`colour_pre`); in a crowd the
    logic ends too late for that, so nearly all are left for after it (`colour_apply`).
  * *57 are a frame that prepared the next screen before its logic* (`prep_early`): up to 95 lines on PAL, 42 on NTSC. It counts on
    the logic taking 180 lines; in a crowd it often takes more (150-213 on average in the late frames).
  * The rest of a late frame, in lines: sorting the sprites 22-43, enemies 17-57, drawing them 16-34, the player 32-34, the flip's interrupt
    33-44 (twice in a late frame), shots 16-28, the camera 11-16, music 8-12.
  * Taking those times away on paper: 39 of the 164 would be in time without the early preparation, 94 more without
    the colours, 31 (28 on NTSC) not even then. It is an estimate: work put off comes back later, at worst as a camera that waits.
* **Done: prepare early only when there is time.** The game times its own logic (`logic_time`, half lines since the flip:
  up at once, down 8 a frame) and `prep_early` stops where that would leave too little before the flip. 100 bytes more.
  `tests\speed.ps1`, before and after, frames missed: PAL 2.7/4.3/5/2.7% to 1.2/2.4/2.9/2%, NTSC 3.6/7.6/7.4/5.9% to
  2.9/7/6.8/6.5%. The price: the camera waits for the next screen more often (now counted by speed.ps1): PAL 86 to 144
  times in 1,600 frames, NTSC 137 to 186. A wait leaves the camera a pixel or two behind the player for a frame; a missed frame
  stops everything. A margin of 16 lines and a slower fall (4) changed little: the time not spent early has to be found later.
* **Done: fewer colours to rewrite.** After a sideways step, a row that is one colour across the 41 columns the step touches
  keeps its colour RAM (`col_skip`). The engine knows which ones from `RUN_R`: for each map row, the column from which it is
  one colour to the strips' right end, kept as the streamer brings columns in (`run_track`, about 12 lines a column; 50 bytes
  at `$BF1E`). In Sundown Gulch 35-46% of the rows behind a sideways step are skipped (with a run at the left end too,
  39-49%: not worth its bytes). The colours' average time in the four fights went down by about a third. Frames missed,
  PAL: 1.2/2.4/2.9/2% to 1.5/1.5/1.5/1.2%; NTSC 2.9/7/6.8/6.5% to 2.2/6.3/5.7/4.3%. Late frames right after a step: PAL 25
  to 14, NTSC 66 to 41. Camera waits: PAL 144 to 194, NTSC 186 to 188 (the run tracking takes some of the time for
  preparing the next screen).
  * Its code and the frame's timing (`prep_early`, `since_flip`, `logic_time`) are COLCODE, at `$BDDE-$BF1D` after the
    packed map's room (9,854 bytes for a map 14 tiles tall, 320 less). A title picture's bitmap is there while it shows,
    so boot keeps COLCODE in BSS until then, like SKYCODE (`game.inc`). It costs a level no room: a level now has 1,608
    bytes after the engine, more than before.
  * A limit found on the way, older: the tune is copied to `$5900` from its end down, and with a title picture before
    the map is copied away, so it must start below `$5900` where the block puts it. 220 bytes more engine put Main
    Street's tune past it (its tiles were overwritten, or the game didn't start). The editor now says so
    (`fit`, levelio.js).
  * Room was then very tight: Sundown Gulch's game file (with its title picture) loaded 8 bytes below `$A000`, the
    most the loader allows. Packing the picture's colours (B7) gave 500 bytes back; engine growth must still be paid
    for, or the title picture loads apart from the game (a separate file). After B7's second round it loads 96
    bytes below; the tune's check now counts its 9-byte header (it had let 6 bytes through).
  * `tests\sfx.ps1` counted a moment of the title song when the engine took a little longer to start: it now takes the
    last sounds heard.
  * Seen on the way, older: the colour check finds 4 wrong cells in the Hideout's top row at times, with or without this.
* **Done (22 December 2026): cheaper logic.** No change to how a game plays or looks.
  * The sprite list (`mux_finish`): a sprite's hardware sprite depends only on its place in the list, so those are filled in once,
    and the sort keeps last frame's order when a sprite comes or goes. The shots are added after the enemies, so the enemies keep their numbers.
  * The player's and enemies' collision scans (`scan_row`, `scan_col`) find their row in the map once, not once for each cell.
  * The colour of a row's new end cell is read when the row is rewritten, not for all 23 rows in the frame that takes the step.
  * The status bar is drawn after the new sprite list is ready, in a frame without a step (it was up to 28 lines of a late frame).
  * `draw_enemies`, the flip's sprite loop and the loop that prepares the next screen do less for each item.
  * `tests\speed.ps1`, frames missed: PAL 1.7/2.4/2.9/2% to 0.7/1.2/1/0.7%, NTSC 2.9/8.3/7/5.2% to 1.5/3.8/2.9/2.2%.
    Camera waits: PAL 124 to 71, NTSC 181 to 180. The engine is 41 bytes smaller, and 64 bytes at `$CF00` are free.
  * Found on the way: since 19 December the debug build didn't fit its memory area, and `check_colour.ps1` went on testing
    an old build and passed. Debug builds have room again, and a test whose build fails now fails.
* **Done (0.6.0): steps up and down.** With the camera of 0.5.0, steps up and down were what made frames late (`tests\where.ps1`, which now
  also says after which kind of step, for any level): on NTSC all 59 of them in the Furnace and Badlands, against 7 of 28 sideways. Every row's colours were
  rewritten, 150-215 lines. But a tile is two rows high, mostly in the same colours, so half the rows don't change (33-70% in the 16
  levels). An earlier estimate here counted only the rows of one colour. Now each row also keeps the column from which it has the same colours as the row
  below it, on to the strips' right end (`DIF_R`, beside `RUN_R`), and a step passes over the rows that stay the same (`col_skip`): up and down, sideways, or both. In
  the fights that finds nearly all of them: 7-12 rows of 23 are rewritten instead of all, 16-17 in the Hideout and Snowbound.
  * `tests\speed.ps1`, frames missed on average in the 16 ambushes: PAL 2.1 to 1.5%, NTSC 3.5 to 2.2% (the Furnace 8.5 to 4.5%, Badlands
    7.2 to 4.5%, Moonlit Canyon 3.4 to 0%). The same fight varies by up to about 1% from one build to the next. The camera waits as often as before.
  * The two tables are at `$0334` (the KERNAL's tape buffer, free while a level plays). The new code costs a map 22 bytes (9,384 for 14 tiles tall,
    4,792 for 25: COLCODE is at `$BC08`), and `PIC_END` is `$8B30`. A level has 2 bytes more after the engine.
  * `tests\colours.ps1` compares every colour on the screen with the map, frame by frame.
* **What is left: steps both ways at once.** A row must be one colour to be passed over then, so 13-21 rows are still
  rewritten, and in a crowd that frame is late. In most of those rows only a few cells change.
  Measured, not built: such a step rewrites 682 cells on average, of which 262 really change. A late one is late by about 60 lines, and
  its colours take 140-160. Estimates from the recorded frames (Badlands, the Furnace and Snowbound on NTSC, Badlands, Pine Ridge and Snowbound on PAL):
  * Rewriting a row only between its runs at the left and the right end: the Furnace 4.5 to about 1.2%, Badlands 4.5 to 2.9% (PAL 2.0 to 1.2%),
    Pine Ridge and Snowbound no better: their colours change all along the rows. It needs two more tables (100 bytes, room at `$0398`) and
    code out of the maps' room, where the Furnace has little left.
  * Rewriting only the cells that change (a list): the Furnace 0.7-2.2%, the others hardly better than now, for about 2 KB.
* **Faster screen preparation** (F13): generated copy code. The camera would wait less.
* **One colour for each character** (F11, lead 2): no colour map to read, and 2.9-5.2 KB back. It costs a
  little speed, so it is mainly for room.
  **Tested (19 December 2026), not taken up for now.** A test engine read each cell's colour from a
  256-byte table by its character (colour RAM rewrites and the edge columns; the colour strip was kept,
  so only the cost was measured). `tests\speed.ps1`, frames missed, PAL 1.7/2.7/2.2/1.7% to
  2/3.6/2.7/2.4%, NTSC 2.7/8.3/6.8/5.2% to 2.4/8.3/6.8/5.2%; camera waits a little more; colour RAM
  still written ahead of the beam. The room it would give back is the colour strip: 2,912 bytes for
  a map 14 tiles tall (5,200 only for 25), less the table. The art decides it: since the 0.3.0 redraw
  the levels use 231-251 characters in the tiles their maps use, and a character used in several
  colours needs a copy for each. Main Street would need 379 (49 of its characters in more than one colour),
  Red Rock Canyon 258, the Silver Mine 251, the Hideout 237: only two fit in 256. So it needs the
  art planned for it (fill colours on characters of their own, as Sam's Journey does), and the
  editor would have to make the copies and say when a set is full.
* **Enemies:** share their work out over the frames, those far from the player moving every other frame.
* **The VIC-II's scrolling tricks** (shifting the whole screen without copying it, known as VSP or DMA
  delay): the biggest saving, but it crashes some real C64s. To be studied, not promised; if ever, as a choice.
* **Extra hardware, when it is there:** a memory expansion (REU) copies a byte in one cycle, and could do the screen
  and colour copies. Games must still run without one.
* **A real C64:** everything so far was measured in VICE only. Try PAL and NTSC machines, and the
  cartridge image on one.

### F19. Enemies that keep coming (M, engine and editor) - done in 0.4.0; after it in every ambush of Sundown Gulch

An enemy can come back 0-7 times once beaten: from its place if that is off the screen, else from the side of the
screen; a chaser then comes however far away the player is (`ob_beaten`, `ob_edge` in `src/enemies.inc`). A locked goal counts every
time. A life lost brings them all back; a checkpoint keeps only those beaten for the last time. In the editor: **Comes back**, in
the Enemies tool. It costs a level 370 bytes of the room after the engine.

The Hideout's ambush has 4 at a time and 8 in all, as many as before. It misses 2% of its frames on PAL instead of 5.9%, and
5.4% on NTSC instead of 11.5%.

* Fixed on the way: a waiting enemy whose place was on the screen could appear there out of nowhere (with more than 16 near).
* A game's first level with its title picture may be 512 bytes longer: the viewer copies the picture in another order, and the packer
  lets the packed game lie over the end of the unpacked one where that is safe.
* **In 0.5.0:** in play the replacements couldn't be told from the gang already there: they came within a second, from the same
  side. Now one waits 65 to 80 frames or more after the last one that comes back was beaten (`ob_hold`), and they come from the left
  and the right in turn (`ob_side`) where there is room. With the lamps, 125 bytes of engine.
* **In 0.5.0:** the other three ambushes too, 4 at a time: 7 to beat in Main Street, 8 in Red Rock Canyon and the Silver Mine (7, 9 and 8
  stood there at once before). `tests\speed.ps1`, frames missed: PAL 0.7/1.2/1% to 0/0.7/0.5%, NTSC 1.5/3.8/2.7% to 1.2/2/1.2%.
  In the Silver Mine they mostly come from behind when the sheriff stands near the gate: rock is in the way on the right.
* **After playing that:** too easy, so they keep coming at once: the wait (`ob_hold`) is gone, and they come in from the side of the
  screen even when their place is off it, so near the player. More in all: 12 in Main Street, 14 in Red Rock Canyon, 16 in the Silver
  Mine, 18 in the Hideout, still 4 at a time, with more cartridges lying in the fights.
* **Checkpoints that are seen:** the lamp's change of colour was a thin ring, behind the sheriff at that moment, and a jump over the lamp
  missed it. Now the lamp is 2 tiles high and turns yellow all over, the status bar says CHECKPOINT, and jumping over one counts
  (`cp_under`, `src/goals.inc`). About 90 bytes of engine.

### F20. Export to tape (L, engine and editor) - an idea

Asked for on the Lemon64 thread: an **Export TAP** for tape fans, loading with the KERNAL first and then
a turbo loader with coloured stripes in the border. What it would take:

* A turbo loader (a small KERNAL-loaded stage, then a fast one that turns the border stripes as it reads)
  and the editor writing a .tap file: pulses for the KERNAL's header and data, then the turbo's.
* Levels: a game of several levels loads each one from the disk as it is reached. On a tape they follow
  in order, so the next level is simply read on; but after a game over the title needs level 1 again,
  which means rewinding (a message to the player), or keeping level 1 in memory, or a game on a tape
  holding only what fits in memory at once.
* The title picture's file (`TITLE`) would follow the game on the tape, as on a disk.
* To check: the turbo loader must leave the engine's memory and zero page alone, or load before the
  engine is set up; VICE and real tapes (TAPuino, a datasette with a .tap writer) to test on.

## Sundown Gulch

### S1. A longer game (L, in steps)

**Done in 0.5.0: 16 levels**, as many as the disk holds comfortably (83 of its 664 blocks are left; a level takes about 29). The 12
new ones are in chapters of 4: Over the Border, Winter, Night. Each new level uses one of the four sets of tiles redrawn in other colours and with some tiles of
its own (`variants.js`), 2 of them are 20 tiles high, and each has a new map, ambush and way out. The build now also checks that enemies who come back have a way in wherever the
sheriff stands, and that a still sky isn't broken.

Still to do: more to do in each level.

* **Room:** two more levels would just fit on the disk; the engine allows 99. What a level can hold is the same however many there are.
* **Other places,** instead of some that look alike. Ideas, none decided: a moving train, a fort, a river with rapids, a ranch.
* **More in each level:** more buildings to enter (F16), things to find off the main way, and levels that
  climb as well as run (a level's height is free to choose since F11).
* **New things to meet,** so that more levels don't feel the same: hazards (F1, done), moving platforms
  (F3), new enemies, more weapons (F15).
* **Keeping it fair now that it is longer:** done in 0.5.0: **continues** (Settings, Game over; 5 in Sundown Gulch). After a game over in level 2 or
  later the status bar counts down from 9, and fire starts the same level again with new lives and no score (`cont_ask`, `cont_tick`, `src/game.inc`).
  Their code is where a level loses no room by it (17 bytes went to the main code); HICODE and LOWCODE are now all but full (4 and 26 bytes).
  Still open: a code to carry on another day, a rising difficulty, and a high-score table (F8) as a reason to play again.

Each new level gets the checks the others have: everything within reach, no place without a way on, buildings whole, nothing hanging in the air, no enemy boxed in, and the frames missed in its ambush.

## Smaller improvements

* The editor could show how high and far the current settings jump right in the Map tab (a ghost
  arc from the mouse), not only in Settings.
* A "test this tile" button in Tiles that drops the player next to it in VICE.
* Warn when two levels have identical maps (a Duplicate left unchanged).
* Enemies far from the screen are frozen, not moving; a note in Help would avoid surprises.
* A sprite partly above the status strip isn't shown; the editor could warn about enemies placed
  in the bottom two rows.
* At most 255 taken coins, blocks and pickups are remembered per level; the editor could count them
  and warn.
