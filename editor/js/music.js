// music.js - the game's music: a tune made with a tracker and saved as a .sid
// file (PSID), with any number of songs. Each level names the song played in
// it, and the title screen has one (0 = none). The engine (src/music.inc)
// calls the tune's play routine once a frame.
//
// A tune must be made for MUSIC_ADDR ($5900), end below MUSIC_END ($6700),
// use only zero page $F0-$FF, and be played once a frame (not by a timer).
// The editor checks that by running it (cpu6502.js): every song's start and
// 30 seconds of playing, counting the processor time each frame takes and
// noting any memory it writes outside its own.
//
//   p.music: {name, author, released, songs, load, init, play, data (hex)} or null
//   p.titleSong: 0-255;  p.levels[i].song: 0-255
var MusicOps = (function () {
    'use strict';
    var FRAME = 312 * 63;           // processor cycles in a PAL frame
    var LINE = 63;                  // ... and in a raster line
    var RUN_FRAMES = 1500;          // 30 seconds of each song
    var MAX_SONGS_RUN = 16;
    // The engine plays the music after the game logic, so its time comes out of
    // screen preparation: the test tune (about 7 lines a frame) makes the camera
    // wait a frame in 12.0% of frames instead of 11.6%; 20 lines more, 18.4%.
    var WARN_AVG = 15, WARN_MAX = 30;   // raster lines

    function hex4(v) { return '$' + CPU6502.hex4(v); }
    function be16(b, o) { return (b[o] << 8) | b[o + 1]; }
    function text(b, o) {
        var s = '';
        for (var i = 0; i < 32 && b[o + i]; i++) s += String.fromCharCode(b[o + i]);
        return s.trim();
    }

    // ---- reading a .sid file -------------------------------------------------
    // Returns the tune; throws if it is not a .sid file the engine could ever use.
    function parseSid(b) {
        var magic = String.fromCharCode(b[0], b[1], b[2], b[3]);
        if (magic === 'RSID')
            throw new Error('This is an RSID file: a tune that needs a whole C64 to itself (it sets up its own interrupts). ' +
                'Save it from your tracker as a PSID file instead.');
        if (magic !== 'PSID' || b.length < 0x78) throw new Error('This is not a .sid file.');
        var ver = be16(b, 4), dataOfs = be16(b, 6), load = be16(b, 8), init = be16(b, 10), play = be16(b, 12);
        if (dataOfs >= b.length) throw new Error('The .sid file is cut short.');
        var data = Array.prototype.slice.call(b, dataOfs);
        if (!load) { load = data[0] | (data[1] << 8); data = data.slice(2); }
        if (ver >= 3 && b.length > 0x7b && b[0x7a])
            throw new Error('The tune plays on two SID chips; the C64 (and the engine) has one.');
        var m = {
            name: text(b, 0x16), author: text(b, 0x36), released: text(b, 0x56),
            songs: be16(b, 14), load: load, init: init || load, play: play,
            speed: ((b[18] << 24) | (b[19] << 16) | (b[20] << 8) | b[21]) >>> 0,
            flags: ver >= 2 ? be16(b, 0x76) : 0,
            data: LevelIO.hex(data)
        };
        var bad = validate(m);
        if (bad.length) throw new Error(bad.join(' '));
        return m;
    }

    // What makes the tune unusable in the engine (messages)
    function validate(m) {
        var out = [], len = m.data.length / 2;
        if (m.load !== LF.MUSIC_ADDR)
            out.push('The tune is made for ' + hex4(m.load) + '; the engine needs one made for ' + hex4(LF.MUSIC_ADDR) +
                '. In your tracker, save it (or relocate it) for ' + hex4(LF.MUSIC_ADDR) + '.');
        else if (len > LF.MUSIC_MAX)
            out.push('The tune is ' + len + ' bytes; at most ' + LF.MUSIC_MAX + ' fit (' + hex4(LF.MUSIC_ADDR) + '-' +
                hex4(LF.MUSIC_END - 1) + ').');
        if (!m.play)
            out.push('The tune sets up its own interrupt (its play address is 0); the engine needs one it can play once a frame.');
        else if (m.load === LF.MUSIC_ADDR && (m.play < m.load || m.play >= m.load + len || m.init < m.load || m.init >= m.load + len))
            out.push('The tune\'s start or play routine is outside its data.');
        if (!(m.songs >= 1 && m.songs <= 255)) out.push('The tune has ' + m.songs + ' songs; it needs 1 to 255.');
        for (var s = 0; s < Math.min(m.songs, 32); s++) {
            if (m.speed & (1 << s)) {
                out.push('Song ' + (s + 1) + ' is played by a timer (CIA), not once a frame; the engine plays music once a ' +
                    'frame (50 times a second).');
                break;
            }
        }
        return out;
    }

    // ---- the level block's music section ----------------------------------------
    function toBytes(m) {
        var d = LevelIO.unhex(m.data), len = d.length, out = [m.songs & 255,
            m.load & 255, m.load >> 8, m.init & 255, m.init >> 8, m.play & 255, m.play >> 8, len & 255, len >> 8];
        for (var i = 0; i < len; i++) out.push(d[i]);
        return out;
    }
    function fromBytes(b, o) {
        function u16(k) { return b[o + k] | (b[o + k + 1] << 8); }
        var len = u16(LF.MS_LEN);
        if (o + LF.MS_DATA + len > b.length) throw new Error('The music is cut short.');
        return {
            name: '', author: '', released: '', songs: b[o + LF.MS_SONGS], speed: 0, flags: 0,
            load: u16(LF.MS_LOAD), init: u16(LF.MS_INIT), play: u16(LF.MS_PLAY),
            data: LevelIO.hex(b.slice(o + LF.MS_DATA, o + LF.MS_DATA + len))
        };
    }

    // The tune as a .sid file again (to listen to it in VSID): song = the one to start with
    function sidFile(m, song) {
        var h = new Array(0x7c).fill(0), d = LevelIO.unhex(m.data);
        function w16(o, v) { h[o] = (v >> 8) & 255; h[o + 1] = v & 255; }
        function str(o, s) { for (var i = 0; i < s.length && i < 32; i++) h[o + i] = s.charCodeAt(i) & 255; }
        str(0, 'PSID'); w16(4, 2); w16(6, 0x7c); w16(8, 0); w16(10, m.init); w16(12, m.play);
        w16(14, m.songs); w16(16, song || 1);
        str(0x16, m.name || 'Game music'); str(0x36, m.author || ''); str(0x56, m.released || '');
        w16(0x76, 0x14);                    // PAL, 6581
        var out = new Uint8Array(0x7c + 2 + d.length);
        out.set(h, 0); out[0x7c] = m.load & 255; out[0x7d] = m.load >> 8; out.set(d, 0x7e);
        return out;
    }

    // ---- running it -------------------------------------------------------------
    // {songs: [{song, avg, max} in raster lines], errors: [], warnings: [], voice3, ran}
    var cache = { key: null, report: null };
    function report(m) {
        var key = m.data + ':' + m.init + ':' + m.play + ':' + m.songs + ':' + m.load;
        if (cache.key === key) return cache.report;
        var r = analyse(m);
        cache.key = key; cache.report = r;
        return r;
    }
    function analyse(m) {
        var r = { songs: [], errors: [], warnings: [], voice3: false, ran: false };
        if (validate(m).length) return r;
        var data = LevelIO.unhex(m.data), badW = {}, badR = {}, v3off = false;
        function own(a) {
            return (a >= LF.MUSIC_ZP && a < 0x100) || (a >= 0x100 && a < 0x200) ||
                (a >= LF.MUSIC_ADDR && a < LF.MUSIC_END) || (a >= 0xd400 && a < 0xd420);
        }
        for (var s = 1; s <= Math.min(m.songs, MAX_SONGS_RUN); s++) {
            var mem = new Uint8Array(65536);
            mem.set(data, m.load);
            mem[1] = 0x35;
            var cpu = CPU6502.create(function (a) {
                if (!own(a)) badR[a] = true;
                if (a >= 0xd400 && a < 0xd800) return (a & 0x1f) === 0x1b ? (Math.random() * 256) | 0 : 0;   // SID: oscillator 3 is noise-like
                if (a >= 0xd000 && a < 0xe000) return 0;
                return mem[a];
            }, function (a, v) {
                if (!own(a)) badW[a] = true;
                else if (a >= 0xd400) {
                    var reg = a & 0x1f;
                    if (reg >= 14 && reg <= 20 && v) r.voice3 = true;
                    if (reg === 0x18 && (v & 0x80)) v3off = true;
                }
                mem[a] = v;
            });
            var max = 0, sum = 0, started = false;
            try {
                cpu.call(m.init, s - 1, 2000000);
                started = true;
                for (var f = 0; f < RUN_FRAMES; f++) {
                    var c = cpu.call(m.play, 0, FRAME);
                    if (c > max) max = c;
                    sum += c;
                }
            } catch (e) {
                if (e.unknown) { r.warnings.push('The editor could not check the tune: it uses an ' + e.message + '.'); return r; }
                r.errors.push('Song ' + s + ': ' + (!e.timeout ? e.message : started ?
                    'one frame of it takes longer than a whole frame.' : 'its start (init) never ends.'));
                return r;
            }
            r.songs.push({ song: s, avg: sum / RUN_FRAMES / LINE, max: max / LINE });
        }
        r.ran = true;
        function list(set) {
            var a = Object.keys(set).map(Number).sort(function (x, y) { return x - y; });
            return a.slice(0, 4).map(hex4).join(', ') + (a.length > 4 ? ' and ' + (a.length - 4) + ' more' : '');
        }
        if (Object.keys(badW).length)
            r.errors.push('The tune writes to ' + list(badW) + ', which the game uses. A tune must keep to ' + hex4(LF.MUSIC_ADDR) +
                '-' + hex4(LF.MUSIC_END - 1) + ' and zero page $F0-$FF.');
        if (Object.keys(badR).length)
            r.warnings.push('The tune reads ' + list(badR) + ', outside its own memory: it may play differently in the game.');
        if (v3off)
            r.warnings.push('The tune turns voice 3 off: the sound effects (which play on voice 3) would be silent.');
        var heavy = r.songs.filter(function (x) { return x.avg > WARN_AVG || x.max > WARN_MAX; })[0];
        if (heavy)
            r.warnings.push('Song ' + heavy.song + ' takes about ' + Math.round(heavy.avg) + ' raster lines of processor time a frame (at most ' +
                Math.round(heavy.max) + '). The music\'s time comes out of the scrolling\'s, so the camera will more often wait a ' +
                'frame; aim for under ' + WARN_AVG + ' lines (at most ' + WARN_MAX + ').');
        return r;
    }

    // Problems, for LevelIO.check (the level p.level of the game)
    function check(p, err, warn) {
        var m = p.music;
        if (!m) return;
        validate(m).forEach(err);
        var r = report(m);
        r.errors.forEach(err);
        r.warnings.forEach(warn);
        var L = p.levels && p.levels[p.level || 0], song = (L && L.song) || 0;
        if (song > m.songs) err('The level plays song ' + song + ', but the tune has ' + m.songs + '.');
        if ((p.titleSong || 0) > m.songs) err('The title screen plays song ' + p.titleSong + ', but the tune has ' + m.songs + '.');
    }

    // A line about the tune
    function describe(m) {
        var len = m.data.length / 2, r = report(m);
        var who = (m.name ? '"' + m.name + '"' : 'The tune') + (m.author ? ' by ' + m.author : '') + (m.released ? ' (' + m.released + ')' : '');
        var cost = '';
        if (r.ran && r.songs.length) {
            var avg = Math.max.apply(null, r.songs.map(function (x) { return x.avg; }));
            var max = Math.max.apply(null, r.songs.map(function (x) { return x.max; }));
            cost = ' It takes about ' + avg.toFixed(1) + ' raster lines of processor time a frame (at most ' + max.toFixed(1) + ', of 312).';
        }
        return who + ': ' + m.songs + (m.songs === 1 ? ' song, ' : ' songs, ') + len + ' of ' + LF.MUSIC_MAX + ' bytes.' + cost +
            (r.voice3 ? ' It uses voice 3, so a sound effect cuts into it while the effect sounds.' : '');
    }

    return {
        parseSid: parseSid, validate: validate, toBytes: toBytes, fromBytes: fromBytes, sidFile: sidFile,
        report: report, check: check, describe: describe, WARN_AVG: WARN_AVG, WARN_MAX: WARN_MAX
    };
})();
