// art.js - Sundown Gulch: colours, tiles, sprites and settings, shared by every
// level. make.js turns this into an editor project (see its notes for the symbols).
var SG = window.SG || (window.SG = {});

SG.name = 'Sundown Gulch';

// The game's colours (C64 colour numbers). Characters: background, shared
// colour 1 (b), shared colour 2 (k), and each tile's own colour (Y, 0-7).
// Sprites: sprite colour 1 (K), sprite colour 2 (S), and their own (R).
SG.colours = {
    border: 0,          // black
    background: 8,      // orange: the sky at sundown
    mc1: 9,             // b  brown: wood and earth
    mc2: 0,             // k  black: outlines
    spriteMc1: 0,       // K  black: outlines
    spriteMc2: 10,      // S  light red: skin
    player: 1           // R  white: the sheriff's hat and shirt
};

// ---- tiles -------------------------------------------------------------------------
// 16 rows of 8 double-wide pixels:  .  sky   b  brown   k  black   Y  the tile's colour
// colour: the tile's own colour (0-7), or one for each quarter [tl, tr, bl, br]
// attr: what touching it does: '' (nothing), solid, oneway (a platform), coin, goal,
//   block:<item> (bumped from below: coin, life, power, bonus), pickup:<item>;
//   or one for each quarter
var RED = 2, WHITE = 1, YELLOW = 7, CYAN = 3, PURPLE = 4, GREEN = 5;

// a wooden wall: vertical boards, 8 rows (each tile has two of them)
var WALL = [
    'YYYkYYYk',
    'YYYkYYYk',
    'YYYkYbYk',
    'YYYkYYYk',
    'YbYkYYYk',
    'YYYkYYYk',
    'YYYkYYYk',
    'YYYkYYYk'
];
function rep(s, n) { var a = []; for (var i = 0; i < n; i++) a.push(s); return a; }

// sign letters, 3 x 5 (k ink on Y)
var FONT = {
    ' ': ['YYY', 'YYY', 'YYY', 'YYY', 'YYY'],
    A: ['kkk', 'kYk', 'kkk', 'kYk', 'kYk'],
    B: ['kkY', 'kYk', 'kkY', 'kYk', 'kkY'],
    I: ['kkk', 'YkY', 'YkY', 'YkY', 'kkk'],
    J: ['YYk', 'YYk', 'YYk', 'kYk', 'kkk'],
    K: ['kYk', 'kYk', 'kkY', 'kYk', 'kYk'],
    L: ['kYY', 'kYY', 'kYY', 'kYY', 'kkk'],
    N: ['kYk', 'kkk', 'kkk', 'kYk', 'kYk'],
    O: ['kkk', 'kYk', 'kYk', 'kYk', 'kkk'],
    S: ['kkk', 'kYY', 'kkk', 'YYk', 'kkk']
};
// a sign tile: two letters on a board (the top half), the wall below
function sign(two) {
    var rows = ['bbbbbbbb', 'YYYYYYYY'];
    for (var y = 0; y < 5; y++) rows.push(FONT[two[0]][y] + 'Y' + FONT[two[1]][y] + 'Y');
    rows.push('bbbbbbbb');
    return rows.concat(WALL);
}

var WINDOW = [
    'YYYkYYYk',
    'YYYkYYYk',
    'Ybbbbbbk',
    'Ybkk.kbk',
    'Ybk.kkbk',
    'Ybkkkkbk',
    'Ybkkkkbk',
    'Ybbbbbbk',
    'Ybkkk.bk',
    'Ybkk.kbk',
    'Ybkkkkbk',
    'Ybkkkkbk',
    'Ybbbbbbk',
    'kkkkkkkk',
    'YYYkYYYk',
    'YYYkYYYk'
];
var DOOR_TOP = ['YYYkYYYk', 'YYYkYYYk', 'bbbbbbbb'].concat(rep('bkkkkkkb', 13));
var DOOR_BOTTOM = [
    'bkkkkkkb',
    'bkkkkkkb',
    'bbbkkbbb',
    'bYbkkbYb',
    'bbbkkbbb',
    'bYbkkbYb',
    'bbbkkbbb',
    'bYbkkbYb',
    'bbbkkbbb',
    'bkkkkkkb',
    'bkkkkkkb',
    'bkkkkkkb',
    'bkkkkkkb',
    'bkkkkkkb',
    'bkkkkkkb',
    'bbbbbbbb'
];
// a beam to stand on (a roof's edge, an awning), with the wall below it
var LEDGE = ['kkkkkkkk', 'bbbbbbbb', 'bkbbbkbb', 'kkkkkkkk', 'kkkkkkkk', 'YYYkYYYk', 'YYYkYYYk', 'YYYkYYYk'].concat(WALL);
var LEDGE_ATTR = ['oneway', 'oneway', '', ''];

// one building's tiles in colour c
function building(name, c) {
    return [
        { name: name + ' wall', colour: c, rows: WALL.concat(WALL) },
        { name: name + ' window', colour: c, rows: WINDOW },
        { name: name + ' door top', colour: c, rows: DOOR_TOP },
        { name: name + ' door', colour: c, rows: DOOR_BOTTOM },
        { name: name + ' ledge', colour: c, attr: LEDGE_ATTR, rows: LEDGE }
    ];
}
function signTiles(word, wall) {
    var t = [], w = ' ' + word + (word.length % 2 ? '' : ' ');
    if (w.length % 2) w += ' ';
    for (var i = 0; i < w.length; i += 2)
        t.push({ name: word + ' sign ' + (i / 2 + 1), colour: [YELLOW, YELLOW, wall, wall], rows: sign(w.substr(i, 2)) });
    return t;
}

var SKY = rep('........', 16);
var DIRT = [
    'bbbbkbbb',
    'bkbbbbbb',
    'bbbbbbkb',
    'bbYbbbbb',
    'bbbbbkbb',
    'kbbbbbbb',
    'bbbbYbbb',
    'bbkbbbbb'
];
var COIN = [
    ['........', '........', '...bb...', '..bYYb..', '.bYYYYb.', '.bYkYYb.', '.bYkYYb.', '.bYkYYb.', '.bYkYYb.', '.bYkYYb.', '.bYYYYb.', '..bYYb..', '...bb...', '........', '........', '........'],
    ['........', '........', '...bb...', '..bYYb..', '..bYYb..', '..bkYb..', '..bkYb..', '..bkYb..', '..bkYb..', '..bkYb..', '..bYYb..', '..bYYb..', '...bb...', '........', '........', '........'],
    ['........', '........', '...bb...', '...bk...', '...bk...', '...bk...', '...bk...', '...bk...', '...bk...', '...bk...', '...bk...', '...bk...', '...bb...', '........', '........', '........']
];
// a strongbox, marked with dollar signs: bumped from below it gives something
// (all four quarters alike, so each kind is one character)
var BOX = ['kkkkkkkk', 'kbYbkbYb', 'kYYYkYYY', 'kYbbkYbb', 'kYYYkYYY', 'kbbYkbbY', 'kYYYkYYY', 'kbYbkbYb'];
BOX = BOX.concat(BOX);
var BOX_USED = BOX.map(function (r) { return r.replace(/Y/g, 'b'); });

SG.tiles = [
    { name: 'sky', colour: 0, rows: SKY },
    { name: 'sand', colour: YELLOW, attr: 'solid', rows: [
        'YYYYYYYY',
        'YYYYYYYY',
        'YYbYYYYY',
        'YYYYYYbY',
        'bYYYYYYY',
        'YYYYbYYY',
        'YbYYYYYY',
        'YYYYYYbY'].concat(DIRT) },
    { name: 'dirt', colour: YELLOW, attr: 'solid', rows: DIRT.concat(DIRT) },
    // the spinning coin (a new frame every 6 game frames)
    { name: 'coin', colour: YELLOW, attr: 'coin', delay: 6, frames: [COIN[0], COIN[1], COIN[2], COIN[1]] },
    { name: 'crate', colour: YELLOW, attr: 'solid', rows: [
        'kkkkkkkk',
        'kYYYYYYk',
        'kkkkkkkk',
        'kYbbbbYk',
        'kYbbbbYk',
        'kbYbbYbk',
        'kbYbbYbk',
        'kbbYYbbk',
        'kbbYYbbk',
        'kbYbbYbk',
        'kbYbbYbk',
        'kYbbbbYk',
        'kYbbbbYk',
        'kkkkkkkk',
        'kYYYYYYk',
        'kkkkkkkk'] },
    { name: 'box', colour: YELLOW, attr: 'block:coin', rows: BOX },
    { name: 'box life', colour: YELLOW, attr: 'block:life', rows: BOX },
    { name: 'box power', colour: YELLOW, attr: 'block:power', rows: BOX },
    { name: 'box bonus', colour: YELLOW, attr: 'block:bonus', rows: BOX },
    { name: 'box used', colour: YELLOW, attr: 'solid', rows: BOX_USED },
    // pickups: a canteen (an extra life), the sheriff's star (the power-up), a money bag (1000 points)
    { name: 'canteen', colour: CYAN, attr: 'pickup:life', rows: [
        '........',
        '...kk...',
        '..kbbk..',
        '...kk...',
        '..kkkk..',
        '.kYYYYk.',
        'kYYbbYYk',
        'kYbYYbYk',
        'kYbYYbYk',
        'kYYbbYYk',
        '.kYYYYk.',
        '..kkkk..',
        '........',
        '........',
        '........',
        '........'] },
    { name: 'star', colour: YELLOW, attr: 'pickup:power', rows: [
        '........',
        '...YY...',
        '...YY...',
        'YYYYYYYY',
        '.YYbbYY.',
        '..YbbY..',
        '.YYbbYY.',
        'YYYYYYYY',
        '...YY...',
        '...YY...',
        '........',
        '........',
        '........',
        '........',
        '........',
        '........'] },
    { name: 'money bag', colour: YELLOW, attr: 'pickup:bonus', rows: [
        '........',
        '..kkkk..',
        '...bb...',
        '..kbbk..',
        '.kbbbbk.',
        'kbbYYbbk',
        'kbYbbbbk',
        'kbbYYbbk',
        'kbbbbYbk',
        'kbbYYbbk',
        'kbbbbbbk',
        '.kkkkkk.',
        '........',
        '........',
        '........',
        '........'] },
    // the jail's door: reaching it rescues the prisoner and ends the level
    { name: 'jail door top', colour: WHITE, attr: 'goal', rows: ['YYYkYYYk', 'YYYkYYYk', 'bbbbbbbb'].concat(
        rep('bkbkkbkb', 5), ['bbbbbbbb'], rep('bkbkkbkb', 7)) },
    { name: 'jail door', colour: WHITE, attr: 'goal', rows: [
        'bkbkkbkb',
        'bkbkkbkb',
        'bkbbbbkb',
        'bkbYYbkb',
        'bkbYYbkb',
        'bkbbbbkb',
        'bkbkkbkb',
        'bbbbbbbb',
        'bkbkkbkb',
        'bkbkkbkb',
        'bkbkkbkb',
        'bkbkkbkb',
        'bkbkkbkb',
        'bkbkkbkb',
        'bkbkkbkb',
        'bbbbbbbb'] },
    // scenery
    { name: 'cactus', colour: GREEN, rows: [
        '...kk...',
        '..kYYk..',
        '..kYYk..',
        '.kkYYk..',
        'kYkYYk..',
        'kYkYYkk.',
        'kYkYYkYk',
        'kYYYYkYk',
        '.kkYYYYk',
        '..kYYkk.',
        '..kYYk..',
        '..kYYk..',
        '..kYYk..',
        '..kYYk..',
        '..kYYk..',
        '..kYYk..'] },
    { name: 'fence', colour: YELLOW, rows: rep('........', 8).concat([
        'bbbbbbbb',
        'kkkkkkkk',
        '.bk..bk.',
        '.bk..bk.',
        'bbbbbbbb',
        'kkkkkkkk',
        '.bk..bk.',
        '.bk..bk.']) },
    { name: 'sun', colour: YELLOW, rows: [
        '..YYYY..',
        '.YYYYYY.',
        '.YYYYYY.',
        'YYYYYYYY',
        'YYYYYYYY',
        'YYYYYYYY',
        'YYYYYYYY',
        'YYYYYYYY',
        'YYYYYYYY',
        '........',
        'YYYYYYYY',
        'YYYYYYYY',
        '........',
        '.YYYYYY.',
        '........',
        '..YYYY..'] },
    { name: 'cloud left', colour: PURPLE, rows: rep('........', 4).concat(['......YY', '...YYYYY', '.YYYYYYY', '....YYYY'], rep('........', 8)) },
    { name: 'cloud', colour: PURPLE, rows: rep('........', 4).concat(['YYYYYYYY', 'YYYYYYYY', 'YYYYYYYY', 'YYYYYYYY'], rep('........', 8)) },
    { name: 'cloud right', colour: PURPLE, rows: rep('........', 4).concat(['YY......', 'YYYYY...', 'YYYYYY..', 'YYY.....'], rep('........', 8)) }
]
    .concat(building('saloon', RED), building('bank', WHITE), building('store', YELLOW))
    .concat(signTiles('SALOON', RED), signTiles('BANK', WHITE), signTiles('JAIL', WHITE));

// What each symbol in a level's map is (see the level files)
SG.symbols = {
    '.': 'sky', '=': 'sand', '#': 'dirt',
    '$': 'coin', 'X': 'crate',
    '?': 'box', '+': 'box life', '^': 'box power', '%': 'box bonus',
    'c': 'canteen', '*': 'star', 'm': 'money bag',
    '[': 'jail door top', ']': 'jail door',
    'C': 'cactus', 'n': 'fence', 'o': 'sun', '(': 'cloud left', ':': 'cloud', ')': 'cloud right',
    // buildings: red (the saloon), white (the bank, the jail), yellow (the store)
    'r': 'saloon wall', 'R': 'saloon window', 'd': 'saloon door top', 'D': 'saloon door', '_': 'saloon ledge',
    'w': 'bank wall', 'W': 'bank window', 'e': 'bank door top', 'E': 'bank door', '-': 'bank ledge',
    'y': 'store wall', 'Y': 'store window', 'f': 'store door top', 'F': 'store door', '~': 'store ledge',
    // signs: SALOON, BANK, JAIL
    'S': 'SALOON sign 1', 'A': 'SALOON sign 2', 'O': 'SALOON sign 3', 'N': 'SALOON sign 4',
    'B': 'BANK sign 1', 'Q': 'BANK sign 2', 'K': 'BANK sign 3',
    'J': 'JAIL sign 1', 'I': 'JAIL sign 2', 'L': 'JAIL sign 3'
};

// A town level's map: segments of 10 rows (each padded with sky to its widest
// row) side by side, then a row of sand and a row of dirt along the bottom.
SG.street = function (segments) {
    var rows = ['', '', '', '', '', '', '', '', '', ''];
    segments.forEach(function (s, n) {
        var r = s.replace(/^\n/, '').replace(/\n\s*$/, '').split('\n').map(function (x) { return x.trim(); });
        if (r.length !== 10) throw new Error('Segment ' + (n + 1) + ' has ' + r.length + ' rows instead of 10');
        var w = Math.max.apply(null, r.map(function (x) { return x.length; }));
        r.forEach(function (x, y) { rows[y] += x + new Array(w - x.length + 1).join('.'); });
    });
    var w = rows[0].length;
    return rows.concat([new Array(w + 1).join('='), new Array(w + 1).join('#')]).join('\n');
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
// a bumped box turns into 'box used'; the items boxes give: an extra life, the power-up, 1000 points
SG.blocks = { used: 'box used', items: ['canteen', 'star', 'money bag'], powerShoot: false };
// sound effects that differ from the editor's (by event number, SFX_* in src/level_format.inc)
SG.sounds = {
    6: { wave: 128, attack: 0, decay: 8, sustain: 0, release: 0, pitch: 0x1c00, slide: -0x100, pulse: 128, length: 3, stepAt: 0, step: 0 }  // shot: a gunshot
};
