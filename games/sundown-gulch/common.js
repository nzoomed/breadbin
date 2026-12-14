// common.js - Sundown Gulch: the tile pictures every tile set uses (each set has
// its own colours, so they look a little different in each): coins, strongboxes,
// pickups, the lamp post (a checkpoint), cacti, the letters of signs, and the helpers that build tiles.
// 16 rows of 8 double-wide pixels:  .  background   b  shared colour 1
//   k  shared colour 2   Y  the tile's own colour
var SG = window.SG || (window.SG = {});

SG.parts = (function () {
    var C = { BLACK: 0, WHITE: 1, RED: 2, CYAN: 3, PURPLE: 4, GREEN: 5, BLUE: 6, YELLOW: 7 };
    function rep(s, n) { var a = []; for (var i = 0; i < n; i++) a.push(s); return a; }
    function flip(rows) { return rows.map(function (r) { return r.split('').reverse().join(''); }); }
    var EMPTY = rep('........', 16);

    // a spinning coin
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

    var CANTEEN = ['........', '...kk...', '..kbbk..', '...kk...', '..kkkk..', '.kYYYYk.', 'kYYbbYYk', 'kYbYYbYk',
                   'kYbYYbYk', 'kYYbbYYk', '.kYYYYk.', '..kkkk..', '........', '........', '........', '........'];
    var STAR = ['........', '...YY...', '...YY...', 'YYYYYYYY', '.YYbbYY.', '..YbbY..', '.YYbbYY.', 'YYYYYYYY',
                '...YY...', '...YY...', '........', '........', '........', '........', '........', '........'];
    var MONEY_BAG = ['........', '..kkkk..', '...bb...', '..kbbk..', '.kbbbbk.', 'kbbYYbbk', 'kbYbbbbk', 'kbbYYbbk',
                     'kbbbbYbk', 'kbbYYbbk', 'kbbbbbbk', '.kkkkkk.', '........', '........', '........', '........'];
    // a heart (one back), and a box of cartridges (shots)
    var HEART = ['........', '.kk..kk.', 'kYYkkYYk', 'kYYYYYYk', 'kYYYYYYk', 'kYYYYYYk', '.kYYYYk.', '..kYYk..',
                 '...kk...', '........', '........', '........', '........', '........', '........', '........'];
    var AMMO = ['........', '........', '..k..k..', '.kbkkbk.', 'kbbkkbbk', 'kbbkkbbk', 'kYYkkYYk', 'kYYkkYYk',
                'kYYkkYYk', 'kYYkkYYk', 'kYYkkYYk', 'kYYkkYYk', 'kkkkkkkk', 'kYYkkYYk', 'kYYkkYYk', 'kkkkkkkk'];
    // a lamp post: a checkpoint (touched, the sheriff starts here again after a life)
    var LAMP = ['..kkkk..', '.kYYYYk.', '.kYbbYk.', '.kYbbYk.', '.kYYYYk.', '..kkkk..', '...kk...', '...kk...',
                '...kk...', '...kk...', '...kk...', '...kk...', '...kk...', '...kk...', '..kkkk..', '.kkkkkk.'];
    // a sign with an arrow, over each level's way out (the other doors are only painted)
    var EXIT = ['YYYYYYYY', 'YYYYYYYY', 'YYYkkYYY', 'YYYkkYYY', 'YYYkkYYY', 'YYYkkYYY', 'YYYkkYYY', 'YYYkkYYY',
                'kkYkkYkk', 'YkkkkkkY', 'YYkkkkYY', 'YYYkkYYY', 'YYYYYYYY', 'YYYYYYYY', 'kkkkkkkk', 'kkkkkkkk'];
    var CACTUS = ['...kk...', '..kYYk..', '..kYYk..', '.kkYYk..', 'kYkYYk..', 'kYkYYkk.', 'kYkYYkYk', 'kYYYYkYk',
                  '.kkYYYYk', '..kYYkk.', '..kYYk..', '..kYYk..', '..kYYk..', '..kYYk..', '..kYYk..', '..kYYk..'];

    // The tiles every set has: coin, the boxes, the pickups. Colours: the coin's,
    // the boxes', and the canteen's, star's and money bag's (the heart red, the cartridges and the lamp post yellow).
    function basics(c) {
        return [
            { name: 'coin', colour: c.coin, attr: 'coin', delay: 6, frames: [COIN[0], COIN[1], COIN[2], COIN[1]] },
            { name: 'box', colour: c.box, attr: 'block:coin', rows: BOX },
            { name: 'box life', colour: c.box, attr: 'block:life', rows: BOX },
            { name: 'box power', colour: c.box, attr: 'block:power', rows: BOX },
            { name: 'box bonus', colour: c.box, attr: 'block:bonus', rows: BOX },
            { name: 'box heart', colour: c.box, attr: 'block:heart', rows: BOX },
            { name: 'box ammo', colour: c.box, attr: 'block:ammo', rows: BOX },
            { name: 'box used', colour: c.box, attr: 'solid', rows: BOX_USED },
            // an extra life, the power-up, 1000 points, a heart, shots
            { name: 'canteen', colour: c.canteen, attr: 'pickup:life', rows: CANTEEN },
            { name: 'star', colour: c.star, attr: 'pickup:power', rows: STAR },
            { name: 'money bag', colour: c.bag, attr: 'pickup:bonus', rows: MONEY_BAG },
            { name: 'heart', colour: c.heart === undefined ? C.RED : c.heart, attr: 'pickup:heart', rows: HEART },
            { name: 'cartridges', colour: c.ammo === undefined ? C.YELLOW : c.ammo, attr: 'pickup:ammo', rows: AMMO },
            { name: 'lamp post', colour: c.lamp === undefined ? C.YELLOW : c.lamp, attr: 'checkpoint', rows: LAMP },
            { name: 'exit sign', colour: C.YELLOW, attr: '', rows: EXIT }
        ];
    }
    // the symbols of those tiles in every set's maps
    var BASIC_SYMBOLS = {
        '$': 'coin', '?': 'box', '+': 'box life', '^': 'box power', '%': 'box bonus',
        'c': 'canteen', '*': 'star', 'm': 'money bag',
        '!': 'box heart', '&': 'box ammo', 'h': 'heart', 'a': 'cartridges', 'q': 'lamp post', 'Z': 'exit sign'
    };
    var BLOCKS = { used: 'box used', items: ['canteen', 'star', 'money bag', 'heart', 'cartridges'], powerShoot: false,
                   powerRapid: true };   // the star: rapid fire (hold fire) until a life is lost

    // sign letters, 3 x 5 (k ink on Y)
    var FONT = {
        ' ': ['YYY', 'YYY', 'YYY', 'YYY', 'YYY'],
        A: ['kkk', 'kYk', 'kkk', 'kYk', 'kYk'],
        B: ['kkY', 'kYk', 'kkY', 'kYk', 'kkY'],
        E: ['kkk', 'kYY', 'kkY', 'kYY', 'kkk'],
        H: ['kYk', 'kYk', 'kkk', 'kYk', 'kYk'],
        I: ['kkk', 'YkY', 'YkY', 'YkY', 'kkk'],
        J: ['YYk', 'YYk', 'YYk', 'kYk', 'kkk'],
        K: ['kYk', 'kYk', 'kkY', 'kYk', 'kYk'],
        L: ['kYY', 'kYY', 'kYY', 'kYY', 'kkk'],
        M: ['kYk', 'kkk', 'kkk', 'kYk', 'kYk'],
        N: ['kkY', 'kYk', 'kYk', 'kYk', 'kYk'],
        O: ['kkk', 'kYk', 'kYk', 'kYk', 'kkk'],
        P: ['kkk', 'kYk', 'kkk', 'kYY', 'kYY'],
        R: ['kkY', 'kYk', 'kkY', 'kYk', 'kYk'],
        S: ['kkk', 'kYY', 'kkk', 'YYk', 'kkk'],
        T: ['kkk', 'YkY', 'YkY', 'YkY', 'YkY'],
        U: ['kYk', 'kYk', 'kYk', 'kYk', 'kkk'],
        V: ['kYk', 'kYk', 'kYk', 'kYk', 'YkY'],
        X: ['kYk', 'kYk', 'YkY', 'kYk', 'kYk'],
        '!': ['YkY', 'YkY', 'YkY', 'YYY', 'YkY']
    };
    // a board with two letters, 7 rows: an edge, the letters, an edge
    function board(two, edge) {
        var rows = [edge || 'bbbbbbbb', 'YYYYYYYY'];
        for (var y = 0; y < 5; y++) {
            if (!FONT[two[0]] || !FONT[two[1]]) throw new Error('No letter for "' + two + '" on a sign');
            rows.push(FONT[two[0]][y] + 'Y' + FONT[two[1]][y] + 'Y');
        }
        return rows;
    }
    // a word as letter pairs, with a space either side (padded to pairs)
    function pairs(word) {
        var w = ' ' + word + (word.length % 2 ? '' : ' ');
        if (w.length % 2) w += ' ';
        var out = [];
        for (var i = 0; i < w.length; i += 2) out.push(w.substr(i, 2));
        return out;
    }

    // An outline through points [x, y]: top(x) is its highest point in column x (and never lower than
    // `ridge`, 8 heights that repeat)
    function outline(points, ridge) {
        return function (x) {
            var best = ridge[x & 7];
            for (var i = 0; i + 1 < points.length; i++) {
                var p = points[i], q = points[i + 1];
                if (x < p[0] || x > q[0]) continue;
                best = Math.min(best, p[0] === q[0] ? Math.min(p[1], q[1]) : Math.round(p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])));
            }
            return best;
        };
    }
    // A picture w x h tiles big, each pixel from pixel(x, y), cut into tiles: the tiles (equal ones
    // once; an empty one is the tile called `empty`) and at(column, row), the name of each.
    function picture(name, w, h, colour, empty, pixel) {
        var tiles = [], names = [], seen = {};
        for (var r = 0; r < h; r++) for (var c = 0; c < w; c++) {
            var rows = [];
            for (var y = 0; y < 16; y++) { var s = ''; for (var x = 0; x < 8; x++) s += pixel(c * 8 + x, r * 16 + y); rows.push(s); }
            var key = rows.join('');
            if (!/[^.]/.test(key)) seen[key] = empty;
            if (!seen[key]) tiles.push({ name: seen[key] = name + ' ' + c + ' ' + r, colour: colour, rows: rows });
            names.push(seen[key]);
        }
        return { tiles: tiles, at: function (c, r) { return names[r * w + c]; } };
    }
    // a timber lookout: planks to stand on, the posts and braces under them
    function timber(colour) {
        var shelf = ['oneway', 'oneway', '', ''], plank = ['YYYYYYYY', 'bbbbbbbk', 'kkkkkkkk', '.kb..bk.', '..kbbk..', '...kk...'].concat(rep('........', 10));
        return [
            { name: 'plank', colour: colour, attr: shelf, rows: plank },
            { name: 'plank post', colour: colour, attr: shelf, rows: plank.slice(0, 3).concat(rep('..kbbk..', 13)) },
            { name: 'post', colour: colour, rows: rep('..kbbk..', 16) }
        ];
    }

    return { outline: outline, picture: picture, timber: timber, C: C, rep: rep,flip: flip, EMPTY: EMPTY, CACTUS: CACTUS, basics: basics,
             BASIC_SYMBOLS: BASIC_SYMBOLS, BLOCKS: BLOCKS, board: board, pairs: pairs };
})();

// The symbols for a set: the basic ones and its own (an error if one is used twice)
SG.symbolsFor = function (own) {
    var out = {}, k;
    for (k in SG.parts.BASIC_SYMBOLS) out[k] = SG.parts.BASIC_SYMBOLS[k];
    for (k in own) {
        if (k in out) throw new Error('The symbol "' + k + '" is used twice');
        out[k] = own[k];
    }
    return out;
};

// A level's map: segments of `rows` rows (each padded with `fill` to its widest
// row) side by side, then the rows of `bottom` (each a symbol repeated across).
SG.joinSegments = function (rows, fill, segments, bottom) {
    var out = [];
    for (var i = 0; i < rows; i++) out.push('');
    segments.forEach(function (s, n) {
        var r = s.replace(/^\n/, '').replace(/\n\s*$/, '').split('\n').map(function (x) { return x.trim(); });
        if (r.length !== rows) throw new Error('Segment ' + (n + 1) + ' has ' + r.length + ' rows instead of ' + rows);
        var w = Math.max.apply(null, r.map(function (x) { return x.length; }));
        r.forEach(function (x, y) { out[y] += x + new Array(w - x.length + 1).join(fill); });
    });
    var w = out[0].length;
    (bottom || []).forEach(function (sym) { out.push(new Array(w + 1).join(sym)); });
    return out.join('\n');
};
