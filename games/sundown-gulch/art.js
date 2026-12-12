// art.js - Sundown Gulch: the sprites and settings, shared by every level (the
// tile sets are in town.js, ...). make.js turns them into an editor project.
var SG = window.SG || (window.SG = {});

SG.name = 'Sundown Gulch';

// The sprite colours (C64 colour numbers), shared by every level: sprite colour 1
// (K), sprite colour 2 (S), and the player's own (R). Each tile set has the
// characters' colours (town.js, ...).
SG.colours = {
    spriteMc1: 0,       // K  black: outlines
    spriteMc2: 10,      // S  light red: skin
    player: 1           // R  white: the sheriff's hat and shirt
};


// ---- sprites -----------------------------------------------------------------------
// 21 rows of 12 double-wide pixels:  .  none   K  black   S  skin   R  the sprite's colour
// All face right (the engine mirrors them).
var SHERIFF_TOP = [
    '....KKKK....',
    '...KRRRRK...',
    '...KRRRRK...',
    '..KKKKKKKK..',
    'KKRRRRRRRRKK',
    '.KKKKKKKKKK.',
    '...KSSSKSK..',
    '...KSSSSSSK.',
    '....KSSSSK..',
    '...KRKKKRK..',
    '..KRRRRRRRK.',
    '..KRRRRRKSKK',
    '..KRRRRRRKK.',
    '..KRRRRRRK..',
    '..KKKKKKKK..'
];
SG.player = [
    // idle
    SHERIFF_TOP.concat(['...KK..KK...', '...KK..KK...', '...KK..KK...', '...KK..KK...', '..KKK..KKK..', '............']),
    // run A
    SHERIFF_TOP.concat(['...KKKKKK...', '..KK....KK..', '.KK......KK.', '.KK.......KK', 'KKK.......KK', '............']),
    // run B
    SHERIFF_TOP.concat(['....KKKK....', '....KKK.....', '....KKK.....', '....KKKK....', '...KKKKK....', '............']),
    // jump
    SHERIFF_TOP.concat(['...KK..KK...', '..KK...KK...', '.KK....KKK..', '.K......KK..', '............', '............'])
];

// Enemies: the hitbox is the bottom 16 rows (feet on the last row); art may reach above it.
var GUNMAN_TOP = [
    '............',
    '....KKKK....',
    '...KKKKKK...',
    '.KKKKKKKKKK.',
    '...KSSSKSK..',
    '...KSSSSSK..',
    '...KKKKKKK..',
    '....KSSSK...',
    '...KRRRRRK..',
    '..KRRRRRRRK.',
    '..KRRRRRKSKK',
    '..KRRRRRRK..',
    '..KRRRRRRK..',
    '..KKKKKKKK..',
    '...KRRRRK...'
];
var BANDIT_TOP = [
    '............',
    '............',
    '....KKKK....',
    '...KKKKKK...',
    '..KKKKKKKK..',
    '...KSKSSK...',
    '...KRRRRRK..',
    '....KRRRK...',
    '...KKKKKK...',
    '..KRRRRRRK..',
    '.KSKRRRRKSK.',
    '.KSKRRRRKSK.',
    '..KKRRRRKK..',
    '...KKKKKK...'
];
var BLANK = '............';
SG.enemies = [
    { name: 'Gunman', symbol: 'g', behaviour: 'walk', gravity: true, ledge: true, stomp: false,
      speed: 12, colour: 6, score: 50, hits: 2, frames: [
        GUNMAN_TOP.concat(['...KRK.KRK..', '...KRK.KRK..', '...KRK.KRK..', '...KRK.KRK..', '..KKK..KKK..', '..KKK..KKK..']),
        GUNMAN_TOP.concat(['...KRKKRK...', '....KRRK....', '....KRRK....', '....KRRK....', '...KKKKK....', '...KKKKK....'])
    ] },
    { name: 'Bandit', symbol: 'x', behaviour: 'chase', gravity: true, ledge: true, stomp: false,
      speed: 20, colour: 4, score: 30, hits: 1, frames: [
        BANDIT_TOP.concat(['...KK..KK...', '...KK..KK...', '...KK..KK...', '...KK..KK...', '...KK..KK...', '..KKK..KKK..', '..KKK..KKK..']),
        BANDIT_TOP.concat(['...KKKKKK...', '...KK..KK...', '..KK....KK..', '..KK....KK..', '.KK......KK.', '.KK......KK.', 'KKK......KKK'])
    ] },
    { name: 'Vulture', symbol: 'v', behaviour: 'fly', gravity: false, ledge: false, stomp: true,
      speed: 16, colour: 11, score: 20, hits: 1, frames: [
        [BLANK, BLANK, BLANK, BLANK, BLANK, BLANK,
         'K.........K.',
         'RK.......KR.',
         'RRK.....KRR.',
         'KRRK...KRRK.',
         '.KRRKKKRRKK.',
         '..KRRRRRKSSK',
         'KKRRRRRRKSKS',
         '.KKRRRRKKSS.',
         '...KKKKK.K..',
         '....K.K.....',
         BLANK, BLANK, BLANK, BLANK, BLANK],
        [BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK,
         '.......KKSSK',
         '..KKKKKRKSKS',
         'KKRRRRRRKSS.',
         '.KRRRRRRRK..',
         '.KRRKKKRRK..',
         'KRRK...KRRK.',
         'RRK.....KRR.',
         'RK.......KR.',
         'K.........K.',
         BLANK, BLANK]
    ] },
    { name: 'Rattlesnake', symbol: 's', behaviour: 'hop', gravity: true, ledge: false, stomp: true,
      speed: 10, colour: 13, score: 10, hits: 1, frames: [
        [BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK,
         '........KKK.',
         '.......KRRKK',
         '.......KRK..',
         '.......KRK..',
         '...KKKKKRK..',
         '..KRSRSRRK..',
         '.KRRRRRRRRK.',
         'KSKRSRSRSRK.',
         '.KKKKKKKKK..'],
        [BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK,
         'K...........',
         'SK......KKK.',
         'KRK....KRRKK',
         '.KRKKKKRRK..',
         '..KRSRSRK...',
         '.KRRRRRRRK..',
         'KKKKKKKKKK..',]
    ] }
];
// a beaten enemy: a puff of dust
SG.squash = [BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK,
    '...K..K.....',
    '.K..KK..K...',
    '..KSSKKSK..K',
    '.KSSSSSSSK..',
    'KSSSRRSSSSK.',
    '.KSRRRRRSSK.',
    '..KKSSSSKK..',
    '....KKKK....',
    BLANK];

// ---- settings ----------------------------------------------------------------------
// The sheriff shoots from the start: fast bullets, two at a time
SG.shooting = { on: true, speed: 96, range: 40, count: 2, colour: 7, art: [0x00, 0xab, 0x2a, 0x00] };
// sound effects that differ from the editor's (by event number, SFX_* in src/level_format.inc)
SG.sounds = {
    6: { wave: 128, attack: 0, decay: 8, sustain: 0, release: 0, pitch: 0x1c00, slide: -0x100, pulse: 128, length: 3, stepAt: 0, step: 0 }  // shot: a gunshot
};
