// reach.js - checks that the sheriff can get to everything in a level: every
// coin and pickup, every strongbox and what it gives, every gunman and bandit
// (they must be beaten, and can't be stomped), and the goal. It walks and jumps
// from the start as src/player.inc moves the player (the game's own physics;
// enemies left out, and nothing that hurts touched), trying jumps from every place it can stand, and lists what
// it never gets to; also every place from which there is no way on to the goal
// (such as the top of a room's ceiling). make.js stops if the list isn't empty.
var SG = window.SG || (window.SG = {});

SG.unreachable = function (v) {
    var PW = 12, PH = 20, ph = v.physics, W = v.map.width, H = v.map.height, rows = v.map.rows;
    var attr = rows.map(function (r) {                           // each character cell's behaviour
        var a = [[], []];
        r.forEach(function (t) { for (var k = 0; k < 4; k++) a[k >> 1].push(v.charAttr[v.tiles[t].chars[k]]); });
        return a;
    });
    // what he rides on takes him everywhere on its way: as good as a platform there
    var types = LevelIO.ownTypes(v).enemyTypes;
    v.objects.forEach(function (o) {
        if (types[o.type].behaviour !== LF.EB_RIDE) return;
        var down = types[o.type].gravity;
        for (var n = 0; n <= o.travel * 2; n++) [0, 1].forEach(function (k) { attr[o.y + (down ? n : 0)][0][(o.x + (down ? 0 : n)) * 2 + k] |= LF.ATTR_ONEWAY; });
    });
    function at(cx, cy) {
        if (cx < 0 || cx >= W * 2) return LF.ATTR_SOLID;
        if (cy < 0 || cy >= H * 2) return 0;
        return attr[cy >> 1][cy & 1][cx];
    }
    function inRow(x, y, mask) {                                 // a cell of `mask` under the player's width at y?
        for (var c = Math.floor(x / 8); c <= Math.floor((x + PW - 1) / 8); c++) if (at(c, Math.floor(y / 8)) & mask) return true;
        return false;
    }
    function inSide(x, y) {                                      // solid where the player would be?
        for (var r = Math.floor(y / 8); r <= Math.floor((y + PH - 1) / 8); r++) if (inRow(x, r * 8, LF.ATTR_SOLID)) return true;
        return false;
    }
    var LAND = LF.ATTR_SOLID | LF.ATTR_ONEWAY;
    function hurts(x, y) {                                       // a cell that hurts at one of the two points coin_at looks at?
        var c = Math.floor((x + PW / 2) / 8);
        return at(c, Math.floor((y + 4) / 8)) === LF.ATTR_HURT || at(c, Math.floor((y + PH - 5) / 8)) === LF.ATTR_HURT;
    }
    var touched = {}, bumped = {}, seen = {}, queue = [];
    var from = null, back = {}, ends = {};                       // the place moved from; the places each can be got to from; those that get to the goal
    function goalAt(tx, ty) {
        var t = rows[ty] && rows[ty][tx], a = t === undefined ? 0 : v.charAttr[v.tiles[t].chars[0]] | v.charAttr[v.tiles[t].chars[3]];
        return (a & LF.ATTR_GOAL) && (a & LF.ATTR_GIVES) !== LF.GOAL_CHECK;
    }
    function touch(x, y) {
        var tx = Math.floor((x + PW / 2) / 16);
        if (from && (goalAt(tx, Math.floor((y + 4) / 16)) || goalAt(tx, Math.floor((y + PH - 5) / 16)))) ends[from] = true;
        touched[tx + ',' + Math.floor((y + 4) / 16)] = touched[tx + ',' + Math.floor((y + PH - 5) / 16)] = true;
    }
    function stand(x, y) {
        x = Math.max(0, Math.min(W * 16 - PW, Math.round(x / 4) * 4));
        if (!inRow(x, y + PH, LAND) || inSide(x, y) || hurts(x, y)) return;
        var k = x + ',' + y;
        if (from) (back[k] = back[k] || {})[from] = true;
        if (!seen[k]) { seen[k] = true; queue.push([x, y]); }
    }
    // one move: from (x, y), speed vx, pushing `dir`, then `dir2` from frame `turn`; jump held `held` frames (0: no jump)
    function move(x, y, vx, dir, turn, dir2, held) {
        var vy = held ? ph.jumpVel : 0;
        for (var f = 1; f < 300; f++) {
            var d = f > turn ? dir2 : dir;
            if (d) vx = Math.max(-ph.maxRun, Math.min(ph.maxRun, vx + d * ph.accel));
            else vx = vx > 0 ? Math.max(0, vx - ph.friction) : Math.min(0, vx + ph.friction);
            if (held && f > held && vy < ph.jumpCut) vy = ph.jumpCut;
            vy = Math.min(vy + ph.gravity, ph.maxFall);
            var nx = x + vx / 256;
            if (inSide(nx, y)) { nx = x; vx = 0; }
            x = nx;
            var ny = y + vy / 256;
            if (ny < 0) { ny = 0; vy = 0; }                      // the top of the map is a ceiling
            if (vy < 0) {
                if (inRow(x, ny, LF.ATTR_SOLID)) {               // the head hits something
                    for (var c = Math.floor(x / 8); c <= Math.floor((x + PW - 1) / 8); c++)
                        if ((at(c, Math.floor(ny / 8)) & (LF.ATTR_BLOCK | LF.ATTR_SOLID)) === (LF.ATTR_BLOCK | LF.ATTR_SOLID)) bumped[(c >> 1) + ',' + Math.floor(ny / 16)] = true;
                    ny = y; vy = 0;
                }
            } else {
                var r0 = Math.ceil((y + PH) / 8), r1 = Math.floor((ny + PH) / 8);
                for (var r = r0; r <= r1; r++)
                    if (inRow(x, r * 8, LAND)) { touch(x, r * 8 - PH); stand(x, r * 8 - PH); return; }
                // the feet in a platform's top 8 pixels: it holds the player there too, though they never got above it
                // (collide_y, @probe: a jump up to 7 pixels short still catches a platform)
                if (inRow(x, ny + PH, LAND)) { touch(x, Math.floor(ny)); stand(x, Math.floor(ny)); return; }
            }
            y = ny;
            if (y > H * 16 || hurts(x, y)) return;
            touch(x, y);
        }
    }
    // the start, then every place found
    var sx = v.start.x * 16, sy = (v.start.y + 1) * 16 - PH;
    for (; sy < H * 16 && !inRow(sx, sy + PH, LAND); sy += 8);
    stand(sx, sy);
    while (queue.length) {
        var q = queue.pop(), x = q[0], y = q[1];
        from = x + ',' + y;
        touch(x, y);
        (v.doors || []).forEach(function (d) {                   // through a door, from either side
            [[d.x, d.y, d.tx, d.ty], [d.tx, d.ty, d.x, d.y]].forEach(function (e) {
                if (Math.floor((x + PW / 2) / 16) === e[0] && Math.floor((y + PH - 1) / 16) === e[1])
                    stand(e[2] * 16 + 4, (e[3] + 1) * 16 - PH);
            });
        });
        [-1, 1].forEach(function (d) {
            if (!inSide(x + 4 * d, y)) {
                if (inRow(x + 4 * d, y + PH, LAND)) stand(x + 4 * d, y);
                else [0, 8, 16].forEach(function (t) { move(x, y, d * ph.maxRun, d, t, 0, 0); move(x, y, d * ph.maxRun, d, 999, 0, 0); });
            }
            // a running start, if there is room behind for one
            var run = !inSide(x - 16 * d, y) && inRow(x - 16 * d, y + PH, LAND) && inRow(x - 8 * d, y + PH, LAND);
            [1, 8, 400].forEach(function (held) {
                [0].concat(run ? [d * ph.maxRun] : []).forEach(function (vx) {
                    move(x, y, vx, d, 999, 0, held);
                    [8, 16, 24, 32].forEach(function (t) { move(x, y, vx, d, t, 0, held); move(x, y, vx, d, t, -d, held); });
                });
            });
        });
        [1, 8, 400].forEach(function (held) { move(x, y, 0, 0, 999, 0, held); });
    }

    var out = [], goal = false, goals = 0;
    function where(x, y) { return ' at column ' + x + ', row ' + y; }
    rows.forEach(function (r, ty) {
        r.forEach(function (t, tx) {
            var a = v.charAttr[v.tiles[t].chars[0]] | v.charAttr[v.tiles[t].chars[3]], k = tx + ',' + ty, gives = a & LF.ATTR_GIVES;
            if (a & LF.ATTR_GOAL) {
                if (gives !== LF.GOAL_CHECK) { goals++; if (touched[k]) goal = true; }
                else if (!touched[k]) out.push('the checkpoint' + where(tx, ty));
            } else if ((a & LF.ATTR_BLOCK) && (a & LF.ATTR_SOLID)) {
                if (!bumped[k]) out.push('the box' + where(tx, ty) + ' (bumped from below)');
                else if (gives && !touched[tx + ',' + (ty - 1)]) out.push('what the box' + where(tx, ty) + ' gives');
            } else if ((a & LF.ATTR_COIN) && !touched[k]) out.push((gives ? 'the pickup' : 'the coin') + where(tx, ty));
        });
    });
    if (goals && !goal) out.push('the goal');
    // back from the goal: a place not met on the way is one the sheriff can't leave
    var free = {}, todo = Object.keys(ends);
    todo.forEach(function (k) { free[k] = true; });
    while (todo.length) Object.keys(back[todo.pop()] || {}).forEach(function (k) { if (!free[k]) { free[k] = true; todo.push(k); } });
    var stuck = {};
    if (goal) Object.keys(seen).forEach(function (k) {
        if (free[k]) return;
        var c = k.split(','), r = Math.floor((+c[1] + PH) / 16), tx = Math.floor((+c[0] + PW / 2) / 16);
        stuck[r] = stuck[r] ? [Math.min(stuck[r][0], tx), Math.max(stuck[r][1], tx)] : [tx, tx];
    });
    Object.keys(stuck).forEach(function (r) { out.push('a way on from the top of row ' + r + ', columns ' + stuck[r][0] + ' to ' + stuck[r][1]); });
    // the ends of a room: a floor there, so that nobody walks off it into a hole that can't be seen
    [0].concat(v.rooms || []).forEach(function (x, i, all) {
        [x, (i + 1 < all.length ? all[i + 1] : W) - 1].forEach(function (c) {
            for (var y = 0, floor = false; y < H * 2; y++) if (at(c * 2, y) & LAND && at(c * 2 + 1, y) & LAND) floor = true;
            if (!floor) out.push('firm ground at column ' + c + ', at the end of a room');
        });
    });
    v.objects.forEach(function (o) {
        var e = v.enemyTypes[o.type];
        if (!e.gravity || e.stomp) return;
        var y = (o.y + 1) * 16;
        for (; y < H * 16 && !inRow(o.x * 16, y, LAND); y += 8);
        for (var d = -48, ok = false; d <= 48; d += 4) if (seen[(o.x * 16 + d) + ',' + (y - PH)]) ok = true;
        if (!ok) out.push('the place of the enemy' + where(o.x, o.y));
    });
    return out;
};

// The enemies who can't be stomped and walk between two walls with too little room for the sheriff to drop in and
// shoot (bullets fly level): under 8 tiles for one, 12 for more.
SG.boxedIn = function (v) {
    var rows = v.map.rows, H = v.map.height, W = v.map.width, pits = {}, out = [];
    function a(x, y) { return x < 0 || x >= W ? LF.ATTR_SOLID : y < 0 || y >= H ? 0 : v.tiles[rows[y][x]].chars.reduce(function (q, c) { return q | v.charAttr[c]; }, 0); }
    v.objects.forEach(function (o) {
        var e = v.enemyTypes[o.type], y = o.y;
        if (!e.gravity || e.stomp) return;
        while (y + 1 < H && !(a(o.x, y + 1) & (LF.ATTR_SOLID | LF.ATTR_ONEWAY))) y++;
        var ends = [-1, 1].map(function (d) {                    // the last column before a wall; null: he can walk off, or be shot at from further away
            for (var x = o.x; !(a(x + d, y) & LF.ATTR_SOLID); x += d) if (!(a(x + d, y + 1) & (LF.ATTR_SOLID | LF.ATTR_ONEWAY))) return null;
            return x;
        });
        if (ends[0] === null || ends[1] === null) return;
        var k = ends.join(' to ') + ', row ' + y;
        pits[k] = pits[k] || { wide: ends[1] - ends[0] + 1, n: 0 };
        pits[k].n++;
    });
    Object.keys(pits).forEach(function (k) { if (pits[k].wide < (pits[k].n > 1 ? 12 : 8)) out.push(pits[k].n + ' boxed in at columns ' + k); });
    return out;
};

// Where, in the ambush (columns from .. to), an enemy that comes back would find no way in: it comes from just
// off the screen, left or right, at its place's height (ob_edge, src/enemies.inc). Lists it by the sheriff's column.
SG.noWayIn = function (v, from, to) {
    var rows = v.map.rows, H = v.map.height, end = ((v.rooms && v.rooms[0]) || v.map.width) * 16, out = [];
    function at(cx, cy) { var r = rows[cy >> 1], t = r && r[cx >> 1]; return t === undefined ? 0 : v.charAttr[v.tiles[t].chars[(cy & 1) * 2 + (cx & 1)]]; }
    function free(x, y, falls) {
        x &= ~7;
        if (x < 0 || x + 15 >= end) return false;
        for (var c = x >> 3, r = y * 2; r < H * 2; r++) {
            var a = at(c, r) | at(c + 1, r);
            if (r < y * 2 + 2) { if (a & LF.ATTR_SOLID) return false; } else if (!falls || a & (LF.ATTR_SOLID | LF.ATTR_ONEWAY)) return true;
        }
        return false;
    }
    v.objects.forEach(function (o) {
        if (!o.again) return;
        for (var px = from * 16, bad = []; px < to * 16; px += 2) {
            var cam = Math.max(0, Math.min(end - 320, px - 160)), g = v.enemyTypes[o.type].gravity;
            if (!free(cam - 24, o.y, g) && !free(cam + 336, o.y, g)) bad.push(px >> 4);
        }
        if (bad.length) out.push('the enemy at column ' + o.x + ', row ' + o.y + ', with the sheriff at columns ' + bad[0] + ' to ' + bad[bad.length - 1]);
    });
    return out;
};
