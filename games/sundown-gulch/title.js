// title.js - Sundown Gulch: the title picture, drawn here pixel by pixel in the
// C64's colours: the sun going down behind the mesas, the town in silhouette,
// and the name. make.js turns it into a Koala picture (160 x 200 double-wide
// pixels, at most 4 colours in each 4 x 8 block, black shared by all).
var SG = window.SG || (window.SG = {});

SG.titlePicture = function (notes) {
    'use strict';
    var W = 160, H = 200, px = new Uint8Array(W * H);
    var BLACK = 0, WHITE = 1, RED = 2, PURPLE = 4, BLUE = 6, YELLOW = 7, ORANGE = 8, BROWN = 9, LRED = 10, DGREY = 11;
    function dot(x, y, c) { if (x >= 0 && x < W && y >= 0 && y < H) px[y * W + x] = c; }
    function box(x0, y0, x1, y1, c) { for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) dot(x, y, c); }
    var HORIZON = 144;

    // ---- the sky: bands from night to sundown, each 8-row edge dithered -----
    var bands = [[0, BLUE], [40, PURPLE], [72, RED], [104, LRED], [128, ORANGE]];
    for (var y = 0; y < HORIZON; y++) {
        var b = 0;
        while (b + 1 < bands.length && y >= bands[b + 1][0]) b++;
        for (var x = 0; x < W; x++) {
            var c = bands[b][1];
            // the last 4 rows of a band mix with the next one
            if (b + 1 < bands.length && y >= bands[b + 1][0] - 4 && ((x + y) & 1)) c = bands[b + 1][1];
            dot(x, y, c);
        }
    }
    // stars in the night
    [[8, 4], [30, 10], [52, 3], [70, 30], [97, 6], [120, 12], [140, 3], [152, 26], [15, 30], [134, 34], [88, 33], [4, 18]]
        .forEach(function (s) { dot(s[0], s[1], WHITE); });

    // ---- the sun: a big yellow disc on the horizon, striped near the bottom ----
    var SX = 80, SY = HORIZON, R = 46;          // R in rows; the pixels are twice as wide as tall
    for (y = SY - R; y < SY; y++) {
        for (x = 0; x < W; x++) {
            var dx = (x - SX + 0.5) * 2, dy = y - SY + 0.5;
            if (dx * dx + dy * dy > R * R) continue;
            var fromBottom = SY - y;            // stripes: gaps growing toward the horizon
            if (fromBottom < 24 && (fromBottom % 6) < Math.ceil((24 - fromBottom) / 8)) continue;
            dot(x, y, YELLOW);
        }
    }

    // ---- mesas far off, in brown --------------------------------------------
    function mesa(x0, x1, top, slope) {
        for (var y = top; y < HORIZON; y++) {
            var grow = Math.floor((y - top) / slope);
            box(Math.max(0, x0 - grow), y, Math.min(W - 1, x1 + grow), y, BROWN);
        }
    }
    mesa(0, 22, 112, 3);
    mesa(36, 48, 124, 2);
    mesa(120, 150, 108, 3);

    // ---- the ground ----------------------------------------------------------
    box(0, HORIZON, W - 1, H - 1, BROWN);
    for (y = HORIZON; y < H; y++)
        for (x = 0; x < W; x++)
            if (((x * 7 + y * 13) % 23) === 0) dot(x, y, BLACK);

    // ---- the town, a black silhouette with lit windows -----------------------
    var GROUND = 176;
    function building(x0, w, h, front) {      // a false front `front` rows above the roof
        var top = GROUND - h;
        box(x0, top, x0 + w - 1, GROUND - 1, BLACK);
        if (front) box(x0 + 1, top - front, x0 + w - 2, top - 1, BLACK);
        for (var wy = top + 5; wy < GROUND - 8; wy += 10)
            for (var wx = x0 + 2; wx + 2 < x0 + w - 1; wx += 5)
                box(wx, wy, wx + 1, wy + 4, YELLOW);
    }
    building(4, 14, 30, 6);         // the store
    building(20, 10, 22, 0);
    building(32, 18, 36, 8);        // the saloon
    building(110, 16, 32, 6);       // the bank
    building(128, 10, 24, 0);
    building(140, 16, 28, 5);       // the jail
    // the water tower: a tank on legs
    box(56, GROUND - 46, 66, GROUND - 34, BLACK);
    box(55, GROUND - 48, 67, GROUND - 47, BLACK);
    for (y = GROUND - 34; y < GROUND; y++) { dot(57, y, BLACK); dot(65, y, BLACK); if ((y & 7) === 0) box(57, y, 65, y, BLACK); }
    // the street between, and cacti
    box(0, GROUND, W - 1, GROUND + 1, BLACK);
    function cactus(x, h) {
        box(x, GROUND - h, x + 1, GROUND - 1, BLACK);
        box(x - 2, GROUND - h + 6, x - 2, GROUND - h + 12, BLACK); box(x - 1, GROUND - h + 12, x - 1, GROUND - h + 12, BLACK);
        box(x + 3, GROUND - h + 4, x + 3, GROUND - h + 9, BLACK); box(x + 2, GROUND - h + 9, x + 2, GROUND - h + 9, BLACK);
    }
    cactus(80, 22);
    cactus(96, 16);

    // ---- the name: big letters in yellow with a black shadow -----------------
    var FONT = {
        S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
        U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
        N: ['#...#', '##..#', '#.#.#', '#.#.#', '#..##', '#...#', '#...#'],
        D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
        O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
        W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
        G: ['.####', '#....', '#....', '#..##', '#...#', '#...#', '.###.'],
        L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
        C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
        H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#']
    };
    var SXL = 2, SYL = 4;                       // each font pixel: 2 wide, 4 rows tall
    function word(text, top, colour) {
        var w = text.length * 6 * SXL - SXL, left = Math.floor((W - w) / 2);
        [[1, 2, BLACK], [0, 0, colour]].forEach(function (pass) {
            text.split('').forEach(function (ch, i) {
                FONT[ch].forEach(function (row, fy) {
                    for (var fx = 0; fx < 5; fx++) if (row[fx] === '#')
                        box(left + (i * 6 + fx) * SXL + pass[0], top + fy * SYL + pass[1],
                            left + (i * 6 + fx + 1) * SXL - 1 + pass[0], top + (fy + 1) * SYL - 1 + pass[1], pass[2]);
                });
            });
        });
    }
    word('SUNDOWN', 12, YELLOW);
    word('GULCH', 48, YELLOW);

    // ---- into a Koala picture ------------------------------------------------
    // Black is the background; in each 4 x 8 block the three other colours used
    // most. A pixel of a fourth colour takes the nearest of the block's (counted).
    function near(a, among) {
        var best = among[0], bd = 1e9;
        among.forEach(function (c) {
            var p = C64.rgb[a], q = C64.rgb[c], d = (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) + (p[2] - q[2]) * (p[2] - q[2]);
            if (d < bd) { bd = d; best = c; }
        });
        return best;
    }
    var pic = new Array(LF.PICTURE_SIZE).fill(0), lost = 0;
    pic[LF.PIC_BG] = BLACK;
    for (var cell = 0; cell < 1000; cell++) {
        var cx = cell % 40, cy = Math.floor(cell / 40), count = {}, k;
        for (y = 0; y < 8; y++) for (x = 0; x < 4; x++) {
            var v = px[(cy * 8 + y) * W + cx * 4 + x];
            if (v !== BLACK) count[v] = (count[v] || 0) + 1;
        }
        var own = Object.keys(count).map(Number).sort(function (a, b2) { return count[b2] - count[a]; }).slice(0, 3);
        while (own.length < 3) own.push(BLACK);
        var four = [BLACK, own[0], own[1], own[2]];
        pic[LF.PIC_SCREEN + cell] = (own[0] << 4) | own[1];
        pic[LF.PIC_COLOUR + cell] = own[2];
        for (y = 0; y < 8; y++) {
            var byte = 0;
            for (x = 0; x < 4; x++) {
                v = px[(cy * 8 + y) * W + cx * 4 + x];
                k = four.indexOf(v);
                if (k < 0) { lost++; k = four.indexOf(near(v, four)); }
                byte |= k << (6 - 2 * x);
            }
            pic[cell * 8 + y] = byte;
        }
    }
    if (notes) notes.push('The title picture: ' + (lost ? lost + ' pixels had to change colour (more than 4 colours in a block)' : 'every pixel as drawn'));
    return pic;
};
