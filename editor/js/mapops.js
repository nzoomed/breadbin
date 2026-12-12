// mapops.js - changes to the map, the player start and the enemies.
// Plain functions on a project, so they can be tested without the page.
var MapOps = (function () {
    'use strict';

    function inside(p, x, y) { return x >= 0 && y >= 0 && x < p.map.width && y < p.map.height; }
    function tileAt(p, x, y) { return inside(p, x, y) ? p.map.rows[y][x] : -1; }

    // Sets one cell; returns true if it changed.
    function paint(p, x, y, tile) {
        if (!inside(p, x, y) || p.map.rows[y][x] === tile) return false;
        p.map.rows[y][x] = tile;
        return true;
    }

    // Replaces the connected area of the same tile (left/right/up/down) at x, y.
    // Returns the number of cells changed.
    function fill(p, x, y, tile) {
        var from = tileAt(p, x, y);
        if (from < 0 || from === tile) return 0;
        var stack = [[x, y]], n = 0;
        while (stack.length) {
            var c = stack.pop(), cx = c[0], cy = c[1];
            if (tileAt(p, cx, cy) !== from) continue;
            p.map.rows[cy][cx] = tile;
            n++;
            stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
        }
        return n;
    }

    // Fills the rectangle between two corners (in any order). Returns cells changed.
    function rect(p, x0, y0, x1, y1, tile) {
        var n = 0;
        for (var y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
            for (var x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
                if (paint(p, x, y, tile)) n++;
        return n;
    }

    // What a tile does: the behaviour bits of its four characters together.
    function tileAttr(p, tile) {
        var t = p.tiles[tile];
        if (!t) return 0;
        return p.charAttr[t.chars[0]] | p.charAttr[t.chars[1]] | p.charAttr[t.chars[2]] | p.charAttr[t.chars[3]];
    }
    function tileWords(p, tile) {
        var a = tileAttr(p, tile), w = [];
        var it = (a & LF.ATTR_GIVES) >> 5, item = ['', 'extra life', 'power-up', '1000 points', 'heart', 'ammunition'][it];
        if (a & LF.ATTR_BLOCK) w.push('block' + (it ? ' (' + item + ')' : ''));
        else if (a & LF.ATTR_SOLID) w.push('solid');
        if (a & LF.ATTR_ONEWAY) w.push('platform');
        if (a & LF.ATTR_COIN) w.push(it && !(a & LF.ATTR_BLOCK) ? item + ' pickup' : 'coin');
        if (a & LF.ATTR_GOAL) w.push(goalWord(a));
        return w.length ? w.join(', ') : 'empty';
    }
    function goalWord(a) {
        var g = a & LF.ATTR_GIVES;
        return g === LF.GOAL_CHECK ? 'checkpoint' : g === LF.GOAL_LOCKED ? 'locked goal' : 'goal';
    }
    function solid(p, x, y) { return inside(p, x, y) && (tileAttr(p, tileAt(p, x, y)) & LF.ATTR_SOLID) !== 0; }

    function enemyAt(p, x, y) {
        for (var i = 0; i < p.objects.length; i++)
            if (p.objects[i].x === x && p.objects[i].y === y) return i;
        return -1;
    }

    // Adds an enemy; returns '' or the reason it can't.
    function addEnemy(p, type, x, y) {
        if (!inside(p, x, y)) return 'That is outside the map.';
        if (enemyAt(p, x, y) >= 0) return 'There is already an enemy there.';
        if (p.objects.length >= LF.MAX_OBJECTS) return 'A level can have ' + LF.MAX_OBJECTS + ' enemies; this one is full.';
        p.objects.push({ type: type, x: x, y: y });
        return '';
    }

    function moveEnemy(p, i, x, y) {
        if (!inside(p, x, y)) return false;
        var o = enemyAt(p, x, y);
        if (o >= 0 && o !== i) return false;
        var e = p.objects[i];
        if (e.x === x && e.y === y) return false;
        e.x = x; e.y = y;
        return true;
    }

    function removeEnemy(p, i) { p.objects.splice(i, 1); }

    function setStart(p, x, y) {
        if (!inside(p, x, y) || (p.start.x === x && p.start.y === y)) return false;
        p.start.x = x; p.start.y = y;
        return true;
    }

    // Makes the map w x h tiles. Columns are added or taken away on the left
    // (left true) or the right, rows at the top (top true) or the bottom; new
    // cells repeat the edge column or row next to them. The player start and
    // the enemies move with the map; enemies outside it are taken away, and the
    // player start is kept inside. Returns {error} or {removed: enemies taken away}.
    function resize(p, w, h, left, top) {
        function ok(v, lo, hi) { return v === Math.floor(v) && v >= lo && v <= hi; }
        if (!ok(w, LF.MAP_MIN_W, LF.MAP_MAX_W)) return { error: 'The width must be ' + LF.MAP_MIN_W + ' to ' + LF.MAP_MAX_W + ' tiles.' };
        if (!ok(h, LF.MAP_MIN_H, LF.MAP_MAX_H)) return { error: 'The height must be ' + LF.MAP_MIN_H + ' to ' + LF.MAP_MAX_H + ' tiles.' };
        var m = p.map, ox = left ? w - m.width : 0, oy = top ? h - m.height : 0, rows = [];
        function clamp(v, n) { return Math.max(0, Math.min(n - 1, v)); }
        for (var y = 0; y < h; y++) {
            var src = m.rows[clamp(y - oy, m.height)], row = new Array(w);
            for (var x = 0; x < w; x++) row[x] = src[clamp(x - ox, m.width)];
            rows.push(row);
        }
        p.map = { width: w, height: h, rows: rows };
        var before = p.objects.length;
        p.objects = p.objects.filter(function (o) {
            o.x += ox; o.y += oy;
            return inside(p, o.x, o.y);
        });
        p.start = { x: clamp(p.start.x + ox, w), y: clamp(p.start.y + oy, h) };
        return { removed: before - p.objects.length };
    }

    // Placements that won't work well in the game (warnings, not errors).
    // The player is 20 pixels tall, so it also needs the tile above free.
    function placementWarnings(p) {
        var w = [];
        if (solid(p, p.start.x, p.start.y) || solid(p, p.start.x, p.start.y - 1))
            w.push('The player starts inside a solid tile (column ' + p.start.x + ', row ' + p.start.y + ').');
        p.objects.forEach(function (o, i) {
            if (solid(p, o.x, o.y))
                w.push('Enemy ' + (i + 1) + ' is inside a solid tile (column ' + o.x + ', row ' + o.y + ').');
        });
        // the game moves at most NEAR_ENEMIES at a time, those starting within
        // NEAR_TILES columns around the screen: more there and some don't appear
        var xs = p.objects.slice(0, LF.MAX_OBJECTS).map(function (o) { return o.x; }).sort(function (a, b) { return a - b; });
        var most = 0, at = 0;
        for (var a = 0, b = 0; a < xs.length; a++) {
            while (b < xs.length && xs[b] < xs[a] + LF.NEAR_TILES) b++;
            if (b - a > most) { most = b - a; at = xs[a]; }
        }
        if (most > LF.NEAR_ENEMIES)
            w.push(most + ' enemies start in columns ' + at + '-' + (at + LF.NEAR_TILES - 1) + ': the game moves at most ' +
                LF.NEAR_ENEMIES + ' at a time near the screen, so some of them won’t appear. Spread them out.');
        return w.concat(BlockOps.mapWarnings(p));
    }

    return {
        inside: inside, tileAt: tileAt, paint: paint, fill: fill, rect: rect,
        tileAttr: tileAttr, tileWords: tileWords, enemyAt: enemyAt,
        addEnemy: addEnemy, moveEnemy: moveEnemy, removeEnemy: removeEnemy,
        setStart: setStart, resize: resize, placementWarnings: placementWarnings
    };
})();
