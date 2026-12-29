// variants.js - Sundown Gulch: the tile sets of levels 5 to 16: the four sets of levels 1 to 4
// (town.js, canyon.js, mine.js, hideout.js) at other times of day and year, each with a few tiles
// of its own (a river, lava, a key in the open). Each level has its own, so it keeps only the
// characters its map uses.
//   SG.variant(base, name, { colours, recolour, extra, symbols })
//     colours   what differs of the base's colours
//     recolour  [which tiles (a pattern for the name), how]: how is { from: to } for the tile's
//               own colours, or a function changing the tile
//     extra     more tiles; symbols: theirs for the maps
var SG = window.SG || (window.SG = {});

SG.variant = function (base, name, o) {
    var b = SG.tileSets.filter(function (s) { return s.name === base; })[0], out = {}, k;
    for (k in b) out[k] = b[k];
    out.name = name;
    out.colours = {};
    for (k in b.colours) out.colours[k] = b.colours[k];
    for (k in o.colours || {}) out.colours[k] = o.colours[k];
    out.tiles = b.tiles.concat(o.extra || []).map(function (t) {
        var n = {};
        for (var j in t) n[j] = t[j];
        (o.recolour || []).forEach(function (r) {
            if (!r[0].test(t.name)) return;
            if (typeof r[1] === 'function') { r[1](n); return; }
            function to(c) { return c in r[1] ? r[1][c] : c; }
            n.colour = Array.isArray(n.colour) ? n.colour.map(to) : to(n.colour);
        });
        return n;
    });
    out.symbols = {};
    for (k in b.symbols) out.symbols[k] = b.symbols[k];
    for (k in o.symbols || {}) {
        if (k in out.symbols) throw new Error(name + ': the symbol "' + k + '" is used twice');
        out.symbols[k] = o.symbols[k];
    }
    if (o.drip) out.drip = o.drip;
    SG.tileSets.push(out);
};

// The first column of each of a map's segments, and the one after the last
SG.columns = function (segments) {
    var x = 0, out = [0];
    segments.forEach(function (s) {
        var t = typeof s === 'string' ? s : s.room || s[s.length - 1];
        x += Math.max.apply(null, SG.segmentRows(t).map(function (r) { return r.length; }));
        out.push(x);
    });
    return out;
};

(function () {
var P = SG.parts, rep = P.rep, C = P.C;
function all(c) { var m = {}; for (var i = 0; i < 8; i++) m[i] = c; return m; }
function map(from, to) { var m = {}; m[from] = to; return m; }
function redraw(a, b) { return function (t) { t.rows = t.rows.map(function (r) { return r.split(a).join(b); }); }; }
var LAMP = /^lamp post/;

// what flows at the bottom of a chasm: its surface, and what is below it
function flow(name, colour, body) {
    var W = ['..YY....', 'YYYYY..Y', 'YbYYYYYY', 'YYYbbYYY'], still = rep('YYYYYYYY', 4), glint = ['YYYYYYYY', 'YYbbYYYY', 'YYYYYYYY', 'YYYYYYbb'];
    function shift(rows, n) { return rows.map(function (r) { return r.substr(n) + r.substr(0, n); }); }
    return [
        { name: name + ' top', colour: colour, delay: 8, frames: [0, 2, 4, 6].map(function (n) { return shift(W, n).concat(still, shift(glint, 8 - n), still); }) },
        { name: name, colour: colour, rows: body || rep('YYYYYYYY', 16) }
    ];
}
// a waterfall, 2 tiles wide: streaks running down, 4 rows a step, blue between white edges, the foam where it
// meets the water, and a bridge over it. All of them share the fall's characters (share, make.js):
// the foam takes 2 more and 36 bytes, the bridge 2
function fall(colour, foam, bridge) {
    var F = ['YYYYYY.Y', 'YYY.YY.Y', 'YYY.YY.Y', 'YYY.YY.Y', 'YYY.YYYY', '.YY.YYYY', '.YY.YYYY', '.YYYYYYY',
             '.YYYYYY.', '.YYYYYY.', 'YYYYYYY.', 'YYYYYYY.', 'Y.YYYYY.', 'Y.YYYYYY', 'Y.YYYY.Y', 'Y.YYYY.Y'];
    function down(n) { return F.map(function (r, y) { return F[(y - n + 16) % 16]; }); }
    var out = [];
    ['left', 'right'].forEach(function (side, i) {
        var c = i ? [colour, foam] : [foam, colour], other = i ? ['fall left', [0, 1, 2, 3]] : null;
        out.push({ name: 'fall ' + side, colour: c.concat(c), delay: 4, frames: [0, 4, 8, 12].map(down), share: other });
        out.push({ name: 'fall foam ' + side, colour: c.concat([foam, foam]), delay: 8, share: i ? ['fall foam left', [0, 1, 2, 3]] : ['fall left', [0, 1]], frames: [
            rep('........', 8).concat(['Y.YYY.YY', '.YYY.YYY', 'YY.YYY.Y', '.YYYYYYY', 'YYY.YYYY', 'YYYYYYYY', '.Y.YYY.Y', 'Y...Y...']),
            rep('........', 8).concat(['YYY.YYY.', 'Y.YYYY.Y', '.YYY.YYY', 'YYYYYYY.', 'YYYYY.YY', 'YYYYYYYY', 'YY.Y.YYY', '..Y...Y.'])] });
        out.push({ name: 'fall bridge ' + side, colour: [bridge, bridge].concat(c), attr: ['oneway', 'oneway', '', ''], share: ['fall left', [2, 3]],
            rows: ['YkYYYkYY', 'bkbbbkbb', 'kkkkkkkk', 'kkkkkkkk', 'kbkkbbkk', 'bbbkbbbb', 'kkbbbkkb', 'k.kkk.k.'].concat(rep('........', 8)) });
    });
    return out;
}
function withFalls(symbols) {
    var F = { '(': 'fall left', ')': 'fall right', '{': 'fall foam left', '}': 'fall foam right', '<': 'fall bridge left', '>': 'fall bridge right' };
    for (var k in F) symbols[k] = F[k];
    return symbols;
}
var OPEN_KEY = [{ name: 'open key', colour: C.YELLOW, attr: 'key', rows: P.KEY }];
// a mine's barred mouth in the rock, 1 x 2 tiles: a way out of a canyon
var MOUTH = [
    { name: 'mouth top', colour: C.YELLOW, attr: 'locked', rows: ['YYYYYYYY', 'bbbYbbbb', 'bbbbbbYb', 'kkkkkkkk'].concat(rep('YkYkkYkY', 12)) },
    { name: 'mouth', colour: C.YELLOW, attr: 'locked', rows: rep('YkYkkYkY', 5).concat(['YYYYYYYY', 'kkkkkkkk'], rep('YkYkkYkY', 7), ['YYYYYYYY', 'kkkkkkkk']) }
];

// ---- 5 to 8: over the border -------------------------------------------------------------------
// a border town, the sun just gone
SG.variant('Town', 'Border Town', {
    colours: { background: 2, sky: 4 },
    recolour: [[/^sky 1/, all(C.PURPLE)], [/^sky [23]/, all(C.RED)], [/^cloud/, all(C.PURPLE)], [/^heart/, all(C.WHITE)], [/^hills/, all(C.PURPLE)],
               [/^(saloon|stables) /, map(C.RED, C.GREEN)], [/^crate/, map(C.YELLOW, C.WHITE)]],
    extra: OPEN_KEY, symbols: { k: 'open key' }
});
// bad lands at noon, with a river through them
SG.variant('Canyon', 'Badlands', {
    colours: { background: 3, sky: 14 },
    recolour: [[/^dusk/, all(C.CYAN)], [/^dusk 3/, redraw('b', '.')], [/^streak/, function (t) { t.colour = C.CYAN; t.rows = rep('YYYYYYYY', 16); }],
               [/^canteen/, all(C.WHITE)], [/^deep/, all(C.BLUE)]],
    extra: flow('river', C.BLUE).concat(fall(C.BLUE, C.WHITE, C.YELLOW), OPEN_KEY, MOUTH),
    symbols: withFalls({ L: 'river top', N: 'river', k: 'open key', G: 'mouth top', J: 'mouth' })
});
// a copper mine: green ore in brown caves
SG.variant('Mine', 'Copper Mine', {
    colours: { background: 9 },
    recolour: [[/^(top|bottom|ground)/, map(C.RED, C.GREEN)], [/^(silver|ore|cart|wheelbarrow)/, all(C.GREEN)], [/^stones/, all(C.GREEN)]],
    extra: flow('water', C.CYAN), symbols: { L: 'water top', N: 'water' }
});
// the pines at dawn
SG.variant('Hideout', 'Pine Ridge', {
    colours: { background: 10, sky: 6 },
    recolour: [[/^dusk 1/, all(C.PURPLE)], [/^dusk 2/, all(C.PURPLE)], [/^stars/, all(C.CYAN)], [/^moon/, all(C.WHITE)],
               [/^heart/, all(C.RED)]]
});

// ---- 9 to 12: winter ------------------------------------------------------------------------------
SG.variant('Town', 'Frost Creek', {
    recolour: [[/^(sand|earth|boardwalk|roof|tank top|plank)/, map(C.YELLOW, C.WHITE)], [/^hills/, all(C.WHITE)], [/^cactus/, map(C.GREEN, C.WHITE)]],
    colours: { mc1: 15, mc2: 11 },
    extra: OPEN_KEY, symbols: { k: 'open key' }
});
SG.variant('Canyon', 'Frozen Pass', {
    colours: { background: 14, sky: 6, mc1: 15, mc2: 11 },
    recolour: [[/^(top|rock)/, map(C.RED, C.BLUE)], [/^(top|shelf|bridge$)/, map(C.YELLOW, C.WHITE)], [/^dusk/, all(C.BLUE)], [/^hills/, all(C.WHITE)],
               [/^streak/, function (t) { t.colour = C.BLUE; t.rows = rep('YYYYYYYY', 16); }],
               [/^deep/, all(C.BLUE)], [/^(spire|stones|boulder)/, all(C.WHITE)], [/^(cactus|scrub)/, all(C.WHITE)], [LAMP, map(C.BLUE, C.PURPLE)], [/^canteen/, all(C.RED)]],
    extra: OPEN_KEY.concat(MOUTH), symbols: { k: 'open key', G: 'mouth top', J: 'mouth' }
});
SG.variant('Mine', 'Ice Caverns', {
    colours: { background: 12, mc1: 14 },
    recolour: [[/^(top|bottom|ground)/, map(C.RED, C.CYAN)], [/^top/, map(C.YELLOW, C.WHITE)], [LAMP, map(C.BLUE, C.RED)], [/^stones/, all(C.CYAN)]],
    extra: flow('water', C.CYAN), symbols: { L: 'water top', N: 'water' },
    // water from the roof: a drop, 6 rows of 4 pixels, its splash, how many frames a step (8 lines) takes, and the pause
    drip: { colour: C.WHITE, delay: 2, wait: 130, drop: ['...Y', '...Y', '..YY', '..YY', '..YY', '..bb'], splash: ['....', 'Y..Y', '....', 'Y.Y.', '.Y.Y', 'YYYY'] }
});
SG.variant('Hideout', 'Snowbound', {
    colours: { background: 14, sky: 0, band: 6, mc1: 15 },
    recolour: [[/^(top|ground)/, map(C.RED, C.BLUE)], [/^(top|roof)/, all(C.WHITE)], [/^top/, function (t) { t.colour = [C.WHITE, C.WHITE, C.BLUE, C.BLUE]; }],
               [/^dusk 1/, all(C.BLUE)], [/^dusk 2/, all(C.BLUE)], [/^mountains/, map(C.PURPLE, C.BLUE)], [/^pine/, all(C.WHITE)], [LAMP, map(C.BLUE, C.RED)],
               [/^door/, function (t) { t.attr = 'locked'; }], [/^heart/, all(C.RED)]]
});

// ---- 13 to 16: night --------------------------------------------------------------------------------
// (under a sick green sky: the gunmen's blue coats must show)
SG.variant('Town', 'Ghost Town', {
    colours: { background: 5, sky: 0, mc1: 12, mc2: 0 },
    recolour: [[/^sky 1/, all(C.BLACK)], [/^sky [23]/, all(C.GREEN)], [/^(hills|cloud|cactus)/, all(C.BLACK)], [/^(sand|earth|boardwalk)/, map(C.YELLOW, C.CYAN)],
               [/^(store|mill|awning|bar|bottles|card)/, map(C.GREEN, C.CYAN)], [/^canteen/, all(C.WHITE)]],
    extra: OPEN_KEY, symbols: { k: 'open key' }
});
SG.variant('Canyon', 'Moonlit Canyon', {
    colours: { background: 11, sky: 0, mc1: 12, mc2: 0 },
    recolour: [[/^(top|shelf|bridge$)/, map(C.YELLOW, C.CYAN)], [/^(top|rock)/, map(C.RED, C.BLUE)], [/^dusk 3/, redraw('b', '.')], [/^dusk/, all(C.BLACK)],
               [/^streak/, function (t) { t.colour = C.BLACK; t.rows = rep('YYYYYYYY', 16); }], [/^(hills|deep)/, all(C.BLACK)],
               [/^(boulder|spire|stones)/, all(C.BLUE)]],
    extra: flow('river', C.CYAN).concat(fall(C.CYAN, C.WHITE, C.CYAN), OPEN_KEY), symbols: withFalls({ L: 'river top', N: 'river', k: 'open key' })
});
// a mine that broke through into fire
SG.variant('Mine', 'Furnace', {
    colours: { background: 2, mc1: 8 },
    recolour: [[/^(top|bottom|ground)/, map(C.RED, C.PURPLE)], [/^stones/, all(C.PURPLE)], [/^heart/, all(C.WHITE)]],
    extra: flow('lava', C.YELLOW), symbols: { L: 'lava top', N: 'lava' }
});
// the last stand, under a red moon
SG.variant('Hideout', 'Last Stand', {
    colours: { background: 9, sky: 0, band: 2 },
    recolour: [[/^dusk [12]/, all(C.RED)], [/^mountains/, map(C.PURPLE, C.RED)], [/^moon/, all(C.RED)], [/^stars/, all(C.PURPLE)], [/^(top|ground)/, map(C.RED, C.PURPLE)], [/^heart/, all(C.RED)]]
});
})();
