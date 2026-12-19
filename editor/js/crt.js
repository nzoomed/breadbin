// crt.js - EasyFlash cartridge images (.crt): the game and its levels on a
// cartridge, for VICE, the Ultimate 64/1541 Ultimate, Kung Fu Flash, or a real
// EasyFlash (written with EasyProg). The game starts at power-on and its
// levels load at once, with no drive.
//
// A .crt is a 64-byte header (the cartridge type, 32 = EasyFlash, and its
// name) and then one CHIP packet for each 8 KB of ROM: bank, address ($8000
// ROML, $A000 ROMH) and the bytes. Bank 0 is the start-up code
// (src/efboot.s, built into generated/efboot.js) with a directory in its first
// 505 bytes: one table each of bank, address low, address high, length low,
// length high, 101 entries, indexed by file (0 the game, n level n, 100 the title
// picture's bitmap). The files
// themselves, without their load addresses, follow from bank 1 on, 16 KB a bank
// ($8000-$BFFF), each running on into the next bank. The engine's cart_load
// (src/game.inc) reads them the same way.
var CRT = (function () {
    'use strict';
    var BANK = 16384, BANKS = 64, ENTRIES = 101, TITLE = 100, CHIP = 8192, HEADER = 64;
    var MAX = (BANKS - 1) * BANK;           // bytes of files that fit

    function bootImage() {
        var s = atob(window.EFBOOT_B64 || ''), b = new Uint8Array(s.length);
        for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
        if (b.length !== 2 * CHIP) throw new Error('The cartridge start-up code is missing: run build.ps1 to make editor/generated/efboot.js.');
        return b;
    }

    function ascii(text, len) {
        var out = [], t = String(text || 'GAME').toUpperCase();
        for (var i = 0; i < t.length && out.length < len; i++) {
            var c = t.charCodeAt(i);
            out.push(c >= 0x20 && c < 0x7f ? c : 0x2d);
        }
        while (out.length < len) out.push(0);
        return out;
    }

    // name: the cartridge's name; files: the game file, then the level files
    // (.prg bytes, load address first); title: the title picture's bitmap file, or none.
    // Returns the .crt as a Uint8Array.
    function make(name, files, title) {
        if (!files.length || files.length > TITLE) throw new Error('A cartridge holds the game and up to 99 levels.');
        var total = 0;
        files.concat(title ? [title] : []).forEach(function (f) { total += f.length - 2; });
        if (total > MAX) throw new Error('The game is too big for an EasyFlash cartridge: ' + total + ' bytes, ' + MAX + ' fit.');

        var boot = bootImage(), data = new Uint8Array(Math.ceil(total / BANK) * BANK).fill(0xff);
        var dir = boot.subarray(0, 5 * ENTRIES).fill(0), at = 0;
        var entries = files.map(function (f, i) { return { f: f, i: i }; });
        if (title) entries.unshift({ f: title, i: TITLE });     // (first: the viewer copies it from the start of a bank, src/picview.s)
        entries.forEach(function (e) {
            var f = e.f, i = e.i, bank = 1 + Math.floor(at / BANK), addr = 0x8000 + at % BANK, len = f.length - 2;
            dir[i] = bank; dir[ENTRIES + i] = addr & 255; dir[ENTRIES * 2 + i] = addr >> 8;
            dir[ENTRIES * 3 + i] = len & 255; dir[ENTRIES * 4 + i] = len >> 8;
            data.set(f.subarray ? f.subarray(2) : f.slice(2), at);
            at += len;
        });

        var chips = [{ bank: 0, addr: 0x8000, bytes: boot.subarray(0, CHIP) },
                     { bank: 0, addr: 0xa000, bytes: boot.subarray(CHIP) }];
        for (var o = 0; o < at; o += CHIP)
            chips.push({ bank: 1 + Math.floor(o / BANK), addr: o % BANK ? 0xa000 : 0x8000, bytes: data.subarray(o, o + CHIP) });

        var out = new Uint8Array(HEADER + chips.length * (16 + CHIP)), p = 0;
        function put(bytes) { out.set(bytes, p); p += bytes.length; }
        function be16(v) { put([v >> 8 & 255, v & 255]); }
        function be32(v) { put([v >>> 24, v >> 16 & 255, v >> 8 & 255, v & 255]); }
        put(ascii('C64 CARTRIDGE', 16).map(function (c) { return c || 0x20; }));
        be32(HEADER);
        be16(0x0100);                   // version 1.0
        be16(32);                       // EasyFlash
        put([1, 0]);                    // EXROM high, GAME low: Ultimax mode at reset
        put([0, 0, 0, 0, 0, 0]);
        put(ascii(name, 32));
        chips.forEach(function (c) {
            put([0x43, 0x48, 0x49, 0x50]);  // CHIP
            be32(16 + CHIP);
            be16(2);                    // flash
            be16(c.bank);
            be16(c.addr);
            be16(CHIP);
            put(c.bytes);
        });
        return out;
    }

    // Reads a .crt back (the tests): { type, exrom, game, name, chips: [{bank, addr, bytes}], files: [bytes, ...], title }
    // with the files found through the directory as the engine finds them.
    function read(crt) {
        var b = crt, s = String.fromCharCode.apply(null, b.subarray(0, 16));
        if (s !== 'C64 CARTRIDGE   ') throw new Error('not a .crt file');
        function be16(o) { return b[o] << 8 | b[o + 1]; }
        function be32(o) { return (b[o] << 24 >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3]; }
        var r = { type: be16(0x16), exrom: b[0x18], game: b[0x19], chips: [], files: [] };
        r.name = String.fromCharCode.apply(null, Array.from(b.subarray(0x20, 0x40)).filter(function (c) { return c; }));
        var rom = {}, p = be32(0x10);
        while (p + 16 <= b.length) {
            if (String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]) !== 'CHIP') throw new Error('a broken CHIP packet at ' + p);
            var c = { bank: be16(p + 10), addr: be16(p + 12), bytes: b.subarray(p + 16, p + 16 + be16(p + 14)) };
            r.chips.push(c);
            rom[c.bank * 2 + (c.addr === 0xa000 ? 1 : 0)] = c.bytes;
            p += be32(p + 4);
        }
        function at(bank, addr) {                       // a byte as the 16K mode shows it
            var chip = rom[bank * 2 + (addr >= 0xa000 ? 1 : 0)];
            return chip ? chip[addr & 0x1fff] : 0xff;
        }
        function file(i) {
            var len = at(0, 0x8000 + ENTRIES * 3 + i) + 256 * at(0, 0x8000 + ENTRIES * 4 + i);
            if (!len) return null;
            var bank = at(0, 0x8000 + i), addr = at(0, 0x8000 + ENTRIES + i) + 256 * at(0, 0x8000 + ENTRIES * 2 + i);
            var f = new Uint8Array(len);
            for (var j = 0; j < len; j++) {
                f[j] = at(bank, addr);
                if (++addr === 0xc000) { addr = 0x8000; bank++; }
            }
            return f;
        }
        for (var i = 0; i < TITLE; i++) {
            var f = file(i);
            if (!f) break;
            r.files.push(f);
        }
        r.title = file(TITLE);   // (the title picture's bitmap, or null)
        return r;
    }

    return { make: make, read: read, MAX: MAX };
})();
