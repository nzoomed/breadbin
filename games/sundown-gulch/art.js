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
    { name: 'Gunman', symbol: 'g', behaviour: 'walk', gravity: true, ledge: true, stomp: false, shoots: true,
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
// the song on the title screen (tune.s: 1 the title, 2 the gallop, 3 the tense theme;
// each level names its own)
SG.titleSong = 1;
// The sheriff shoots from the start: fast bullets, two at a time. Gunmen shoot back
// (at half the speed, so a sheriff can jump them), each every 60 of its steps (2.4 s)
SG.shooting = { on: true, speed: 96, range: 40, count: 2, colour: 7, art: [0x00, 0xab, 0x2a, 0x00], every: 60 };
// hearts and shots: 3 hearts a life; 12 shots to start each life with, 30 at most,
// 10 from a box of cartridges
SG.health = { hearts: 3, ammo: 12, ammoMax: 30, ammoPickup: 10 };
// the sound effects, one for each event (SFX_* in src/level_format.inc; see editor/js/sounds.js)
//   wave: 16 triangle, 32 sawtooth, 64 pulse, 128 noise; pitch: SID frequency (Hz x 17.03),
//   slide: added each frame; pulse: width / 16; length: frames held; at frame stepAt the pitch steps by step
function sfx(wave, ad, sr, pitch, slide, pulse, length, stepAt, step) {
    return { wave: wave, attack: ad >> 4, decay: ad & 15, sustain: sr >> 4, release: sr & 15,
             pitch: pitch, slide: slide, pulse: pulse, length: length, stepAt: stepAt, step: step };
}
SG.sounds = {
    0: sfx(16, 0x08, 0x00, 0x0e00, 0x90, 128, 8, 0, 0),             // jump: a soft rising hup
    1: sfx(64, 0x08, 0x00, 0x5a00, 0, 32, 10, 3, 0x2000),           // coin: a till's ching, two notes
    2: sfx(128, 0x06, 0x00, 0x0600, -0x20, 128, 5, 0, 0),           // stomp: a dull thud
    3: sfx(16, 0x0a, 0x00, 0x3000, -0x120, 128, 20, 0, 0),          // losing a life: a falling whistle
    4: sfx(32, 0x09, 0xa8, 0x1a00, 0, 128, 34, 10, 0x08cf),         // level complete: a bugle, G then C
    5: sfx(32, 0x0a, 0xa9, 0x1600, -0x10, 128, 60, 25, -0x300),     // game over: a slow sad fall
    6: sfx(128, 0x08, 0x00, 0x1c00, -0x100, 128, 3, 0, 0),          // shot: a gunshot
    7: sfx(64, 0x05, 0x00, 0x0c00, -0x80, 48, 4, 0, 0),             // strongbox bumped: a knock on wood
    8: sfx(64, 0x08, 0x00, 0x2000, 0x200, 128, 16, 6, 0x1000)       // pickup: a rising ka-ching
};
