// mine.js - Sundown Gulch: the Mine tile set (the Silver Mine): earth and silver
// veins, timber props and beams, rails and ore carts, lanterns, and the gate the
// miners are held behind. make.js turns it into one of the project's tile sets.
// 16 rows of 8 double-wide pixels:  .  the tunnel (dark grey)   b  brown   k  black
//   Y  the tile's own colour
var SG = window.SG || (window.SG = {});
SG.tileSets = SG.tileSets || [];

(function () {
var P = SG.parts, rep = P.rep, flip = P.flip;
var RED = P.C.RED, WHITE = P.C.WHITE, YELLOW = P.C.YELLOW, CYAN = P.C.CYAN;

// earth: brown with black grains and red stones, 8 rows
var EARTH = [
    'bbbbbbbb',
    'bkbbbbbb',
    'bbbbbkbb',
    'bbYbbbbb',
    'bbbbbbbb',
    'bbbbbbkb',
    'kbbbbbbb',
    'bbbkbYbb'
];
var EARTH16 = EARTH.concat(EARTH);
var TOP = ['kkkkkkkk', 'bbbbbbbb'].concat(EARTH.slice(2));
function leftEdge(rows) { return rows.map(function (r) { return 'k' + r.substr(1); }); }
function rightEdge(rows) { return rows.map(function (r) { return r.substr(0, 7) + 'k'; }); }
var TOP_LEFT = ['.kkkkkkk', 'kbbbbbbb'].concat(leftEdge(EARTH.slice(2)));
// silver in the rock
var SILVER = ['bbbbbbbb', 'bkbbYbbb', 'bbbYYYbb', 'bbbbYbkb', 'bbbbbbbb', 'bYbbbbbb', 'kYYbbbbb', 'bbYkbbbb'];
// a timber beam (to stand on) and a prop
var BEAM = ['kkkkkkkk', 'bbbbbbbb', 'bYbbbYbb', 'bbbbbbbb', 'kkkkkkkk'];
var PROP = '..kbYk..';
var LANTERN = ['...kk...', '...kk...', '...kk...', '..kkkk..'];
var BARS = 'bk.kk.kb';

var TILES = [
    { name: 'tunnel', colour: 0, rows: P.EMPTY },
    { name: 'earth', colour: RED, attr: 'solid', rows: EARTH16 },
    { name: 'earth top', colour: RED, attr: 'solid', rows: TOP.concat(EARTH) },
    { name: 'earth top left', colour: RED, attr: 'solid', rows: TOP_LEFT.concat(leftEdge(EARTH)) },
    { name: 'earth top right', colour: RED, attr: 'solid', rows: flip(TOP_LEFT).concat(rightEdge(EARTH)) },
    { name: 'earth left', colour: RED, attr: 'solid', rows: leftEdge(EARTH16) },
    { name: 'earth right', colour: RED, attr: 'solid', rows: rightEdge(EARTH16) },
    // the tunnel's roof: earth with its lower edge
    { name: 'roof', colour: RED, attr: 'solid', rows: EARTH.concat(EARTH.slice(0, 6), ['bkbbbbkb', 'kkkkkkkk']) },
    { name: 'silver', colour: WHITE, attr: 'solid', rows: SILVER.concat(EARTH) },
    // drips of rock hanging from the roof
    { name: 'drips', colour: RED, rows: ['bbbbbbbb', 'kbbkkbbk', '.kbk.kb.', '.kb..kb.', '.kb...k.', '..k...k.', '..k.....', '........'].concat(rep('........', 8)) },
    { name: 'beam', colour: YELLOW, attr: ['oneway', 'oneway', '', ''], rows: BEAM.concat(rep('........', 11)) },
    { name: 'beam on prop', colour: YELLOW, attr: ['oneway', 'oneway', '', ''], rows: BEAM.concat(rep(PROP, 11)) },
    { name: 'prop', colour: YELLOW, rows: rep(PROP, 16) },
    { name: 'rails', colour: WHITE, rows: rep('........', 12).concat(['YYYYYYYY', 'kbkkkbkk', '.b...b..', '........']) },
    // an ore cart full of silver, 2 tiles wide
    { name: 'cart left', colour: WHITE, attr: 'solid', rows: [
        '........',
        '........',
        '....YY.Y',
        '..YYYYYY',
        'kkkkkkkk',
        'kbbbbbbb',
        'kbkbbbbb',
        'kbbbbbbb',
        'kkkkkkkk',
        'kbbbbbbb',
        'kbkbbbbb',
        'kkkkkkkk',
        '..kYYk..',
        '.kY..Yk.',
        '.kY..Yk.',
        '..kYYk..'] },
    { name: 'cart right', colour: WHITE, attr: 'solid', rows: null },
    // a lantern on the roof, flickering
    { name: 'lantern', colour: YELLOW, delay: 9, frames: [
        LANTERN.concat(['.kYYYYk.', '.kYbYYk.', '.kYYYYk.', '..kkkk..'], rep('........', 8)),
        LANTERN.concat(['YkYYYYkY', '.kYYbYk.', 'YkYYYYkY', '..kkkk..'], rep('........', 8))] },
    { name: 'crate', colour: RED, attr: 'solid', rows: [
        'kkkkkkkk',
        'kYYYYYYk',
        'kkkkkkkk',
        'kbbbbbbk',
        'kbYYYYbk',
        'kbbYYbbk',
        'kbbYYbbk',
        'kbbYYbbk',
        'kbbYYbbk',
        'kbbbbbbk',
        'kbbbbbbk',
        'kkkkkkkk',
        'kYYYYYYk',
        'kkkkkkkk',
        'kYYYYYYk',
        'kkkkkkkk'] },
    // the gate the miners are held behind: reaching it frees them and ends the level
    { name: 'gate top', colour: YELLOW, attr: 'locked', rows: ['kkkkkkkk', 'bbbbbbbb', 'bYbbbbYb', 'bbbbbbbb', 'kkkkkkkk'].concat(rep(BARS, 11)) },
    { name: 'gate', colour: YELLOW, attr: 'locked', rows: rep(BARS, 6).concat(['bkkkkkkb', 'bbbbbbbb'], rep(BARS, 6), ['kkkkkkkk', 'bbbbbbbb']) }
].concat(P.basics({ coin: YELLOW, box: YELLOW, canteen: CYAN, star: YELLOW, bag: WHITE }));
TILES.forEach(function (t, i) { if (t.rows === null) t.rows = flip(TILES[i - 1].rows); });

SG.tileSets.push({
    name: 'Mine',
    colours: {
        border: 0,          // black
        background: 11,     // dark grey: the tunnels
        mc1: 9,             // b  brown: earth, timber
        mc2: 0              // k  black: outlines
    },
    tiles: TILES,
    blocks: P.BLOCKS,
    symbols: SG.symbolsFor({
        '.': 'tunnel', '#': 'earth', '=': 'earth top', '<': 'earth top left', '>': 'earth top right',
        '[': 'earth left', ']': 'earth right', '-': 'roof', 'S': 'silver', 'V': 'drips',
        '_': 'beam', 'T': 'beam on prop', '|': 'prop', 'r': 'rails', 'C': 'cart left', 'D': 'cart right',
        'l': 'lantern', 'X': 'crate', 'G': 'gate top', 'H': 'gate'
    })
});
})();
