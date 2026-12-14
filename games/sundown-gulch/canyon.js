// canyon.js - Sundown Gulch: the Canyon tile set (Red Rock Canyon), at sundown as in
// the title picture: layered red rock, timber lookouts, rope bridges over chasms, purple
// buttes far off under a banded sky, and the stolen stagecoach.
// make.js turns it into one of the project's tile sets (see its notes).
// 16 rows of 8 double-wide pixels:  .  sky (pink)   b  orange   k  brown
//   Y  the tile's own colour
// The rock and the backdrop are painted here as big pictures and cut into tiles;
// SG.canyon says which tile goes where, so level2.js only draws where rock is (#).
var SG = window.SG || (window.SG = {});
SG.tileSets = SG.tileSets || [];

(function () {
var P = SG.parts, rep = P.rep, flip = P.flip;
var BLACK = P.C.BLACK, RED = P.C.RED, WHITE = P.C.WHITE, YELLOW = P.C.YELLOW, CYAN = P.C.CYAN, PURPLE = P.C.PURPLE,
    GREEN = P.C.GREEN, BLUE = P.C.BLUE;

// ---- rock: layers of uneven thickness, 4 tiles wide and 2 high, then again ------------
var RW = 32, RH = 32;
var LAYERS = [3, 5, 2, 7, 4, 3, 6, 2];       // rows of each layer (32 together)
var WAVE = [0, 0, 1, 1, 1, 2, 2, 1, 1, 0, 0, 0, -1, -1, 0, 0, 0, 1, 1, 0, 0, -1, -1, -2, -2, -1, -1, 0, 0, 0, 1, 0];
var CRACKS = [[5, 2, 9], [6, 9, 14], [13, 17, 24], [12, 24, 29], [20, 6, 12], [21, 12, 17], [27, 19, 30], [28, 29, 32]];  // x, rows from, to
function rockPixel(x, y) {
    x = (x % RW + RW) % RW; y = (y % RH + RH) % RH;
    var i, w = ((y + WAVE[x]) % RH + RH) % RH, n = 0;
    for (i = 0; i < CRACKS.length; i++) if (x === CRACKS[i][0] && y >= CRACKS[i][1] && y < CRACKS[i][2]) return 'k';
    while (w >= LAYERS[n]) { w -= LAYERS[n]; n++; }
    if (w === LAYERS[n] - 1) return (x * 5 + n * 7) % 11 < 8 ? 'k' : 'b';       // the shadow under each layer, broken here and there
    if (n % 3 === 1) return (x + y * 3 + n) % 5 === 0 ? 'b' : 'Y';              // a red layer, grained
    if (n % 3 === 2 && w === 0) return 'b';
    return (x * 7 + y * 11) % 23 === 0 ? 'Y' : (x * 3 + y * 13) % 29 === 0 ? 'k' : 'b';
}
// how far the rock's side is cut in at each row (pixels)
var CUT = [0, 0, 1, 1, 0, 0, 0, 1, 2, 1, 1, 0, 0, 1, 1, 0];
// a tile of rock at place cx, cy (tiles); sides: 'l' open on the left, 'r' on the right; top: open above
function rock(cx, cy, sides, top) {
    var rows = [];
    for (var y = 0; y < 16; y++) {
        var s = '';
        for (var x = 0; x < 8; x++) {
            var c = rockPixel(cx * 8 + x, cy * 16 + y), l = CUT[y], r = CUT[15 - y];
            if (top) {                                          // a sunlit crust, uneven below
                var deep = 2 + [1, 0, 1, 2, 1, 0, 0, 1][(x + cx * 3) & 7];
                if (y < deep) c = y === 1 && (x * 3 + cx) % 7 === 0 ? 'b' : 'Y';
                else if (y === deep) c = 'b';
                else if (y < 8) c = y === 6 ? ((x + cx) % 5 ? 'k' : 'b') : 'b';
                if (y < 3) { l = 2 - y; r = 2 - y; }
            }
            if (sides.indexOf('l') >= 0) { if (x < l) c = '.'; else if (x === l) c = 'k'; }
            if (sides.indexOf('r') >= 0) { if (x > 7 - r) c = '.'; else if (x >= 7 - r - 1 && x <= 7 - r) c = 'k'; }
            s += c;
        }
        rows.push(s);
    }
    return rows;
}
var ROCK = [];
var TOP_COLOURS = [YELLOW, YELLOW, RED, RED];
['', 'l', 'r', 'lr'].forEach(function (s) {
    for (var x = 0; x < (s ? 1 : 4); x++) {
        ROCK.push({ name: 'top' + s + x, colour: TOP_COLOURS, attr: 'solid', rows: rock(x, 0, s, true) });
        for (var y = 0; y < 2; y++) ROCK.push({ name: 'rock' + s + x + y, colour: RED, attr: 'solid', rows: rock(x, y, s, false) });
    }
});
// a shelf of rock growing out of a cliff on its left: the inner tile, the outer one (from below he jumps through it)
var SHELF_IN = ['YYYYYYYY', 'YbYYYYbY', 'bbbbbbbb', 'bbkbbbbk', 'kbbbbkbb', 'bbbbbbbk', 'bkbbbkk.', 'bbbkkk..', 'bbkk....', 'bkk.....', 'kk......', 'k.......'].concat(rep('........', 4));
var SHELF_OUT = ['YYYYYYY.', 'YYbYYYYk', 'bbbbbbkk', 'kbbbkkk.', 'bbkkk...', 'kkk.....'].concat(rep('........', 10));

// ---- the backdrop: the sky from night to sundown, and buttes far off -------------------
// purple stripes that thin out downwards
function stripes(from) {
    var rows = [];
    for (var y = 0; y < 16; y++) { var n = from + y; rows.push(n < 7 || [8, 9, 10, 11, 13, 14, 16, 17, 20, 23, 27].indexOf(n) >= 0 ? 'YYYYYYYY' : '........'); }
    return rows;
}
var NIGHT = rep('YYYYYYYY', 16);
var WISP = NIGHT.slice(); WISP[6] = 'YYYY..YY'; WISP[7] = 'YY......'; WISP[8] = '........'; WISP[9] = 'YYY...YY';
var WISP2 = NIGHT.slice(); WISP2[7] = '..YYYYYY'; WISP2[8] = '....YYYY'; WISP2[9] = '.YYYYYYY';
// a butte: steep walls (lit on the left), a flat top, a foot of fallen rock
function wall(rows, left) {
    return rows.map(function (r, y) {
        var cut = [1, 1, 2, 1, 1, 1, 2, 2, 1, 1, 1, 2, 1, 1, 2, 1][y];
        return left ? rep('.', cut).join('') + r.substr(cut) : r.substr(0, 8 - cut) + rep('.', cut).join('');
    });
}
var BUTTE = rep('YYYYYYYY', 16).map(function (r, y) { return y === 5 ? 'YYYY..YY' : y === 6 ? 'Y..YYYYY' : y === 13 ? '...YYY..' : r; });
var BUTTE_CRACKED = BUTTE.map(function (r, y) { return y % 8 < 6 ? r.substr(0, 3) + 'k' + r.substr(4, 2) + (y % 4 ? 'k' : 'Y') + r.substr(7) : r; });
var BUTTE_TOP = rep('........', 3).concat(['YY.YYYYY', 'YYYYYYYY', 'YYYYYYYY', '.YYYY..Y'], rep('YYYYYYYY', 9));
var FOOT = [];
for (var r = 0; r < 16; r++) { var n = Math.ceil((r + 1) / 2); FOOT.push(rep('.', 8 - n).join('') + rep('Y', n).join('')); }
var HILL = rep('........', 9).concat(['...YYY..', '.YYYYYYY'], rep('YYYYYYYY', 5));
function b(name, rows, colour) { return { name: name, colour: colour === undefined ? PURPLE : colour, rows: rows }; }
var BACK = [
    b('night', NIGHT, BLUE), b('wisp', WISP, BLUE), b('wisp end', WISP2, BLUE),
    b('dusk 1', stripes(0)), b('dusk 2', stripes(16)),
    b('butte', BUTTE), b('butte cracked', BUTTE_CRACKED), b('butte top', BUTTE_TOP),
    b('butte left', wall(BUTTE, true)), b('butte right', wall(BUTTE, false)),
    b('butte top left', wall(BUTTE_TOP, true)), b('butte top right', wall(BUTTE_TOP, false)),
    b('foot left', FOOT), b('foot right', flip(FOOT)), b('hill', HILL),
    // down a chasm
    b('deep 1', stripes(3).reverse()), b('deep 2', rep('YYYYYYYY', 16)), b('deep 3', rep('YYYYYYYY', 16), BLACK)
];
var BACK_SYMBOLS = { 'm': 'butte', 'n': 'butte cracked', '2': 'butte top', '4': 'butte left', '5': 'butte right', '1': 'butte top left',
                     '3': 'butte top right', '6': 'foot left', '7': 'foot right', 'h': 'hill', '.': 'sky' };
// rows 5 to 9, 44 tiles wide, then again; row 10 is the desert's floor, as light as the sky
var BUTTES = [
    '.....12223..................................',
    '.....4mnm5.............13...................',
    '.....4mnm5......123....45.............1223..',
    '....64mnm57.....4n5...6457............4nm5..',
    '.hh6mmmnmmm7.hh6mnm7h6mmmm7.hhh......6mnmm7h'
];

// ---- the level's parts in their places ---------------------------------------------------
SG.canyon = {
    // the map's text (from SG.joinSegments), with each '#' and '_' made the right tile's symbol
    place: function (text) {
        var g = text.split('\n');
        function at(x, y) { return y < 0 ? '.' : y >= g.length ? '#' : x < 0 || x >= g[y].length ? '#' : g[y][x]; }
        return g.map(function (row, y) {
            return row.split('').map(function (c, x) {
                if (c === '_') return at(x - 1, y) === '#' ? SYM.shelfL : at(x + 1, y) === '#' ? SYM.shelfR : at(x - 2, y) === '#' ? SYM.shelfLo : SYM.shelfRo;
                if (c !== '#') return c;
                var s = (at(x - 1, y) === '#' ? '' : 'l') + (at(x + 1, y) === '#' ? '' : 'r'), v = s ? 0 : x & 3;
                return SYM[at(x, y - 1) === '#' ? 'rock' + s + v + (y & 1) : 'top' + s + v];
            }).join('');
        }).join('\n');
    },
    backdrop: function (x, y) {
        if (y === 0) return 'night';
        if (y === 1) return { 5: 'wisp', 6: 'wisp end', 19: 'wisp', 20: 'wisp', 21: 'wisp end', 31: 'wisp', 32: 'wisp end' }[x % 38] || 'night';
        if (y === 2) return 'dusk 1';
        if (y === 3) return 'dusk 2';
        if (y >= 5 && y <= 9) return BACK_SYMBOLS[BUTTES[y - 5][x % 44]];
        return { 11: 'deep 1', 12: 'deep 2', 13: 'deep 3' }[y] || 'sky';
    }
};
// the symbols place() writes: characters a level never uses itself
var SYM = {}, OWN = {}, code = 0x100;
function sym(key, tile) { SYM[key] = String.fromCharCode(code++); OWN[SYM[key]] = tile; }
ROCK.forEach(function (t) { sym(t.name, t.name); });
sym('shelfL', 'shelf left'); sym('shelfLo', 'shelf left end'); sym('shelfR', 'shelf right'); sym('shelfRo', 'shelf right end');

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

var SHELF = ['oneway', 'oneway', '', ''];
var PLANK = ['YYYYYYYY', 'bbbbbbbk', 'kkkkkkkk', '.kb..bk.', '..kbbk..', '...kk...'].concat(rep('........', 10));
var TILES = [
    { name: 'sky', colour: 0, rows: P.EMPTY }
].concat(ROCK, BACK, [
    { name: 'shelf left', colour: YELLOW, attr: SHELF, rows: SHELF_IN },
    { name: 'shelf left end', colour: YELLOW, attr: SHELF, rows: SHELF_OUT },
    { name: 'shelf right', colour: YELLOW, attr: SHELF, rows: flip(SHELF_IN) },
    { name: 'shelf right end', colour: YELLOW, attr: SHELF, rows: flip(SHELF_OUT) },
    // a timber lookout: planks to stand on, the posts and braces under them
    { name: 'plank', colour: YELLOW, attr: SHELF, rows: PLANK },
    { name: 'plank post', colour: YELLOW, attr: SHELF, rows: PLANK.slice(0, 3).concat(rep('..kbbk..', 13)) },
    { name: 'post', colour: YELLOW, rows: rep('..kbbk..', 16) },
    // a rope bridge: planks to stand on, the rope above them, the posts at its ends
    { name: 'bridge', colour: YELLOW, attr: SHELF, rows: ['YkYYYkYY', 'bkbbbkbb', 'kkkkkkkk', '.k...k..', '........'].concat(rep('........', 11)) },
    { name: 'bridge rope', colour: YELLOW, rows: rep('........', 9).concat(['kkkkkkkk', '.k...k..', '.k...k..', '.k...k..', '.k...k..', '.k...k..', '.k...k..']) },
    { name: 'bridge post', colour: YELLOW, rows: rep('........', 6).concat(['..kkkk..'], rep('..kbbk..', 2), ['..kbbkkk'], rep('..kbbk..', 6)) },
    // near
    { name: 'cactus', colour: GREEN, rows: P.CACTUS },
    { name: 'bones', colour: WHITE, rows: rep('........', 8).concat(['kY....Yk', '.YY..YY.', '..YYYY..', '.YkYYkY.', '..YYYY..', '..YYYY..', '...kk...', '........']) },
    { name: 'ribs', colour: WHITE, rows: rep('........', 8).concat(['.YY.YY..', 'Y..Y..Y.', 'Y..Y..YY', 'Y..Y..Y.', 'YYYYYYYY', 'Y..Y..Y.', '.Y..Y..Y', '........']) },
    { name: 'scrub', colour: GREEN, rows: rep('........', 9).concat(['.Y..k..Y', '..Y.Y.Y.', 'k.YYYkY.', '.YkYYYYk', '.YYYkYY.', '..YkYY..', '...kk...']) },
    { name: 'fence', colour: YELLOW, rows: rep('........', 5).concat(['.kk.....', '.kbk....', '.kbkkk..', '.kbkbbkk', '.kbkkkbb', '.kbk..kk', '.kbkkk..', '.kbkbbkk', '.kbkkkkb', '.kbk....', '.kbk....']) },
    { name: 'wheel', colour: YELLOW, rows: rep('........', 8).concat(WHEEL) },
    { name: 'dead tree top', colour: BLACK, rows: ['......k.', 'k....k..', '.k...k..', '.kk.kk..', '..k.k...', '..kkk..k', '...kk.k.', 'k..kkkk.', '.k.kkk..', '.kkkk...', '..kkk...', '...kkk..', '...kkk..', '...kbk..', '...kbk..', '...kbk..'] },
    { name: 'dead tree', colour: BLACK, rows: ['...kbk..', '...kbk..', 'k..kbk..', '.k.kbk..', '.kkkbk..', '..kkbk.k', '...kbkk.', '...kbkk.', '...kbk..', '...kbk..', '...kbk..', '...kbk..', '..kkbk..', '..kbbk..', '..kbbkk.', '.kkbkbkk'] },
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
], P.basics({ coin: YELLOW, box: YELLOW, canteen: CYAN, star: YELLOW, bag: YELLOW }).filter(function (t) {
    return !/^(box|star)/.test(t.name);                       // (nothing hangs in the air here)
}));

var symbols = SG.symbolsFor({
    '.': 'sky', '-': 'bridge', '~': 'bridge rope', '|': 'bridge post', 'w': 'plank', 'W': 'plank post', 'i': 'post',
    'C': 'cactus', 'K': 'bones', 'R': 'ribs', 'S': 'scrub', 'F': 'fence', 'H': 'wheel', 'O': 'boulder',
    'D': 'dead tree top', 'd': 'dead tree',
    'T': 'coach left', 'U': 'coach', 'V': 'coach right',
    '1': 'coach wheel left', '2': 'coach under', '3': 'coach wheel right'
});
Object.keys(OWN).forEach(function (k) { symbols[k] = OWN[k]; });

SG.tileSets.push({
    name: 'Canyon',
    colours: {
        border: 0,          // black
        background: 10,     // light red: the sky at sundown
        mc1: 8,             // b  orange: the rock
        mc2: 9              // k  brown: its layers, outlines
    },
    tiles: TILES,
    // (no strongboxes here; the engine still wants the list to know what the pickups give)
    blocks: { used: 'boulder', items: ['canteen', 'canteen', 'money bag', 'heart', 'cartridges'], powerShoot: false, powerRapid: true },
    symbols: symbols
});
})();
