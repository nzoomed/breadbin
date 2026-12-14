// spriteops.js - changes to sprite frames. Plain functions, testable without the page.
//
// A sprite frame is 64 bytes (hex in the project): 21 rows of 3 bytes, then
// one unused byte. Multicolour: 12 wide pixels per row, 2 bits each:
//   0 transparent, 1 sprite colour 1 ($D025), 2 the sprite's own colour,
//   3 sprite colour 2 ($D026).
// A frame is named by a ref: {kind: 'player', i}, {kind: 'enemy', t, f} or {kind: 'squash'}.
var SpriteOps = (function () {
    'use strict';
    var W = 12, H = 21;
    var PLAYER_NAMES = ['Standing', 'Running A', 'Running B', 'Jumping'];

    // Every frame, in the order the sprite list shows them.
    function list(p) {
        var out = [];
        PLAYER_NAMES.forEach(function (n, i) { out.push({ ref: { kind: 'player', i: i }, group: 'Player', label: n }); });
        p.enemyTypes.forEach(function (et, t) {
            for (var f = 0; f < (p.sprites.more ? 4 : LF.ENEMY_FRAMES); f++)
                out.push({ ref: { kind: 'enemy', t: t, f: f }, group: 'Enemy ' + (t + 1) + ' (' + LF.BEHAVIOURS[et.behaviour] + ')', label: 'Frame ' + (f + 1) });
        });
        out.push({ ref: { kind: 'squash' }, group: 'All enemies', label: 'Squashed' });
        return out;
    }

    function same(a, b) { return a.kind === b.kind && a.i === b.i && a.t === b.t && a.f === b.f; }

    function get(p, r) {
        if (r.kind === 'player') return p.sprites.player[r.i];
        if (r.kind === 'enemy') return r.f > 1 ? p.sprites.more.enemies[r.t][r.f - 2] : p.sprites.enemies[r.t][r.f];
        return p.sprites.squash;
    }
    function set(p, r, hex) {
        if (r.kind === 'player') p.sprites.player[r.i] = hex;
        else if (r.kind === 'enemy' && r.f > 1) p.sprites.more.enemies[r.t][r.f - 2] = hex;
        else if (r.kind === 'enemy') p.sprites.enemies[r.t][r.f] = hex;
        else p.sprites.squash = hex;
    }

    // The fine black outline the engine shows over this frame of the player, if the game has one.
    function outline(p, r) { return r.kind === 'player' && p.sprites.more ? p.sprites.more.outline[r.i] : null; }

    // The sprite's own colour (the squashed frame is shown in enemy 1's colour).
    function ownColour(p, r) {
        if (r.kind === 'player') return p.colours.player;
        var t = r.kind === 'enemy' ? r.t : 0;
        return p.enemyTypes[t] ? p.enemyTypes[t].colour : 1;
    }
    function setOwnColour(p, r, c) {
        if (r.kind === 'player') p.colours.player = c;
        else if (r.kind === 'enemy') p.enemyTypes[r.t].colour = c;
    }

    // The frame shown faintly behind this one when drawing: its partner in the animation.
    function partner(r) {
        if (r.kind === 'player') return { kind: 'player', i: r.i === 1 ? 2 : r.i === 2 ? 1 : r.i === 0 ? 1 : 0 };
        if (r.kind === 'enemy') return { kind: 'enemy', t: r.t, f: r.f ^ 1 };
        return null;
    }

    function pixel(hex, x, y) {
        var b = parseInt(hex.substr((y * 3 + (x >> 2)) * 2, 2), 16);
        return (b >> (6 - (x & 3) * 2)) & 3;
    }

    function toPixels(hex) {
        var px = [];
        for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) px.push(pixel(hex, x, y));
        return px;
    }
    // Pixels back to hex, keeping the unused 64th byte.
    function fromPixels(px, hex) {
        var b = [];
        for (var y = 0; y < H; y++)
            for (var c = 0; c < 3; c++) {
                var v = 0;
                for (var k = 0; k < 4; k++) v = (v << 2) | px[y * W + c * 4 + k];
                b.push(v);
            }
        b.push(parseInt(hex.substr(126, 2), 16));
        return LevelIO.hex(b);
    }

    function setPixel(hex, x, y, pen) {
        if (x < 0 || y < 0 || x >= W || y >= H || pixel(hex, x, y) === pen) return hex;
        var px = toPixels(hex);
        px[y * W + x] = pen;
        return fromPixels(px, hex);
    }

    function flip(hex) {
        var px = toPixels(hex), out = px.slice();
        for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) out[y * W + x] = px[y * W + W - 1 - x];
        return fromPixels(out, hex);
    }

    // Moves the picture by dx, dy wide pixels; what falls off one edge comes back at the other.
    function shift(hex, dx, dy) {
        var px = toPixels(hex), out = px.slice();
        for (var y = 0; y < H; y++)
            for (var x = 0; x < W; x++)
                out[((y + dy + H) % H) * W + (x + dx + W) % W] = px[y * W + x];
        return fromPixels(out, hex);
    }

    function clear(hex) { return fromPixels(new Array(W * H).fill(0), hex); }

    return {
        W: W, H: H, list: list, same: same, get: get, set: set, ownColour: ownColour, setOwnColour: setOwnColour,
        partner: partner, outline: outline, pixel: pixel, setPixel: setPixel, flip: flip, shift: shift, clear: clear
    };
})();
