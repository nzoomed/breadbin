// canyon.js - Sundown Gulch: the Canyon tile set (Red Rock Canyon): red rock,
// ledges, rope bridges over chasms, mesas far off, and the stolen stagecoach.
// make.js turns it into one of the project's tile sets (see its notes).
// 16 rows of 8 double-wide pixels:  .  sky (light blue)   b  orange   k  brown
//   Y  the tile's own colour
var SG = window.SG || (window.SG = {});
SG.tileSets = SG.tileSets || [];

(function () {
var P = SG.parts, rep = P.rep, flip = P.flip;
var RED = P.C.RED, WHITE = P.C.WHITE, YELLOW = P.C.YELLOW, CYAN = P.C.CYAN, PURPLE = P.C.PURPLE, GREEN = P.C.GREEN;

// red rock: orange with brown layers and red grains, 8 rows
var ROCK = [
    'bbbbbbbb',
    'bbbYbbbb',
    'bbbbbbbb',
    'kkkkbkkk',
    'bbbbbbbb',
    'bbbbbbYb',
    'Ybbbbbbb',
    'kkbkkkkk'
];
// its sunlit top (yellow), 8 rows
var TOP = [
    'YYYYYYYY',
    'YYbYYYYY',
    'bYYbbYYb',
    'bbbbbbbb',
    'kbbbbkbb',
    'bbbbbbbb',
    'bbbYbbbb',
    'kkkkbkkk'
];
function leftEdge(rows) { return rows.map(function (r) { return 'k' + r.substr(1); }); }
function rightEdge(rows) { return rows.map(function (r) { return r.substr(0, 7) + 'k'; }); }
var TOP_LEFT = ['..YYYYYY', '.YYbYYYY', 'kYYbbYYb', 'kbbbbbbb', 'kbbbbkbb', 'kbbbbbbb', 'kbbYbbbb', 'kkkkbkkk'];
var TOP_RIGHT = flip(TOP_LEFT);
var ROCK_TOP = [YELLOW, YELLOW, RED, RED];

// a mesa far off (purple): its slopes are 45 degrees
var SLOPE = [];
for (var r = 0; r < 16; r++) { var n = Math.ceil((r + 1) / 2); SLOPE.push(rep('.', 8 - n).join('') + rep('Y', n).join('')); }

var WHEEL = ['..kkkk..', '.kYbbYk.', 'kYkbbkYk', 'kbbkkbbk', 'kbbkkbbk', 'kYkbbkYk', '.kYbbYk.', '..kkkk..'];
var COACH_LEFT = [
    '........',
    '........',
    '.kkkkkkk',
    '.kbbbbbb',
    'kkkkkkkk',
    'kYYYYYYY',
    'kYbbbbbb',
    'kYbYYYYY',
    'kYbYYYYY',
    'kYbYYYYY',
    'kYbYYYYY',
    'kYbYYYYY',
    'kYbbbbbb',
    'kYYYYYYY',
    'kkkkkkkk',
    '.kbbbbbb'
];
var COACH_MIDDLE = [
    '........',
    '........',
    'kkkkkkkk',
    'bbbbbbbb',
    'kkkkkkkk',
    'YYYYYYYY',
    'bbbbbbbb',
    'YkkkkkkY',
    'Yk....kY',
    'Yk....kY',
    'Yk....kY',
    'YkkkkkkY',
    'bbbbbbbb',
    'YYYYYYYY',
    'kkkkkkkk',
    'bbbbbbbb'
];
var UNDER_LEFT = ['kkkkkkkk', '..kbbk..', '...kk...', '...kk...', '...kk...', '...kk...', '...kk...', '...kk...'].concat(WHEEL);
var UNDER_MIDDLE = ['kkkkkkkk', 'bbbbbbbb', 'k......k'].concat(rep('........', 13));

var TILES = [
    { name: 'sky', colour: 0, rows: P.EMPTY },
    { name: 'rock top', colour: ROCK_TOP, attr: 'solid', rows: TOP.concat(ROCK) },
    { name: 'rock top left', colour: ROCK_TOP, attr: 'solid', rows: TOP_LEFT.concat(leftEdge(ROCK)) },
    { name: 'rock top right', colour: ROCK_TOP, attr: 'solid', rows: TOP_RIGHT.concat(rightEdge(ROCK)) },
    { name: 'rock', colour: RED, attr: 'solid', rows: ROCK.concat(ROCK) },
    { name: 'rock left', colour: RED, attr: 'solid', rows: leftEdge(ROCK.concat(ROCK)) },
    { name: 'rock right', colour: RED, attr: 'solid', rows: rightEdge(ROCK.concat(ROCK)) },
    // a ledge of rock to stand on (from below the sheriff jumps through it)
    { name: 'ledge', colour: YELLOW, attr: ['oneway', 'oneway', '', ''],
      rows: ['YYYYYYYY', 'bYYbbYYb', 'bbbbbbbb', 'kbbbkbbk', '.kbbbbk.', '..kbbk..', '...kk...', '........'].concat(rep('........', 8)) },
    // a rope bridge: planks to stand on, the rope above them, the posts at its ends
    { name: 'bridge', colour: YELLOW, attr: ['oneway', 'oneway', '', ''],
      rows: ['bkbbbkbb', 'bkbbbkbb', 'kkkkkkkk'].concat(rep('........', 13)) },
    { name: 'bridge rope', colour: YELLOW, rows: rep('........', 9).concat(['kkkkkkkk', '.k...k..', '.k...k..', '.k...k..', '.k...k..', '.k...k..', '.k...k..']) },
    { name: 'bridge post', colour: YELLOW, rows: rep('........', 6).concat(['..kkkk..'], rep('..kbbk..', 2), ['..kbbkkk'], rep('..kbbk..', 6)) },
    // far off
    { name: 'mesa top', colour: PURPLE, rows: rep('........', 8).concat(rep('YYYYYYYY', 8)) },
    { name: 'mesa', colour: PURPLE, rows: rep('YYYYYYYY', 16) },
    { name: 'mesa left', colour: PURPLE, rows: SLOPE },
    { name: 'mesa right', colour: PURPLE, rows: flip(SLOPE) },
    { name: 'cloud left', colour: WHITE, rows: rep('........', 4).concat(['......YY', '...YYYYY', '.YYYYYYY', '....YYYY'], rep('........', 8)) },
    { name: 'cloud', colour: WHITE, rows: rep('........', 4).concat(['YYYYYYYY', 'YYYYYYYY', 'YYYYYYYY', 'YYYYYYYY'], rep('........', 8)) },
    { name: 'cloud right', colour: WHITE, rows: rep('........', 4).concat(['YY......', 'YYYYY...', 'YYYYYY..', 'YYY.....'], rep('........', 8)) },
    // near
    { name: 'cactus', colour: GREEN, rows: P.CACTUS },
    { name: 'skull', colour: WHITE, rows: rep('........', 8).concat(['kY....Yk', '.YY..YY.', '..YYYY..', '.YkYYkY.', '..YYYY..', '..YYYY..', '...kk...', '........']) },
    { name: 'boulder', colour: RED, attr: 'solid', rows: [
        '...kkk..',
        '..kbbbk.',
        '.kbYbbbk',
        '.kbYbbbk',
        'kbbbbbbk',
        'kbbbbbbk',
        'kbbbbbbk',
        'kbbbbbkk',
        'kbbbbbbk',
        'kbbbbbkk',
        'kbbbbkbk',
        'kbbbbbbk',
        '.kbbbbkk',
        '.kkbbkk.',
        '.kkkkkk.',
        '..kkkk..'] },
    // the stolen stagecoach, 3 x 2 tiles: reaching it frees its driver and ends the level
    { name: 'coach left', colour: RED, attr: 'locked', rows: COACH_LEFT },
    { name: 'coach', colour: RED, attr: 'locked', rows: COACH_MIDDLE },
    { name: 'coach right', colour: RED, attr: 'locked', rows: flip(COACH_LEFT) },
    { name: 'coach wheel left', colour: [RED, RED, YELLOW, YELLOW], attr: 'locked', rows: UNDER_LEFT },
    { name: 'coach under', colour: RED, attr: 'locked', rows: UNDER_MIDDLE },
    { name: 'coach wheel right', colour: [RED, RED, YELLOW, YELLOW], attr: 'locked', rows: flip(UNDER_LEFT) }
].concat(P.basics({ coin: YELLOW, box: YELLOW, canteen: CYAN, star: YELLOW, bag: YELLOW }));

SG.tileSets.push({
    name: 'Canyon',
    colours: {
        border: 0,          // black
        background: 14,     // light blue: a clear morning sky
        mc1: 8,             // b  orange: the rock
        mc2: 9              // k  brown: its layers, outlines
    },
    tiles: TILES,
    blocks: P.BLOCKS,
    symbols: SG.symbolsFor({
        '.': 'sky', '=': 'rock top', '<': 'rock top left', '>': 'rock top right',
        '#': 'rock', '[': 'rock left', ']': 'rock right', '_': 'ledge',
        '-': 'bridge', '~': 'bridge rope', '|': 'bridge post',
        'M': 'mesa top', 'B': 'mesa', 'L': 'mesa left', 'R': 'mesa right',
        '(': 'cloud left', ':': 'cloud', ')': 'cloud right',
        'C': 'cactus', 'K': 'skull', 'O': 'boulder',
        'T': 'coach left', 'U': 'coach', 'V': 'coach right',
        'W': 'coach wheel left', 'X': 'coach under', 'Y': 'coach wheel right'
    })
});
})();
