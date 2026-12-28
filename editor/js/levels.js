// levels.js - a game of several levels, and the tile sets they use.
//
// Shared by every level of a game: the sprites, sprite colours, enemy types,
// settings, sounds, the tune and the title's song. Each level has its own
// name, map, enemies, player start and song, and uses one of the game's tile
// sets. A tile set is the characters, their behaviour, the tiles, the
// animations, the blocks and pickups, what a taken coin leaves, and the
// colours the characters are drawn in (border, background, shared colours 1
// and 2). Levels can share a set, or each have its own: every level file
// holds the whole of its set, so a set of its own costs a level nothing.
//
// In the editor the level being edited keeps its part in the project itself
// (p.map, p.objects, p.doors, p.rooms, p.start), and so does its tile set (p.chars, p.charAttr,
// p.tiles, p.anims, p.blocks, p.coin, and those 4 colours in p.colours), so
// the editors need not know about levels or sets. p.levels lists every level
// ({name, map, objects, doors, rooms, start, song, tileSet, and types: enemy types of its own,
// LevelIO.ownTypes}); the entry of the level being
// edited (p.level) holds only its name, song and tile set meanwhile.
// p.tileSets lists the sets ({name, chars, ...}); the one in use (p.tileSet,
// the current level's) holds only its name meanwhile. In a saved project file
// every level and every set is in those lists, and the project has neither
// a map nor a tile set of its own.
var Levels = (function () {
    'use strict';

    var SET_FIELDS = ['chars', 'charAttr', 'tiles', 'anims', 'blocks', 'coin'];
    var SET_COLOURS = ['border', 'background', 'mc1', 'mc2', 'skyRow', 'sky', 'far', 'bandRow', 'bandLine', 'bandEnd', 'band'];
    var MAX_SETS = 99;

    function copy(v) { return JSON.parse(JSON.stringify(v)); }
    // blocks settings from before hearts and ammunition: 3 item tiles, now 5
    function fillItems(bk) {
        if (bk && Array.isArray(bk.items)) while (bk.items.length < LF.BK_NITEMS) bk.items.push(bk.items[0]);
    }

    // The tile set in use, out of the project (its parts, not copies)
    function takeSet(p) {
        var S = { name: p.tileSets[p.tileSet].name, colours: {} };
        SET_FIELDS.forEach(function (f) { S[f] = p[f]; });
        SET_COLOURS.forEach(function (c) { S.colours[c] = p.colours[c]; });
        return S;
    }
    // Tile set k into the project (it was stored in p.tileSets)
    function putSet(p, k) {
        var S = p.tileSets[k];
        SET_FIELDS.forEach(function (f) { p[f] = S[f]; });
        SET_COLOURS.forEach(function (c) { if (S.colours && S.colours[c] !== undefined) p.colours[c] = S.colours[c]; });
        p.tileSets[k] = { name: S.name };
        p.tileSet = k;
    }
    // Switches the tile set in use to k
    function swapSet(p, k) {
        if (k === p.tileSet) return;
        p.tileSets[p.tileSet] = takeSet(p);
        putSet(p, k);
    }

    // A project from an older editor (one level, or one tile set), or from a file: in the editor's shape.
    function adopt(p) {
        if (!Array.isArray(p.levels) || !p.levels.length) {
            p.levels = [{ name: p.levelName || 'Level 1' }];
            p.level = 0;
        }
        delete p.levelName;
        if (!(p.level >= 0 && p.level < p.levels.length)) p.level = 0;
        // tile sets (projects from before them have one: the project's own tiles)
        if (!Array.isArray(p.tileSets) || !p.tileSets.length) {
            p.tileSets = [{ name: 'Tile set 1' }];
            p.levels.forEach(function (l) { l.tileSet = 0; });
            p.tileSet = 0;
        }
        p.levels.forEach(function (l) { if (!(l.tileSet >= 0 && l.tileSet < p.tileSets.length)) l.tileSet = 0; });
        p.tileSets.forEach(function (S, i) {
            if (!S.name) S.name = 'Tile set ' + (i + 1);
            if (S.chars && S.blocks === undefined) S.blocks = null;
            fillItems(S.blocks);
        });
        var k = p.levels[p.level].tileSet;
        if (p.tileSets[k].chars) putSet(p, k);          // from a file: take the current level's set out
        p.tileSet = k;
        // (tile sets from before the second background colour)
        [p.colours].concat(p.tileSets.map(function (S) { return S.colours; })).forEach(function (c) {
            if (c && !(c.skyRow >= 0)) { c.skyRow = 0; c.sky = c.background; }
            if (c && !(c.far >= 0)) c.far = 0;
            if (c && !(c.bandRow >= 0)) { c.bandRow = c.bandLine = c.bandEnd = 0; c.band = c.background; }      // (... and before far scenery)
        });
        if (!Array.isArray(p.sounds)) p.sounds = SoundOps.defaults();   // (projects from before sound effects)
        var ds = SoundOps.defaults();
        while (p.sounds.length < ds.length) p.sounds.push(ds[p.sounds.length]);   // (... and before shooting)
        if (!p.shooting) p.shooting = SettingsOps.defaultShooting();
        if (!(p.shooting.every >= 1)) p.shooting.every = 40;         // (projects from before enemies shot)
        if (p.blocks === undefined) p.blocks = null;         // (projects from before blocks)
        fillItems(p.blocks);                                // (... and before hearts: 3 items)
        if (p.health === undefined) p.health = null;        // (projects from before hearts)
        (p.enemyTypes || []).forEach(function (e) { if (!(e.hits >= 0)) e.hits = 1; e.shoots = !!e.shoots; });
        if (p.music === undefined) p.music = null;          // (projects from before music)
        if (p.picture === undefined) p.picture = null;      // (projects from before title pictures)
        if (!(p.titleSong >= 0)) p.titleSong = 0;
        if (!(p.continues >= 0)) p.continues = 0;           // (projects from before continues)
        var L = p.levels[p.level];
        if (L.map) {                                    // from a file: take the current level out
            p.map = L.map; p.objects = L.objects || []; p.start = L.start; p.doors = L.doors; p.rooms = L.rooms;
            delete L.map; delete L.objects; delete L.start; delete L.doors; delete L.rooms;
        }
        p.levels.filter(function (l) { return l.map; }).concat([p]).forEach(function (l) {      // (levels from before doors)
            if (!l.doors) l.doors = [];
            if (!l.rooms) l.rooms = [];
        });
        p.levels.forEach(function (l, i) { if (!l.name) l.name = 'Level ' + (i + 1); if (!(l.song >= 0)) l.song = 0; });
        return p;
    }

    // The project as it is saved: every level in p.levels and every tile set in
    // p.tileSets, nothing outside.
    function forFile(p) {
        var q = copy(p), L = q.levels[q.level];
        L.map = q.map; L.objects = q.objects; L.start = q.start; L.doors = q.doors; L.rooms = q.rooms;
        delete q.map; delete q.objects; delete q.start; delete q.doors; delete q.rooms;
        q.tileSets[q.tileSet] = takeSet(q);
        SET_FIELDS.forEach(function (f) { delete q[f]; });
        SET_COLOURS.forEach(function (c) { delete q.colours[c]; });
        delete q.tileSet;
        return q;
    }

    // Level i as a project of its own (shared parts are not copied: read only)
    function view(p, i) {
        if (i === p.level) return p;
        var v = {}, L = p.levels[i];
        Object.keys(p).forEach(function (k) { v[k] = p[k]; });
        v.map = L.map; v.objects = L.objects; v.start = L.start; v.doors = L.doors; v.rooms = L.rooms; v.level = i;
        if (L.tileSet !== p.tileSet) {
            var S = p.tileSets[L.tileSet];
            SET_FIELDS.forEach(function (f) { v[f] = S[f]; });
            v.colours = Object.assign({}, p.colours, S.colours);
            v.tileSet = L.tileSet;
        }
        return v;
    }

    // Switch to level i (not an edit: undo isn't affected)
    function select(p, i) {
        if (i === p.level || !(i >= 0 && i < p.levels.length)) return false;
        var cur = p.levels[p.level], L = p.levels[i];
        cur.map = p.map; cur.objects = p.objects; cur.start = p.start; cur.doors = p.doors; cur.rooms = p.rooms;
        p.map = L.map; p.objects = L.objects; p.start = L.start; p.doors = L.doors; p.rooms = L.rooms;
        delete L.map; delete L.objects; delete L.start; delete L.doors; delete L.rooms;
        p.level = i;
        swapSet(p, L.tileSet);
        return true;
    }

    // A new level after the current one, with its tile set: the same size, sky
    // (tile 0) with the next tiles (ground) along the bottom
    function add(p) {
        var w = p.map.width, h = p.map.height, rows = [], n = p.tiles.length;
        for (var y = 0; y < h; y++) rows.push(new Array(w).fill(y === h - 3 ? Math.min(2, n - 1) : y > h - 3 ? Math.min(3, n - 1) : 0));
        return insert(p, { name: 'Level ' + (p.levels.length + 1), map: { width: w, height: h, rows: rows }, objects: [], doors: [], rooms: [], start: { x: 2, y: h - 4 },
                           song: p.levels[p.level].song || 0, tileSet: p.tileSet });
    }
    function duplicate(p) {
        return insert(p, { name: p.levels[p.level].name + ' copy', map: copy(p.map), objects: copy(p.objects), doors: copy(p.doors), rooms: copy(p.rooms), start: copy(p.start),
                           song: p.levels[p.level].song || 0, tileSet: p.tileSet, types: p.levels[p.level].types && copy(p.levels[p.level].types) });
    }
    function insert(p, L) {
        if (p.levels.length >= LF.MAX_LEVELS) throw new Error('A game can have at most ' + LF.MAX_LEVELS + ' levels.');
        p.levels.splice(p.level + 1, 0, L);
        select(p, p.level + 1);
        return p.level;
    }
    function remove(p) {
        if (p.levels.length < 2) throw new Error('A game needs at least one level.');
        var i = p.level;
        select(p, i ? i - 1 : 1);
        p.levels.splice(i, 1);
        if (p.level > i) p.level--;
        prune(p);                      // (its tile set, if no other level used it)
        return p.level;
    }
    // Move the current level by d places (-1 earlier, +1 later)
    function move(p, d) {
        var i = p.level, j = i + d;
        if (j < 0 || j >= p.levels.length) return false;
        var t = p.levels[i]; p.levels[i] = p.levels[j]; p.levels[j] = t;
        p.level = j;
        return true;
    }

    // ---- tile sets ------------------------------------------------------------
    // Tile sets used by no level are dropped; returns their names
    function prune(p) {
        var gone = [];
        for (var k = p.tileSets.length - 1; k >= 0; k--) {
            if (p.levels.some(function (l) { return l.tileSet === k; })) continue;
            gone.unshift(p.tileSets[k].name);
            p.tileSets.splice(k, 1);
            p.levels.forEach(function (l) { if (l.tileSet > k) l.tileSet--; });
            if (p.tileSet > k) p.tileSet--;
        }
        return gone;
    }
    // The levels (numbers from 0) that use tile set k
    function setUsers(p, k) {
        var u = [];
        p.levels.forEach(function (l, i) { if (l.tileSet === k) u.push(i); });
        return u;
    }
    function uniqueName(p, base) {
        var name = base, n = 2;
        while (p.tileSets.some(function (S) { return S.name === name; })) name = base + ' ' + n++;
        return name;
    }
    // The level being edited gets a copy of its tile set, for itself alone
    function ownTileSet(p) {
        if (setUsers(p, p.tileSet).length < 2) throw new Error('This level already has a tile set of its own.');
        if (p.tileSets.length >= MAX_SETS) throw new Error('A game can have at most ' + MAX_SETS + ' tile sets.');
        var S = copy(takeSet(p)), L = p.levels[p.level];
        S.name = uniqueName(p, L.name + ' tiles');
        p.tileSets.push(S);
        swapSet(p, p.tileSets.length - 1);
        L.tileSet = p.tileSet;
        return S.name;
    }
    // The level being edited uses tile set k instead (its map keeps its tile
    // numbers). Returns the names of sets no level uses any more (dropped).
    function useTileSet(p, k) {
        if (k === p.tileSet || !(k >= 0 && k < p.tileSets.length)) return [];
        var S = p.tileSets[k], top = 0;
        p.map.rows.forEach(function (r) { r.forEach(function (t) { if (t > top) top = t; }); });
        if (top >= S.tiles.length)
            throw new Error('This level\'s map uses tile ' + top + ', and "' + S.name + '" has only ' + S.tiles.length +
                ' tiles (0-' + (S.tiles.length - 1) + ').');
        swapSet(p, k);
        p.levels[p.level].tileSet = k;
        return prune(p);
    }
    function renameTileSet(p, name) { p.tileSets[p.tileSet].name = name; }

    function hasGoal(v) {
        var goal = {};
        v.tiles.forEach(function (t, i) {
            for (var k = 0; k < 4; k++) { var a = v.charAttr[t.chars[k]]; if ((a & LF.ATTR_GOAL) && (a & LF.ATTR_GIVES) !== LF.GOAL_CHECK) goal[i] = true; }
        });
        return v.map.rows.some(function (r) { return r.some(function (t) { return goal[t]; }); });
    }

    // is there a locked goal with no enemy starting within GOAL_NEAR pixels (20 tiles) of it?
    function lockedAlone(v) {
        var locked = {}, near = LF.GOAL_NEAR / 16;
        v.tiles.forEach(function (t, i) {
            for (var k = 0; k < 4; k++) { var a = v.charAttr[t.chars[k]]; if ((a & LF.ATTR_GOAL) && (a & LF.ATTR_GIVES & ~LF.GOAL_KEY) === LF.GOAL_LOCKED) locked[i] = true; }
        });
        return v.map.rows.some(function (r) {
            return r.some(function (t, x) {
                return locked[t] && !v.objects.some(function (o) { return Math.abs(o.x - x) < near && MapOps.roomOf(v, o.x) === MapOps.roomOf(v, x); });
            });
        });
    }

    // Problems of every level: those of the level being edited as they are, the
    // map, start and enemy problems of the others with the level's name first.
    // Returns {errors, warnings}.
    function check(p) {
        var res = LevelIO.check(p), seen = {};
        res.errors.concat(res.warnings).forEach(function (m) { seen[m] = true; });
        var several = p.levels.length > 1;
        p.levels.forEach(function (L, i) {
            var v = view(p, i), label = several ? 'Level ' + (i + 1) + ' (' + L.name + '): ' : '';
            if (i !== p.level) {
                var r = LevelIO.check(v);
                r.errors.forEach(function (m) { if (!seen[m]) res.errors.push(label + m); });
                r.warnings.forEach(function (m) { if (!seen[m]) res.warnings.push(label + m); });
            }
            if (!hasGoal(v))
                res.warnings.push((label || 'This level: ') + 'no goal on the map, so it can\'t be finished. Give a tile the Goal behaviour (Tiles) and put it on the map.');
            if (lockedAlone(v))
                res.warnings.push((label || 'This level: ') + 'a locked goal has no enemies starting within 20 tiles of it, so it is open from the start.');
        });
        return res;
    }

    // The level blocks of the whole game, in order (each checked), as the disk's level files: without the tune
    // and the title picture
    function exportAll(p) {
        return p.levels.map(function (L, i) { return LevelIO.exportLevel(view(p, i), { music: false, picture: false }); });
    }

    return {
        adopt: adopt, forFile: forFile, view: view, select: select,
        add: add, duplicate: duplicate, remove: remove, move: move,
        hasGoal: hasGoal, check: check, exportAll: exportAll,
        setUsers: setUsers, ownTileSet: ownTileSet, useTileSet: useTileSet, renameTileSet: renameTileSet, MAX_SETS: MAX_SETS
    };
})();
