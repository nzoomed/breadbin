// town.js - Sundown Gulch: the Town tile set (Main Street), on a bright morning:
// painted wooden fronts and stone ones, awnings, boardwalks, a water tower, buttes far off.
// make.js turns it into one of the project's tile sets (see its notes).
var SG = window.SG || (window.SG = {});
SG.tileSets = SG.tileSets || [];

(function () {
// ---- tiles -------------------------------------------------------------------------
// 16 rows of 8 double-wide pixels:  .  sky   b  orange   k  brown   Y  the tile's colour
// colour: the tile's own colour (0-7), or one for each quarter [tl, tr, bl, br]
// attr: what touching it does: '' (nothing), solid, oneway (a platform), coin, goal,
//   block:<item> (bumped from below: coin, life, power, bonus, heart, ammo), pickup:<item>;
//   or one for each quarter
var P = SG.parts, rep = P.rep, flip = P.flip;
var RED = P.C.RED, WHITE = P.C.WHITE, YELLOW = P.C.YELLOW, CYAN = P.C.CYAN, PURPLE = P.C.PURPLE, GREEN = P.C.GREEN, BLUE = P.C.BLUE;

// ---- buildings ---------------------------------------------------------------------
// The three kinds of wall, a tile of each
var WALLS = {
    // painted boards, lying
    boards: ['YYYYYYYY', 'YYYYYYYY', 'YYYYYYYY', 'kkkkkkkk', 'YYYYYYYY', 'YYYYYYYY', 'YYYYYYYY', 'kkkkkkkk',
             'YYYYYYYY', 'YYYYYYYY', 'YYYYYYYY', 'kkkkkkkk', 'YYYYYYYY', 'YYYYYYYY', 'YYYYYYYY', 'kkkkkkkk'],
    // blocks of stone
    stone: ['YYYYYYYk', 'YYYYYYYk', 'YYYYYYYk', 'YYYYYYbk', 'YYYYYYYk', 'YYbbYbbk', 'bYbbbbbk', 'kkkkkkkk',
            'YYYkYYYY', 'YYYkYYYY', 'YYYkYYYY', 'YYbkYYYY', 'YYYkYYYY', 'YbbkYYbY', 'bbbkbYbb', 'kkkkkkkk'],
    // bare planks, standing
    planks: ['bbbkbbbk', 'bbbkbbbk', 'bbbkbkbk', 'bbbkbbbk', 'bbbkbbbk', 'bkbkbbbk', 'bbbkbbbk', 'bbbkbbbk',
             'bbbkbbbk', 'bbbkbbbk', 'bbbkbkbk', 'bbbkbbbk', 'bbbkbbbk', 'bkbkbbbk', 'bbbkbbbk', 'bbbkbbbk']
};
// the corner of a building, over a tile's outer edge
function leftEdge(rows) { return rows.map(function (r) { return 'kbk' + r.substr(3); }); }
function rightEdge(rows) { return rows.map(function (r) { return r.substr(0, 5) + 'kbk'; }); }
// the roof's edge, to stand on: a lit top, a moulding and its brackets, with the wall below
var CORNICE = ['YYYYYYYY', 'bbbbbbbb', 'bbbbbbbb', 'kkkkkkkk', 'bbbkbbbk', 'bbkkbbkk', 'bkkkbkkk', 'kkkkkkkk'];
// (the same for every building, a tile high: its brackets in the shadow under it)
var ROOF = CORNICE.concat(['kbbkkbbk', 'kbbkkbbk', 'kbbkkbbk', 'kkkkkkkk', 'bbbbbbbb', 'bbbbbbbb', 'kkkkkkkk', 'kkkkkkkk']);
// a striped awning over the street, to stand on, and the porch's beams in its shadow
var AWNING = ['YYYYYYYY', 'YYbbYYbb', 'YYbbYYbb', 'YYbbYYbb', 'YYbbYYbb', 'YYbbYYbb', 'kYkbkYkb', 'kkkkkkkk',
              'kkkkkkkk', 'bbbbbbbb', 'kkkkkkkk', 'kbkkkbkk', 'kbkkkbkk', 'kkkkkkkk', 'kkkkkkkk', 'kkkkkkkk'];
// (stone buildings have a ledge of stone)
var COURSE = ['YYYYYYYY', 'YYYYYYYY', 'bbbbbbbb', 'kkkkkkkk', 'YYYYYYYY'].concat(WALLS.stone.slice(5));
// a sash window, the sky's light in its panes
var WINDOW = ['kkkkkkkk', 'bbbbbbbb', 'bYkbbYkb', 'bkkbbkkb', 'bkkbbkkb', 'bkkbbkkb', 'bkkbbkkb', 'bbbbbbbb',
              'bYkbbYkb', 'bkkbbkkb', 'bkkbbkkb', 'bkkbbkkb', 'bkkbbkkb', 'bbbbbbbb', 'YYYYYYYY', 'kkkkkkkk'];
// The false front: the wall goes on above the roof behind it (A left end, M middle, B right end), square
// with a knob on each corner, round, or a barn's sloping roof (over 2 rows). . is the sky.
var KNOB = ['........', '........', '........', '..bb....', '.bbbk...', '.bbbk...', '..bk....', '..bk....'];
var MOULD = ['bbbbbbbb', 'bbbbbbbb', 'kkkkkkkk'];
function curve(edge, fill) {                    // everything under edge(x), a moulding along it
    return rep('', 16).map(function (z, y) {
        return rep('', 8).map(function (q, x) { var d = y - edge(x); return d < 0 ? '.' : d < 2 ? 'b' : d < 3 ? 'k' : fill ? fill[y][x] : 'Y'; }).join('');
    });
}
var CAPS = {
    square: { A: KNOB.concat(MOULD, rep('kbkYYYYY', 4), ['kbkkkkkk']), M: rep('........', 8).concat(MOULD, rep('YYYYYYYY', 4), ['kkkkkkkk']) },
    round: { A: curve(function (x) { return Math.round(3 + 12 * (1 - Math.sqrt(1 - Math.pow((7.5 - x) / 8, 2)))); }), M: curve(function () { return 3; }) },
    barn: { A: curve(function (x) { return 14 - 2 * x; }, WALLS.planks), M: curve(function () { return 0; }, WALLS.planks) }
};
Object.keys(CAPS).forEach(function (k) { CAPS[k].B = flip(CAPS[k].A); });
CAPS.barn.B = curve(function (x) { return 2 * x; }, WALLS.planks);      // (its planks run on from the middle's)
// a balcony's rail along the wall, and a post of the porch
var BALCONY = WALLS.boards.slice(0, 8).concat(['bbbbbbbb', 'kkkkkkkk', 'bkYYbkYY', 'bkYYbkYY', 'bkYYbkYY', 'bkYYbkYY', 'bbbbbbbb', 'kkkkkkkk']);
var PORCH = WALLS.boards.map(function (r) { return r.substr(0, 2) + 'kbbk' + r.substr(6); });
var DOOR_TOP = ['YYYYYYYY', 'kkkkkkkk', 'bbbbbbbb', 'bkkkkkkb', 'bkYkkYkb', 'bkkkkkkb', 'bbbbbbbb', 'bkYYYYkb',
                'bYYYYYYb', 'bYkkkkYb', 'bYkYYkYb', 'bYkYYkYb', 'bYkYYkYb', 'bYkkkkYb', 'bYYYYYYb', 'bYYYYYYb'];
var DOOR = ['bYYYYYYb', 'bYYYYkYb', 'bYYYYbYb', 'bYYYYYYb', 'bYkkkkYb', 'bYkYYkYb', 'bYkYYkYb', 'bYkYYkYb',
            'bYkYYkYb', 'bYkYYkYb', 'bYkYYkYb', 'bYkkkkYb', 'bYYYYYYb', 'bYYYYYYb', 'kkkkkkkk', 'bbbbbbbb'];
// the saloon's: two swinging doors with the dark room behind them
var SWING_TOP = ['YYYYYYYY', 'kkkkkkkk', 'bbbbbbbb'].concat(rep('bkkkkkkb', 8), ['bYkkkkYb', 'bYYkkYYb', 'bYYkkYYb', 'bbbkkbbb', 'bYYkkYYb']);
var SWING = ['bbbkkbbb', 'bYYkkYYb', 'bbbkkbbb', 'bYYkkYYb', 'bbbkkbbb', 'bYYkkYYb', 'bbbkkbbb', 'bYYkkYYb'].concat(rep('bkkkkkkb', 7), ['bbbbbbbb']);
// the stables': a big door with a brace
var BARN_TOP = ['kkkkkkkk', 'YYYYYYYY', 'YbbkbbbY', 'YYbkbbbY', 'YYbkbbbY', 'YbYkbbbY', 'YbYkbbbY', 'YbbYbbbY', 'YbbYbbbY', 'YbbkYbbY', 'YbbkYbbY', 'YbbkbYbY', 'YbbkbYbY', 'YbbkbbYY', 'YbbkbbYY', 'YYYYYYYY'];
var BARN = BARN_TOP.slice(1).concat(['kkkkkkkk']);
var LEDGE_ATTR = ['oneway', 'oneway', '', ''];

// The fronts. wall: above; doors; sign: its word; cap: the false front's; awning: its colour. Each
// gets its tiles in its colour (the characters are the same, so more colours cost no characters).
var FRONTS = {
    store: { wall: 'boards', colour: GREEN, sign: 'STORE', cap: 'square', awning: WHITE },
    saloon: { wall: 'boards', colour: RED, sign: 'SALOON', cap: 'round', awning: YELLOW, top: SWING_TOP, door: SWING },
    bank: { wall: 'stone', colour: YELLOW, sign: 'BANK', cap: 'square' },
    stables: { wall: 'planks', colour: RED, cap: 'barn', awning: RED, top: BARN_TOP, door: BARN },
    hotel: { wall: 'boards', colour: BLUE, sign: 'HOTEL', cap: 'round', awning: WHITE },
    barber: { wall: 'boards', colour: WHITE, sign: 'BATHS', cap: 'square', awning: RED },
    undertaker: { wall: 'planks', colour: PURPLE, cap: 'square', awning: PURPLE },
    lodge: { wall: 'boards', colour: PURPLE, sign: 'INN', cap: 'round', awning: YELLOW },
    mill: { wall: 'planks', colour: GREEN, sign: 'TOOLS', cap: 'square', awning: GREEN },
    jail: { wall: 'stone', colour: WHITE, sign: 'JAIL', cap: 'square' }
};
var FRONT_TILES = [{ name: 'roof', colour: YELLOW, attr: LEDGE_ATTR, rows: ROOF }];
[RED, WHITE, YELLOW, PURPLE, GREEN].forEach(function (c) { FRONT_TILES.push({ name: 'awning ' + c, colour: c, attr: LEDGE_ATTR, rows: AWNING }); });
Object.keys(FRONTS).forEach(function (n) {
    var f = FRONTS[n], w = WALLS[f.wall], c = f.colour;
    function add(piece, rows, attr) { FRONT_TILES.push({ name: n + ' ' + piece, colour: c, attr: attr, rows: rows }); }
    add('wall', w); add('wall left', leftEdge(w)); add('wall right', rightEdge(w));
    if (f.wall === 'stone') add('ledge', COURSE, LEDGE_ATTR);
    if (f.wall === 'boards') { add('balcony', BALCONY); add('porch', PORCH); }
    'AMB'.split('').forEach(function (p) { add('cap ' + p, CAPS[f.cap][p]); });
    add('window', WINDOW);
    if (n !== 'jail') { add('door top', f.top || DOOR_TOP); add('door', f.door || DOOR); }
});
// a sign tile: two tall letters on a board
function signTiles(word) {
    return P.pairs(word).map(function (two, i) {
        var b = P.board(two), rows = ['bbbbbbbb', 'YYYYYYYY'];
        for (var y = 2; y < 7; y++) rows.push(b[y], b[y]);
        return { name: word + ' sign ' + i, colour: YELLOW, rows: rows.concat(['YYYYYYYY', 'YYYYYYYY', 'bbbbbbbb', 'kkkkkkkk']) };
    });
}
var SIGNS = [];
Object.keys(FRONTS).forEach(function (n) { if (FRONTS[n].sign) SIGNS = SIGNS.concat(signTiles(FRONTS[n].sign)); });

// ---- inside the saloon (a room: doors.inc) ---------------------------------------------------
// Everything in front of a wall of planks, all filled in: no sky shows inside. The wall is one
// character, which is also what the key leaves behind.
var INSIDE = WALLS.planks.map(function (r) { return r.substr(0, 4) + r.substr(0, 4); });
function within(rows) {                         // rows with the wall showing through their dots
    return rows.map(function (r, y) { return r.split('').map(function (c, x) { return c === '.' ? INSIDE[y][x] : c; }).join(''); });
}
var BAR = ['YYYYYYYY', 'YYYYYYYY', 'bbbbbbbb', 'kkkkkkkk', 'kbbbkbbb', 'kbYbkbYb', 'kbYbkbYb', 'kbYbkbYb',
           'kbYbkbYb', 'kbYbkbYb', 'kbYbkbYb', 'kbbbkbbb', 'kkkkkkkk', 'bbbbbbbb', 'YYYYYYYY', 'kkkkkkkk'];
var SHELF = ['kkkkkkkk', 'kkYkkkkk', 'kkYkkYkk', 'kYYYkYkk', 'kYbYYYYk', 'kYbYYbYk', 'kYYYYYYk', 'bbbbbbbb'];
var ROOM = [
    { name: 'room wall', colour: RED, rows: INSIDE },
    { name: 'room side', colour: RED, attr: 'solid', rows: rep('kbkkkbkk', 16) },
    { name: 'room ledge', colour: YELLOW, attr: LEDGE_ATTR, rows: CORNICE.concat(INSIDE.slice(8)) },
    { name: 'room lamp', colour: YELLOW, rows: within(rep('...kk...', 3).concat(['..kkkk..', '.kYYYYk.', '.kYYYYk.', 'kYYYYYYk', 'kkkkkkkk', '..YYYY..', '...YY...'], rep('........', 6))) },
    { name: 'bar', colour: GREEN, attr: LEDGE_ATTR, rows: BAR },
    { name: 'bottles', colour: GREEN, rows: SHELF.concat(SHELF) },
    { name: 'red bottles', colour: [RED, YELLOW, WHITE, RED], rows: SHELF.concat(SHELF) },
    { name: 'card table', colour: GREEN, rows: within(rep('........', 8).concat(['YYYYYYYY', 'kYYYYYYk', 'kkkkkkkk', '...kk...', '...kk...', '...kk...', '..kkkk..', '.kkkkkk.'])) },
    { name: 'jail key', colour: YELLOW, attr: 'key', rows: within(P.KEY) }
];
// what SG.town.place draws for the symbols of a room
var ROOM_SYMBOLS = { '#': 'room side', '=': 'room ledge', 'L': 'room lamp', 'b': 'bar', 'o': 'bottles', 'O': 'red bottles', 'T': 'card table',
                     'K': 'jail key', 'r': 'saloon wall', 'R': 'saloon window', 'd': 'saloon door top', 'D': 'saloon door' };

// ---- the street: sand, the ground under it, and the boardwalk along the fronts --------------
function earth(x, y) {
    var h = (x * 13 + y * 29 + ((x * y) % 7) * 5) % 47;
    return h < 3 ? 'k' : h === 9 || h === 10 ? 'Y' : 'b';
}
function ground(cx, row) {
    var rows = [];
    for (var y = 0; y < 16; y++) {
        var s = '';
        for (var x = 0; x < 8; x++) {
            var px = cx * 8 + x, deep = 4 + [0, 1, 2, 2, 1, 1, 0, 0, 1, 2, 3, 2, 1, 0, 0, 0][px & 15], yy = row * 16 + y;
            s += yy < deep ? (yy > 1 && (px * 5 + yy * 3) % 13 === 0 ? 'b' : 'Y') : yy === deep ? ((px & 3) ? 'b' : 'Y') : yy === 22 + (px >> 2) % 3 ? 'k' : earth(px, yy);
        }
        rows.push(s);
    }
    return rows;
}
var WALK = ['YYYYYYYY', 'bbbbbbbb', 'kkkkkkkk', 'bbbkbbbb', 'bbbkbbbb', 'bbbkbbbb', 'kkkkkkkk', 'kkkkkkkk'].concat(ground(0, 0).slice(8));

// ---- the backdrop: the morning sky and the buttes ------------------------------------------
// Light blue above character row 7, cyan below it (skyRow): the tiles fade one into the other.
function bands(pairs) { return pairs.split(' ').map(function (p) { return rep(p, 4).join(''); }); }
var BACK = [
    { name: 'sky 1', colour: BLUE, rows: bands('YY YY Y. YY .Y Y. .Y Y. .. .Y .. Y. .. .. .. ..') },
    { name: 'sky 2', colour: CYAN, rows: bands('.. .. .. .. .. .. .. .. .Y .. .. Y. .. .Y .. Y.') },
    { name: 'sky 3', colour: CYAN, rows: bands('.Y Y. .. .Y Y. YY .Y YY YY YY YY YY YY YY YY YY') }
];
var CLOUD = ['................................', '................................', '.............YYYY...............', '..........YYYYYYYYY.............',
             '.........YYYYYYYYYYY...YYY......', '.....YYYYYYYYYYYYYYYYYYYYYYY....', '...YYYYYYYYYYYYYYYYYYYYYYYYYYY..', '..YYYYYYYYYYYYYYYYYYYYYYYYYYYYY.',
             '....YYYYYYYYYYYYYYYYYYYYYYY.....', '........YYYYYYY..YYYYY..........'].concat(rep(rep('.', 32).join(''), 6));
[0, 1, 2, 3].forEach(function (n) { BACK.push({ name: 'cloud ' + n, colour: WHITE, rows: CLOUD.map(function (r) { return r.substr(n * 8, 8); }) }); });
// (x in pixels, y down from row 8)
var HILLS_W = 20;
var top = P.outline([[0, 60], [14, 40], [17, 34], [18, 22], [20, 20], [30, 19], [38, 21], [39, 33], [42, 39], [56, 48], [76, 60], [88, 47], [92, 41], [93, 33], [97, 32], [98, 42], [103, 48], [116, 60], [160, 60]],
                    [43, 42, 42, 43, 44, 44, 45, 44]);
var HILLS = P.picture('hills', HILLS_W, 3, PURPLE, 'sky', function (x, y) {
    if (y < top(x) || y > 42 && (y & 1)) return '.';
    if (y > 45) return (x & 1) ? '.' : 'Y';
    return (x === 22 && y > 22 && y < 32) || (x === 35 && y > 23 && y < 37) || (x === 28 && y > 21 && y < 28) ? 'k' : x === 19 && y > 23 && y < 34 ? 'b' : 'Y';
});

// ---- things in the street ------------------------------------------------------------------
var CRATE = ['kkkkkkkk', 'kYYYYYYk', 'kkkkkkkk', 'kYbbbbYk', 'kYYbbbYk', 'kbYYbbbk', 'kbbYYbbk', 'kbbYYbbk',
             'kbbbYYbk', 'kbbbbYYk', 'kYbbbYYk', 'kYbbbbYk', 'kYbbbbYk', 'kkkkkkkk', 'kYYYYYYk', 'kkkkkkkk'];
var BARREL = ['.kkkkkk.', 'kbYbbbkk', 'kkkkkkkk', 'kYYYYYYk', 'kkkkkkkk', 'bYbbbbkk', 'bYbbbbkk', 'bYbbbbkk',
              'bYbbbbkk', 'bYbbbbkk', 'bYbbbbkk', 'kkkkkkkk', 'kYYYYYYk', 'kkkkkkkk', 'kbYbbbkk', '.kkkkkk.'];
var TROUGH = rep('........', 8).concat(['kbbbbbbb', 'kYYYYYYY', 'kbbbbbbb', 'kbbbbbbb', 'kkkkkkkk', '.kbk....', '.kbk....', '.kbk....']);
var RAIL = rep('........', 6).concat(['..kbk...', '..kbk...', 'bbbbbbbb', 'bbbbbbbb', 'kkkkkkkk', '..kbk...', '..kbk...', '..kbk...', '..kbk...', '..kbk...']);
// the water tower's tank
var TANK = ['bbbkbbbk', 'bbbkbbbk', 'YYYYYYYY', 'kkkkkkkk', 'bbbkbbbk', 'bbbkbbbk', 'bbbkbbbk', 'bbbkbbbk'];
function tank(s) {
    return TANK.concat(TANK).map(function (q) { return s === 'left' ? '.kb' + q.substr(3) : s === 'right' ? q.substr(0, 5) + 'kk.' : q; });
}
var TANK_TOP = ['YYYYYYYY', 'bbbbbbbb', 'kkkkkkkk'];        // its lid, to stand on
// a chimney, and its smoke
var CHIMNEY = rep('........', 5).concat(['kkkkkkkk', 'kYYbYYYk', 'kkkkkkkk', '.kYYbYk.', '.kbYYYk.', '.kkkkkk.', '.kYbYYk.', '.kYYYbk.', '.kkkkkk.', '.kYYbYk.', '.kYYYYk.']);
var SMOKE = [
    ['........', '.....Y..', '....YYY.', '.....Y..', '........', '...YY...', '..YYYY..', '...YY...', '........', '...Y....', '..YY....', '........', '........', '...Y....', '...Y....', '...YY...'],
    ['......Y.', '.....YY.', '........', '....Y...', '...YYY..', '...YYY..', '....Y...', '........', '..YY....', '..YYY...', '...Y....', '........', '...Y....', '...YY...', '....Y...', '........'],
    ['.....YY.', '........', '....YY..', '...YYYY.', '....YY..', '........', '...Y....', '..YYY...', '..YY....', '........', '........', '...Y....', '..YY....', '...Y....', '........', '...Y....']
];
// the jail's door: reaching it with the key, the gang around it beaten, frees the prisoner and ends the level
var JAIL_TOP = ['YYYYYYYY', 'kkkkkkkk', 'bbbbbbbb', 'bbbbbbbb'].concat(rep('bkYkYkYb', 5), ['bbbbbbbb'], rep('bkYkYkYb', 6));
var JAIL = ['bkYkYkYb', 'bkYkYkYb', 'bbbbbbYb', 'bbYYYbYb', 'bbYkYbYb', 'bbbbbbYb', 'bkYkYkYb', 'bbbbbbbb'].concat(rep('bkYkYkYb', 7), ['bbbbbbbb']);

var TILES = [
    { name: 'sky', colour: 0, rows: P.EMPTY },
    { name: 'sand 0', colour: YELLOW, attr: 'solid', rows: ground(0, 0) },
    { name: 'sand 1', colour: YELLOW, attr: 'solid', rows: ground(1, 0) },
    { name: 'earth 0', colour: YELLOW, attr: 'solid', rows: ground(0, 1) },
    { name: 'boardwalk', colour: YELLOW, attr: 'solid', rows: WALK },
    { name: 'crate', colour: YELLOW, attr: 'solid', rows: CRATE },
    { name: 'barrel', colour: YELLOW, attr: 'solid', rows: BARREL },
    { name: 'jail door top', colour: WHITE, attr: 'locked+key', rows: JAIL_TOP },
    { name: 'jail door', colour: WHITE, attr: 'locked+key', rows: JAIL },
    // scenery
    { name: 'cactus', colour: GREEN, attr: 'hurts', rows: P.CACTUS },
    { name: 'rail', colour: YELLOW, rows: RAIL },
    { name: 'trough left', colour: BLUE, rows: TROUGH },
    { name: 'trough right', colour: BLUE, rows: flip(TROUGH) },
    { name: 'tank left', colour: YELLOW, rows: tank('left') },
    { name: 'tank', colour: YELLOW, rows: tank() },
    { name: 'tank right', colour: YELLOW, rows: tank('right') },
    { name: 'tank top left', colour: YELLOW, attr: LEDGE_ATTR, rows: TANK_TOP.concat(tank('left').slice(3)) },
    { name: 'tank top', colour: YELLOW, attr: LEDGE_ATTR, rows: TANK_TOP.concat(tank().slice(3)) },
    { name: 'tank top right', colour: YELLOW, attr: LEDGE_ATTR, rows: TANK_TOP.concat(tank('right').slice(3)) },
    { name: 'rope', colour: YELLOW, rows: rep('...bb...', 2).concat(rep('...bk...', 14)) },
    { name: 'plank rope', colour: YELLOW, attr: LEDGE_ATTR, rows: ['YYYYYYYY', 'bbbbbbbk', 'kkkkkkkk'].concat(rep('...bk...', 13)) },
    { name: 'chimney', colour: RED, rows: CHIMNEY },
    { name: 'smoke', colour: WHITE, delay: 14, frames: SMOKE }
]
    .concat(P.timber(YELLOW), P.basics({ coin: YELLOW, box: YELLOW, canteen: BLUE, star: YELLOW, bag: YELLOW }).filter(function (t) { return t.name !== 'box bonus' && t.name !== 'box heart'; }), FRONT_TILES, SIGNS, ROOM, BACK, HILLS.tiles);

var own = {
    '.': 'sky', 'X': 'crate', 'U': 'barrel', '[': 'jail door top', ']': 'jail door',
    'C': 'cactus', 'n': 'rail', '(': 'trough left', ')': 'trough right', 'i': 'post',
    'l': 'tank left', 't': 'tank', 'j': 'tank right', 'G': 'tank top left', 'T': 'tank top', 'H': 'tank top right', '/': 'rope', 'u': 'chimney', 'z': 'smoke',
    'B': 'plank', 'P': 'plank post', 'E': 'plank rope'
};
// what place() draws: symbols of their own
var SYM = {}, code = 0x100;
function sym(tile) { SYM[tile] = String.fromCharCode(code++); own[SYM[tile]] = tile; }
FRONT_TILES.concat(SIGNS, ROOM).forEach(function (t) { sym(t.name); });
['sand 0', 'sand 1', 'earth 0', 'boardwalk'].forEach(sym);

SG.tileSets.push({
    name: 'Town',
    // the characters' colours: background, shared colour 1 (b), shared colour 2 (k)
    colours: {
        border: 0,          // black
        background: 3,      // cyan: the sky low down
        sky: 14, skyRow: 7, // light blue: above character row 7 (the lower half of 'sky 3', all cyan)
        mc1: 8,             // b  orange: wood and earth
        mc2: 9              // k  brown: outlines
    },
    tiles: TILES,
    // a bumped box turns into 'box used'; the items boxes give: an extra life, the power-up, 1000 points
    blocks: P.BLOCKS,
    symbols: SG.symbolsFor(own)
});

// ---- a town level's map ------------------------------------------------------------------
// Segments of 12 rows side by side (each padded with sky to its widest row), then two rows of
// street: sand, or a boardwalk along a building. A segment that is a front is [its name in
// FRONTS, its rows] (two fronts in one segment: [name, name, column where the second starts, rows]).
// A segment { room: rows } is a room with a wooden floor: ROOM_SYMBOLS, and . its wall.
// In a front:  _ roof   - awning   r wall   R window   d D door   S sign   b balcony   p porch post
//              A M B the false front's top
function lines(s) { return SG.segmentRows(s, 12); }
var CLOUDS = [5, 26, 49, 108], BUTTES = [3, 44, 76, 105];      // (their first columns)
SG.town = {
    place: function (segments) {
        var walk = '';
        var map = SG.joinSegments(12, '.', segments.map(function (seg) {
            if (seg.room) {
                var inside = lines(seg.room);
                walk += rep('=', inside[0].length).join('');
                return inside.map(function (r) { return r.split('').map(function (c) { return ROOM_SYMBOLS[c] ? SYM[ROOM_SYMBOLS[c]] : c; }).join(''); }).join('\n');
            }
            var front = typeof seg !== 'string', g = lines(front ? seg[seg.length - 1] : seg);
            var w = Math.max.apply(null, g.map(function (r) { return r.length; })), next = {};
            function part(x) { return seg.length > 2 && x >= seg[2] ? seg[1] : seg[0]; }
            function isFront(x, y) { return front && x >= 0 && x < g[y].length && '_-rRdDSbpAMB[]Z'.indexOf(g[y][x]) >= 0; }
            for (var i = 0; i < w; i++) walk += isFront(i, 11) ? '=' : '.';
            if (!front) return seg;
            // the building whole: wall under all of its roof, a barn's roof as wide as it is, chimneys on the roof
            function fault(x, y, what) { SG.faults.push(what + ': ' + part(x) + ', column ' + x + ', row ' + y + ' of "' + g[y] + '"'); }
            for (var c = 0; c < w; c++) {
                for (var y0 = 0; y0 < 12 && g[y0][c] !== '_'; y0++) if (g[y0][c] === 'u' && g[y0 + 1][c] !== '_') fault(c, y0, 'a chimney off the roof');
                if (y0 === 12) { if (isFront(c, 11)) fault(c, 11, 'a wall with no roof'); continue; }
                for (var y1 = y0; y1 < 12; y1++) if (!isFront(c, y1)) fault(c, y1, 'a hole in a wall');
                if (FRONTS[part(c)].cap === 'barn') {
                    var end = part(c - 1) !== part(c) || !isFront(c - 1, y0) ? 'A' : part(c + 1) !== part(c) || !isFront(c + 1, y0) ? 'B' : '';
                    if (end ? g[y0 - 1][c] !== end : '.AB'.indexOf(g[y0 - 1][c]) >= 0) fault(c, y0 - 1, 'a barn\'s roof that does not fit');
                }
            }
            // the false front's top on its own building, all of it
            g.forEach(function (r, y) {
                for (var x = r.indexOf('A'); x >= 0; x = r.indexOf('A', x + 1)) {
                    var to = r.indexOf('B', x);
                    for (var x2 = x; x2 <= to; x2++) if (part(x2) !== part(to)) { fault(x, y, 'a sign half on the next building'); break; }
                    for (x2 = x; x2 <= to; x2++) for (var y2 = y + 1; g[y2][x2] !== '_'; y2++) if (!isFront(x2, y2) || y2 > y + 2) { fault(x2, y2, 'a sign off its roof'); break; }
                }
            });
            return g.map(function (r, y) {
                return r.split('').map(function (c, x) {
                    var n = part(x), side = !isFront(x - 1, y) || part(x - 1) !== n ? ' left' : !isFront(x + 1, y) || part(x + 1) !== n ? ' right' : '';
                    if (c === 'S') { next[n] = next[n] || 0; return SYM[FRONTS[n].sign + ' sign ' + next[n]++]; }
                    var p = 'wall'; if (c === 'r') return SYM[n + ' ' + p + side];
                    if (c === '_') return SYM.roof;
                    if (c === '-') return SYM[FRONTS[n].wall === 'stone' ? n + ' ledge' : 'awning ' + FRONTS[n].awning];
                    p = { 'R': 'window', 'd': 'door top', 'D': 'door', 'b': 'balcony', 'p': 'porch', 'A': 'cap A', 'M': 'cap M', 'B': 'cap B' }[c];
                    return p ? SYM[n + ' ' + p] : c;
                }).join('');
            }).join('\n');
        }), []);
        return map + '\n' + walk.split('').map(function (c, x) { return SYM[c === '=' ? 'boardwalk' : 'sand ' + (x & 1)]; }).join('') +
            '\n' + walk.split('').map(function (c, x) { return SYM['earth 0']; }).join('');
    },
    backdrop: function (x, y) { return SG.town.sky(x, y, CLOUDS, BUTTES); },
    // (another town's clouds and buttes: their first columns)
    sky: function (x, y, CLOUDS, BUTTES) {
        if (y === 0) return 'sky 1';
        if (y === 2) return 'sky 2';
        if (y === 3) return 'sky 3';
        // clouds and buttes only where nothing stands in front of them (each such pair costs characters)
        if (y === 4) for (var i = 0; i < CLOUDS.length; i++) if (x >= CLOUDS[i] && x < CLOUDS[i] + 4) return 'cloud ' + (x - CLOUDS[i]);
        if (y >= 8 && y < 11) {
            for (i = 0; i < BUTTES.length; i++) if (x >= BUTTES[i] && x < BUTTES[i] + 10) return HILLS.at(x - BUTTES[i], y - 8);
            return HILLS.at(0, y - 8);
        }
        return 'sky';
    }
};
})();
