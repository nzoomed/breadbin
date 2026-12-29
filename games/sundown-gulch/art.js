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
// The sheriff is two sprites, one over the other: the colours (12 double-wide pixels a row) and a
// fine black outline (24 pixels a row). He is drawn here as one picture, 24 pixels a row:
//   .  none   K  black   S  skin   R  the sprite's colour (white: hat, shirt)
// make.js splits it: two pixels side by side share one colour, and black may be one pixel wide.
// (When many enemies are at his height there is no sprite to spare and only the colours show.)
// All face right (the engine mirrors the enemies, make.js the sheriff's outline).
var SHERIFF_TOP = [
    '........KKKKKKKK........',
    '.......KRRRRKRRRK.......',
    '.......KRRRRRRRRK.......',
    '..KKK..KKKKKKKKKK..KKK..',
    '..KRRKKRRRRRRRRRRKKRRK..',
    '...KKRRRRRRRRRRRRRRKK...',
    '.....KKKKKKKKKKKKKKK....',
    '.......KSSSSSKSSKSK.....',
    '.......KSKSSSKSSKSSK....',
    '.......KSSSSKKKKKKK.....',
    '........KKSSSSSSK.......',
    '......KKRRKKKKKKRRKK....',
    '.....KRRRRKKRRKKRRRRK...',
    '.....KRRKRKKRRKKKRRRSSK.',
    '.....KRRKRKKRRKKKKKKSSKK',
    '.....KSSKKKKKKKKKK..KK..'
];
SG.player = [
    // standing
    SHERIFF_TOP.concat(['......KKKKKKKKKKKK......', '......KKKKK..KKKKK......', '......KKKK....KKKK......', '......KKKKK...KKKKKK....', '........................']),
    // running A
    SHERIFF_TOP.concat(['.....KKKKKKKKKKKKKK.....', '...KKKKKK....KKKKKKK....', '..KKKKK.........KKKKK...', '..KKK............KKKKKK.', '........................']),
    // running B
    SHERIFF_TOP.concat(['......KKKKKKKKKKK.......', '.......KKKKKKKKKK.......', '....KKKKKKKKKKK.........', '....KKK..KKKKKKKK.......', '........................']),
    // jumping
    SHERIFF_TOP.concat(['.....KKKKKKKKKKKKKKK....', '....KKKKKK.....KKKKKK...', '...KKKKK........KKKK....', '...KKK..........KKKKK...', '........................'])
];

// Enemies: 12 double-wide pixels a row, 4 frames played in turn. The hitbox is the bottom
// 16 rows (feet on the last row); art may reach above it.
var GUNMAN_TOP = [
    '...KKKKKK...',
    '...KKKKKK...',
    '...KRRRRK...',
    '.KKKKKKKKKK.',
    '...KSSKSK...',
    '...KSSSSSK..',
    '...KSKKKK...',
    '....KSSK....',
    '..KRRKSKRK..',
    '.KRRRKSKRRK.',
    '.KRKRRKRRKSK',
    '.KRKRRKRKKKK',
    '.KSKRRKRRK..',
    '..KKKKSKKK..',
    '..KRRRKRRK..'
];
var BANDIT_TOP = [
    '............',
    '....KKKK....',
    '...KKKKKK...',
    '...KRRRRK...',
    'KKKKKKKKKKKK',
    '...KSKSKS...',
    '...KRRRRRK..',
    '....KRRRK...',
    '..KKRRRRKK..',
    '.KRSRRSRRSK.',
    '.KRRRRRRRRK.',
    'KRSRRSRRSRRK',
    'KKRRRRRRRRKK',
    '.KSKKKKKKSK.'
];
var BLANK = '............';
function blank(n) { for (var o = []; o.length < n;) o.push(BLANK); return o; }
SG.enemies = [
    { name: 'Gunman', symbol: 'g', behaviour: 'walk', gravity: true, ledge: true, stomp: false, shoots: true,
      speed: 12, colour: 6, score: 50, hits: 2, frames: [
        GUNMAN_TOP.concat(['..KRRK.KRRK.', '..KRK...KRK.', '.KRK....KRK.', '.KRK.....KRK', 'KKKK....KKKK', 'KKK.....KKKK']),
        GUNMAN_TOP.concat(['...KRRKRK...', '...KRRKRK...', '....KRRKK...', '....KRKKK...', '...KKKK.....', '...KKKKK....']),
        GUNMAN_TOP.concat(['..KRRKKRRK..', '..KKRK.KRRK.', '..KKK...KRK.', '.KKK....KRK.', '.KKK....KKKK', 'KKK.....KKKK']),
        GUNMAN_TOP.concat(['...KRRKRK...', '...KRRKRRK..', '...KRRK.KRK.', '....KRK.KK..', '...KKKK.....', '...KKKKK....'])
    ] },
    { name: 'Bandit', symbol: 'x', behaviour: 'chase', gravity: true, ledge: true, stomp: false,
      speed: 20, colour: 4, score: 30, hits: 1, frames: [
        BANDIT_TOP.concat(['...KKKKKK...', '...KKK.KKK..', '..KKK...KKK.', '.KKK.....KK.', '.KK......KK.', 'KKK......KKK', 'KK.......KKK']),
        BANDIT_TOP.concat(['...KKKKKK...', '....KKKKK...', '....KKKK....', '...KKKKK....', '..KK.KKK....', '..K..KKK....', '.....KKKK...']),
        BANDIT_TOP.concat(['...KKKKKK...', '..KKK.KKKK..', '..KKK...KKK.', '.KKK....KKK.', 'KKK.....KK..', 'KK.....KKK..', 'K......KKKK.']),
        BANDIT_TOP.concat(['...KKKKKK...', '....KKKK....', '....KKKKK...', '....KKKKKK..', '....KKK.KK..', '....KKK.....', '....KKKK....'])
    ] },
    { name: 'Vulture', symbol: 'v', behaviour: 'fly', gravity: false, ledge: false, stomp: true,
      speed: 16, colour: 11, score: 20, hits: 1, frames: [
        blank(6).concat([
         'K.........K.',
         'RK.......KR.',
         'RRK.....KRR.',
         'KRRK...KRRK.',
         '.KRRKKKRRKK.',
         '..KRRRRRKSSK',
         'KKRRRRRRKSKS',
         '.KKRRRRKKSS.',
         '...KKKKK.K..',
         '....K.K.....'], blank(5)),
        blank(8).concat([
         'KK......KKK.',
         'RRKK..KKRSSK',
         'KRRRKKRRKSKS',
         '.KKRRRRRKSS.',
         'KKRRRRRRK...',
         '.KKRRRRK....',
         '...KKKK.....',
         '....K.K.....'], blank(5)),
        blank(10).concat([
         '.......KKSSK',
         '..KKKKKRKSKS',
         'KKRRRRRRKSS.',
         '.KRRRRRRRK..',
         '.KRRKKKRRK..',
         'KRRK...KRRK.',
         'RRK.....KRR.',
         'RK.......KR.',
         'K.........K.'], blank(2)),
        blank(9).concat([
         '........KSSK',
         '..KKKKKKKSKS',
         'KKRRRRRRKSS.',
         'RRRRRRRRRRK.',
         'RKKKRRRKKRRK',
         'KK..KKK..KRR',
         '....K.K...KK'], blank(5))
    ] },
    { name: 'Rattlesnake', symbol: 's', behaviour: 'hop', gravity: true, ledge: false, stomp: true,
      speed: 10, colour: 13, score: 10, hits: 1, frames: [
        blank(12).concat([
         '........KKK.',
         '.......KRKRK',
         '.......KRRRK',
         'S......KRKK.',
         'SK.KKKKKRK..',
         'KRKRSRSRRK..',
         '.KRRRRRRRRK.',
         '.KRSRSRSRSRK',
         '..KKKKKKKKK.']),
        blank(12).concat([
         '........KKK.',
         '.S.....KRKRK',
         '.S.....KRRRK',
         '.K.....KRKKS',
         '.RKKKKKKRK..',
         '.KRRSRSRRK..',
         '..KRRRRRRRK.',
         '.KRRSRSRSRRK',
         '.KKKKKKKKKK.']),
        blank(13).concat([
         'S.......KKK.',
         'SK.....KRKRK',
         'KRK....KRRRK',
         '.KRKKKKKRKKS',
         '..KRSRSRRK..',
         '.KRRRRRRRRK.',
         'KRSRSRSRSRRK',
         '.KKKKKKKKKK.']),
        blank(13).concat([
         '.S......KKK.',
         '.S.....KRKRK',
         '.KK....KRRRK',
         '.KRKKKKKRKK.',
         '..KRRSRSRK..',
         '.KRRRRRRRRK.',
         'KRRSRSRSRSRK',
         '.KKKKKKKKKK.'])
    ] }
];
// What the sheriff rides on (src/rides.inc): it goes to and fro, from where the map has it to the wall on the right. It takes the place of an enemy
// (as) in a level without those: its `rides` names the symbol. A lift (down) hangs on a chain: it starts at the top and goes down
// as far as the chain does (`behind`, the symbol of its tile)
var CART_TOP = [BLANK, BLANK, BLANK,
    '....KRRK....',
    '..KKRSRRKK..',
    '.KRRKRRKRSK.',
    'KKKKKKKKKKKK',
    'KRRRRRRRRRRK',
    'KKKKKKKKKKKK',
    '.KRKRRRRKRK.',
    '.KRKRRRRKRK.',
    '.KRKRRRRKRK.',
    '.KRKRRRRKRK.',
    '..KRRRRRRK..',
    '..KKKKKKKK..',
    '.KKKKKKKKKK.'];
var TIMBER_LIFT = [
    '.....RR.....',
    '....RKKR....',
    '...RK..KR...',
    '..RK....KR..',
    '.RK......KR.',
    'RRRRRRRRRRRR',
    'RSRKRRSRKRSR',
    'SSSKSSSSKSSS',
    'KKKKKKKKKKKK',
    'KRRRRRRRRRRK',
    'KSSKSSSSKSSK',
    'KKKKKKKKKKKK',
    '.KRSK..KSRK.',
    '.KRSK..KSRK.',
    '.KKKK..KKKK.', BLANK, BLANK, BLANK, BLANK, BLANK, BLANK];
SG.rides = {
    'ore cart': { name: 'Ore cart', as: 'v', colour: 12, frames: [
        CART_TOP.concat(['.KKRKKKKRKK.', '.KRRRKKRRRK.', '.KRSRKKRSRK.', '.KRRRKKRRRK.', '..KRK..KRK..']),
        CART_TOP.concat(['.KRKRKKRKRK.', '.KKRKKKKRKK.', '.KRSRKKRSRK.', '.KKRKKKKRKK.', '..KRK..KRK..'])
    ] },
    // planks on a beam, hung by its corners (he stands on the 6th row)
    'timber lift': { name: 'Timber lift', as: 'v', colour: 7, down: true, behind: '/', frames: [TIMBER_LIFT, TIMBER_LIFT] }
};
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
// how often a game over may start its level again (from level 2 on)
SG.continues = 5;
// The sheriff shoots from the start: fast bullets, two at a time. Gunmen shoot back
// (at half the speed, so a sheriff can jump them), each every 60 of its steps (2.4 s)
SG.shooting = { on: true, speed: 96, range: 40, count: 2, colour: 7, art: [0x00, 0xab, 0x2a, 0x00], every: 60 };
// hearts and shots: 3 hearts a life; 20 shots to start each life with, 99 at most,
// 15 from a box of cartridges
SG.health = { hearts: 3, ammo: 20, ammoMax: 99, ammoPickup: 15 };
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
