// help.js - the built-in help (the Help button, F1; Esc closes it).
var Help = (function () {
    'use strict';
    var HTML = [
        '<h2>Getting started</h2>',
        '<ol>',
        '<li><b>New game</b> gives you a game of one level with an empty map and ground along the bottom; <b>Open example</b> opens the test level.',
        'The <b>game name</b> at the top is shown on the title screen.',
        '<li>Draw your tiles in <b>Tiles</b>, paint them onto the map in <b>Map</b>, and place the player start and enemies there.',
        '<li>Draw the player and enemies in <b>Sprites</b>; decide how they move in <b>Settings</b>.',
        '<li>Press <b>Play</b> (F9) to try the level you are editing in VICE (it starts at once, without the title screen). In the game: <b>A</b> / <b>D</b> run, <b>W</b> or <b>Space</b> jump (hold for a higher',
        'jump; with shooting on, Space shoots and W jumps), or a joystick in port 2. Press Play again after a change: the old VICE window closes by itself.',
        '<li>Play needs the editor started with <b>editor.bat</b> (in the project folder). Opened any other way, Play saves the',
        'game file instead: drop it onto VICE. <b>Export game.prg</b> makes the file to share; <b>Export disk</b> puts it on a 1541',
        'disk image (.d64) for a real C64 (SD2IEC, Ultimate, Kung Fu Flash) or any emulator: LOAD"*",8 and RUN.',
        'With <b>Pack</b> ticked, both exports are packed: smaller, so they load faster from a disk, and they unpack themselves.',
        '<b>Export cartridge</b> makes an EasyFlash cartridge image (.crt) with the game and all its levels: it starts at',
        'power-on and every level is there at once. Drop it onto VICE, or use it on an Ultimate 64, a Kung Fu Flash or an EasyFlash.',
        '</ol>',
        '<p>Games are made for <b>PAL</b> C64s (Europe, Australia), and play the same on an <b>NTSC</b> C64 (America, Japan):',
        'NTSC shows 60 frames a second instead of 50, so the game scales its speeds, jumps, timers, music and sounds to match,',
        'and jumps stay within a few percent of their PAL height. NTSC has less time a frame, so there the camera',
        'sometimes holds still for a frame while the next screen is drawn.</p>',
        '<p>Your work is kept in this browser after every change, so closing the page loses nothing; it is back when you',
        'open the editor again (the same way: with editor.bat, or from the folder). To keep a copy for good, or to move it to another computer, use <b>Save project</b>',
        '(Ctrl+S). It goes to your Downloads folder.</p>',

        '<h2>Levels</h2>',
        '<p>A game is a list of levels, played in order (the <b>Levels</b> panel on the left: pick one to edit it, add, duplicate,',
        'delete, move). Each has its own map, enemies and start, and they share the sprites and settings. Each uses a',
        '<b>tile set</b> (the tiles, their animations, the background, border and shared colours): levels share one until',
        '<b>Own copy</b> gives the level being edited a set of its own, to change without changing the others.',
        'A level is finished when the player touches a tile with the <b>Goal</b> behaviour (the example’s flag). The game shows',
        'a title screen (PRESS FIRE), LEVEL COMPLETE! between levels, and GAME OVER or THE END before going back to the title.',
        'With <b>Continues</b> (Settings, Game over), a game over in level 2 or later can start that level again instead.',
        'It loads each next level from its disk, so share a game of several levels as a disk (<b>Export disk</b>) or a',
        'cartridge (<b>Export cartridge</b>).</p>',

        '<h2>The C64’s rules, and how the editor keeps to them</h2>',
        '<ul>',
        '<li><b>16 colours.</b> The background, shared colour 1 and shared colour 2 are the same everywhere on the map.',
        'On top of those, every 8x8 cell of a tile has one colour of its own, from the first 8 (black to yellow).',
        'Use the shared colours for what appears everywhere (outlines, grass, shading) and the cell colour for the rest.',
        '<li><b>Multicolour or hires.</b> A multicolour cell has wide pixels (4 across) and can use all four colours.',
        'A hires cell has thin pixels (8 across) but only the background and its own colour.',
        '<li><b>256 characters.</b> Tiles are built from 8x8 characters, and a level has room for 256. The editor shares',
        'identical ones between tiles for you; the count is shown in Tiles.',
        '<li><b>Sprites</b> have three colours: their own, and sprite colours 1 and 2, shared by every sprite.',
        'Their pixels are wide too (12 across, 21 down).',
        '<li><b>Memory.</b> The level must fit next to the engine, and its packed map, tiles, characters and sprites in their own room (9,534 bytes for a map 14 tiles tall, 4,942 for 25: the lower the map, the more); the Memory bar shows how much is left.',
        'Animation frames and characters use the most.',
        '<li><b>Limits:</b> a map of 20 to 1000 tiles across and 12 to 25 down, 48 enemies (the game moves 16 at a time near the screen, and many on one screen slow it down: spread them out), 4 enemy types, 8 animations, 99 levels.',
        '</ul>',

        '<h2>Map</h2>',
        '<table>',
        '<tr><td>B</td><td>Paint</td><td>drag to paint; right-click picks up the tile under the mouse</td></tr>',
        '<tr><td>F</td><td>Fill</td><td>fills the connected area of the same tile</td></tr>',
        '<tr><td>R</td><td>Rectangle</td><td>drag out a rectangle</td></tr>',
        '<tr><td>I</td><td>Pick</td><td>click a tile on the map to paint with it</td></tr>',
        '<tr><td>P</td><td>Player start</td><td>click or drag</td></tr>',
        '<tr><td>E</td><td>Enemies</td><td>click to place the chosen type, drag to move, right-click to remove; <b>Comes back</b> says how often the one clicked comes back once beaten (from the side of the screen, so few at a time can make a long fight)</td></tr>',
        '<tr><td>G</td><td>Play from here</td><td>click a spot: the game starts with the player there (the level is not changed)</td></tr>',
        '<tr><td>D</td><td>Doors</td><td>click the two tiles a door joins, drag to move, right-click to remove</td></tr>',
        '<tr><td>O</td><td>Rooms</td><td>click a column to start a new room there; again to remove it</td></tr>',
        '</table>',
        '<p><b>Doors and rooms:</b> draw a room (a saloon, a cave) to the right of the level\u2019s end, at least 20 tiles wide, and click its first',
        'column with <b>Rooms</b>: the player and the camera stay inside a room. Join two tiles with <b>Doors</b>; in the game, up in front of a door goes',
        'through it. For a way out that stays locked until something is fetched, use a goal that needs the key, and a <i>key</i> pickup (Tiles).</p>',
        '<p>The dashed frame shows how much fits on one C64 screen. Double-click a tile on the right to draw it.</p>',
        '<p><b>Size</b> (above the map) changes this level’s map: type the width and height in tiles, choose where columns and rows',
        'are added or taken away, and press <b>Resize</b>. New columns and rows repeat the edge next to them; the player start and the',
        'enemies move with the map (enemies left outside it are taken away). Each level has its own size.',
        'A map can be up to 1000 tiles wide, but packed, with the tiles, characters and sprites, it must fit in the room left by the map strips (9,384 bytes for a map 14 tiles tall, 4,792 for 25; the Memory bar shows it): repeat the same',
        'columns of tiles (top to bottom) often, as most levels do anyway. At most 256 different columns.</p>',

        '<h2>Tiles</h2>',
        '<p>Keys 1-4 choose background, shared colour 1, shared colour 2 or the cell colour; the right mouse button draws',
        'background. Each cell has its own colour, mode and behaviour: <i>empty</i>, <i>solid</i>, <i>platform</i> (you can',
        'jump up through it and stand on it), <i>hurts</i> (a cactus, spikes, fire: touching it takes a heart, or a life in a game without hearts), <i>coin</i>, <i>pickup</i>, <i>block</i>, <i>goal</i> (touching it finishes the level), a <i>locked goal</i> (only once the enemies within 20 tiles of it are beaten) or a <i>checkpoint</i> (touched, the player starts there again after a life). <b>Animate this tile</b> adds frames; the preview plays at',
        'game speed, and so does the map.</p>',
        '<p><b>Blocks and pickups:</b> a <i>block</i> is solid; when the player jumps into it from below it turns into the used block and',
        'gives what its behaviour says: a coin at once, or an item (an extra life, the power-up, 1000 points, a heart or ammunition) that appears on top of',
        'it for the player to take. A <i>pickup</i> is a coin that gives an item instead: draw one tile of pickup cells for each item',
        'and choose them, and the used block, under <b>Blocks and pickups</b> in Settings. Pickups can also go straight on the map.',
        'Leave the tile above a block that gives an item empty: the item appears there. Items stand still. Used blocks and taken',
        'items stay that way when the player comes back.</p>',

        '<h2>Sprites</h2>',
        '<p>Keys 1-4 choose transparent, sprite colour 1, the own colour or sprite colour 2. The faint picture behind is',
        'the other frame of the animation; the dashed box is the hitbox, the part that touches walls and enemies.',
        'Draw everything facing right: the game mirrors it.</p>',

        '<h2>Settings</h2>',
        '<p>Move the sliders and watch the jump picture: it shows exactly how high and far the player can jump.',
        'Not sure? Pick a preset under <b>Start from</b> and adjust from there.</p>',
        '<p><b>Shooting:</b> tick <b>The player can shoot</b> and fire (or space) shoots the way the player faces; the player',
        'then jumps with up (or W) only. Set how fast and how far a shot flies, how many can be in the air at once, its colour,',
        'and draw it (click its pixels). Each enemy type gets <b>Shots to beat it</b>: it flashes white at each hit and is squashed',
        'by the last, for its points; 0 means shots can\u2019t hurt it and stop at it. Stomping still works. Tick <b>Shoots at the player</b>',
        'on a type to make it shoot back when it faces the player at its height, as often as <b>Enemies shoot every</b> says;',
        'its shots are half as fast as the player\u2019s and cost a heart (or a life). Jump over them.</p>',
        '<p><b>Blocks and pickups:</b> tick it to use them, then choose the tile a bumped block turns into and the tile of each item',
        '(see Tiles). An extra life adds one (up to 9); with the power-up the player shows the power-up tile\u2019s colour, and if',
        '<b>Shoot only after taking the power-up</b> is ticked it can shoot only then. The power-up is lost with a life. With <b>The power-up gives rapid fire</b>,',
        'holding fire with it shoots again every 8 frames.</p>',
        '<p><b>Hearts and ammunition:</b> with hearts on, a hit by an enemy takes a heart (the player blinks, safe for 2 seconds)',
        'and the last heart a life; each life starts with every heart. With <b>Shots at most</b> above 0, shots are counted: the',
        'player starts each life with <b>Shots to start with</b>, each shot takes one, and an ammunition pickup gives more. Heart and',
        'ammunition pickups and blocks are cell behaviours in Tiles; their item tiles are chosen under Blocks and pickups.</p>',
        '<p><b>Sound effects:</b> pick a sound for each moment of the game (jump, coin, stomp, losing a life, level complete,',
        'game over, shooting, a block bumped, a pickup), press &#9654; to hear it, and open <b>Adjust</b> to change it. The editor imitates the C64’s sound chip;',
        'Play in VICE gives the real sound.</p>',
        '<p><b>Music:</b> make a tune in a music tracker such as GoatTracker and save it as a .sid for address <b>$5900</b>',
        '(at most 3584 bytes, zero page $F0-$FF, played once a frame; leave the third voice free for the sound effects).',
        '<b>Load .sid</b> brings it in and shows how much time it takes each frame; <b>Listen</b> plays it in VICE.',
        'Then choose a song for the title screen and one for each level.</p>',
        '<p><b>Title picture:</b> a full-screen picture shown when the game loads, with the title screen’s song; fire goes on',
        'to the title screen. <b>Load a picture</b> takes a Koala picture (.kla) as it is, or converts a PNG, JPEG or GIF to the',
        'C64’s multicolour bitmap: 160 x 200 pixels, at most 4 colours in each 4 x 8 block. Tick <b>Smooth shading</b> for',
        'photos; pictures drawn for the C64 look best. It adds 10 KB to the game file.</p>',

        '<h2>Keys everywhere</h2>',
        '<table>',
        '<tr><td>Ctrl+Z</td><td>Undo</td><td>200 steps back</td></tr>',
        '<tr><td>Ctrl+Y</td><td>Redo</td><td></td></tr>',
        '<tr><td>Ctrl+S</td><td>Save project</td><td></td></tr>',
        '<tr><td>F9</td><td>Play</td><td>the level you are editing, in VICE</td></tr>',
        '<tr><td>Shift+F9</td><td>Play from here</td><td>from the spot under the mouse on the map</td></tr>',
        '<tr><td>F1</td><td>Help</td><td>Esc closes it</td></tr>',
        '</table>',

        '<h2>Problems</h2>',
        '<p>The list on the left checks the level all the time. <span class="err">Red</span> problems stop the export;',
        '<span class="warn">yellow</span> ones are warnings (the game works, but maybe not as you want).</p>'
    ].join('\n');

    var box = null;
    function build() {
        box = document.createElement('div');
        box.id = 'help';
        box.className = 'help';
        box.hidden = true;
        box.innerHTML = '<div class="help-panel" role="dialog" aria-label="Help"><div class="help-head"><h1>How to use the editor</h1>' +
            '<button id="help-close" title="Close (Esc)">Close</button></div><div class="help-body">' + HTML + '</div></div>';
        document.body.appendChild(box);
        box.addEventListener('mousedown', function (e) { if (e.target === box) toggle(false); });
        document.getElementById('help-close').onclick = function () { toggle(false); };
    }
    function toggle(show) {
        if (!box) build();
        box.hidden = show === undefined ? !box.hidden : !show;
    }
    function isOpen() { return !!box && !box.hidden; }
    return { toggle: toggle, isOpen: isOpen };
})();
