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

    // The whole map onto a canvas, one canvas pixel per C64 pixel.
    function drawMap(canvas, p) {
        var w = p.map.width * 16, h = p.map.height * 16;
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d'), img = ctx.createImageData(w, h);
        var tiles = tilePixels(p);
        p.map.rows.forEach(function (row, ty) {
            row.forEach(function (t, tx) {
                var px = tiles[t];
                if (!px) return;
                for (var i = 0; i < 256; i++) plot(img, tx * 16 + (i & 15), ty * 16 + (i >> 4), px[i]);
            });
        });
        ctx.putImageData(img, 0, 0);
        return ctx;
    }

    // A multicolour sprite (24x21, 12 double-wide pixels per row) into ctx at x, y.
    //   01 sprite colour 1, 10 the sprite's own colour, 11 sprite colour 2.
    function drawSprite(ctx, hexBytes, own, colours, x, y, flip) {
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
        ctx.putImageData(img, x, y);
    }

    return { charPixels: charPixels, tilePixels: tilePixels, drawMap: drawMap, drawSprite: drawSprite };
})();
