// hideout.js - Sundown Gulch: the Hideout tile set (the gang's hideout, at
// sundown): grass and earth, log cabins with lit windows, a watchtower,
// campfires, barrels, and the cabin where the banker is held. make.js turns it
// into one of the project's tile sets.
// 16 rows of 8 double-wide pixels:  .  sky (red)   b  brown   k  black
//   Y  the tile's own colour
var SG = window.SG || (window.SG = {});
SG.tileSets = SG.tileSets || [];

(function () {
var P = SG.parts, rep = P.rep, flip = P.flip;
var RED = P.C.RED, WHITE = P.C.WHITE, YELLOW = P.C.YELLOW, CYAN = P.C.CYAN, PURPLE = P.C.PURPLE, GREEN = P.C.GREEN;

var EARTH = ['bbbbbbbb', 'bkbbbbbb', 'bbbbbkbb', 'bbbbbbbb', 'bbbkbbbb', 'bbbbbbbb', 'kbbbbbkb', 'bbbbbbbb'];
var GRASS = ['.Y...Y..', 'YY.Y.YY.', 'YYYYYYYY', 'YkYYYkYY', 'bbkbbbbb', 'bbbbbbkb', 'bbbbbbbb', 'bkbbbbbb'];
function leftEdge(rows) { return rows.map(function (r) { return 'k' + r.substr(1); }); }
function rightEdge(rows) { return rows.map(function (r) { return r.substr(0, 7) + 'k'; }); }
var GRASS_LEFT = ['........', '.Y.Y.YY.', 'kYYYYYYY', 'kkYYYkYY', 'kbkbbbbb', 'kbbbbbkb', 'kbbbbbbb', 'kkbbbbbb'];
var GROUND = [GREEN, GREEN, RED, RED];
// logs, four rows each
var LOGS = rep(['bbbbbbbb', 'bbbYbbbb', 'bbbbbbbb', 'kkkkkkkk'], 4).reduce(function (a, b) { return a.concat(b); }, []);
var WINDOW = ['bbbbbbbb', 'bbbYbbbb', 'kkkkkkkk', 'kYYkYYkb', 'kYYkYYkb', 'kkkkkkkb', 'kYYkYYkb', 'kYYkYYkb',
              'kkkkkkkk', 'bbbbbbbb', 'bbbbbYbb', 'bbbbbbbb', 'kkkkkkkk', 'bbbbbbbb', 'bYbbbbbb', 'kkkkkkkk'];
// a roof of shingles to stand on
var ROOF = ['kkkkkkkk', 'bkbbkbbk', 'kbbkbbkb', 'kkkkkkkk', 'bbkbbkbb', 'kkkkkkkk'];
var ROOF_LEFT = ['..kkkkkk', '.kbbkbbk', 'kbbkbbkb', 'kkkkkkkk', '..kbbkbb', '...kkkkk'];
var DOOR_TOP = ['bbbbbbbb', 'bbbYbbbb', 'kkkkkkkk'].concat(rep('kbbkbbbk', 13));
var DOOR = rep('kbbkbbbk', 6).concat(['kbbkbYYk', 'kbbkbYYk'], rep('kbbkbbbk', 7), ['kkkkkkkk']);
var FIRE = [
    rep('........', 4).concat(['...Y....', '..YY..Y.', '..YYY.Y.', '.YYYYYY.', '.YYbYYY.', '.YbbbYY.', 'kbYbbYbk', 'bkbkkbkb', '.bkbbkb.', '........', '........', '........']),
    rep('........', 4).concat(['....Y...', '.Y..YY..', '.Y.YYY..', '.YYYYYY.', '.YYYbYY.', '.YYbbbY.', 'kbYbbYbk', 'bkbkkbkb', '.bkbbkb.', '........', '........', '........'])
];
// the sun going down behind the hills, 2 tiles wide
var SUN = [];
for (var r = 0; r < 16; r++) {
    var w = Math.round(Math.sqrt(Math.max(0, 64 - Math.pow(16 - r - 0.5, 2) / 4)));
    var row = rep('.', 8 - w).join('') + rep('Y', w).join('');
    if (r === 9 || r === 12 || r === 14) row = '........';
    SUN.push(row);
}
// KEEP OUT on a board, with its posts
var SIGN = P.pairs('KEEP OUT').map(function (two, i, all) {
    var post = i === 0 || i === all.length - 1 ? '...kk...' : '........';
    return { name: 'KEEP OUT sign ' + (i + 1), colour: [YELLOW, YELLOW, YELLOW, YELLOW],
             rows: P.board(two, 'kkkkkkkk').concat(['kkkkkkkk'], rep(post, 8)) };
});

var TILES = [
    { name: 'sky', colour: 0, rows: P.EMPTY },
    { name: 'grass', colour: GROUND, attr: 'solid', rows: GRASS.concat(EARTH) },
    { name: 'grass left', colour: GROUND, attr: 'solid', rows: GRASS_LEFT.concat(leftEdge(EARTH)) },
    { name: 'grass right', colour: GROUND, attr: 'solid', rows: flip(GRASS_LEFT).concat(rightEdge(EARTH)) },
    { name: 'earth', colour: RED, attr: 'solid', rows: EARTH.concat(EARTH) },
    { name: 'earth left', colour: RED, attr: 'solid', rows: leftEdge(EARTH.concat(EARTH)) },
    { name: 'earth right', colour: RED, attr: 'solid', rows: rightEdge(EARTH.concat(EARTH)) },
    // cabins
    { name: 'logs', colour: YELLOW, rows: LOGS },
    { name: 'window', colour: YELLOW, rows: WINDOW },
    { name: 'roof', colour: RED, attr: ['oneway', 'oneway', '', ''], rows: ROOF.concat(['bbbbbbbb', 'bbbYbbbb'], LOGS.slice(0, 8)) },
    { name: 'roof left', colour: RED, attr: ['oneway', 'oneway', '', ''], rows: ROOF_LEFT.concat(rep('........', 10)) },
    { name: 'roof right', colour: RED, attr: ['oneway', 'oneway', '', ''], rows: flip(ROOF_LEFT).concat(rep('........', 10)) },
    // the cabin the banker is held in: reaching its door frees him and ends the game
    { name: 'door top', colour: YELLOW, attr: 'locked', rows: DOOR_TOP },
    { name: 'door', colour: YELLOW, attr: 'locked', rows: DOOR },
    // the watchtower: a platform on props
    { name: 'tower', colour: YELLOW, attr: ['oneway', 'oneway', '', ''],
      rows: ['kkkkkkkk', 'bbbbbbbb', 'bYbbbYbb', 'kkkkkkkk', '.kb..kb.', '.kb..kb.', '.kb..kb.', '.kb..kb.'].concat(rep('.kb..kb.', 8)) },
    { name: 'tower rail', colour: YELLOW, rows: rep('........', 8).concat(['kkkkkkkk', 'bbbbbbbb', '.k...k..', '.k...k..', '.k...k..', '.k...k..', '.k...k..', '.k...k..']) },
    { name: 'tower legs', colour: YELLOW, rows: rep('.kb..kb.', 16) },
    { name: 'campfire', colour: YELLOW, delay: 5, frames: FIRE },
    { name: 'barrel', colour: YELLOW, attr: 'solid', rows: [
        '..kkkk..',
        '.kbbbbk.',
        'kkkkkkkk',
        'kbbbbbbk',
        'kbYbbbbk',
        'kbYbbbbk',
        'kkkkkkkk',
        'kbbbbbbk',
        'kbYbbbbk',
        'kbYbbbbk',
        'kbbbbbbk',
        'kkkkkkkk',
        'kbbbbbbk',
        '.kbbbbk.',
        '.kkkkkk.',
        '........'] },
    { name: 'fence', colour: YELLOW, rows: rep('........', 8).concat(['bbbbbbbb', 'kkkkkkkk', '.bk..bk.', '.bk..bk.', 'bbbbbbbb', 'kkkkkkkk', '.bk..bk.', '.bk..bk.']) },
    { name: 'cactus', colour: GREEN, rows: P.CACTUS },
    { name: 'sun left', colour: YELLOW, rows: SUN },
    { name: 'sun right', colour: YELLOW, rows: flip(SUN) },
    { name: 'cloud left', colour: PURPLE, rows: rep('........', 4).concat(['......YY', '...YYYYY', '.YYYYYYY', '....YYYY'], rep('........', 8)) },
    { name: 'cloud', colour: PURPLE, rows: rep('........', 4).concat(['YYYYYYYY', 'YYYYYYYY', 'YYYYYYYY', 'YYYYYYYY'], rep('........', 8)) },
    { name: 'cloud right', colour: PURPLE, rows: rep('........', 4).concat(['YY......', 'YYYYY...', 'YYYYYY..', 'YYY.....'], rep('........', 8)) }
].concat(SIGN, P.basics({ coin: YELLOW, box: YELLOW, canteen: CYAN, star: YELLOW, bag: YELLOW, heart: WHITE }));   // (a red heart would vanish in the red sky)

SG.tileSets.push({
    name: 'Hideout',
    colours: {
        border: 0,          // black
        background: 2,      // red: the sky at sundown
        mc1: 9,             // b  brown: wood, earth
        mc2: 0              // k  black: outlines
    },
    tiles: TILES,
    blocks: P.BLOCKS,
    symbols: SG.symbolsFor({
        '.': 'sky', '=': 'grass', '<': 'grass left', '>': 'grass right',
        '#': 'earth', '[': 'earth left', ']': 'earth right',
        'w': 'logs', 'W': 'window', '-': 'roof', '/': 'roof left', ';': 'roof right',
        'd': 'door top', 'D': 'door',
        '_': 'tower', '~': 'tower rail', '|': 'tower legs',
        'f': 'campfire', 'O': 'barrel', 'n': 'fence', 'C': 'cactus',
        'o': 'sun left', 'p': 'sun right', '(': 'cloud left', ':': 'cloud', ')': 'cloud right',
        'K': 'KEEP OUT sign 1', 'E': 'KEEP OUT sign 2', 'P': 'KEEP OUT sign 3', 'U': 'KEEP OUT sign 4', 'T': 'KEEP OUT sign 5'
    })
});
})();
