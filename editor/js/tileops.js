// tileops.js - changes to tiles, their characters and animations.
// Plain functions on a project, so they can be tested without the page.
//
// The artist edits tiles; characters are shared behind the scenes:
//  * before a cell is changed, ownChar() gives the tile its own copy of the
//    character if any other cell uses it (copy on write);
//  * tidy() afterwards merges characters that are identical (same pixels and
//    behaviour) and removes characters nothing uses.
// Animated characters are the exception: they belong to their animation, are
// never copied, merged or removed, and stay one consecutive run.
//
// Cells: 0 top left, 1 top right, 2 bottom left, 3 bottom right.
// Pixels: x 0-7, y 0-7 within the cell, in hires pixels; a multicolour pixel
// covers x and x^1. Pens: 0 background, 1 shared colour 1, 2 shared colour 2,
// 3 the cell's own colour. A hires cell only has pens 0 and 3.
var TileOps = (function () {
    'use strict';
    var BLANK = '0000000000000000';
    var CELL_NAMES = ['top left', 'top right', 'bottom left', 'bottom right'];

    // The characters an animation changes: [the first, how many]. One frame is a falling drop (src/anim.inc): it goes
    // down the characters after firstChar, as many as its 7th byte says.
    function isDrop(a) { return a.frames.length === 1; }
    function animChars(a) { return isDrop(a) ? [a.firstChar + 1, parseInt(a.frames[0].substr(12, 2), 16)] : [a.firstChar, a.numChars]; }
    function inDrop(p, ch) {
        return p.anims.some(function (a) { var r = animChars(a); return isDrop(a) && ch >= r[0] && ch < r[0] + r[1]; });
    }

    // (a tile's frames; a drop has none to draw)
    function animOf(p, ch) {
        for (var i = 0; i < p.anims.length; i++) {
            var a = p.anims[i];
            if (!isDrop(a) && ch >= a.firstChar && ch < a.firstChar + a.numChars) return i;
        }
        return -1;
    }

    // The animation a tile's frames come from (the first one it uses), or -1.
    function tileAnim(p, t) {
        var chars = p.tiles[t].chars;
        for (var k = 0; k < 4; k++) { var a = animOf(p, chars[k]); if (a >= 0) return a; }
        return -1;
    }
    function frameCount(p, t) {
        var a = tileAnim(p, t);
        return a < 0 ? 1 : p.anims[a].frames.length;
    }

    // How many things use each character: tile cells, and the coin's leftover.
    function charUsers(p) {
        var n = new Array(p.chars.length).fill(0);
        p.tiles.forEach(function (t) { t.chars.forEach(function (c) { n[c]++; }); });
        if (p.coin.char < n.length) n[p.coin.char]++;
        return n;
    }

    function isMulti(p, t, k) { return (p.tiles[t].colours[k] & 8) !== 0; }

    // The 8 bytes of a cell, in a given animation frame.
    function cellBytes(p, t, k, frame) {
        var ch = p.tiles[t].chars[k], ai = animOf(p, ch);
        if (ai >= 0 && ai === tileAnim(p, t) && frame > 0) {
            var a = p.anims[ai], f = a.frames[Math.min(frame, a.frames.length - 1)];
            var o = (ch - a.firstChar) * 16;
            return LevelIO.unhex(f.substr(o, 16));
        }
        return LevelIO.unhex(p.chars[ch]);
    }

    // Writes a cell's bytes (the character must already be the tile's own).
    function writeCell(p, t, k, frame, bytes) {
        var ch = p.tiles[t].chars[k], ai = animOf(p, ch), h = LevelIO.hex(bytes);
        if (ai >= 0) {
            var a = p.anims[ai], o = (ch - a.firstChar) * 16;
            var f = ai === tileAnim(p, t) ? frame : 0;
            a.frames[f] = a.frames[f].substr(0, o) + h + a.frames[f].substr(o + 16);
            if (f === 0) p.chars[ch] = h;   // frame 0 is what the character set holds
        } else {
            p.chars[ch] = h;
        }
    }

    // Makes the cell's character the tile's own; returns its number.
    function ownChar(p, t, k) {
        var tile = p.tiles[t], ch = tile.chars[k];
        if (animOf(p, ch) >= 0) return ch;
        if (charUsers(p)[ch] <= 1) return ch;
        if (p.chars.length >= 256) throw new Error('All 256 characters are in use. Make some tiles share more, or remove some.');
        p.chars.push(p.chars[ch]);
        p.charAttr[p.chars.length - 1] = p.charAttr[ch];
        tile.chars[k] = p.chars.length - 1;
        return tile.chars[k];
    }

    function getPen(p, t, k, frame, x, y) {
        var b = cellBytes(p, t, k, frame)[y];
        if (isMulti(p, t, k)) return (b >> (6 - (x & 6))) & 3;
        return (b >> (7 - x)) & 1 ? 3 : 0;
    }

    // Sets one pixel. Returns '' or why it can't.
    function setPixel(p, t, k, frame, x, y, pen) {
        var multi = isMulti(p, t, k);
        if (!multi && (pen === 1 || pen === 2))
            return 'This is a hires cell: it has only the background and its own colour. Tick "Multicolour" to use the shared colours.';
        if (getPen(p, t, k, frame, x, y) === pen) return '';
        ownChar(p, t, k);
        var bytes = cellBytes(p, t, k, frame);
        if (multi) {
            var s = 6 - (x & 6);
            bytes[y] = (bytes[y] & ~(3 << s)) | (pen << s);
        } else {
            var bit = 1 << (7 - x);
            bytes[y] = pen ? bytes[y] | bit : bytes[y] & ~bit;
        }
        writeCell(p, t, k, frame, bytes);
        return '';
    }

    function setCellColour(p, t, k, value) { p.tiles[t].colours[k] = value; }

    function setCellAttr(p, t, k, attr) {
        var ch = p.tiles[t].chars[k];
        if (p.charAttr[ch] === attr) return;
        ch = ownChar(p, t, k);
        p.charAttr[ch] = attr;
    }

    // Merges identical characters and removes unused ones, renumbering all
    // references. Returns how many characters went.
    function tidy(p) {
        var users = charUsers(p), n = p.chars.length;
        var keep = [], map = new Array(n), seen = {};
        for (var c = 0; c < n; c++) {
            // (an animation's stay together, and a far ridge's keep their numbers)
            if (animOf(p, c) >= 0 || inDrop(p, c) || (p.colours.far & 1 && c <= LF.FAR_CHARS)) { map[c] = keep.length; keep.push(c); continue; }
            if (!users[c]) { map[c] = -1; continue; }
            var key = p.chars[c] + ':' + p.charAttr[c];
            if (seen.hasOwnProperty(key)) { map[c] = map[seen[key]]; continue; }
            seen[key] = c;
            map[c] = keep.length;
            keep.push(c);
        }
        if (keep.length === n) return 0;
        var attr = new Array(256).fill(0);
        keep.forEach(function (old, i) { attr[i] = p.charAttr[old]; });
        p.chars = keep.map(function (old) { return p.chars[old]; });
        p.charAttr = attr;
        p.tiles.forEach(function (t) { t.chars = t.chars.map(function (c) { return map[c]; }); });
        p.anims.forEach(function (a) { a.firstChar = isDrop(a) ? map[a.firstChar + 1] - 1 : map[a.firstChar]; });
        p.coin.char = map[p.coin.char] >= 0 ? map[p.coin.char] : 0;
        return n - keep.length;
    }

    function blankChar(p) {
        for (var c = 0; c < p.chars.length; c++)
            if (p.chars[c] === BLANK && !p.charAttr[c] && animOf(p, c) < 0 && !inDrop(p, c)) return c;
        if (p.chars.length >= 256) throw new Error('All 256 characters are in use.');
        p.chars.push(BLANK);
        p.charAttr[p.chars.length - 1] = 0;
        return p.chars.length - 1;
    }

    // A new empty tile at the end; returns its number.
    function addTile(p) {
        if (p.tiles.length >= 256) throw new Error('A level can have 256 tiles.');
        var b = blankChar(p);
        p.tiles.push({ chars: [b, b, b, b], colours: [9, 9, 9, 9] });
        return p.tiles.length - 1;
    }

    function duplicateTile(p, t) {
        if (p.tiles.length >= 256) throw new Error('A level can have 256 tiles.');
        p.tiles.push(JSON.parse(JSON.stringify(p.tiles[t])));
        return p.tiles.length - 1;
    }

    // How often tile t is on the maps: this level's, and those of the other levels that use its tile set
    function tileUses(p, t) {
        var n = 0, count = function (m) { m.rows.forEach(function (r) { r.forEach(function (v) { if (v === t) n++; }); }); };
        count(p.map);
        sameSet(p).forEach(count);
        return n;
    }
    // The maps of the game's other levels that use the same tile set as this one
    function sameSet(p) {
        return (p.levels || []).filter(function (L) { return L.map && L.map !== p.map && (L.tileSet || 0) === (p.tileSet || 0); })
            .map(function (L) { return L.map; });
    }

    // Removes a tile; the map gets replacement where it was used.
    function deleteTile(p, t, replacement) {
        if (p.tiles.length <= 1) throw new Error('A level needs at least one tile.');
        var renumber = function (m) {
            m.rows = m.rows.map(function (r) {
                return r.map(function (v) {
                    if (v === t) v = replacement;
                    return v > t ? v - 1 : v;
                });
            });
        };
        renumber(p.map);
        sameSet(p).forEach(renumber);   // the other levels with this tile set
        p.tiles.splice(t, 1);
        if (p.blocks) {                 // the used-block and item tiles (blockops.js)
            var re = function (v) { if (v === t) v = replacement; return v > t ? v - 1 : v; };
            p.blocks.used = re(p.blocks.used);
            p.blocks.items = p.blocks.items.map(re);
        }
        tidy(p);
    }

    // ---- animation ----------------------------------------------------------
    // Gives the tile 4 new consecutive characters and an animation of 2 frames.
    function animateTile(p, t) {
        if (tileAnim(p, t) >= 0) return tileAnim(p, t);
        if (p.anims.length >= LF.MAX_ANIMS) throw new Error('A level can have ' + LF.MAX_ANIMS + ' animations.');
        if (p.chars.length + 4 > 256) throw new Error('An animated tile needs 4 free characters; there are only ' + (256 - p.chars.length) + '.');
        var tile = p.tiles[t], first = p.chars.length, frame = '';
        for (var k = 0; k < 4; k++) {
            var h = p.chars[tile.chars[k]];
            p.chars.push(h);
            p.charAttr[first + k] = p.charAttr[tile.chars[k]];
            frame += h;
        }
        tile.chars = [first, first + 1, first + 2, first + 3];
        p.anims.push({ firstChar: first, numChars: 4, delay: 8, frames: [frame, frame] });
        tidy(p);
        return p.anims.length - 1;
    }

    // A copy of frame f after it; returns the new frame's number.
    function addFrame(p, a, f) {
        var an = p.anims[a];
        if (an.frames.length >= 255) throw new Error('An animation can have 255 frames.');
        an.frames.splice(f + 1, 0, an.frames[f]);
        return f + 1;
    }

    function deleteFrame(p, a, f) {
        var an = p.anims[a];
        if (an.frames.length <= 2) return 'An animation needs at least 2 frames. Use "Stop animating" to make the tile still.';
        an.frames.splice(f, 1);
        if (f === 0) syncFrame0(p, a);
        return '';
    }

    function moveFrame(p, a, f, to) {
        var an = p.anims[a];
        if (to < 0 || to >= an.frames.length || to === f) return false;
        var fr = an.frames.splice(f, 1)[0];
        an.frames.splice(to, 0, fr);
        if (f === 0 || to === 0) syncFrame0(p, a);
        return true;
    }

    // The character set holds frame 0.
    function syncFrame0(p, a) {
        var an = p.anims[a];
        for (var i = 0; i < an.numChars; i++) p.chars[an.firstChar + i] = an.frames[0].substr(i * 16, 16);
    }

    // The tile keeps frame 0 and its characters become ordinary ones.
    function stopAnimating(p, a) {
        p.anims.splice(a, 1);
        tidy(p);
    }

    return {
        CELL_NAMES: CELL_NAMES, animOf: animOf, animChars: animChars, tileAnim: tileAnim, frameCount: frameCount,
        charUsers: charUsers, isMulti: isMulti, cellBytes: cellBytes, ownChar: ownChar,
        getPen: getPen, setPixel: setPixel, setCellColour: setCellColour, setCellAttr: setCellAttr,
        tidy: tidy, addTile: addTile, duplicateTile: duplicateTile, tileUses: tileUses, deleteTile: deleteTile,
        animateTile: animateTile, addFrame: addFrame, deleteFrame: deleteFrame, moveFrame: moveFrame,
        stopAnimating: stopAnimating
    };
})();
