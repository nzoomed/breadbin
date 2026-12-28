// format.js - the level block layout (format version 11).
// Mirrors src/level_format.inc; docs/level-format.md describes it.
var LF = {
    VERSION: 11,
    HEADER_SIZE: 92,
    // older blocks are still read: version 1 (one level, no title), 2 (no sounds), 3 (no music),
    // 4 (maps of 80 x 25 tiles, row by row), 5 (no title picture), 6 (no shooting), 7 (no blocks), 8 (no hearts; blocks of 3 items),
    // 9 (the sections in another order), 10 (the title picture's colour RAM not packed)
    HEADER_SIZES: { 1: 42, 2: 66, 3: 68, 4: 72, 5: 74, 6: 76, 7: 78, 8: 80, 9: 82, 10: 92, 11: 92 },

    // header offsets
    MAGIC: 0, VER: 3, BORDER: 4, BG: 5, MC1: 6, MC2: 7, SPR_MC1: 8, SPR_MC2: 9,
    PLAYER_COL: 10, MAP_W: 11, MAP_H: 12, START_X: 13, START_Y: 14,
    COIN_CHAR: 15, COIN_COLOUR: 16, NUM_CHARS: 17, NUM_TILES: 18, NUM_ETYPES: 19,
    OFS_CHARS: 20, OFS_ATTR: 22, OFS_TILES: 24, OFS_MAP: 26, OFS_OBJECTS: 28,
    OFS_ETYPES: 30, OFS_PLAYER: 32, OFS_ENEMY: 34, OFS_SQUASH: 36,
    OFS_PHYSICS: 38, OFS_ANIMS: 40,
    SKY_ROW: 82, SKY_COL: 83,       // version 10: another background colour above a character row
    XSPR: 86,                       // version 10: more sprite frames, after the tune (src/level_format.inc)
    FAR: 87,    // version 10: far scenery: 1 = a ridge and mountains in characters 1-36 (FAR_CHARS), 2 = a sky that stands still (src/far.inc)
    BAND_ROW: 88, BAND_LINE: 89, BAND_END: 90, BAND_COL: 91,    // version 10: a band of another background colour (src/sky.inc)
    FAR_CHARS: 36, XS_COUNT: 24,
    OFS_DOORS: 84,                  // version 10: doors and rooms (DR_* in src/level_format.inc)
    MAX_ROOMS: 8, MAX_DOORS: 16,
    SKY_LINE: 3,                    // the line in that row where it changes, as the editor shows it
    // version 2: games of several levels
    LEVEL_NUM: 42, LEVEL_COUNT: 43, FLAGS: 44, TITLE: 45,
    TITLE_LEN: 21,
    FLAG_PLAY: 1,       // start playing at once, without the title screen (Play)
    FLAG_PICFILE: 2,    // the title picture's bitmap is a file of its own (TITLE_FILE, loaded to PIC_FILE_AT): the block holds the rest
    FLAG_CONT: 4, MAX_CONTINUES: 9,         // bits 2-5: the number of continues (x 4)
    TITLE_FILE: 'TITLE', EF_TITLE: 100,     // its name on a disk, its entry on a cartridge (src/game.inc)
    // version 3: sound effects (sounds.js)
    OFS_SOUNDS: 66,
    SOUND_SIZE: 12,
    MAX_SOUNDS: 8,
    // version 4: music (music.js)
    OFS_MUSIC: 68, SONG: 70, TITLE_SONG: 71,
    MS_SONGS: 0, MS_LOAD: 1, MS_INIT: 3, MS_PLAY: 5, MS_LEN: 7, MS_DATA: 9,
    MUSIC_ADDR: 0x5900,     // a tune is made for this address and ends below MUSIC_END
    MUSIC_END: 0x6700,
    MUSIC_MAX: 0x6700 - 0x5900,
    MUSIC_ZP: 0xf0,         // zero page $F0-$FF is the tune's
    // version 5: maps of other sizes, packed by columns (LevelIO.packMap)
    MAP_WH: 72, START_XH: 73,
    // version 6: a title picture (picture.js): a Koala picture without its load address
    OFS_PICTURE: 74,
    PICTURE_SIZE: 10001, PIC_SCREEN: 8000, PIC_COLOUR: 9000, PIC_BG: 10000,
    // version 11: in the block its colour RAM is packed two cells a byte (the first in the low
    // nibble), so it is 500 bytes shorter (LevelIO.packPicture; PIC_* in src/level_format.inc)
    PICTURE_BLOCK_SIZE: 9501,
    // version 7: shooting (SHT_* in src/level_format.inc): speed (pixels a frame x 16), range
    // (frames), shots at once, colour, 4 rows of art, then hits for each enemy type (0: can't be shot)
    OFS_SHOTS: 76,
    SHT_SPEED: 0, SHT_RANGE: 1, SHT_COUNT: 2, SHT_COLOUR: 3, SHT_ART: 4, SHT_HITS: 8,
    SHT_EVERY: 12,          // (version 9) enemy steps (2 frames each) between an enemy's shots
    SHOT_SIZE: 13,
    SHOT_SIZE_V7: 12,       // (versions 7 and 8)
    SHOT_MAX_SPEED: 128,    // 8 pixels a frame: shots look for enemies every other frame
    SHOT_MAX_COUNT: 3,
    SHOT_MAX_HITS: 9,       // (the engine takes up to 255; the editor offers 0-9)
    // version 8: blocks and pickups (BK_* in src/level_format.inc): the used-block tile, the item
    // tiles (extra life, power-up, bonus; version 9: heart, ammunition), flags
    OFS_BLOCKS: 78,
    BK_USED: 0, BK_ITEMS: 1, BK_FLAGS: 6, BK_SIZE: 7, BK_NITEMS: 5,
    BK_SIZE_V8: 5,          // (version 8: 3 items)
    // version 9: hearts and ammunition (HL_* in src/level_format.inc): hearts (1-3), shots to start
    // with, at most (0: unlimited), from a pickup; the shots in BCD (0-99)
    OFS_HEALTH: 80,
    HL_HEARTS: 0, HL_AMMO: 1, HL_AMMO_MAX: 2, HL_AMMO_PICK: 3, HL_SIZE: 4, HL_MAX_HEARTS: 3,
    BKF_POWER_SHOOT: 1, BKF_POWER_RAPID: 2,   // (version 9) the power-up gives rapid fire

    PHYSICS_SIZE: 18,
    // the 16-bit physics values, in block order
    PHYSICS_WORDS: ['accel', 'friction', 'maxRun', 'gravity', 'jumpVel', 'jumpCut', 'maxFall', 'stompBounce'],

    // limits of the engine
    MAP_WIDTH: 80,      // the size of a new map, and of every map before version 5
    MAP_HEIGHT: 25,
    MAP_MIN_W: 20, MAP_MAX_W: 1000, // map sizes the engine plays, in tiles
    MAP_MIN_H: 12, MAP_MAX_H: 25,
    MAX_COLUMNS: 256,   // different columns of tiles in a map
    MAX_ETYPES: 4,
    MAX_OBJECTS: 48,    // the engine uses the first 48 enemies
    MAX_AGAIN: 7,       // an enemy comes back at most so often once beaten (bits 5-7 of its type)
    NEAR_ENEMIES: 16,   // ... but moves only 16 at a time, those starting near the screen:
    NEAR_TILES: 27,     // within this many tiles (the screen and 4 tiles left of it, 3 right)
    MAX_ANIMS: 8,
    MAX_LEVELS: 99,     // level n is loaded from the disk as "LEVEL nn"
    AN_MAX_CHARS: 8,
    PLAYER_FRAMES: 4,   // idle, run A, run B, jump
    ENEMY_FRAMES: 2,    // per type
    SPRITE_BYTES: 64,

    // the game is loaded at $0801 and must end below $4000 (screen memory)
    LOAD_ADDR: 0x0801,
    END_LIMIT: 0x4000,
    LEVEL_ADDR_AT: 0x0810,          // the engine keeps where the level blocks go here (src/main.s, start)
    PIC_END: 0x8a20,                // a game with a title picture must end below this (src/level_format.inc)
    PIC_FILE_AT: 0xa000,            // where a title bitmap of its own is loaded and shown (src/picview.s)
    // At the start of a level the packed map, characters and sprites (and tiles) are copied after
    // the two map strips, which take 208 bytes for each row of tiles (the second from a new page),
    // up to $BC08 (src/engine.inc, MAP_TOP; then COLCODE and the colour runs): the lower the map, the more room they have.
    mapDataMax: function (h) {
        var strip = h * 208, at = 0x8000 + Math.ceil(strip / 256) * 256 + strip;
        return 0xbc08 - at;
    },

    // enemy type flags and behaviours
    ET_GRAV: 1, ET_LEDGE: 2, ET_STOMP: 4, ET_SHOOT: 8,     // (ET_SHOOT: version 9, with shooting on)
    BEHAVIOURS: ['walk', 'hop', 'fly', 'chase', 'ride'],     // (ride, 0.7.0: carries the player, src/rides.inc)
    EB_RIDE: 4,

    // character behaviour bits
    ATTR_SOLID: 1, ATTR_ONEWAY: 2, ATTR_COIN: 4, ATTR_GOAL: 8,
    ATTR_BLOCK: 16,     // (version 8) bumped from below: the used tile, and what ATTR_GIVES says
    ATTR_HURT: 0x10,    // (0.6.0) ATTR_BLOCK without ATTR_SOLID: hurts, as an enemy does
    GOAL_CHECK: 0x20, GOAL_LOCKED: 0x40, GOAL_NEAR: 320,   // (version 9) with ATTR_GOAL: a checkpoint; a goal locked until the enemies within GOAL_NEAR px are beaten
    GOAL_KEY: 0x80,     // (version 10) with ATTR_GOAL, also with GOAL_LOCKED: it needs the key
    GIVE_KEY: 0xc0,     // (version 10) with ATTR_COIN: the key
    ATTR_GIVES: 0xe0, GIVE_COIN: 0, GIVE_LIFE: 0x20, GIVE_POWER: 0x40, GIVE_BONUS: 0x60,
    GIVE_HEART: 0x80, GIVE_AMMO: 0xa0,      // (version 9)

    // The status bar's font (src/font.inc): 0-9 digits, 10 heart, 11 coin, 12 space,
    // 13-38 A-Z, 39 !, 40 ., 41 -. Text as those glyph codes; anything else is a space.
    GLYPH_SPACE: 12,
    glyphs: function (text, len) {
        var out = [], t = String(text || '').toUpperCase();
        for (var i = 0; i < t.length && out.length < len; i++) {
            var c = t.charCodeAt(i);
            out.push(c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 90 ? c - 65 + 13 :
                t[i] === '!' ? 39 : t[i] === '.' ? 40 : t[i] === '-' ? 41 : 12);
        }
        while (out.length < len) out.push(12);
        return out;
    },
    // Glyph codes back to text
    glyphText: function (codes) {
        return codes.map(function (g) {
            return g <= 9 ? String(g) : g >= 13 && g <= 38 ? String.fromCharCode(g - 13 + 65) :
                g === 39 ? '!' : g === 40 ? '.' : g === 41 ? '-' : ' ';
        }).join('');
    },
    // The game's name as the title screen shows it: upper case, centred in 21 places
    titleText: function (name) {
        var t = String(name || '').toUpperCase().replace(/[^0-9A-Z!.\- ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 21);
        var left = Math.floor((21 - t.length) / 2);
        return (new Array(left + 1).join(' ') + t + '                     ').slice(0, 21);
    }
};
