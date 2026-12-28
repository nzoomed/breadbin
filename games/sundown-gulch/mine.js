// mine.js - Sundown Gulch: the Mine tile set (the Silver Mine): tunnels cut through
// stone with silver in it, trestles over deep shafts, rails and ore carts, lanterns, hoists
// on chains, and the gate the miners are held behind. Behind it all the cave goes on into
// the dark. make.js turns it into one of the project's tile sets (see its notes).
// 16 rows of 8 double-wide pixels:  .  the cave (dark grey)   b  orange   k  black
//   Y  the tile's own colour
var SG = window.SG || (window.SG = {});
SG.tileSets = SG.tileSets || [];

(function () {
var P = SG.parts, rep = P.rep, flip = P.flip;
var RED = P.C.RED, WHITE = P.C.WHITE, YELLOW = P.C.YELLOW, CYAN = P.C.CYAN;

// ---- the rock, and the trodden floor on it ---------------------------------------------
// (2 tiles wide, not 4: the characters that saves go to the details below)
var stone = P.stones(16, 32, [[4, 5], [13, 2], [9, 12], [1, 13], [14, 16], [5, 21], [11, 25], [2, 29], [14, 30]]);
var ROCK = P.terrain({
    pixel: stone, across: 2, colour: RED, crustColour: YELLOW, solid: '#S',
    crust: function (x, y) {
        var deep = 2 + [0, 0, 1, 1, 0, 1, 0, 0][x & 7];
        return y < deep ? ((x * 3 + y * 5) % 11 === 0 ? 'b' : 'Y') : y === deep ? 'b' : y === deep + 1 ? 'k' : null;
    }
});
// silver in the rock, glinting now and then
function silver(glint) {
    var vein = [[1, 2], [2, 2], [2, 3], [3, 3], [3, 4], [4, 4], [5, 4], [4, 5], [5, 5], [5, 6], [6, 6], [6, 7], [2, 9], [3, 9], [3, 10], [4, 10], [4, 11], [5, 11], [5, 12], [1, 11], [1, 12], [2, 12], [2, 13], [6, 2], [6, 1]], rows = [];
    for (var y = 0; y < 16; y++) {
        var s = '';
        for (var x = 0; x < 8; x++) {
            var on = vein.some(function (v) { return v[0] === x && v[1] === y; }), c = stone(x, y);
            if (glint && ((x === 4 && y > 1 && y < 8) || (y === 4 && x > 1 && x < 7))) on = true;
            s += on ? 'Y' : c === 'Y' ? 'b' : c;
        }
        rows.push(s);
    }
    return rows;
}

// ---- behind: the cave's far walls, black on dark grey ------------------------------------
// (black and dark grey only, so anything can stand in front of it)
var CAVE_W = 8;
var roof = [34, 31, 30, 34, 38, 44, 52, 61, 50, 41, 37, 33, 30, 31, 33, 32, 35, 40, 43, 39, 35, 31, 29, 28, 30, 33, 39, 47, 55, 64, 70, 60,
            49, 42, 36, 33, 31, 30, 33, 36, 34, 31, 29, 30, 32, 37, 45, 51, 44, 38, 34, 32, 31, 33, 36, 42, 48, 57, 49, 43, 38, 36, 35, 34];
// cracks in the far wall: x, y, then steps down of (dx)
var CRACK = {};
[[18, 84, '0101-10110'], [23, 88, '1-1011'], [50, 98, '10110-1011'], [46, 103, '-101'],
 [12, 82, '1011-1'], [35, 82, '-10-1101'], [58, 88, '01-10-1'], [30, 100, '1-10']].forEach(function (c) {
    var x = c[0], y = c[1];
    (c[2].match(/-?\d/g) || []).forEach(function (d) { CRACK[x + ',' + y] = CRACK[x + ',' + (y + 1)] = true; x += +d; y += 2; });
});
var CAVE = P.picture('cave', CAVE_W, 11, RED, 'cave', function (x, y) {      // (from row 3 down)
    var r = roof[x] - 28, up = y - Math.round(16 + (r < 16 ? r * 0.55 : 9 + (r - 16) * 1.1));
    if (y >= 128) return y >= 144 || (y >= 136 ? ((x + (y >> 1)) & 3) || (y & 1) : (x + y) & 1) ? 'k' : '.';
    if (up <= 0) return 'k';                // (nothing dark low down: who stands there has black boots)
    if (up <= 2 && ((x + y) & 1) || CRACK[x + ',' + y]) return 'k';
    return '.';
});

// ---- timber and iron -----------------------------------------------------------------------
var SHELF = ['oneway', 'oneway', '', ''];
var DECK = ['YYYYYYYY', 'YbbYbbbb', 'bbbkbbbb', 'kkkkkkkk'];
var POST = '..kYbk..';
var CHAIN = ['...bk...', '..b..k..', '..b..k..', '...bk...'];
var LANTERN = ['kkkbbkkk', 'kkkbbkkk', 'kkbkkbkk', 'kkkbbkkk', 'kkbbbbkk'];
var LIGHT = ['kkbYYbkk', 'kbYYYYbk', 'kbYYYYbk', 'kkbYYbkk', 'kkbbbbkk'];
var CART = [
    '........', '.....YY.', '...YYbYY', '..YYYYYY', 'kkkkkkkk', 'kYYYYYYY', 'kbbbbbbb', 'kbkbbbbb',
    '.kbbbbbb', '.kbkbbbb', '.kbbbbbb', '..kkkkkk', '..kbbk..', '.kbYYbk.', '.kbYYbk.', '..kbbk..'].map(function (r, y) { return y < 4 ? r : r.replace(/\./g, 'k'); });
var BARS = 'bYk.bYk.';
var CRATE = ['kkkkkkkk', 'kbbbbbbk', 'kYYYYYYk', 'kYYYYYYk', 'kkkkkkkk', 'kbbbbbbk', 'kkkbkbkk', 'kbkbkkbk',
             'kbkbkkbk', 'kbkbkbbk', 'kbbbbbbk', 'kkkkkkkk', 'kYYYYYYk', 'kYYYYYYk', 'kbbbbbbk', 'kkkkkkkk'];

// the miners' things left about: a pick and a shovel, a water barrel, a heap of ore, a wheelbarrow
var TOOLS = ['........', 'YYY..YY.', '.YkbYYYY', '..b.YYYY', '..b..YYk', '...b.bk.', '...bbb..', '....b...',
             '...bbb..', '..b..b..', '..b..b..', '.b....b.', '.b....b.', 'b......b', 'k......k', '........'];
var BARREL = ['.kkkkkk.', 'kbbbbbbk', 'kkkkkkkk', 'kYYYYYYk', 'kkkkkkkk', 'kbYbbbkk', 'kbYbbbkk', 'kbYbbbkk',
              'kbYbbbkk', 'kbYbbbkk', 'kbYbbbkk', 'kkkkkkkk', 'kYYYYYYk', 'kkkkkkkk', 'kbYbbbkk', 'kkkkkkkk'];
var ORE = rep('........', 9).concat(['...kk...', '..kbYk..', '.kbbbbk.', '.kYbkbbk', 'kbbbYbbk', 'kbkbbbYk', 'kkkkkkkk']);
var BARROW = rep('........', 8).concat(['b.......', '.b......', '..kkkkkk', '..kbbbbk', '...kbbk.', '...kkkk.', '..k.kYYk', '.k...kk.']);

// spikes on the ground: they hurt
var SPIKES = rep('........', 3).concat(['..Y...Y.', '..Y...Y.', '..Y...Y.', '..Yk..Yk', '.YYk.YYk', '.YYk.YYk', '.YYk.YYk', '.YYk.YYk', 'YYYkYYYk', 'YYYkYYYk', 'YYYkYYYk', 'bbbkbbbk', 'kkkkkkkk']);

var TILES = [
    { name: 'cave', colour: RED, rows: P.EMPTY }
].concat(ROCK.tiles, [
    { name: 'silver', colour: WHITE, attr: 'solid', delay: 28, frames: [silver(false), silver(false), silver(false), silver(true)] }
], CAVE.tiles, [
    // a trestle over a shaft: its deck, to stand on, the posts under it and the braces between them
    { name: 'deck', colour: YELLOW, attr: SHELF, rows: DECK.concat(['bk....bk', '.bk..bk.', '..bkbk..', '...bk...', '..bkbk..', '.bk..bk.', 'bk....bk', 'k......b'], rep('........', 4)) },
    { name: 'deck on post', colour: YELLOW, attr: SHELF, rows: DECK.concat(rep(POST, 12)) },
    { name: 'post', colour: YELLOW, rows: rep(POST, 16) },
    { name: 'brace', colour: YELLOW, rows: ['kkkkkkkk', 'bbbbbbbb', 'kkkkkkkk', 'bk....bk', '.bk..bk.', '..bkbk..', '...bk...', '..bkbk..', '.bk..bk.', 'bk....bk'].concat(rep('........', 6)) },
    // the tunnel's props and the beam they hold up, under the roof
    { name: 'lintel', colour: YELLOW, rows: ['YYYYYYYY', 'bbbYbbbb', 'bbbbbbYb', 'kkkkkkkk'].concat(rep('........', 12)) },
    { name: 'lintel on post', colour: YELLOW, rows: ['YYYYYYYY', 'bbbYbbbb', 'bbbbbbYb', 'kkkkkkkk', '.kkYbkk.'].concat(rep(POST, 11)) },
    { name: 'chain', colour: YELLOW, rows: CHAIN.concat(CHAIN, CHAIN, CHAIN) },
    { name: 'rails', colour: WHITE, rows: rep('........', 11).concat(['YYYYYYYY', 'kkkkkkkk', 'bbb.bbb.', 'kkk.kkk.', '........']) },
    // an ore cart full of silver, 2 tiles wide
    { name: 'cart left', colour: WHITE, attr: 'solid', rows: CART },
    { name: 'cart right', colour: WHITE, attr: 'solid', rows: flip(CART) },
    // a lantern on the roof, flickering
    { name: 'lantern', colour: YELLOW, delay: 9, frames: [
        LANTERN.concat(LIGHT, ['bkkkkkkb', 'kkbkkbkk', 'kbkkkkbk', '.k.kk.k.', 'k.k..k.k', '.k....k.']),
        LANTERN.concat(['kkbYYbkk', 'kbYbYYbk', 'kbYYbYbk', 'kkbYYbkk', 'kkbbbbkk'], ['kbkkkkbk', 'bkkbbkkb', 'kkkkkkkk', '.k.kk.k.', 'k.k..k.k', '.k....k.'])] },
    // dynamite
    { name: 'crate', colour: RED, attr: 'solid', rows: CRATE },
    { name: 'spikes', colour: WHITE, attr: ['', '', 'hurts', 'hurts'], rows: SPIKES },
    { name: 'tools', colour: WHITE, rows: TOOLS },
    { name: 'barrel', colour: YELLOW, rows: BARREL },
    { name: 'ore', colour: WHITE, rows: ORE },
    { name: 'wheelbarrow', colour: WHITE, rows: BARROW },
    { name: 'stones', colour: RED, rows: rep('........', 9).concat(['...kk...', '..kbbk..', '.kbbYbk.', '.kbYYkkk', 'kkkkkbbk', 'kbbkbbYk', 'kYYkbYYk']) },
    // the mouth of a side tunnel, framed in timber (a door: up goes through), and the gate's key inside
    { name: 'tunnel top', colour: YELLOW, rows: ['YYYYYYYY', 'bbbYbbbb', 'kkkkkkkk', 'YbkkkkYb'].concat(rep('YbkkkkYb', 12)) },
    { name: 'tunnel', colour: YELLOW, rows: rep('YbkkkkYb', 16) },
    { name: 'gate key', colour: YELLOW, attr: 'key', rows: P.KEY },
    // the gate the miners are held behind: reaching it (with the key) frees them and ends the level
    { name: 'gate top', colour: WHITE, attr: 'locked+key', rows: ['kkkkkkkk', 'bbbbbbbb', 'bbbbbbbb', 'kkkkkkkk'].concat(rep(BARS.replace(/\./g, 'k'), 12)) },
    { name: 'gate', colour: WHITE, attr: 'locked+key', rows: rep(BARS.replace(/\./g, 'k'), 4).concat(['YYYYYYYY', 'bbbbbbbb', 'kkkkkkkk'], rep(BARS.replace(/\./g, 'k'), 7), ['YYYYYYYY', 'kkkkkkkk']) }
], P.basics({ coin: YELLOW, box: YELLOW, canteen: CYAN, star: YELLOW, bag: WHITE, heart: WHITE }).filter(function (t) { return !/^box( bonus| heart)?$/.test(t.name); }));

// ---- the level's parts in their places ---------------------------------------------------
SG.mine = {
    place: ROCK.place,          // (each '#' the right tile of rock)
    // (a higher map, by `more` rows: more bare cave in the middle)
    backdropOf: function (more) { return function (x, y) { return y < 9 ? SG.mine.backdrop(x, y) : y < 9 + more ? 'cave' : SG.mine.backdrop(x, y - more); }; },
    backdrop: function (x, y) { return y < 3 ? 'cave dark' : CAVE.at(x % CAVE_W, y - 3); }
};
TILES.push({ name: 'cave dark', colour: RED, rows: rep('kkkkkkkk', 16) });

var symbols = SG.symbolsFor({
    '.': 'cave', 'S': 'silver', '_': 'deck', 'T': 'deck on post', '|': 'post', '=': 'brace', '-': 'lintel', 'Y': 'lintel on post',
    '/': 'chain', 'r': 'rails', 'C': 'cart left', 'D': 'cart right', 'l': 'lantern', 'X': 'crate', 'o': 'stones', 'P': 'tools', 'B': 'barrel', 'O': 'ore', 'W': 'wheelbarrow', 'V': 'spikes', 't': 'tunnel top', 'y': 'tunnel', 'K': 'gate key', 'G': 'gate top', 'H': 'gate'
});
Object.keys(ROCK.symbols).forEach(function (k) { symbols[k] = ROCK.symbols[k]; });

SG.tileSets.push({
    name: 'Mine',
    colours: {
        border: 0,          // black
        background: 11,     // dark grey: the cave
        mc1: 8,             // b  orange: stone and timber in the lanterns' light
        mc2: 0              // k  black: cracks, outlines, the dark
    },
    tiles: TILES,
    blocks: P.BLOCKS,
    symbols: symbols
});
})();
