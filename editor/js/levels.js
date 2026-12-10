// levels.js - a game of several levels.
//
// Everything is shared by the levels of a game (tiles, sprites, colours,
// settings, sounds, the tune and the title's song) except, for each level:
// its name, map, enemies, player start and song.
// In the editor the level being edited keeps those in the project itself
// (p.map, p.objects, p.start), so the editors need not know about levels;
// p.levels lists every level ({name, map, objects, start}), and the entry of
// the level being edited (p.level) holds only its name meanwhile. In a saved
// project file every level is in p.levels and the project has no map of its own.
var Levels = (function () {
    'use strict';

    function copy(v) { return JSON.parse(JSON.stringify(v)); }

    // A project from an older editor (one level), or from a file: in the editor's shape.
    function adopt(p) {
        if (!Array.isArray(p.levels) || !p.levels.length) {
            p.levels = [{ name: p.levelName || 'Level 1' }];
            p.level = 0;
        }
        delete p.levelName;
        if (!Array.isArray(p.sounds)) p.sounds = SoundOps.defaults();   // (projects from before sound effects)
        var ds = SoundOps.defaults();
        while (p.sounds.length < ds.length) p.sounds.push(ds[p.sounds.length]);   // (... and before shooting)
        if (!p.shooting) p.shooting = SettingsOps.defaultShooting();
        if (p.blocks === undefined) p.blocks = null;         // (projects from before blocks)
        (p.enemyTypes || []).forEach(function (e) { if (!(e.hits >= 0)) e.hits = 1; });
        if (p.music === undefined) p.music = null;          // (projects from before music)
        if (p.picture === undefined) p.picture = null;      // (projects from before title pictures)
        if (!(p.titleSong >= 0)) p.titleSong = 0;
        if (!(p.level >= 0 && p.level < p.levels.length)) p.level = 0;
        var L = p.levels[p.level];
        if (L.map) {                                    // from a file: take the current level out
            p.map = L.map; p.objects = L.objects || []; p.start = L.start;
            delete L.map; delete L.objects; delete L.start;
        }
        p.levels.forEach(function (l, i) { if (!l.name) l.name = 'Level ' + (i + 1); if (!(l.song >= 0)) l.song = 0; });
        return p;
    }

    // The project as it is saved: every level in p.levels, nothing outside.
    function forFile(p) {
        var q = copy(p), L = q.levels[q.level];
        L.map = q.map; L.objects = q.objects; L.start = q.start;
        delete q.map; delete q.objects; delete q.start;
        return q;
    }

    // Level i as a project of its own (shared parts are not copied: read only)
    function view(p, i) {
        if (i === p.level) return p;
        var v = {}, L = p.levels[i];
        Object.keys(p).forEach(function (k) { v[k] = p[k]; });
        v.map = L.map; v.objects = L.objects; v.start = L.start; v.level = i;
        return v;
    }

    // Switch to level i (not an edit: undo isn't affected)
    function select(p, i) {
        if (i === p.level || !(i >= 0 && i < p.levels.length)) return false;
        var cur = p.levels[p.level], L = p.levels[i];
        cur.map = p.map; cur.objects = p.objects; cur.start = p.start;
        p.map = L.map; p.objects = L.objects; p.start = L.start;
        delete L.map; delete L.objects; delete L.start;
        p.level = i;
        return true;
    }

    // A new level after the current one: the same size, sky with ground along the bottom
    function add(p) {
        var w = p.map.width, h = p.map.height, rows = [];
        for (var y = 0; y < h; y++) rows.push(new Array(w).fill(y === h - 3 ? 2 : y > h - 3 ? 3 : 0));
        return insert(p, { name: 'Level ' + (p.levels.length + 1), map: { width: w, height: h, rows: rows }, objects: [], start: { x: 2, y: h - 4 }, song: p.levels[p.level].song || 0 });
    }
    function duplicate(p) {
        return insert(p, { name: p.levels[p.level].name + ' copy', map: copy(p.map), objects: copy(p.objects), start: copy(p.start), song: p.levels[p.level].song || 0 });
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

    function hasGoal(v) {
        var goal = {};
        v.tiles.forEach(function (t, i) {
            for (var k = 0; k < 4; k++) if (v.charAttr[t.chars[k]] & LF.ATTR_GOAL) goal[i] = true;
        });
        return v.map.rows.some(function (r) { return r.some(function (t) { return goal[t]; }); });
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
        hasGoal: hasGoal, check: check, exportAll: exportAll
    };
})();
