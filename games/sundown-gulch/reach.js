// reach.js - checks that the sheriff can get to everything in a level: every
// coin and pickup, every strongbox and what it gives, every gunman and bandit
// (they must be beaten, and can't be stomped), and the goal. It walks and jumps
// from the start as src/player.inc moves the player (the game's own physics;
// enemies left out), trying jumps from every place it can stand, and lists what
// it never gets to. make.js stops if the list isn't empty.
var SG = window.SG || (window.SG = {});

SG.unreachable = function (v) {
    var PW = 12, PH = 20, ph = v.physics, W = v.map.width, H = v.map.height, rows = v.map.rows;
    var attr = rows.map(function (r) {                           // each character cell's behaviour
        var a = [[], []];
        r.forEach(function (t) { for (var k = 0; k < 4; k++) a[k >> 1].push(v.charAttr[v.tiles[t].chars[k]]); });
        return a;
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
    var touched = {}, bumped = {}, seen = {}, queue = [];
    function touch(x, y) {
        var tx = Math.floor((x + PW / 2) / 16);
        touched[tx + ',' + Math.floor((y + 4) / 16)] = touched[tx + ',' + Math.floor((y + PH - 5) / 16)] = true;
    }
    function stand(x, y) {
        x = Math.max(0, Math.min(W * 16 - PW, Math.round(x / 4) * 4));
        if (!inRow(x, y + PH, LAND) || inSide(x, y)) return;
        var k = x + ',' + y;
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
            if (vy < 0) {
                if (inRow(x, ny, LF.ATTR_SOLID)) {               // the head hits something
                    for (var c = Math.floor(x / 8); c <= Math.floor((x + PW - 1) / 8); c++)
                        if (at(c, Math.floor(ny / 8)) & LF.ATTR_BLOCK) bumped[(c >> 1) + ',' + Math.floor(ny / 16)] = true;
                    ny = y; vy = 0;
                }
            } else {
                var r0 = Math.ceil((y + PH) / 8), r1 = Math.floor((ny + PH) / 8);
                for (var r = r0; r <= r1; r++)
                    if (inRow(x, r * 8, LAND)) { touch(x, r * 8 - PH); stand(x, r * 8 - PH); return; }
            }
            y = ny;
            if (y > H * 16) return;
            touch(x, y);
        }
    }
    // the start, then every place found
    var sx = v.start.x * 16, sy = (v.start.y + 1) * 16 - PH;
    for (; sy < H * 16 && !inRow(sx, sy + PH, LAND); sy += 8);
    stand(sx, sy);
    while (queue.length) {
        var q = queue.pop(), x = q[0], y = q[1];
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
            } else if (a & LF.ATTR_BLOCK) {
                if (!bumped[k]) out.push('the box' + where(tx, ty) + ' (bumped from below)');
                else if (gives && !touched[tx + ',' + (ty - 1)]) out.push('what the box' + where(tx, ty) + ' gives');
            } else if ((a & LF.ATTR_COIN) && !touched[k]) out.push((gives ? 'the pickup' : 'the coin') + where(tx, ty));
        });
    });
    if (goals && !goal) out.push('the goal');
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
