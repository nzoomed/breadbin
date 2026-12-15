// render.js - draws characters, tiles, the map and sprites the way the C64 shows them.
var Render = (function () {
    'use strict';

    // 8x8 RGB pixels of a character in a cell with colour RAM value cram.
    // Multicolour cell (cram 8-15): 4 double-wide pixels per row,
    //   00 background, 01 shared colour 1, 10 shared colour 2, 11 cram & 7.
    // Hires cell (cram 0-7): 0 background, 1 cram.
    function charPixels(bytes, cram, colours) {
        var px = new Array(64);
        for (var y = 0; y < 8; y++) {
            var b = bytes[y];
            for (var x = 0; x < 8; x++) {
                var c;
                if (cram & 8) {
                    var pair = (b >> (6 - (x & 6))) & 3;
                    c = [colours.background, colours.mc1, colours.mc2, cram & 7][pair];
                } else {
                    c = (b >> (7 - x)) & 1 ? cram & 7 : colours.background;
                }
                px[y * 8 + x] = c;
            }
        }
        return px;
    }

    // Each tile as 16x16 C64 colour numbers, cached per call.
    function tilePixels(p) {
        var chars = p.chars.map(LevelIO.unhex);
        return p.tiles.map(function (t) {
            var px = new Array(256);
            for (var k = 0; k < 4; k++) {
                var cp = charPixels(chars[t.chars[k]] || [0, 0, 0, 0, 0, 0, 0, 0], t.colours[k], p.colours);
                var ox = (k & 1) * 8, oy = (k >> 1) * 8;
                for (var i = 0; i < 64; i++) px[(oy + (i >> 3)) * 16 + ox + (i & 7)] = cp[i];
            }
            return px;
        });
    }

    function plot(img, x, y, c) {
        var o = (y * img.width + x) * 4, v = C64.rgb[c & 15];
        img.data[o] = v[0]; img.data[o + 1] = v[1]; img.data[o + 2] = v[2]; img.data[o + 3] = 255;
    }

    // Each tile as a 16x16 canvas.
    // With a second background colour above a row (colours.skyRow), .sky has them on that one.
    function tileCanvases(p) {
        var c = p.colours, list = canvases(p);
        if (c.skyRow) {
            var q = {};
            Object.keys(p).forEach(function (k) { q[k] = p[k]; });
            q.colours = Object.assign({}, c, { background: c.sky });
            list.sky = canvases(q);
            list.skyEnd = c.skyRow * 8 + LF.SKY_LINE;
        }
        if (c.bandRow) {        // (and a band of another background colour)
            var b = {};
            Object.keys(p).forEach(function (k) { b[k] = p[k]; });
            b.colours = Object.assign({}, c, { background: c.band });
            list.band = canvases(b);
            list.bandFrom = c.bandRow * 8 + (c.bandLine || 0); list.bandTo = c.bandEnd * 8 + LF.SKY_LINE;
        }
        return list;
    }
    function canvases(p) {
        return tilePixels(p).map(function (px) {
            var c = document.createElement('canvas');
            c.width = 16; c.height = 16;
            var ctx = c.getContext('2d'), img = ctx.createImageData(16, 16);
            for (var i = 0; i < 256; i++) plot(img, i & 15, i >> 4, px[i]);
            ctx.putImageData(img, 0, 0);
            return c;
        });
    }

    // One tile in a given animation frame, as a 16x16 canvas (uses TileOps).
    function tileCanvasAt(p, t, frame) {
        var c = document.createElement('canvas');
        c.width = 16; c.height = 16;
        var ctx = c.getContext('2d'), img = ctx.createImageData(16, 16), tl = p.tiles[t];
        for (var k = 0; k < 4; k++) {
            var cp = charPixels(TileOps.cellBytes(p, t, k, frame), tl.colours[k], p.colours);
            var ox = (k & 1) * 8, oy = (k >> 1) * 8;
            for (var i = 0; i < 64; i++) plot(img, ox + (i & 7), oy + (i >> 3), cp[i]);
        }
        ctx.putImageData(img, 0, 0);
        return c;
    }

    // The whole map onto a canvas, one canvas pixel per C64 pixel.
    // tiles: from tileCanvases (made here if not given).
    function drawMap(canvas, p, tiles) {
        canvas.width = p.map.width * 16; canvas.height = p.map.height * 16;
        var ctx = canvas.getContext('2d');
        tiles = tiles || tileCanvases(p);
        p.map.rows.forEach(function (row, ty) {
            row.forEach(function (t, tx) { drawTile(ctx, tiles, tx, ty, t); });
        });
        return ctx;
    }

    function drawTile(ctx, tiles, tx, ty, t) {
        var up = tiles.sky ? Math.min(16, tiles.skyEnd - ty * 16) : 0;         // lines on the upper background
        if (tiles[t]) {
            ctx.drawImage(tiles[t], tx * 16, ty * 16);
            if (up > 0) ctx.drawImage(tiles.sky[t], 0, 0, 16, up, tx * 16, ty * 16, 16, up);
            if (tiles.band) {
                var a = Math.max(0, tiles.bandFrom - ty * 16), z = Math.min(16, tiles.bandTo - ty * 16);
                if (z > a) ctx.drawImage(tiles.band[t], 0, a, 16, z - a, tx * 16, ty * 16 + a, 16, z - a);
            }
        }
        else { ctx.fillStyle = '#f0f'; ctx.fillRect(tx * 16, ty * 16, 16, 16); }
    }

    // A sprite as a 24x21 canvas with a transparent background.
    // over (optional): the player's outline, a black sprite of 24 pixels a row on top.
    function spriteCanvas(hexBytes, own, colours, flip, over) {
        var c = document.createElement('canvas');
        c.width = 24; c.height = 21;
        drawSprite(c.getContext('2d'), hexBytes, own, colours, 0, 0, flip, over);
        return c;
    }

    // A multicolour sprite (24x21, 12 double-wide pixels per row) into ctx at x, y.
    //   01 sprite colour 1, 10 the sprite's own colour, 11 sprite colour 2.
    function drawSprite(ctx, hexBytes, own, colours, x, y, flip, over) {
        var b = LevelIO.unhex(hexBytes);
        var img = ctx.getImageData(x, y, 24, 21);
        for (var row = 0; row < 21; row++) {
            for (var col = 0; col < 12; col++) {
                var byte = b[row * 3 + (col >> 2)];
                var pair = (byte >> (6 - (col & 3) * 2)) & 3;
                if (!pair) continue;
                var c = [0, colours.spriteMc1, own, colours.spriteMc2][pair];
                var sx = flip ? 22 - col * 2 : col * 2;
                plot(img, sx, row, c); plot(img, sx + 1, row, c);
            }
        }
        if (over) {
            b = LevelIO.unhex(over);
            for (row = 0; row < 21; row++) for (col = 0; col < 24; col++)
                if (b[row * 3 + (col >> 3)] & (128 >> (col & 7))) plot(img, flip ? 23 - col : col, row, 0);
        }
        ctx.putImageData(img, x, y);
    }

    return {
        charPixels: charPixels, tilePixels: tilePixels, tileCanvases: tileCanvases,
        drawMap: drawMap, drawTile: drawTile, drawSprite: drawSprite, spriteCanvas: spriteCanvas, tileCanvasAt: tileCanvasAt
    };
})();
