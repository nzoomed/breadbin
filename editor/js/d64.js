// d64.js - 1541 disk images (.d64): program files on a fresh disk, for real
// C64s (SD2IEC, Ultimate, Kung Fu Flash, a real 1541 via a cable) and emulators.
//
// A .d64 is the 683 sectors of a 35-track disk, 256 bytes each, in order.
// Track 18 holds the BAM (which sectors are used, the disk name) at sector 0 and
// the directory from sector 1. A file is a chain of sectors: the first two bytes
// of each point to the next (track, sector); in the last one, track 0 and the
// position of the last byte used. So each sector holds 254 bytes of the file.
var D64 = (function () {
    'use strict';
    var TRACKS = 35, DIR_TRACK = 18, SIZE = 174848;
    var INTERLEAVE = 10;            // the 1541's own spacing, so a real drive loads at its usual speed

    function sectorsIn(t) { return t <= 17 ? 21 : t <= 24 ? 19 : t <= 30 ? 18 : 17; }
    function offset(t, s) {
        var o = 0;
        for (var i = 1; i < t; i++) o += sectorsIn(i) * 256;
        return o + s * 256;
    }

    // Text as PETSCII for names: letters upper case, other characters the C64
    // can't show in a file name become '-'; padded with $A0 to len.
    function petscii(text, len) {
        var out = [];
        text = String(text || '').toUpperCase();
        for (var i = 0; i < text.length && out.length < len; i++) {
            var c = text.charCodeAt(i);
            if ((c >= 0x41 && c <= 0x5a) || (c >= 0x30 && c <= 0x39) || c === 0x20 || '!#%&()+-./;<=>[]'.indexOf(text[i]) >= 0) out.push(c);
            else out.push(0x2d);
        }
        while (out.length && out[out.length - 1] === 0x20) out.pop();     // trailing spaces
        if (!out.length) out = [0x47, 0x41, 0x4d, 0x45];                     // GAME
        while (out.length < len) out.push(0xa0);
        return out;
    }

    // The order a 1541 would fill the disk: tracks next to the directory first
    // (17, 19, 16, 20, ...), so the head moves little.
    function trackOrder() {
        var order = [];
        for (var d = 1; d < TRACKS; d++) {
            if (DIR_TRACK - d >= 1) order.push(DIR_TRACK - d);
            if (DIR_TRACK + d <= TRACKS) order.push(DIR_TRACK + d);
        }
        return order;
    }

    // The directory's sectors on track 18, in the order a 1541 uses them (every third)
    var DIR_SECTORS = [1, 4, 7, 10, 13, 16, 2, 5, 8, 11, 14, 17, 3, 6, 9, 12, 15, 18];
    var MAX_FILES = DIR_SECTORS.length * 8;

    // A disk image (Uint8Array) holding program files, in directory order.
    //   make(diskName, [{ name, data }, ...])  or  make(diskName, fileName, data)
    //   names: up to 16 characters; data: the .prg (load address first)
    function make(diskName, files, data) {
        if (!Array.isArray(files)) files = [{ name: files, data: data }];
        if (!files.length || files.length > MAX_FILES) throw new Error('A disk holds 1 to ' + MAX_FILES + ' files.');
        var img = new Uint8Array(SIZE);
        var free = [];                       // free[t][s] = true if free
        for (var t = 1; t <= TRACKS; t++) { free[t] = []; for (var s = 0; s < sectorsIn(t); s++) free[t][s] = true; }
        free[DIR_TRACK][0] = false;          // the BAM; the rest of track 18 is kept for the directory (files never go there)

        // pick the sectors for each file, one after the other
        var tracks = trackOrder(), ti = 0;
        s = 0;
        var chains = files.map(function (f) {
            var need = Math.max(1, Math.ceil(f.data.length / 254)), chain = [];
            while (chain.length < need) {
                if (ti >= tracks.length) throw new Error('The game is too big for a disk.');
                var tr = tracks[ti], n = sectorsIn(tr), found = -1;
                for (var k = 0; k < n; k++) { var c = (s + k) % n; if (free[tr][c]) { found = c; break; } }
                if (found < 0) { ti++; s = 0; continue; }
                free[tr][found] = false;
                chain.push([tr, found]);
                s = (found + INTERLEAVE) % n;
            }
            // write the file
            chain.forEach(function (ts, i) {
                var o = offset(ts[0], ts[1]), part = f.data.subarray(i * 254, i * 254 + 254);
                if (i + 1 < chain.length) { img[o] = chain[i + 1][0]; img[o + 1] = chain[i + 1][1]; }
                else { img[o] = 0; img[o + 1] = part.length + 1; }
                img.set(part, o + 2);
            });
            return chain;
        });

        // directory: 8 entries a sector
        var nDir = Math.ceil(files.length / 8);
        for (var ds = 0; ds < nDir; ds++) {
            var d = offset(DIR_TRACK, DIR_SECTORS[ds]);
            free[DIR_TRACK][DIR_SECTORS[ds]] = false;
            if (ds + 1 < nDir) { img[d] = DIR_TRACK; img[d + 1] = DIR_SECTORS[ds + 1]; }
            else { img[d] = 0; img[d + 1] = 0xff; }               // the last directory sector
            for (var k = 0; k < 8 && ds * 8 + k < files.length; k++) {
                var e = d + k * 32, fi = ds * 8 + k, chain = chains[fi];
                img[e + 2] = 0x82;                                // PRG, closed
                img[e + 3] = chain[0][0]; img[e + 4] = chain[0][1];
                img.set(petscii(files[fi].name, 16), e + 5);
                img[e + 30] = chain.length & 255; img[e + 31] = chain.length >> 8;
            }
        }

        // BAM
        var b = offset(DIR_TRACK, 0);
        img[b] = DIR_TRACK; img[b + 1] = 1; img[b + 2] = 0x41;
        for (t = 1; t <= TRACKS; t++) {
            var e = b + 4 * t, count = 0, bits = [0, 0, 0];
            for (s = 0; s < sectorsIn(t); s++) if (free[t][s]) { count++; bits[s >> 3] |= 1 << (s & 7); }
            img[e] = count; img[e + 1] = bits[0]; img[e + 2] = bits[1]; img[e + 3] = bits[2];
        }
        img.set(petscii(diskName, 16), b + 0x90);
        img[b + 0xa0] = img[b + 0xa1] = 0xa0;
        img[b + 0xa2] = 0x30; img[b + 0xa3] = 0x31;               // disk ID "01"
        img[b + 0xa4] = 0xa0;
        img[b + 0xa5] = 0x32; img[b + 0xa6] = 0x41;               // DOS type "2A"
        for (var i = 0xa7; i <= 0xaa; i++) img[b + i] = 0xa0;
        return img;
    }

    // Reads an image back (for the tests): { name, free, files: [{ name, type, blocks, data }] }
    function read(img) {
        if (img.length !== SIZE) throw new Error('Not a 35-track disk image.');
        var b = offset(DIR_TRACK, 0), name = '', freeBlocks = 0;
        for (var i = 0; i < 16 && img[b + 0x90 + i] !== 0xa0; i++) name += String.fromCharCode(img[b + 0x90 + i]);
        for (var t = 1; t <= TRACKS; t++) if (t !== DIR_TRACK) freeBlocks += img[b + 4 * t];
        var files = [], dt = img[b], ds = img[b + 1], seen = 0;
        while (dt && seen++ < 20) {
            var d = offset(dt, ds);
            for (var k = 0; k < 8; k++) {
                var e = d + k * 32;
                if (!(img[e + 2] & 0x80)) continue;
                var fname = '';
                for (i = 0; i < 16 && img[e + 5 + i] !== 0xa0; i++) fname += String.fromCharCode(img[e + 5 + i]);
                var parts = [], ft = img[e + 3], fs = img[e + 4], guard = 0;
                while (ft && guard++ < 700) {
                    var o = offset(ft, fs);
                    parts.push(img.subarray(o + 2, img[o] ? o + 256 : o + img[o + 1] + 1));
                    ft = img[o]; fs = img[o + 1];
                }
                var len = parts.reduce(function (a, p) { return a + p.length; }, 0), data = new Uint8Array(len), at = 0;
                parts.forEach(function (p) { data.set(p, at); at += p.length; });
                files.push({ name: fname, type: img[e + 2] & 7, blocks: img[e + 30] | img[e + 31] << 8, data: data });
            }
            dt = img[d]; ds = img[d + 1];
        }
        return { name: name, free: freeBlocks, files: files };
    }

    return { make: make, read: read, petscii: petscii, SIZE: SIZE };
})();
