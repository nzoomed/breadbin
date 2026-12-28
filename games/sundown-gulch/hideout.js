// hideout.js - Sundown Gulch: the Hideout tile set (the gang's camp in the hills, as night
// falls): a moon and stars over the last red light, black pines on the hills, log cabins with
// lit windows, watchtowers, campfires, and the cabin where the banker is held.
// make.js turns it into one of the project's tile sets (see its notes).
// 16 rows of 8 double-wide pixels:  .  sky (red)   b  orange   k  black
//   Y  the tile's own colour
var SG = window.SG || (window.SG = {});
SG.tileSets = SG.tileSets || [];

(function () {
var P = SG.parts, rep = P.rep, flip = P.flip;
var BLACK = P.C.BLACK, RED = P.C.RED, WHITE = P.C.WHITE, YELLOW = P.C.YELLOW, CYAN = P.C.CYAN, PURPLE = P.C.PURPLE, GREEN = P.C.GREEN, BLUE = P.C.BLUE;

// ---- the hills' ground: earth full of stones, and grass on it ------------------------------
var EARTH = P.terrain({
    pixel: function (x, y) {
        x &= 15; y &= 31;
        var stones = [[3, 5, 2], [12, 12, 3], [5, 21, 3], [12, 27, 2]];
        for (var i = 0; i < stones.length; i++) {
            var dx = (x - stones[i][0]) * 1.6, dy = y - stones[i][1], r = stones[i][2] + 0.6, d = dx * dx + dy * dy;
            if (d < r * r) return d > (r - 1.2) * (r - 1.2) && dx + dy > 0 ? 'k' : dx + dy < -1 ? 'b' : 'Y';
            if (d < (r + 1) * (r + 1) && dy > 0) return 'k';
        }
        var h = (x * 13 + y * 29 + ((x * y) % 7) * 5) % 41;
        return h < 5 ? 'k' : h < 9 ? 'b' : 'Y';
    },
    colour: RED, crustColour: GREEN, noRoof: true, solid: '#{',
    crust: function (x, y) {
        var blade = [0, 2, 1, 0, 1, 3, 0, 1][x & 7], deep = 3 + [1, 0, 2, 1, 0, 1, 2, 0][(x * 3) & 7];
        return y < blade ? 'k' : y < deep ? ((x + y * 3) % 7 === 0 ? 'k' : 'Y') : y === deep ? 'k' : null;
    }
});

// ---- behind: the night, the last light, and pines on the hills ---------------------------------
// The background is black above character row 9 and red below it (skyRow, below).
function bands(pairs) { return pairs.split(' ').map(function (p) { return rep(p, 4).join(''); }); }
function stars(list) {
    return rep(0, 16).map(function (z, y) { return rep(0, 8).map(function (q, x) { return list.some(function (s) { return s[0] === x && s[1] === y; }) ? 'Y' : '.'; }).join(''); });
}
var BACK = [
    { name: 'stars 0', colour: [WHITE, BLUE, YELLOW, WHITE], rows: stars([[1, 3], [6, 12]]) },
    { name: 'stars 1', colour: [BLUE, WHITE, WHITE, BLUE], rows: stars([[6, 4], [2, 10]]) },
    { name: 'dusk 1', colour: BLUE, rows: bands('.. .Y .. Y. .Y Y. YY .Y').concat(rep('YYYYYYYY', 8)) },
    { name: 'dusk 2', colour: PURPLE, rows: rep('YYYYYYYY', 8).concat(bands('YY .Y YY Y. .Y Y. .Y ..')) }
];
// the moon, 2 tiles each way, all of it in the black part of the sky (a cell can't hold its white and the
// dusk's blue) and low enough to show while the sheriff is on the ground. The stars and the moon stand still
// (far: 2, below), so they repeat every 32 tiles, and of those only the first 20 ever show.
function moon(x, y) {
    var dx = (x - 7.5) * 2, dy = y - 20.5, d = dx * dx + dy * dy;
    if (d > 126) return '.';
    if ([[5, 16, 2.4], [9.5, 13.5, 1.5], [9.5, 24, 2.8], [5, 25.5, 1.4]].some(function (c) { var a = (x - c[0]) * 2, b = y - c[1]; return a * a + b * b < c[2] * c[2] * 1.7; })) return 'b';
    return 'Y';
}
var MOON = P.picture('moon', 2, 2, WHITE, 'sky', moon);
// the hills: a black ridge with pines on it, in single pixels: 96 across, then again. It moves at half
// the foreground's speed (src/far.inc), so it seems far away.
// (as they were drawn at first, in double pixels, 48 of them across here instead of 64)
var near = P.outline([[0, 13], [8, 15], [17, 12], [24, 15], [33, 15], [41, 12], [48, 13]], rep(13, 8));
var PINES = [[3, 5], [10, 3], [22, 4], [26, 8], [31, 2], [46, 6]];      // x, top
var RIDGE = rep(0, 16).map(function (z, y) {
    return rep(0, 96).map(function (q, hx) {
        var x = hx >> 1;
        if (y > 12 || y >= near(x)) return '#';
        return PINES.some(function (p) { var dy = y - p[1]; return dy >= 0 && Math.abs(x - p[0]) <= (dy < 2 ? 0 : 1 + (dy > 5) - (dy % 4 === 1)); }) ? '#' : '.';
    }).join('');
});
// purple mountains behind it, at a quarter of the speed, their feet in the haze
// (from line 5 down the background is purple too: 'band' below)
var peaks = P.outline([[0, 4], [9, 1], [14, 3], [23, 0], [33, 4], [43, 2], [49, 3], [60, 0], [66, 2], [72, 1], [84, 4], [90, 3], [96, 4]], rep(5, 8));
var MOUNTAINS = rep(0, 8).map(function (z, y) {
    return rep(0, 96).map(function (q, x) { return y >= peaks(x) ? '#' : '.'; }).join('');
});
// what shows of them round a post or a roof in front: no trees or peaks, as that can't move with the rest
var FAR = [].concat.apply([], [0, 1, 2, 3, 4, 5].map(function (n) {
    return [
        { name: 'ridge ' + n, colour: BLACK, far: [1, 2, 13, 14].map(function (c) { return c + n * 2; }), rows: rep('........', 11).concat(rep('kkkkkkkk', 5)) },
        { name: 'mountains ' + n, colour: [0, 0, PURPLE, PURPLE], far: [0, 0, 25 + n * 2, 26 + n * 2], rows: rep('........', 11).concat(rep('YYYYYYYY', 5)) }
    ];
}));

// ---- the cabins ------------------------------------------------------------------------------
// logs, four rows each, their round ends at the corners
var LOG = ['bbbbbbbb', 'bbYbbbbb', 'YYYYbYYY', 'kkkkkkkk'], LOGS = LOG.concat(LOG, LOG, LOG);
function end(r, y) { return ['kbbk', 'bYYb', 'bYYb', 'kbbk'][y & 3] + r.substr(4); }
var LOGS_LEFT = LOGS.map(end), LOGS_RIGHT = flip(LOGS_LEFT);
var WINDOW = ['bbbbbbbb', 'kkkkkkkk', 'kYYkkYYk', 'kYbkkYbk', 'kYYkkYYk', 'kYbkkYbk', 'kkkkkkkk', 'kYYkkYYk', 'kYbkkYbk', 'kYYkkYYk', 'kYbkkYbk', 'kkkkkkkk', 'bbbbbbbb', 'kkkkkkkk', 'bbbbbbbb', 'kkkkkkkk'];
// a roof of shingles to stand on, with its eaves
var SHINGLES = ['bbbbbbbb', 'YYYkYYYk', 'YYYkYYYk', 'kkkkkkkk', 'bYbbbYbb', 'YkYYYkYY', 'YkYYYkYY', 'kkkkkkkk', 'bbbbbbbb', 'YYYkYYYk', 'YYYkYYYk', 'kkkkkkkk', 'bbbbbbbb', 'bbbbbbbb', 'kkkkkkkk', 'kkkkkkkk'];
var EAVE = ['......bb', '.....bYk', '.....kYk', '....kkkk', '....bYbb', '...bkYYY', '...kkYYY', '..kkkkkk', '..bbbbbb', '.bYkYYYk', '.kYkYYYk', 'kkkkkkkk', 'kbbbbbbb', 'kbbbbbbb', 'kkkkkkkk', '........'];
var DOOR_TOP = ['bbbbbbbb', 'kkkkkkkk', 'kbbbbbbk', 'kbYYkYYk', 'kbYYkYYk', 'kbkkkkkk', 'kbYYkYYk', 'kbYYkYYk', 'kbkkkkkk'].concat(rep('kbbkbbkk', 7));
var DOOR = rep('kbbkbbkk', 4).concat(['kbbkYYkk', 'kbbkYYkk'], rep('kbbkbbkk', 5), ['kkkkkkkk', 'kbbbbbbk', 'kbbbbbbk', 'kkkkkkkk', 'bbbbbbbb']);
var CHIMNEY = rep('........', 4).concat(['kkkkkkkk', 'kbbYbbYk', 'kkkkkkkk', '.kYYkbk.', '.kkkkkk.', '.kbkYYk.', '.kkkkkk.', '.kYYkbk.', '.kkkkkk.', '.kbkYYk.', '.kkkkkk.', '.kYYkbk.']);

// ---- the camp ------------------------------------------------------------------------------------
var SHELF = ['oneway', 'oneway', '', ''];
var LEG = '..kbbk..';
var FIRE = [
    ['...Y....', '...Y....', '..YY.Y..', '..YYYY..', '.YYbYY..', '.YYbbYY.', '.YbbbbY.', '.YYbbYY.', 'k.YbbY.k', '.kkbbkk.', 'kkbkkbkk'],
    ['........', '....Y...', '.Y.YY...', '.YYYY...', '..YbYYY.', '.YYbbYY.', '.YbbbbY.', '.YYbbYY.', 'k.YbbY.k', '.kkbbkk.', 'kkbkkbkk'],
    ['....Y...', '........', '...YY.Y.', '..YYYYY.', '..YYbY..', '.YYbbYY.', '.YbbbbY.', '.YYbbYY.', 'k.YbbY.k', '.kkbbkk.', 'kkbkkbkk']
].map(function (f) { return rep('........', 5).concat(f); });
// a big pine near by, 2 tiles high
var PINE_TOP = ['...k....', '...kk...', '...Yk...', '..YYk...', '..kYkk..', '.kYYYkk.', '..kYkk..', '..YYYk..', '.YYkYYk.', 'kkYYYkkk', '..kYYk..', '.YYYkYk.', '.YkYYYkk', 'kYYYkYYk', '.kkYYkk.', '..YYYYk.'];
var PINE = ['.YYkYYkk', 'kYYYYkYk', '.kYkYYkk', '.YYYYkYk', 'YYkYYYYk', 'kYYYkYkk', '.kkYYkk.', '...bk...', '...bk...', '...bk...', '...bk...', '...bk...', '...bk...', '..bbkk..', '........', '........'].slice(0, 14);
PINE = PINE_TOP.slice(14).concat(PINE);
var BARREL = ['.kkkkkk.', 'kbbbbbbk', 'kkkkkkkk', 'kYYYYYYk', 'kkkkkkkk', 'kbYbbbkk', 'kbYbbbkk', 'kbYbbbkk', 'kbYbbbkk', 'kbYbbbkk', 'kbYbbbkk', 'kkkkkkkk', 'kYYYYYYk', 'kkkkkkkk', 'kbYbbbkk', 'kkkkkkkk'].map(function (r) { return r.replace(/\./g, 'k'); });
var RAIL = rep('........', 6).concat(['kb..kb..', 'kb..kb..', 'bbbbbbbb', 'kkkkkkkk', 'kb..kb..', 'kb..kb..', 'bbbbbbbb', 'kkkkkkkk', 'kb..kb..', 'kb..kb..']);
// KEEP OUT on a board, with its posts
var SIGN = P.pairs('KEEP OUT').map(function (two, i, all) {
    var b = P.board(two), rows = ['bbbbbbbb', 'YYYYYYYY'];
    for (var y = 2; y < 7; y++) rows.push(b[y], b[y]);
    return { name: 'KEEP OUT sign ' + (i + 1), colour: YELLOW, rows: rows.concat(['YYYYYYYY', 'kkkkkkkk'], rep(i === 0 || i === all.length - 1 ? LEG : '........', 2)) };
});

var TILES = [
    { name: 'sky', colour: 0, rows: P.EMPTY }
].concat(EARTH.tiles, BACK, MOON.tiles, FAR, P.timber(YELLOW), [
    // down a ravine
    { name: 'deep 1', colour: 0, rows: bands('kk .k k. .k kk .k kk k. kk kk kk kk kk kk kk kk') },
    { name: 'haze', colour: 0, rows: bands('kk kk .k kk k. .k k. .k k. .. .k .. k. .. .. ..') },
    { name: 'deep', colour: 0, rows: rep('kkkkkkkk', 16) },
    // cabins
    { name: 'logs', colour: RED, rows: LOGS },
    { name: 'logs left', colour: RED, rows: LOGS_LEFT },
    { name: 'logs right', colour: RED, rows: LOGS_RIGHT },
    { name: 'window', colour: YELLOW, rows: WINDOW },
    { name: 'roof', colour: RED, attr: SHELF, rows: SHINGLES },
    { name: 'roof left', colour: RED, attr: SHELF, rows: EAVE },
    { name: 'roof right', colour: RED, attr: SHELF, rows: flip(EAVE) },
    { name: 'chimney', colour: RED, rows: CHIMNEY },
    // the cabin the banker is held in: reaching its door with the key (it is in the other cabin) frees him and ends the game
    { name: 'cabin key', colour: YELLOW, attr: 'key', rows: P.KEY },
    { name: 'door top', colour: YELLOW, attr: 'locked+key', rows: DOOR_TOP },
    { name: 'door', colour: YELLOW, attr: 'locked+key', rows: DOOR },
    // a cabin that can be entered (a door: up goes through): its open door, the light behind it
    { name: 'open door top', colour: YELLOW, rows: ['bbbbbbbb', 'bbbbbbbb', 'kkkkkkkk'].concat(rep('bkYYYYkb', 13)) },
    { name: 'open door', colour: YELLOW, rows: rep('bkYYYYkb', 16) },
    // the watchtower: a platform on braced legs
    { name: 'tower rail', colour: BLACK, rows: rep('........', 8).concat(['bbbbbbbb', 'kkkkkkkk', '..bk....', '..bk....', '..bk....', '..bk....', '..bk....', '..bk....']) },
    { name: 'tower brace', colour: BLACK, rows: ['bk....bk', '.bk..bk.', '..bkbk..', '...bk...', '..bkbk..', '.bk..bk.', 'bk....bk', 'bbbbbbbb', 'kkkkkkkk'].concat(rep('........', 7)) },
    // a hoist for a strongbox: planks on posts, the rope
    { name: 'plank rope', colour: YELLOW, attr: SHELF, rows: ['YYYYYYYY', 'bbbbbbbk', 'kkkkkkkk'].concat(rep('...bk...', 13)) },
    { name: 'rope', colour: BLACK, rows: rep('...bk...', 16) },
    { name: 'campfire', colour: YELLOW, attr: ['', '', 'hurts', 'hurts'], delay: 6, frames: FIRE },
    { name: 'barrel', colour: RED, attr: 'solid', rows: BARREL },
    { name: 'fence', colour: BLACK, rows: RAIL },
    { name: 'pine top', colour: GREEN, rows: PINE_TOP },
    { name: 'pine', colour: GREEN, rows: PINE }
], SIGN, P.basics({ coin: YELLOW, box: YELLOW, canteen: CYAN, star: YELLOW, bag: YELLOW, heart: WHITE })
    .filter(function (t) { return !/^box( bonus| heart)?$/.test(t.name); }));   // (a red heart would vanish in the red sky)

// ---- the level's parts in their places ------------------------------------------------------------
SG.hideout = {
    // each '#' the right tile of ground; a cabin's wall with its corners
    place: function (text) {
        // the cabins whole: a roof one tile wider than the wall on each side, chimneys on its flat part
        var g = text.split('\n');
        g.forEach(function (r, y) {
            for (var m, re = /\/-+;/g; (m = re.exec(r));) for (var d = 1; d <= 2; d++) {
                var wall = (g[y + d] || '').substr(m.index, m[0].length);
                if (!/^[^wWdDej][wWdDej]+[^wWdDej]$/.test(wall)) SG.faults.push('a cabin\'s wall that does not fit its roof: column ' + m.index + ', row ' + (y + d) + ': "' + wall + '" under "' + m[0] + '"');
            }
            for (var x = 0; x < r.length; x++) if (r[x] === 'u' && (g[y + 1] || '')[x] !== '-') SG.faults.push('a chimney off the roof: column ' + x + ', row ' + y);
        });
        return EARTH.place(text).split('\n').map(function (r) {
            return r.replace(/(\{?)([wWdDej]+)(\}?)/g, function (all, left, m, right) {
                return left + (left ? m : m.replace(/^w/, '{')).replace(/w$/, right ? 'w' : '}') + right;
            });
        }).join('\n');
    },
    // (cabin: the column its rooms start at)
    backdrop: function (x, y) { return SG.hideout.night(x, y, 193); },
    night: function (x, y, cabin) {
        var m;
        if (x >= cabin) return y < 6 || y > 10 ? 'deep' : 'sky';          // in the cabin
        if (y >= 11) return y === 11 ? 'deep 1' : 'deep';
        if (y === 10) return 'sky';
        if (y === 9) return 'haze';
        if (y === 8) return 'deep';
        if (y === 7) return 'ridge ' + x % 6;
        if (y === 6) return 'mountains ' + x % 6;
        if (y === 5) return 'dusk 2';
        if (y === 4) return 'dusk 1';
        x %= 32;
        if ((y === 2 || y === 3) && x >= 13 && x < 15) return MOON.at(x - 13, y - 2);
        m = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;       // (scattered)
        m -= Math.floor(m);
        return m < 0.15 ? 'stars 0' : m < 0.3 ? 'stars 1' : 'sky';
    }
};

var symbols = SG.symbolsFor({
    '.': 'sky', '{': 'logs left', 'w': 'logs', '}': 'logs right', 'W': 'window', '-': 'roof', '/': 'roof left', ';': 'roof right', 'u': 'chimney',
    'd': 'door top', 'D': 'door', 'k': 'cabin key', 'e': 'open door top', 'j': 'open door',
    '_': 'plank', 'T': 'plank post', '|': 'post', '~': 'tower rail', '=': 'tower brace', 'R': 'plank rope', 'i': 'rope',
    'f': 'campfire', 'O': 'barrel', 'n': 'fence', 'C': 'pine top', 'Y': 'pine',
    'K': 'KEEP OUT sign 1', 'E': 'KEEP OUT sign 2', 'P': 'KEEP OUT sign 3', 'U': 'KEEP OUT sign 4', 't': 'KEEP OUT sign 5'
});
Object.keys(EARTH.symbols).forEach(function (k) { symbols[k] = EARTH.symbols[k]; });

SG.tileSets.push({
    name: 'Hideout',
    colours: {
        border: 0,          // black
        background: 2,      // red: the last light
        sky: 0, skyRow: 9,  // black: the night above character row 9 (the lower half of 'dusk 1')
        mc1: 8,             // b  orange: wood, firelight
        mc2: 0,             // k  black: outlines
        far: 3,             // the hills move more slowly (1), the stars and the moon stand still (2)
        bandRow: 13, bandLine: 5, bandEnd: 16, band: 4  // purple behind the pines: from line 5 of the mountains' row to under the ridge
    },
    ridge: RIDGE, mountains: MOUNTAINS,
    tiles: TILES,
    blocks: P.BLOCKS,
    symbols: symbols
});
})();
