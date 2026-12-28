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

// ---- rock: layers of uneven thickness, 2 tiles wide and 2 high, then again ------------
// (2 wide, not 4: the 20 characters that saves go to the caves, spires and stones below)
var RW = 16, RH = 32;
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
['', 'l', 'r'].forEach(function (s) {
    for (var x = 0; x < (s ? 1 : 2); x++) {
        ROCK.push({ name: 'top' + s + x, colour: TOP_COLOURS, attr: 'solid', outline: true, rows: rock(x, 0, s, true) });
        for (var y = 0; y < 2; y++) ROCK.push({ name: 'rock' + s + x + y, colour: RED, attr: 'solid', outline: true, rows: rock(x, y, s, false) });
    }
});
// a cave in a cliff's face, black inside (the tile's own colour: so its rock has no red)
function cave() {
    return rock(0, 0, '', false).map(function (r, y) {
        return r.split('').map(function (c, x) {
            var dx = (x - 3.5) / 3.3, dy = (y - 9.5) / 7, d = dx * dx + dy * dy;
            if (y === 15 && x > 0 && x < 7) return x % 3 ? 'b' : 'k';         // stones fallen at its mouth
            if (d < 0.8) return 'Y';
            if (d < 1.2) return y < 9 ? 'b' : 'k';                             // its lip, lit from above
            return c === 'Y' ? 'k' : c;
        }).join('');
    });
}
// a spire of layered rock (a hoodoo) with its cap, 2 tiles high, and stones lying about
var SPIRE_TOP = ['........', '........', '........', '..kkkk..', '.kbbbbk.', 'kbbYbbbk', '.kkkkkk.', '..kYYk..',
                 '..kYbk..', '..YYYk..', '.kYYYYk.', '.bbbbbk.', '.kYYYYk.', '.YYbYYk.', '.kkkkkk.', '.YYYYbk.'];
// (its upper tile has no red: it stands in front of the buttes' purple, and a character has one colour of
// its own, so the purple there would turn pink. A spire stands on the floor, its upper tile in row 9.)
SPIRE_TOP = SPIRE_TOP.map(function (r) { return r.replace(/Y/g, 'b'); });
var SPIRE = ['.YYbYYk.', '.bbbbbk.', '.kYYYYk.', 'kYYYbYYk', 'kYbYYYYk', 'kbbbbbbk', 'kkkkkkkk', 'kYYYYbYk',
             'YYbYYYYk', 'YYYYYYbk', 'bbbbbbbb', 'kkkkkkkk', 'YYYbYYYY', 'YbYYYYbY', 'bbbbbbbb', 'kkkkkkkk'];
var STONES = rep('........', 9).concat(['........', '....kk..', '.k.kbbk.', 'kbkbYbk.', 'kbbkbbbk', '.kk.kkk.', '........']);

// a shelf of rock growing out of a cliff on its left: the inner tile, the outer one (from below he jumps through it)
var SHELF_IN = ['YYYYYYYY', 'YbYYYYbY', 'bbbbbbbb', 'bbkbbbbk', 'kbbbbkbb', 'bbbbbbbk', 'bkbbbkk.', 'bbbkkk..', 'bbkk....', 'bkk.....', 'kk......', 'k.......'].concat(rep('........', 4));
var SHELF_OUT = ['YYYYYYY.', 'YYbYYYYk', 'bbbbbbkk', 'kbbbkkk.', 'bbkkk...', 'kkk.....'].concat(rep('........', 10));

// ---- the backdrop: the sky from night to sundown, and buttes far off -------------------
// The background itself is blue above character row 5 and pink below it (skyRow, below),
// so a sky tile can go from blue to purple, and the next from purple over orange to pink.
// Lines from y on, each a pair of pixels repeated across.
function bands(pairs) { return pairs.split(' ').map(function (p) { return rep(p, 4).join(''); }); }
var DUSK_1 = bands('.. .. .Y .. .. Y. .Y .. Y. .Y YY .Y Y. YY YY YY');
var DUSK_2 = rep('YYYYYYYY', 16);                     // (the background changes behind its lower half)
var DUSK_3 = bands('YY YY bY YY Yb bY bb Yb bb bb .b bb b. .. .b ..');
// clouds lit from below, over two tiles
function cloud(rows, under) { return under.map(function (u, y) { return rows[y] ? rows[y].split('').map(function (c, x) { return c === ' ' ? u[x] : c; }).join('') : u; }); }
var STREAK = rep('                ', 5).concat(['        bbbb    ', '    bbbbbbbbbbb ', ' bbbbbb bbbbb   ']);
function part(rows, n) { return rows.map(function (r) { return r.substr(n * 8, 8); }); }

// The buttes: one picture, HILLS_W tiles wide and 5 high, then again. Their outline (x in
// pixels, y down from row 5), drawn with straight lines between these points:
var HILLS_W = 28, HILLS_AT = 23;       // (and the column the map starts at: where they need the fewest characters)
var top = P.outline([[0, 80], [10, 72], [16, 66], [20, 59], [23, 53], [24, 43], [25, 41], [25, 24], [26, 21], [29, 19], [37, 18], [39, 20], [45, 19], [51, 20], [53, 23],
               [53, 33], [55, 35], [55, 47], [57, 54], [61, 60], [67, 66], [76, 72], [86, 80], [108, 80], [114, 70], [118, 62], [121, 51], [122, 35],
               [123, 31], [126, 30], [129, 32], [129, 44], [131, 47], [132, 55], [136, 63], [142, 70], [150, 80], [160, 80], [167, 69], [170, 61], [171, 57], [173, 56], [184, 56], [186, 57], [200, 57], [201, 61], [205, 69], [213, 80], [224, 80]],
              [73, 72, 72, 73, 73, 74, 74, 73]);             // (the low hills between them, the same in every tile)
// cracks and ledges (brown), and the sides the low sun lights (orange): x, y from, to
var SHADE = [[30, 24, 33], [31, 33, 45], [38, 23, 29], [38, 33, 52], [39, 52, 57], [44, 22, 41], [45, 45, 50], [49, 24, 34], [50, 34, 56], [52, 26, 40], [53, 40, 53],
             [128, 34, 47]];
var LIT = [[26, 22, 31], [26, 34, 47], [27, 20, 25], [27, 38, 44], [25, 45, 53], [34, 26, 32], [123, 32, 42], [123, 45, 53]];
function inside(list, x, y) { return list.some(function (l) { return l[0] === x && y >= l[1] && y < l[2]; }); }
function hillPixel(x, y) {
    if (y < top(x)) return '.';
    if (y > 73 && (y & 1)) return '.';                          // haze at their feet
    if (y > 76) return (x & 1) ? '.' : 'Y';
    return inside(LIT, x, y) ? 'b' : inside(SHADE, x, y) ? 'k' : 'Y';
}
function b(name, rows, colour) { return { name: name, colour: colour === undefined ? PURPLE : colour, rows: rows }; }
var BACK = [
    b('dusk 1', DUSK_1), b('dusk 2', DUSK_2), b('dusk 3', DUSK_3),
    // down a chasm
    b('deep 1', bands('.. .. .Y .. Y. .Y .. Y. .Y YY .Y Y. YY .Y YY YY')), b('deep 2', rep('YYYYYYYY', 16)), b('deep 3', rep('YYYYYYYY', 16), BLACK)
];
[0, 1].forEach(function (n) {
    BACK.push(b('streak ' + n, cloud(part(STREAK, n), DUSK_2)));
});
var HILLS = P.picture('hills', HILLS_W, 5, PURPLE, 'sky', hillPixel);

// ---- the level's parts in their places ---------------------------------------------------
SG.canyon = {
    // the map's text (from SG.joinSegments), with each '#' and '_' made the right tile's symbol
    place: function (text) {
        var g = text.split('\n');
        function at(x, y) { var c = y < 0 ? '.' : y >= g.length ? '#' : x < 0 || x >= g[y].length ? '#' : g[y][x]; return c === 'o' ? '#' : c; }   // (a cave is rock)
        return g.map(function (row, y) {
            return row.split('').map(function (c, x) {
                if (c === '_') return at(x - 1, y) === '#' ? SYM.shelfL : at(x + 1, y) === '#' ? SYM.shelfR : at(x - 2, y) === '#' ? SYM.shelfLo : SYM.shelfRo;
                if (c !== '#') return c;
                var s = (at(x - 1, y) === '#' ? '' : 'l') + (at(x + 1, y) === '#' ? '' : 'r'), v = s ? 0 : x & 1;
                if (s === 'lr') throw new Error('Rock only 1 tile wide at column ' + x + ', row ' + y);
                return SYM[at(x, y - 1) === '#' ? 'rock' + s + v + (y & 1) : 'top' + s + v];
            }).join('');
        }).join('\n');
    },
    // (a higher map, by `more` rows: more open sky between the clouds and the buttes)
    backdropOf: function (more) { return function (x, y) { return y < 5 ? SG.canyon.backdrop(x, y) : y < 5 + more ? 'sky' : SG.canyon.backdrop(x, y - more); }; },
    backdrop: function (x, y) {
        x %= HILLS_W;
        if (y === 0) return 'sky';
        if (y === 1) return 'dusk 1';
        if (y === 2) return x >= 10 && x < 12 ? 'streak ' + (x - 10) : x >= 23 && x < 25 ? 'streak ' + (x - 23) : 'dusk 2';
        if (y === 3) return 'dusk 3';
        if (y >= 5 && y <= 9) return HILLS.at((x + HILLS_AT) % HILLS_W, y - 5);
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
var TILES = [
    { name: 'sky', colour: 0, rows: P.EMPTY }
].concat(ROCK, BACK, HILLS.tiles, P.timber(YELLOW), [
    { name: 'shelf left', colour: YELLOW, attr: SHELF, rows: SHELF_IN },
    { name: 'shelf left end', colour: YELLOW, attr: SHELF, rows: SHELF_OUT },
    { name: 'shelf right', colour: YELLOW, attr: SHELF, rows: flip(SHELF_IN) },
    { name: 'shelf right end', colour: YELLOW, attr: SHELF, rows: flip(SHELF_OUT) },
    // a rope bridge: planks to stand on, the rope above them, the posts at its ends
    { name: 'bridge', colour: YELLOW, attr: SHELF, rows: ['YkYYYkYY', 'bkbbbkbb', 'kkkkkkkk', '.k...k..', '........'].concat(rep('........', 11)) },
    { name: 'bridge rope', colour: YELLOW, rows: rep('........', 9).concat(['kkkkkkkk', '.k...k..', '.k...k..', '.k...k..', '.k...k..', '.k...k..', '.k...k..']) },
    { name: 'bridge post', colour: YELLOW, rows: rep('........', 6).concat(['..kkkk..'], rep('..kbbk..', 2), ['..kbbkkk'], rep('..kbbk..', 6)) },
    // near
    { name: 'cave', colour: BLACK, attr: 'solid', rows: cave() },
    { name: 'spire top', colour: RED, rows: SPIRE_TOP },
    { name: 'spire', colour: RED, rows: SPIRE },
    { name: 'stones', colour: RED, rows: STONES },
    { name: 'cactus', colour: GREEN, attr: 'hurts', rows: P.CACTUS },
    { name: 'bones', colour: WHITE, rows: rep('........', 8).concat(['kY....Yk', '.YY..YY.', '..YYYY..', '.YkYYkY.', '..YYYY..', '..YYYY..', '...kk...', '........']) },
    { name: 'ribs', colour: WHITE, rows: rep('........', 8).concat(['.YY.YY..', 'Y..Y..Y.', 'Y..Y..YY', 'Y..Y..Y.', 'YYYYYYYY', 'Y..Y..Y.', '.Y..Y..Y', '........']) },
    { name: 'scrub', colour: GREEN, delay: 22, frames: [rep('........', 9).concat(['.Y..k..Y', '..Y.Y.Y.', 'k.YYYkY.', '.YkYYYYk', '.YYYkYY.', '..YkYY..', '...kk...']),
        rep('........', 9).concat(['..Y..k.Y', '..YY.Y.Y', '.k.YYYkY', '..YkYYYk', '.YYYkYY.', '..YkYY..', '...kk...'])] },
    // a campfire the gang left burning
    { name: 'fire', colour: YELLOW, attr: ['', '', 'hurts', 'hurts'], delay: 7, frames: [
        rep('........', 5).concat(['...b....', '...b....', '..bb.b..', '..bYbb..', '.bbYYb..', '.bYYYbb.', '.bYYYYb.', '.bbYYbb.', 'k.bYYb.k', '.kkbbkk.', 'kkbkkbkk']),
        rep('........', 4).concat(['....b...', '........', '...bb...', '...bbb..', '..bbYb..', '..bYYbb.', '.bbYYYb.', '.bYYYYb.', '.bYYYbb.', 'k.bYYb.k', '.kkbbkk.', 'kkbkkbkk']),
        rep('........', 6).concat(['....b...', '.b.bb...', '.bbbYb..', '..bYYb..', '.bbYYbb.', '.bYYYYb.', '.bbYYYb.', 'k.bYYb.k', '.kkbbkk.', 'kkbkkbkk'])] },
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
    'C': 'cactus', 'K': 'bones', 'R': 'ribs', 'S': 'scrub', 'f': 'fire', 'F': 'fence', 'H': 'wheel', 'O': 'boulder',
    'D': 'dead tree top', 'd': 'dead tree', 'o': 'cave', 'P': 'spire top', 'p': 'spire', 'r': 'stones',
    'T': 'coach left', 'U': 'coach', 'V': 'coach right',
    '1': 'coach wheel left', '2': 'coach under', '3': 'coach wheel right'
});
Object.keys(OWN).forEach(function (k) { symbols[k] = OWN[k]; });

SG.tileSets.push({
    name: 'Canyon',
    colours: {
        border: 0,          // black
        background: 10,     // light red: the sky at sundown
        sky: 6, skyRow: 5,  // blue: the sky above character row 5 (the lower half of 'dusk 2')
        mc1: 8,             // b  orange: the rock
        mc2: 9              // k  brown: its layers, outlines
    },
    tiles: TILES,
    // (no strongboxes here; the engine still wants the list to know what the pickups give)
    blocks: { used: 'boulder', items: ['canteen', 'canteen', 'money bag', 'heart', 'cartridges'], powerShoot: false, powerRapid: true },
    symbols: symbols
});
})();
