// format.js - the level block layout (format version 1).
// Mirrors src/level_format.inc; docs/level-format.md describes it.
var LF = {
    VERSION: 1,
    HEADER_SIZE: 42,

    // header offsets
    MAGIC: 0, VER: 3, BORDER: 4, BG: 5, MC1: 6, MC2: 7, SPR_MC1: 8, SPR_MC2: 9,
    PLAYER_COL: 10, MAP_W: 11, MAP_H: 12, START_X: 13, START_Y: 14,
    COIN_CHAR: 15, COIN_COLOUR: 16, NUM_CHARS: 17, NUM_TILES: 18, NUM_ETYPES: 19,
    OFS_CHARS: 20, OFS_ATTR: 22, OFS_TILES: 24, OFS_MAP: 26, OFS_OBJECTS: 28,
    OFS_ETYPES: 30, OFS_PLAYER: 32, OFS_ENEMY: 34, OFS_SQUASH: 36,
    OFS_PHYSICS: 38, OFS_ANIMS: 40,

    PHYSICS_SIZE: 18,
    // the 16-bit physics values, in block order
    PHYSICS_WORDS: ['accel', 'friction', 'maxRun', 'gravity', 'jumpVel', 'jumpCut', 'maxFall', 'stompBounce'],

    // limits of the engine
    MAP_WIDTH: 80,      // version 1 maps are always 80 x 25 tiles
    MAP_HEIGHT: 25,
    MAX_ETYPES: 4,
    MAX_OBJECTS: 16,    // the engine uses the first 16 enemies
    MAX_ANIMS: 8,
    AN_MAX_CHARS: 8,
    PLAYER_FRAMES: 4,   // idle, run A, run B, jump
    ENEMY_FRAMES: 2,    // per type
    SPRITE_BYTES: 64,

    // the game is loaded at $0801 and must end below $4000 (screen memory)
    LOAD_ADDR: 0x0801,
    END_LIMIT: 0x4000,

    // enemy type flags and behaviours
    ET_GRAV: 1, ET_LEDGE: 2, ET_STOMP: 4,
    BEHAVIOURS: ['walk', 'hop', 'fly', 'chase'],

    // character behaviour bits
    ATTR_SOLID: 1, ATTR_ONEWAY: 2, ATTR_COIN: 4
};
