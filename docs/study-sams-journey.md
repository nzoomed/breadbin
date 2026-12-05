# Study: how Sam's Journey uses the VIC-II

Notes from tracing the game in VICE (5 gameplay snapshots, about 400 frames each:
every write to the VIC registers with its raster line, plus colour RAM and screenshots).
Nothing from the game is used in this engine; these are notes on technique only.
All scenes studied were from the first world, with at most 5 sprites on screen, so
sprite multiplexing and other worlds were not covered.

## Findings

* **No flicker colour mixing.** Every register held the same value at the same line in every
  frame (checked over about 400 frames per scene).
* **One colour split, not many.** The play area uses one set of shared colours for the whole
  height (in these scenes: background light green, multicolour 1 light red, multicolour 2 purple).
  There are no colour changes in the middle of the play area.
* **The play area's "background" is mostly not the background register.** Big areas
  (blue walls, sky) are tiles filled with their own per-tile colour (bit pair 11, colours 0-7).
  The light shared colours are used for details. So each area can look different while the
  shared colours stay the same.
* **Status panel made of characters, not sprites.** At line 206 sprites are switched off and the
  screen goes into an invalid VIC mode (ECM + multicolour = black), the same trick this engine
  uses for its strip. At line 208 it switches to its own character set and colours (grey, black,
  orange); at line 214/215 it sets YSCROLL to 7, so the panel's character rows start at a fixed
  line no matter how the play area is scrolled. The black gap hides the switch.
* **Player = two sprites on top of each other.** A hires sprite in black (outlines) over a
  multicolour sprite at the same position. Sharper detail, at the cost of a second hardware sprite.
* **Animated tiles by rewriting characters.** In every gameplay scene the same 20 characters
  (17 in a row, plus 3 more) are rewritten continuously by unrolled code (one store per byte),
  so every copy of those tiles on screen animates at once. It costs about 160 byte writes per
  update, independent of how many such tiles are on screen. (Which tiles they are, e.g. water or
  flowers, was not checked.)
* **Double-buffered screens** ($C000/$C400, swapped in $D018), 38 columns, 24-row mode:
  the same approach as this engine.
* **Colours on screen:** 7-10 in the play area and about 12 in the status panel; 12-13 of the 16
  on the whole screen at once.
* The play area is about 19 character rows tall (the black gap starts at line 206); this engine's
  play area is 177 lines, about 22 rows.

## Ideas for this engine

1. **Character status panel** with its own charset and colours, after the black strip. That frees
   sprites 0-6 so game sprites can use the strip area as well, and the panel can be drawn in the
   editor like tiles. Cost: the panel rows must exist in both screen buffers and the colour RAM
   shifting must leave those rows alone.
2. **Editor guidance:** encourage per-tile colour fills for big areas, and keep the shared colours
   for details that appear everywhere (grass tips, highlights, outlines).
3. **Animated tiles:** in the editor, a tile can have animation frames and a speed; the engine
   copies the current frame into the character set (generated unrolled code). Fit it into frames
   without colour RAM work, since the worst frames are already near the limit.
4. **Overlay sprites:** let a sprite in the editor have an optional hires outline layer
   (uses two hardware sprites; the multiplexer has to keep the pair together).
