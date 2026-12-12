// town.js - Sundown Gulch: the Town tile set (Main Street): wooden buildings,
// signs, crates, strongboxes, pickups and the jail, under an orange sky.
// make.js turns it into one of the project's tile sets (see its notes).
var SG = window.SG || (window.SG = {});
SG.tileSets = SG.tileSets || [];

(function () {
// ---- tiles -------------------------------------------------------------------------
// 16 rows of 8 double-wide pixels:  .  sky   b  brown   k  black   Y  the tile's colour
// colour: the tile's own colour (0-7), or one for each quarter [tl, tr, bl, br]
// attr: what touching it does: '' (nothing), solid, oneway (a platform), coin, goal,
//   block:<item> (bumped from below: coin, life, power, bonus, heart, ammo), pickup:<item>;
//   or one for each quarter
var P = SG.parts, rep = P.rep;
var RED = P.C.RED, WHITE = P.C.WHITE, YELLOW = P.C.YELLOW, CYAN = P.C.CYAN, PURPLE = P.C.PURPLE, GREEN = P.C.GREEN;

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
// a sign tile: two letters on a board (the top half), the wall below
function sign(two) {
    return P.board(two).concat(['bbbbbbbb'], WALL);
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
    return P.pairs(word).map(function (two, i) {
        return { name: word + ' sign ' + (i + 1), colour: [YELLOW, YELLOW, wall, wall], rows: sign(two) };
    });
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

var TILES = [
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
    // (the coin, the strongboxes and the pickups are added below: common.js)
    // the jail's door: reaching it rescues the prisoner and ends the level
    { name: 'jail door top', colour: WHITE, attr: 'locked', rows: ['YYYkYYYk', 'YYYkYYYk', 'bbbbbbbb'].concat(
        rep('bkbkkbkb', 5), ['bbbbbbbb'], rep('bkbkkbkb', 7)) },
    { name: 'jail door', colour: WHITE, attr: 'locked', rows: [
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
    { name: 'cactus', colour: GREEN, rows: P.CACTUS },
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
    .concat(P.basics({ coin: YELLOW, box: YELLOW, canteen: CYAN, star: YELLOW, bag: YELLOW }))
    .concat(building('saloon', RED), building('bank', WHITE), building('store', YELLOW))
    .concat(signTiles('SALOON', RED), signTiles('BANK', WHITE), signTiles('JAIL', WHITE));

SG.tileSets.push({
    name: 'Town',
    // the characters' colours: background, shared colour 1 (b), shared colour 2 (k)
    colours: {
        border: 0,          // black
        background: 8,      // orange: the sky at sundown
        mc1: 9,             // b  brown: wood and earth
        mc2: 0              // k  black: outlines
    },
    tiles: TILES,
    // a bumped box turns into 'box used'; the items boxes give: an extra life, the power-up, 1000 points
    blocks: P.BLOCKS,
    // what each symbol in a map is
    symbols: SG.symbolsFor({
        '.': 'sky', '=': 'sand', '#': 'dirt', 'X': 'crate',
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
    })
});


// A town level's map: segments of 10 rows (each padded with sky to its widest
// row) side by side, then a row of sand and a row of dirt along the bottom.
SG.street = function (segments) { return SG.joinSegments(10, '.', segments, ['=', '#']); };
})();
