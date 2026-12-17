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
        var it = (a & LF.ATTR_GIVES) >> 5, item = ['', 'extra life', 'power-up', '1000 points', 'heart', 'ammunition', 'key'][it];
        if (a & LF.ATTR_BLOCK) w.push('block' + (it ? ' (' + item + ')' : ''));
        else if (a & LF.ATTR_SOLID) w.push('solid');
        if (a & LF.ATTR_ONEWAY) w.push('platform');
        if (a & LF.ATTR_COIN) w.push(it && !(a & LF.ATTR_BLOCK) ? item + ' pickup' : 'coin');
        if (a & LF.ATTR_GOAL) w.push(goalWord(a));
        return w.length ? w.join(', ') : 'empty';
    }
    function goalWord(a) {
        var g = a & LF.ATTR_GIVES;
        return g === LF.GOAL_CHECK ? 'checkpoint' : g === LF.GOAL_KEY ? 'goal (needs the key)' : g === (LF.GOAL_KEY | LF.GOAL_LOCKED) ? 'locked goal (needs the key)' : g === LF.GOAL_LOCKED ? 'locked goal' : 'goal';
    }
    function solid(p, x, y) { return inside(p, x, y) && (tileAttr(p, tileAt(p, x, y)) & LF.ATTR_SOLID) !== 0; }

    function enemyAt(p, x, y) {
        for (var i = 0; i < p.objects.length; i++)
            if (p.objects[i].x === x && p.objects[i].y === y) return i;
        return -1;
    }

    // Adds an enemy; returns '' or the reason it can't.
    // again: how often it comes back once beaten (0: never)
    function addEnemy(p, type, x, y, again) {
        if (!inside(p, x, y)) return 'That is outside the map.';
        if (enemyAt(p, x, y) >= 0) return 'There is already an enemy there.';
        if (p.objects.length >= LF.MAX_OBJECTS) return 'A level can have ' + LF.MAX_OBJECTS + ' enemies; this one is full.';
        p.objects.push({ type: type, x: x, y: y });
        setAgain(p, p.objects.length - 1, again);
        return '';
    }

    // How often enemy i comes back once beaten; returns whether that changed
    function setAgain(p, i, again) {
        var e = p.objects[i], n = Math.max(0, Math.min(LF.MAX_AGAIN, Math.floor(again) || 0));
        if ((e.again || 0) === n) return false;
        if (n) e.again = n; else delete e.again;
        return true;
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

    // ---- doors and rooms ----------------------------------------------------------
    // p.doors: [{x, y, tx, ty}, ...], the two tiles a door joins (the player stands in them);
    // p.rooms: the first column of each room after the first, left to right
    function doorAt(p, x, y) {                  // {i, end: 0 (x, y) or 1 (tx, ty)} or null
        for (var i = 0; i < p.doors.length; i++) {
            if (p.doors[i].x === x && p.doors[i].y === y) return { i: i, end: 0 };
            if (p.doors[i].tx === x && p.doors[i].ty === y) return { i: i, end: 1 };
        }
        return null;
    }
    // Both return what is wrong, or nothing
    function addDoor(p, x, y, tx, ty) {
        if (p.doors.length >= LF.MAX_DOORS) return 'A level can have ' + LF.MAX_DOORS + ' doors; this one is full.';
        if (x === tx && y === ty) return 'A door leads to another tile.';
        if (doorAt(p, x, y) || doorAt(p, tx, ty)) return 'There is a door on that tile already.';
        p.doors.push({ x: x, y: y, tx: tx, ty: ty });
    }
    function moveDoor(p, at, x, y) {            // at: what doorAt gave; true if it moved
        if (!inside(p, x, y) || doorAt(p, x, y)) return false;
        var d = p.doors[at.i];
        if (at.end) { d.tx = x; d.ty = y; } else { d.x = x; d.y = y; }
        return true;
    }
    function toggleRoom(p, x) {
        var i = p.rooms.indexOf(x);
        if (i >= 0) { p.rooms.splice(i, 1); return; }
        if (p.rooms.length >= LF.MAX_ROOMS - 1) return 'A level can have ' + LF.MAX_ROOMS + ' rooms; this one is full.';
        var edges = [0].concat(p.rooms, [p.map.width]);
        if (edges.some(function (e) { return Math.abs(e - x) < LF.MAP_MIN_W; })) return 'A room is at least ' + LF.MAP_MIN_W + ' tiles wide (a screen).';
        p.rooms.push(x);
        p.rooms.sort(function (a, b) { return a - b; });
    }
    // the room (0 the first) of column x
    function roomOf(p, x) { return p.rooms.filter(function (r) { return r <= x; }).length; }
    // any tile of the map with a cell for which test(attr) is true?
    function anyCell(p, test) {
        var t = p.tiles.map(function (tl) { return tl.chars.some(function (c) { return test(p.charAttr[c]); }); });
        return p.map.rows.some(function (r) { return r.some(function (v) { return t[v]; }); });
    }
    function doorWarnings(p) {
        var w = [], reach = { 0: true }, more = true;
        p.doors.forEach(function (d, i) {
            [[d.x, d.y], [d.tx, d.ty]].forEach(function (e) {
                if (solid(p, e[0], e[1])) w.push('Door ' + (i + 1) + ' is inside a solid tile (column ' + e[0] + ', row ' + e[1] + ').');
                else if (!(tileAttr(p, tileAt(p, e[0], e[1] + 1)) & (LF.ATTR_SOLID | LF.ATTR_ONEWAY)))
                    w.push('Nothing to stand on at door ' + (i + 1) + ' (column ' + e[0] + ', row ' + e[1] + '): it opens only to a player standing in that tile.');
            });
        });
        reach = {}; reach[roomOf(p, p.start.x)] = true;
        while (more) {
            more = false;
            p.doors.forEach(function (d) {
                var a = roomOf(p, d.x), b = roomOf(p, d.tx);
                if (!reach[a] !== !reach[b]) { reach[a] = reach[b] = more = true; }
            });
        }
        for (var r = 0; r <= p.rooms.length; r++)
            if (!reach[r]) w.push('No door leads to the room that starts at column ' + (r ? p.rooms[r - 1] : 0) + '.');
        if (anyCell(p, function (a) { return (a & LF.ATTR_GOAL) && (a & LF.GOAL_KEY); }) &&
            !anyCell(p, function (a) { return (a & LF.ATTR_COIN) && (a & LF.ATTR_GIVES) === LF.GIVE_KEY; }))
            w.push('A goal needs the key, but there is no key on the map: give a tile the behaviour "Pickup: the key" (Tiles) and put it in the level.');
        return w;
    }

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
        p.doors = p.doors.filter(function (d) {
            d.x += ox; d.tx += ox; d.y += oy; d.ty += oy;
            return inside(p, d.x, d.y) && inside(p, d.tx, d.ty);
        });
        var last = 0;                           // rooms too narrow now join their neighbour
        p.rooms = p.rooms.map(function (r) { return r + ox; }).filter(function (r) {
            var keep = r - last >= LF.MAP_MIN_W && w - r >= LF.MAP_MIN_W;
            if (keep) last = r;
            return keep;
        });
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
        return w.concat(doorWarnings(p), BlockOps.mapWarnings(p));
    }

    return {
        inside: inside, tileAt: tileAt, paint: paint, fill: fill, rect: rect,
        tileAttr: tileAttr, tileWords: tileWords, enemyAt: enemyAt,
        addEnemy: addEnemy, moveEnemy: moveEnemy, setAgain: setAgain, removeEnemy: removeEnemy,
        doorAt: doorAt, addDoor: addDoor, moveDoor: moveDoor, toggleRoom: toggleRoom, roomOf: roomOf,
        setStart: setStart, resize: resize, placementWarnings: placementWarnings
    };
})();
