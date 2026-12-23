// common.js - Sundown Gulch: the tile pictures every tile set uses (each set has
// its own colours, so they look a little different in each): coins, strongboxes,
// pickups, the lamp post (a checkpoint), cacti, the letters of signs, and the helpers that build tiles.
// 16 rows of 8 double-wide pixels:  .  background   b  shared colour 1
//   k  shared colour 2   Y  the tile's own colour
var SG = window.SG || (window.SG = {});
SG.faults = [];                 // what the maps' parts find wrong as they are put together (make.js stops at them)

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
    // a key: the way out needs it (goal+key, locked+key)
    var KEY = ['........', '..kkkk..', '.kYYYYk.', 'kYYkkYYk', 'kYkkkkYk', 'kYYkkYYk', '.kYYYYk.', '..kYYk..',
               '..kYYk..', '..kYYkk.', '..kYYYYk', '..kYYkk.', '..kYYYYk', '..kYYkk.', '...kk...', '........'];
    // a lamp post: a checkpoint, 2 tiles high, so that its lantern is over the sheriff's head (touched, all of it turns
    // yellow: he starts here again after a life). Its own colour is in every quarter, as all four change.
    var LANTERN = ['...kk...', '..kkkk..', '.kkkkkk.', 'kYYYYYYk', 'kYYYYYYk', 'kYYYYYYk', 'kYYbbYYk', 'kYYbbYYk',
                   'kYYbbYYk', 'kYYYYYYk', 'kYYYYYYk', 'kYYYYYYk', '.kkkkkk.', '..kkkk..', '..kYYk..', '..kYYk..'];
    var POST = rep('..kYYk..', 13).concat(['.kkYYkk.', 'kkYYYYkk', 'kkkkkkkk']);
    // a sign with an arrow, over each level's way out (the other doors are only painted)
    var EXIT = ['YYYYYYYY', 'YYYYYYYY', 'YYYkkYYY', 'YYYkkYYY', 'YYYkkYYY', 'YYYkkYYY', 'YYYkkYYY', 'YYYkkYYY',
                'kkYkkYkk', 'YkkkkkkY', 'YYkkkkYY', 'YYYkkYYY', 'YYYYYYYY', 'YYYYYYYY', 'kkkkkkkk', 'kkkkkkkk'];
    var CACTUS = ['...kk...', '..kYYk..', '..kYYk..', '.kkYYk..', 'kYkYYk..', 'kYkYYkk.', 'kYkYYkYk', 'kYYYYkYk',
                  '.kkYYYYk', '..kYYkk.', '..kYYk..', '..kYYk..', '..kYYk..', '..kYYk..', '..kYYk..', '..kYYk..'];

    // The tiles every set has: coin, the boxes, the pickups. Colours: the coin's,
    // the boxes', and the canteen's, star's and money bag's (the heart red, the cartridges yellow, the lamp post blue until it is lit).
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
            { name: 'lamp post', colour: c.lamp === undefined ? C.BLUE : c.lamp, attr: 'checkpoint', rows: POST },
            { name: 'lamp post top', colour: c.lamp === undefined ? C.BLUE : c.lamp, attr: 'checkpoint', rows: LANTERN },   // (make.js puts it on the post)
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

    // A pattern of rough stones that repeats every w x h pixels: b stone, Y its shaded side, k the cracks.
    // points: the middle of each stone [x, y]. (Pixels are twice as wide as high, so x counts double.)
    function stones(w, h, points) {
        return function (x, y) {
            x = (x % w + w) % w; y = (y % h + h) % h;
            var a = 1e9, b = 1e9, at = null;
            points.forEach(function (p) {
                for (var i = -1; i < 2; i++) for (var j = -1; j < 2; j++) {
                    var dx = (p[0] + i * w - x) * 2, dy = p[1] + j * h - y, d = Math.sqrt(dx * dx + dy * dy);
                    if (d < a) { b = a; a = d; at = [dx, dy]; } else if (d < b) b = d;
                }
            });
            if (b - a < 1.7) return 'k';
            if (at[0] + at[1] < -2.5 || b - a < 3.4 && at[0] + at[1] < 1) return 'Y';      // away from the light
            return (x * 7 + y * 5) % 19 === 0 ? 'Y' : 'b';
        };
    }
    // Ground cut out of a pattern 4 tiles wide (o.across: another number) and 2 high: o.pixel(x, y); o.colour; o.noRoof: it never hangs over anything; o.crust(x, y) the
    // open top (8 rows, null: the pattern) in o.crustColour. Gives the tiles, and place(text, take): the
    // map's text with each '#' made the right tile's symbol, take(symbol, tile) told of each.
    var CUT = [0, 0, 1, 1, 0, 0, 0, 1, 2, 1, 1, 0, 0, 1, 1, 0], HANG = [2, 1, 1, 0, 0, 2, 4, 3, 1, 0, 1, 2, 2, 3, 5, 3];
    function terrain(o) {
        function tile(cx, cy, kind, s) {
            var rows = [];
            for (var y = 0; y < 16; y++) {
                var r = '', cut = CUT[y];
                for (var x = 0; x < 8; x++) {
                    var c = o.pixel(cx * 8 + x, cy * 16 + y), from = 15 - y - HANG[(cx * 8 + x) & 15];
                    if (kind === 'top' && y < 8) {
                        c = o.crust(cx * 8 + x, y) || (c === 'Y' ? 'b' : c);
                        if (y < 2) cut = 2 - y;
                    }
                    if (kind === 'bottom') { if (from < 0) c = '.'; else if (from < 2) c = 'k'; else if (from < 4 && c === 'b') c = 'Y'; }
                    if (s === 'l') c = x < cut ? '.' : x === cut ? 'k' : c;
                    if (s === 'r') c = x > 7 - cut ? '.' : x === 7 - cut ? 'k' : c;
                    r += c === '.' ? 'k' : c;                   // (what is open beside it: dark, whatever is behind)
                }
                rows.push(r);
            }
            return rows;
        }
        var tiles = [], symbols = {}, names = {}, code = 0x200;
        function add(name, rows, colour) {
            tiles.push({ name: name, colour: colour, attr: 'solid', rows: rows });
            names[name] = String.fromCharCode(code++); symbols[names[name]] = name;
        }
        var across = o.across || 4, last = across - 1;
        ['', 'l', 'r'].forEach(function (s) {
            (s === '' ? rep(0, across).map(function (z, i) { return i; }) : s === 'l' ? [0] : [last]).forEach(function (x) {
                add('top' + s + x, tile(x, 0, 'top', s), [o.crustColour, o.crustColour, o.colour, o.colour]);
                if (!o.noRoof) add('bottom' + s + x, tile(x, 0, 'bottom', s), o.colour);
                for (var y = 0; y < 2; y++) add('ground' + s + x + y, tile(x, y, '', s), o.colour);
            });
        });
        return { tiles: tiles, symbols: symbols, place: function (text) {
            var g = text.split('\n');
            function at(x, y) { return y < 0 || y >= g.length || x < 0 || x >= g[y].length || (o.solid || '#').indexOf(g[y][x]) >= 0; }
            return g.map(function (row, y) {
                return row.split('').map(function (c, x) {
                    if (c !== '#') return c;
                    var s = !at(x - 1, y) ? 'l0' : !at(x + 1, y) ? 'r' + last : '' + (x % across);
                    return names[!at(x, y - 1) ? 'top' + s : !at(x, y + 1) ? 'bottom' + s : 'ground' + s + (y & 1)];
                }).join('');
            }).join('\n');
        } };
    }

    return { KEY: KEY, stones: stones, terrain: terrain, outline: outline, picture: picture, timber: timber, C: C, rep: rep,flip: flip, EMPTY: EMPTY, CACTUS: CACTUS, basics: basics,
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

// A segment's rows. A first line ^ says that the rows above are left out (all open), a last line v2 that the
// last row comes 2 more times.
SG.segmentRows = function (s, rows) {
    var r = s.replace(/^\n/, '').replace(/\n\s*$/, '').split('\n').map(function (x) { return x.trim(); }), up = r[0] === '^', m = /^v(\d+)$/.exec(r[r.length - 1]);
    if (up) r.shift();
    if (m) { r.pop(); for (var i = 0; i < +m[1]; i++) r.push(r[r.length - 1]); }
    while (up && r.length < rows) r.unshift('.');
    return r;
};

// A level's map: segments of `rows` rows (each padded with `fill` to its widest
// row) side by side, then the rows of `bottom` (each a symbol repeated across).
SG.joinSegments = function (rows, fill, segments, bottom) {
    var out = [];
    for (var i = 0; i < rows; i++) out.push('');
    segments.forEach(function (s, n) {
        var r = SG.segmentRows(s, rows);
        if (r.length !== rows) throw new Error('Segment ' + (n + 1) + ' has ' + r.length + ' rows instead of ' + rows);
        var w = Math.max.apply(null, r.map(function (x) { return x.length; }));
        r.forEach(function (x, y) { out[y] += x + new Array(w - x.length + 1).join(fill); });
    });
    var w = out[0].length;
    (bottom || []).forEach(function (sym) { out.push(new Array(w + 1).join(sym)); });
    return out.join('\n');
};
