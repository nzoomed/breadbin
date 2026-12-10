// picture.js - the title picture: a full-screen multicolour bitmap, kept as a
// Koala picture (the usual C64 format, from Koala Painter and most C64 paint
// programs and converters) without its load address:
//   8000 bytes  bitmap: 40 x 25 cells of 8 bytes, each byte 4 double-wide pixels
//   1000 bytes  screen: per cell, the colour of bit pair 01 (high nibble) and 10 (low)
//   1000 bytes  colour RAM: per cell, the colour of bit pair 11
//      1 byte   background: bit pair 00, the same in every cell
// So each 4 x 8 block of the 160 x 200 picture has at most 4 colours, one of
// them the background shared by all. When the game loads, the engine shows it
// with its viewer (src/picview.s), which the editor puts straight after it.
//
//   p.picture: hex string of the 10001 bytes, or null
var PictureOps = (function () {
    'use strict';
    var W = 160, H = 200, CELLS = 1000;

    // ---- a Koala file (.kla, .koa) ---------------------------------------------
    // 10003 bytes: a load address (usually $6000), then the picture. Some
    // programs add a few bytes more; some files leave the address out.
    function fromKoala(b) {
        if (b.length >= LF.PICTURE_SIZE + 2 && b.length <= LF.PICTURE_SIZE + 2 + 16)
            return Array.prototype.slice.call(b, 2, 2 + LF.PICTURE_SIZE);
        if (b.length === LF.PICTURE_SIZE) return Array.prototype.slice.call(b);
        throw new Error('This is not a Koala picture: it is ' + b.length + ' bytes, not ' + (LF.PICTURE_SIZE + 2) + '.');
    }
    // The picture as a Koala file (load address $6000), to open in other programs
    function toKoala(pic) {
        var out = new Uint8Array(LF.PICTURE_SIZE + 2);
        out[0] = 0x00; out[1] = 0x60;
        out.set(pic, 2);
        return out;
    }

    // ---- drawing --------------------------------------------------------------------
    // The colour (0-15) of each of the 160 x 200 pixels
    function pixels(pic) {
        var out = new Uint8Array(W * H), bg = pic[LF.PIC_BG] & 15;
        for (var cy = 0; cy < 25; cy++) {
            for (var cx = 0; cx < 40; cx++) {
                var cell = cy * 40 + cx, sc = pic[LF.PIC_SCREEN + cell];
                var cols = [bg, sc >> 4, sc & 15, pic[LF.PIC_COLOUR + cell] & 15];
                for (var r = 0; r < 8; r++) {
                    var byte = pic[cell * 8 + r], at = (cy * 8 + r) * W + cx * 4;
                    for (var k = 0; k < 4; k++) out[at + k] = cols[(byte >> (6 - 2 * k)) & 3];
                }
            }
        }
        return out;
    }
    // Draw it on a 320 x 200 canvas
    function draw(pic, canvas) {
        var ctx = canvas.getContext('2d'), img = ctx.createImageData(320, 200), px = pixels(pic);
        for (var i = 0; i < W * H; i++) {
            var c = C64.rgb[px[i]];
            for (var d = 0; d < 2; d++) {
                var o = (i * 2 + d) * 4;
                img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);
    }

    // ---- converting a picture -----------------------------------------------------------
    // How far apart two colours look (the "redmean" weighting of red, green and blue)
    function dist(r1, g1, b1, r2, g2, b2) {
        var rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
        return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
    }
    function nearest(r, g, b, among) {
        var best = 0, bd = Infinity;
        for (var i = 0; i < among.length; i++) {
            var c = C64.rgb[among[i]], d = dist(r, g, b, c[0], c[1], c[2]);
            if (d < bd) { bd = d; best = among[i]; }
        }
        return best;
    }
    var ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    // 4 x 4 ordered dithering (for photos: smooth shading in place of flat bands)
    var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

    // rgba: 320 x 200 pixels (a canvas's ImageData data), the picture fitted in.
    // opts.dither: ordered dithering. Returns the Koala bytes (an array).
    // The background is the colour most pixels come nearest to; in each 4 x 8
    // block the three colours most of its other pixels come nearest to; then
    // every pixel takes whichever of the block's four is nearest.
    function fromRGBA(rgba, opts) {
        opts = opts || {};
        var n = W * H, r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n), x, y, i;
        for (y = 0; y < H; y++) {
            for (x = 0; x < W; x++) {               // two pixels wide: their average
                var o = (y * 320 + x * 2) * 4, a1 = rgba[o + 3] / 255, a2 = rgba[o + 7] / 255;
                i = y * W + x;
                r[i] = (rgba[o] * a1 + rgba[o + 4] * a2) / 2;          // (see-through: on black)
                g[i] = (rgba[o + 1] * a1 + rgba[o + 5] * a2) / 2;
                b[i] = (rgba[o + 2] * a1 + rgba[o + 6] * a2) / 2;
                if (opts.dither) {
                    var t = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * 48;
                    r[i] += t; g[i] += t; b[i] += t;
                }
            }
        }
        var near = new Uint8Array(n), count = new Array(16).fill(0);
        for (i = 0; i < n; i++) { near[i] = nearest(r[i], g[i], b[i], ALL); count[near[i]]++; }
        var bg = 0;
        for (i = 1; i < 16; i++) if (count[i] > count[bg]) bg = i;

        var pic = new Array(LF.PICTURE_SIZE).fill(0);
        pic[LF.PIC_BG] = bg;
        for (var cell = 0; cell < CELLS; cell++) {
            var cx = cell % 40, cy = Math.floor(cell / 40), cc = new Array(16).fill(0), k;
            for (y = 0; y < 8; y++) for (x = 0; x < 4; x++) cc[near[(cy * 8 + y) * W + cx * 4 + x]]++;
            var own = [];
            for (k = 0; k < 3; k++) {
                var best = -1;
                for (var c = 0; c < 16; c++)
                    if (c !== bg && cc[c] && own.indexOf(c) < 0 && (best < 0 || cc[c] > cc[best])) best = c;
                if (best < 0) break;
                own.push(best);
            }
            while (own.length < 3) own.push(0);
            var four = [bg, own[0], own[1], own[2]];
            pic[LF.PIC_SCREEN + cell] = (own[0] << 4) | own[1];
            pic[LF.PIC_COLOUR + cell] = own[2];
            for (y = 0; y < 8; y++) {
                var byte = 0;
                for (x = 0; x < 4; x++) {
                    i = (cy * 8 + y) * W + cx * 4 + x;
                    var col = nearest(r[i], g[i], b[i], four);
                    byte |= four.indexOf(col) << (6 - 2 * x);
                }
                pic[cell * 8 + y] = byte;
            }
        }
        return pic;
    }

    // An image (an <img> or ImageBitmap) fitted into 320 x 200 on black, keeping its shape
    function fit(img) {
        var cv = document.createElement('canvas');
        cv.width = 320; cv.height = 200;
        var ctx = cv.getContext('2d'), w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        var s = Math.min(320 / w, 200 / h), dw = Math.round(w * s), dh = Math.round(h * s);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, 320, 200);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, Math.floor((320 - dw) / 2), Math.floor((200 - dh) / 2), dw, dh);
        return ctx.getImageData(0, 0, 320, 200).data;
    }

    // How many different colours each block uses: for a note on how well it converted
    function describe(pic) {
        var px = pixels(pic), used = {};
        for (var i = 0; i < px.length; i++) used[px[i]] = true;
        return 'A 160 x 200 multicolour picture in ' + Object.keys(used).length + ' colours, background ' +
            C64.names[pic[LF.PIC_BG] & 15] + '.';
    }

    // The viewer that goes after the picture in the game file (src/picview.s, built into generated/picview.js)
    function viewer() {
        if (!window.PICVIEW_B64) throw new Error('The title picture viewer is missing: run .\\build.ps1 once, then reload the editor.');
        var s = atob(window.PICVIEW_B64), b = new Array(s.length);
        for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
        return b;
    }

    return {
        fromKoala: fromKoala, toKoala: toKoala, pixels: pixels, draw: draw,
        fromRGBA: fromRGBA, fit: fit, describe: describe, viewer: viewer
    };
})();
