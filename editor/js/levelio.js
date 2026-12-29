// levelio.js - converts between a project (what the editor edits) and a
// level block (what the engine reads), and builds the game file.
//
// A project is plain data, saved as JSON:
//   name (the game's), title (21 characters for the title screen),
//   levels: [{name, map, objects, start, song, tileSet}, ...], level (which one is edited:
//     its map, objects and start are those below; see levels.js),
//   tileSets: [{name, chars, charAttr, tiles, anims, blocks, coin, colours}, ...], tileSet (the one
//     the edited level uses: its parts are those below, and its colours border, background,
//     mc1 and mc2; see levels.js),
//   colours {border, background, mc1, mc2, spriteMc1, spriteMc2, player},
//   start {x, y}, coin {char, colour},
//   chars: [hex string of 8 bytes, ...]       the character set
//   charAttr: [256 numbers]                   ATTR_* bits per character
//   tiles: [{chars: [tl, tr, bl, br], colours: [tl, tr, bl, br]}, ...]
//                                             colours are colour RAM values: 8 + colour
//                                             for a multicolour cell, 0-7 for hires
//   map: {width, height, rows: [[tile, ...], ...]}
//   objects: [{type, x, y, again}, ...] (again: how often it comes back once beaten, left out for never;
//       travel, for behaviour ride: how far it goes to the right, or down if the type falls, x 2 tiles)
//   enemyTypes: [{behaviour, gravity, ledge, stomp, speed, colour, score}, ...]
//   sprites: {player: [hex x 4], enemies: [[hex, hex], ...], squash: hex}
//   physics: {accel, friction, maxRun, gravity, jumpVel, jumpCut, maxFall,
//             stompBounce, coyote, jumpBuffer}
//   anims: [{firstChar, numChars, delay, frames: [hex, ...]}, ...]
//   sounds: [{wave, attack, ...}, ...]       one per event (sounds.js)
//   music: {name, songs, load, init, play, data, ...} or null; titleSong; levels[i].song  (music.js)
//   continues: 0-9, how often a game over may start its level again
//   picture: hex string of a Koala picture (10001 bytes), or null    (picture.js)
//   shooting: {on, speed, range, count, colour, art: [4 bytes], every}; enemyTypes[i].hits, .shoots  (settingsops.js)
//   blocks: {used (tile), items: [tile x 5: extra life, power-up, bonus, heart, ammunition], powerShoot, powerRapid} or null
//   health: {hearts (1-3), ammo, ammoMax (0: unlimited), ammoPickup} (shots 0-99) or null
var LevelIO = (function () {
    'use strict';

    function hex(bytes) {
        var s = '';
        for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
        return s;
    }
    function unhex(s) {
        var b = new Array(s.length >> 1);
        for (var i = 0; i < b.length; i++) b[i] = parseInt(s.substr(i * 2, 2), 16);
        return b;
    }
    function u16(b, o) { return b[o] | (b[o + 1] << 8); }
    function s16(v) { return v >= 0x8000 ? v - 0x10000 : v; }
    function toBcd(v) { return (Math.floor(v / 10) << 4) | (v % 10); }
    function fromBcd(v) { return (v >> 4) * 10 + (v & 15); }
    function fromBCD(v) { return (v >> 4) * 10 + (v & 15); }
    function toBCD(n) { return (Math.floor(n / 10) << 4) | (n % 10); }

    // The title picture in the block (version 11): the Koala picture with its colour RAM
    // two cells a byte, the first in the low nibble (src/picview.s unpacks it)
    function packPicture(k) {
        var out = Array.prototype.slice.call(k, 0, LF.PIC_COLOUR);
        for (var i = 0; i < 1000; i += 2) out.push((k[LF.PIC_COLOUR + i] & 15) | (k[LF.PIC_COLOUR + i + 1] & 15) << 4);
        out.push(k[LF.PIC_BG]);
        return out;
    }
    function unpackPicture(b) {
        var out = Array.prototype.slice.call(b, 0, LF.PIC_COLOUR), at = LF.PIC_COLOUR + 500;
        for (var i = 0; i < 500; i++) out.push(b[LF.PIC_COLOUR + i] & 15, b[LF.PIC_COLOUR + i] >> 4);
        out.push(b[at]);
        return out;
    }

    // ---- level block -> project -------------------------------------------
    function importLevel(bytes, name) {
        var b = bytes;
        if (b.length < LF.HEADER_SIZES[1] || b[0] !== 0x4c || b[1] !== 0x56 || b[2] !== 0x4c)
            throw new Error('This is not a level block: it should start with "LVL".');
        var ver = b[LF.VER];
        var headerSize = LF.HEADER_SIZES[ver];
        if (!headerSize)
            throw new Error('This level block is format version ' + ver + '; the editor reads versions 1 to ' + LF.VERSION + '.');
        if (b.length < headerSize) throw new Error('The level block is cut short.');

        function section(ofsField, length, what) {
            var o = u16(b, ofsField);
            if (o < headerSize || o + length > b.length)
                throw new Error('The ' + what + ' section is outside the level block.');
            return o;
        }

        var nChars = b[LF.NUM_CHARS] || 256;
        var nTiles = b[LF.NUM_TILES] || 256;
        var nTypes = b[LF.NUM_ETYPES];
        var w = b[LF.MAP_W] + (ver >= 5 ? b[LF.MAP_WH] << 8 : 0), h = b[LF.MAP_H];
        var p = {
            name: name || 'level',
            // (kept as it was, so a level block reads back byte for byte; changing the name sets it)
            title: ver === 1 ? LF.titleText(name || 'level') : LF.glyphText(Array.prototype.slice.call(b, LF.TITLE, LF.TITLE + LF.TITLE_LEN)),
            levels: [{ name: 'Level ' + (ver === 1 ? 1 : b[LF.LEVEL_NUM] || 1) }], level: 0,
            colours: {
                border: b[LF.BORDER], background: b[LF.BG], mc1: b[LF.MC1], mc2: b[LF.MC2],
                far: ver >= 10 ? b[LF.FAR] : 0,
                bandRow: ver >= 10 ? b[LF.BAND_ROW] : 0, bandLine: ver >= 10 ? b[LF.BAND_LINE] : 0, bandEnd: ver >= 10 ? b[LF.BAND_END] : 0, band: ver >= 10 ? b[LF.BAND_COL] : 0,
                skyRow: ver >= 10 ? b[LF.SKY_ROW] : 0, sky: ver >= 10 ? b[LF.SKY_COL] : b[LF.BG],
                spriteMc1: b[LF.SPR_MC1], spriteMc2: b[LF.SPR_MC2], player: b[LF.PLAYER_COL]
            },
            start: { x: b[LF.START_X] + (ver >= 5 ? b[LF.START_XH] << 8 : 0), y: b[LF.START_Y] },
            coin: { char: b[LF.COIN_CHAR], colour: b[LF.COIN_COLOUR] },
            chars: [], charAttr: [], tiles: [],
            map: { width: w, height: h, rows: [] },
            objects: [], doors: [], rooms: [], enemyTypes: [],
            sprites: { player: [], enemies: [], squash: '' },
            physics: {}, anims: [],
            sounds: SoundOps.defaults()     // (version 3 blocks have their own: below)
        };

        var o = section(LF.OFS_CHARS, nChars * 8, 'character');
        for (var i = 0; i < nChars; i++) p.chars.push(hex(b.slice(o + i * 8, o + i * 8 + 8)));

        o = section(LF.OFS_ATTR, 256, 'character behaviour');
        p.charAttr = Array.prototype.slice.call(b, o, o + 256);

        o = section(LF.OFS_TILES, nTiles * 8, 'tile');
        for (i = 0; i < nTiles; i++) {
            var t = { chars: [], colours: [] };
            for (var k = 0; k < 4; k++) {
                t.chars.push(b[o + k * nTiles + i]);
                t.colours.push(b[o + (k + 4) * nTiles + i]);
            }
            p.tiles.push(t);
        }

        if (ver >= 5) {
            p.map.rows = unpackMap(b, section(LF.OFS_MAP, 1, 'map'), w, h);
        } else {
            o = section(LF.OFS_MAP, w * h, 'map');
            for (var y = 0; y < h; y++) p.map.rows.push(Array.prototype.slice.call(b, o + y * w, o + y * w + w));
        }

        var entry = ver >= 5 ? 4 : 3;           // (version 5: the column takes 2 bytes)
        o = u16(b, LF.OFS_OBJECTS);
        for (;;) {
            if (o >= b.length) throw new Error('The object list has no end marker ($FF).');
            if (b[o] === 0xff) break;
            if (o + entry > b.length) throw new Error('The object list is cut short.');
            p.objects.push(entry === 4 ? { type: b[o] & 31, x: b[o + 1] + (b[o + 2] << 8), y: b[o + 3] } :
                { type: b[o], x: b[o + 1], y: b[o + 2] });
            if (entry === 4 && b[o] >> 5) p.objects[p.objects.length - 1].again = b[o] >> 5;
            o += entry;
        }

        o = section(LF.OFS_ETYPES, nTypes * 5, 'enemy type');
        for (i = 0; i < nTypes; i++) {
            var fl = b[o + nTypes + i];
            p.enemyTypes.push({
                behaviour: b[o + i],
                gravity: !!(fl & LF.ET_GRAV), ledge: !!(fl & LF.ET_LEDGE), stomp: !!(fl & LF.ET_STOMP), shoots: !!(fl & LF.ET_SHOOT),
                speed: b[o + 2 * nTypes + i],
                colour: b[o + 3 * nTypes + i],
                score: fromBCD(b[o + 4 * nTypes + i])
            });
        }

        var SB = LF.SPRITE_BYTES;
        o = section(LF.OFS_PLAYER, LF.PLAYER_FRAMES * SB, 'player sprite');
        for (i = 0; i < LF.PLAYER_FRAMES; i++) p.sprites.player.push(hex(b.slice(o + i * SB, o + i * SB + SB)));
        o = section(LF.OFS_ENEMY, nTypes * LF.ENEMY_FRAMES * SB, 'enemy sprite');
        for (i = 0; i < nTypes; i++) {
            var frames = [];
            for (k = 0; k < LF.ENEMY_FRAMES; k++) {
                var s = o + (i * LF.ENEMY_FRAMES + k) * SB;
                frames.push(hex(b.slice(s, s + SB)));
            }
            p.sprites.enemies.push(frames);
        }
        o = section(LF.OFS_SQUASH, SB, 'squashed enemy sprite');
        p.sprites.squash = hex(b.slice(o, o + SB));

        o = section(LF.OFS_PHYSICS, LF.PHYSICS_SIZE, 'physics');
        LF.PHYSICS_WORDS.forEach(function (key, n) { p.physics[key] = s16(u16(b, o + n * 2)); });
        p.physics.coyote = b[o + 16];
        p.physics.jumpBuffer = b[o + 17];

        o = u16(b, LF.OFS_ANIMS);
        if (o !== 0) {
            var count = b[o++];
            for (i = 0; i < count; i++) {
                var a = { firstChar: b[o], numChars: b[o + 1], delay: b[o + 3], frames: [] };
                var nFrames = b[o + 2], size = a.numChars * 8;
                o += 4;
                for (k = 0; k < nFrames; k++, o += size) {
                    if (o + size > b.length) throw new Error('Animation ' + (i + 1) + ' is cut short.');
                    a.frames.push(hex(b.slice(o, o + size)));
                }
                p.anims.push(a);
            }
        }
        o = ver >= 3 ? u16(b, LF.OFS_SOUNDS) : 0;
        if (o) {
            var n = b[o];
            if (o + 1 + n * LF.SOUND_SIZE > b.length) throw new Error('The sound effects are cut short.');
            for (i = 0; i < n && i < p.sounds.length; i++) p.sounds[i] = SoundOps.fromBytes(b, o + 1 + i * LF.SOUND_SIZE);
        }
        p.music = null;
        p.continues = ver >= 2 ? Math.min(LF.MAX_CONTINUES, b[LF.FLAGS] >> 2 & 15) : 0;
        p.titleSong = ver >= 4 ? b[LF.TITLE_SONG] : 0;
        p.levels[0].song = ver >= 4 ? b[LF.SONG] : 0;
        o = ver >= 4 && u16(b, LF.OFS_MUSIC) ? section(LF.OFS_MUSIC, LF.MS_DATA, 'music') : 0;
        if (o) p.music = MusicOps.fromBytes(b, o);
        if (ver >= 10 && b[LF.XSPR] && p.music) splitExtra(p, b[LF.XSPR]);
        p.picture = null;
        var picLen = ver >= 11 ? LF.PICTURE_BLOCK_SIZE : LF.PICTURE_SIZE;
        // (a bitmap of its own, FLAG_PICFILE, isn't in the block: the picture is left out)
        o = ver >= 6 && u16(b, LF.OFS_PICTURE) && !(b[LF.FLAGS] & LF.FLAG_PICFILE) ? section(LF.OFS_PICTURE, picLen, 'title picture') : 0;
        if (o) p.picture = hex(ver >= 11 ? unpackPicture(b.slice(o, o + picLen)) : b.slice(o, o + picLen));
        p.shooting = SettingsOps.defaultShooting();
        p.enemyTypes.forEach(function (e) { e.hits = 1; });
        o = ver >= 7 && u16(b, LF.OFS_SHOTS) ? section(LF.OFS_SHOTS, ver >= 9 ? LF.SHOT_SIZE : LF.SHOT_SIZE_V7, 'shooting') : 0;
        if (o) {
            p.shooting = {
                on: true, speed: b[o + LF.SHT_SPEED], range: b[o + LF.SHT_RANGE], count: b[o + LF.SHT_COUNT],
                colour: b[o + LF.SHT_COLOUR], art: Array.prototype.slice.call(b, o + LF.SHT_ART, o + LF.SHT_ART + 4),
                every: ver >= 9 ? b[o + LF.SHT_EVERY] : 40
            };
            p.enemyTypes.forEach(function (e, i) { e.hits = b[o + LF.SHT_HITS + i]; });
        }
        p.blocks = null;
        var nItems = ver >= 9 ? LF.BK_NITEMS : 3;
        o = ver >= 8 && u16(b, LF.OFS_BLOCKS) ? section(LF.OFS_BLOCKS, ver >= 9 ? LF.BK_SIZE : LF.BK_SIZE_V8, 'blocks') : 0;
        if (o) {
            p.blocks = {
                used: b[o + LF.BK_USED], items: Array.prototype.slice.call(b, o + LF.BK_ITEMS, o + LF.BK_ITEMS + nItems),
                powerShoot: !!(b[o + 1 + nItems] & LF.BKF_POWER_SHOOT),
                powerRapid: !!(b[o + 1 + nItems] & LF.BKF_POWER_RAPID)
            };
            while (p.blocks.items.length < LF.BK_NITEMS) p.blocks.items.push(p.blocks.items[0]);
        }
        o = ver >= 10 && u16(b, LF.OFS_DOORS) ? section(LF.OFS_DOORS, 4, 'doors') : 0;
        if (o) {
            o += 2;             // (what a taken coin leaves in the rooms: worked out again, below)
            for (i = b[o++]; i > 0; i--, o += 2) p.rooms.push(u16(b, o) >> 1);
            for (i = b[o++] >> 1; i > 0; i--, o += 6) {
                if (o + 6 > b.length) throw new Error('The doors are cut short.');
                p.doors.push({ x: u16(b, o) >> 1, y: b[o + 2], tx: u16(b, o + 3) >> 1, ty: b[o + 5] });
            }
        }
        p.health = null;
        o = ver >= 9 && u16(b, LF.OFS_HEALTH) ? section(LF.OFS_HEALTH, LF.HL_SIZE, 'hearts') : 0;
        if (o) p.health = {
            hearts: b[o + LF.HL_HEARTS], ammo: fromBcd(b[o + LF.HL_AMMO]),
            ammoMax: fromBcd(b[o + LF.HL_AMMO_MAX]), ammoPickup: fromBcd(b[o + LF.HL_AMMO_PICK])
        };
        return p;
    }

    // ---- the map, packed by columns (MP_* in src/level_format.inc) ----------
    // Each different column of tiles is kept once, as runs of (count, tile)
    // from the top; then for each column of the map, which one it is:
    //   number of different columns (0 = 256), their offsets (2 bytes each,
    //   from the start of the map), the column of each map column, the runs.
    function mapColumns(m) {
        var index = {}, cols = [], ids = [];
        for (var x = 0; x < m.width; x++) {
            var col = [];
            for (var y = 0; y < m.height; y++) col.push(m.rows[y][x]);
            var key = col.join(',');
            if (!(key in index)) { index[key] = cols.length; cols.push(col); }
            ids.push(index[key]);
        }
        return { cols: cols, ids: ids };
    }
    function packMap(m) {
        var c = mapColumns(m), runs = [], ofs = [], base = 1 + 2 * c.cols.length + m.width;
        c.cols.forEach(function (col) {
            ofs.push(base + runs.length);
            for (var y = 0, open = -1; y < col.length;) {       // open: where the count of a list of tiles is
                var n = 1;
                while (y + n < col.length && col[y + n] === col[y]) n++;
                if (n > 2 || (n === 2 && open < 0)) { runs.push(n, col[y]); open = -1; }
                else {
                    if (open < 0) { open = runs.length; runs.push(128); }
                    for (var k = 0; k < n; k++) runs.push(col[y]);
                    runs[open] += n;
                }
                y += n;
            }
        });
        var out = [c.cols.length & 255];
        ofs.forEach(function (o) { out.push(o & 255, o >> 8); });
        return out.concat(c.ids, runs);
    }
    function unpackMap(b, o, w, h) {
        var n = b[o] || 256, rows = [], y, x;
        if (o + 1 + 2 * n + w > b.length) throw new Error('The map is cut short.');
        for (y = 0; y < h; y++) rows.push(new Array(w));
        for (x = 0; x < w; x++) {
            var id = b[o + 1 + 2 * n + x];
            if (id >= n) throw new Error('Map column ' + x + ' is a column that does not exist.');
            var r = o + u16(b, o + 1 + 2 * id);
            for (y = 0; y < h;) {
                var count = b[r] & 127, list = b[r] > 127;          // a list of tiles, or one tile repeated
                if (r + 1 >= b.length || !count || y + count > h) throw new Error('Map column ' + x + ' is damaged.');
                r++;
                while (count--) { rows[y++][x] = b[r]; if (list) r++; }
                if (!list) r++;
            }
        }
        return rows;
    }

    // ---- checks -------------------------------------------------------------
    // Returns {errors: [...], warnings: [...]}; a project with errors can't be exported.
    function check(p) {
        var errors = [], warnings = [];
        function err(m) { errors.push(m); }
        function inRange(v, lo, hi) { return typeof v === 'number' && v === Math.floor(v) && v >= lo && v <= hi; }
        function colour(v, what) { if (!inRange(v, 0, 15)) err(what + ' must be a colour from 0 to 15.'); }

        var c = p.colours;
        colour(c.border, 'The border colour'); colour(c.background, 'The background colour');
        if (c.far && !inRange(c.far, 0, 3)) err('The far scenery (far) must be 0-3.');
        if (c.bandRow) {
            colour(c.band, 'The band\'s colour');
            if (!(inRange(c.bandRow, 1, 255) && inRange(c.bandLine, 0, 7) && inRange(c.bandEnd, c.bandRow + 2, 255) && !(c.skyRow > c.bandRow - 2)))
                err('The band of another background colour needs its first row (and a line 0-7 in it), and a last row 2 or more below it, both below the sky\'s row.');
        }
        if (c.far & 2 && !c.skyRow) err('A sky that stands still needs the row where the background changes colour.');
        if (c.far & 1 && p.chars.length <= LF.FAR_CHARS) err('The far ridge needs characters 1-' + LF.FAR_CHARS + '.');
        if (c.skyRow) {
            colour(c.sky, 'The upper background colour');
            if (!inRange(c.skyRow, 0, 255)) err('The row where the background changes colour must be 0-255.');
        }
        colour(c.mc1, 'Shared colour 1'); colour(c.mc2, 'Shared colour 2');
        colour(c.spriteMc1, 'Sprite colour 1'); colour(c.spriteMc2, 'Sprite colour 2');
        colour(c.player, "The player's colour");

        var nChars = p.chars.length, nTiles = p.tiles.length, nTypes = p.enemyTypes.length;
        if (nChars < 1 || nChars > 256) err('A level needs 1 to 256 characters; it has ' + nChars + '.');
        p.chars.forEach(function (s, i) { if (s.length !== 16) err('Character ' + i + ' is not 8 bytes.'); });
        if (p.charAttr.length !== 256) err('The character behaviour table must have 256 entries.');

        if (nTiles < 1 || nTiles > 256) err('A level needs 1 to 256 tiles; it has ' + nTiles + '.');
        p.tiles.forEach(function (t, i) {
            for (var k = 0; k < 4; k++) {
                if (!inRange(t.chars[k], 0, nChars - 1)) err('Tile ' + i + ' uses character ' + t.chars[k] + ', which does not exist.');
                if (!inRange(t.colours[k], 0, 15)) err('Tile ' + i + ' has a colour value outside 0-15.');
            }
        });

        var m = p.map;
        if (!inRange(m.width, LF.MAP_MIN_W, LF.MAP_MAX_W))
            err('The map must be ' + LF.MAP_MIN_W + ' to ' + LF.MAP_MAX_W + ' tiles wide (it is ' + m.width + ').');
        if (!inRange(m.height, LF.MAP_MIN_H, LF.MAP_MAX_H))
            err('The map must be ' + LF.MAP_MIN_H + ' to ' + LF.MAP_MAX_H + ' tiles high (it is ' + m.height + ').');
        if (m.rows.length !== m.height) err('The map has ' + m.rows.length + ' rows instead of ' + m.height + '.');
        var badTile = -1, rowsOk = m.rows.length === m.height;
        m.rows.forEach(function (r, y) {
            if (r.length !== m.width) { err('Map row ' + y + ' has ' + r.length + ' tiles instead of ' + m.width + '.'); rowsOk = false; }
            r.forEach(function (t) { if (!inRange(t, 0, nTiles - 1)) badTile = t; });
        });
        if (badTile >= 0) err('The map uses tile ' + badTile + ', which does not exist.');
        if (rowsOk) {
            // where the background changes colour nothing of it may show: the change isn't exact to the pixel
            if (c.skyRow && c.skyRow < m.height * 2 && badTile < 0) {
                var half = (c.skyRow & 1) * 2, open = m.rows[c.skyRow >> 1].filter(function (t) {
                    return [half, half + 1].some(function (k) {
                        var ch = unhex(p.chars[p.tiles[t].chars[k]] || ''), wide = p.tiles[t].colours[k] & 8;
                        return ch.slice(1, 7).some(function (v) { return wide ? !(v & 0xc0) || !(v & 0x30) || !(v & 0x0c) || !(v & 3) : v !== 255; });
                    });
                }).length;
                if (open) warnings.push('The background changes colour in character row ' + c.skyRow + ', and ' + open + ' tile(s) there show background: the edge may flicker. Fill that row of pixels with other colours.');
            }
            var nCols = mapColumns(m).cols.length;
            if (nCols > LF.MAX_COLUMNS)
                err('The map has ' + nCols + ' different columns of tiles; at most ' + LF.MAX_COLUMNS +
                    ' fit. Repeat some columns (the same tiles from top to bottom) more often.');
        }

        if (!inRange(p.start.x, 0, m.width - 1) || !inRange(p.start.y, 0, m.height - 1)) err('The player start is outside the map.');
        if (!inRange(p.coin.char, 0, nChars - 1)) err('The character left behind by a coin does not exist.');
        if (!inRange(p.coin.colour, 0, 15)) err('The colour left behind by a coin must be 0-15.');

        if (nTypes < 1 || nTypes > LF.MAX_ETYPES) err('A level needs 1 to ' + LF.MAX_ETYPES + ' enemy types; it has ' + nTypes + '.');
        p.enemyTypes.forEach(function (e, i) {
            var n = 'Enemy type ' + (i + 1);
            if (!inRange(e.behaviour, 0, LF.BEHAVIOURS.length - 1)) err(n + ' has an unknown behaviour.');
            if (!inRange(e.speed, 0, 255)) err(n + ': speed must be 0-255.');
            colour(e.colour, n + ': the colour');
            if (!inRange(e.score, 0, 99)) err(n + ': points must be 0-99.');
        });
        p.objects.forEach(function (ob, i) {
            if (!inRange(ob.type, 0, nTypes - 1)) err('Enemy ' + (i + 1) + ' is of a type that does not exist.');
            if (!inRange(ob.travel || 0, 0, LF.MAX_AGAIN)) err('Enemy ' + (i + 1) + ' can go 0-' + LF.MAX_AGAIN + ' x 2 tiles.');
            var rt = p.enemyTypes[ob.type];
            if (rt && rt.behaviour === LF.EB_RIDE && rt.gravity && ob.y + (ob.travel || 1) * 2 >= m.height) err('Enemy ' + (i + 1) + ' (a lift) goes down out of the map.');
            if (!inRange(ob.again || 0, 0, LF.MAX_AGAIN)) err('Enemy ' + (i + 1) + ' can come back 0-' + LF.MAX_AGAIN + ' times.');
            if (!inRange(ob.x, 0, m.width - 1) || !inRange(ob.y, 0, m.height - 1)) err('Enemy ' + (i + 1) + ' is outside the map.');
        });
        if (p.objects.length > LF.MAX_OBJECTS)
            warnings.push('Only the first ' + LF.MAX_OBJECTS + ' enemies are used; the level has ' + p.objects.length + '.');

        var edges = [0].concat(p.rooms, [m.width]);
        if (p.rooms.length > LF.MAX_ROOMS - 1) err('A level can have ' + LF.MAX_ROOMS + ' rooms; it has ' + (p.rooms.length + 1) + '.');
        edges.forEach(function (e, i) {
            if (i && !(e - edges[i - 1] >= LF.MAP_MIN_W)) err('The room that starts at column ' + edges[i - 1] + ' is less than ' + LF.MAP_MIN_W + ' tiles wide (a screen).');
        });
        if (p.doors.length > LF.MAX_DOORS) err('A level can have ' + LF.MAX_DOORS + ' doors; it has ' + p.doors.length + '.');
        p.doors.forEach(function (d, i) {
            if (!inRange(d.x, 0, m.width - 1) || !inRange(d.tx, 0, m.width - 1) || !inRange(d.y, 0, m.height - 1) || !inRange(d.ty, 0, m.height - 1))
                err('Door ' + (i + 1) + ' is outside the map.');
        });

        var sb = LF.SPRITE_BYTES * 2;
        if (p.sprites.player.length !== LF.PLAYER_FRAMES) err('The player needs ' + LF.PLAYER_FRAMES + ' sprite frames.');
        p.sprites.player.forEach(function (s, i) { if (s.length !== sb) err('Player frame ' + i + ' is not 64 bytes.'); });
        if (p.sprites.enemies.length !== nTypes) err('Each enemy type needs its sprite frames.');
        p.sprites.enemies.forEach(function (f, i) {
            if (f.length !== LF.ENEMY_FRAMES) err('Enemy type ' + (i + 1) + ' needs ' + LF.ENEMY_FRAMES + ' sprite frames.');
            f.forEach(function (s) { if (s.length !== sb) err('An enemy frame of type ' + (i + 1) + ' is not 64 bytes.'); });
        });
        if (p.sprites.squash.length !== sb) err('The squashed enemy frame is not 64 bytes.');
        var more = p.sprites.more;
        if (more) {
            if (more.enemies.length !== nTypes || more.outline.length !== LF.PLAYER_FRAMES ||
                more.outline.concat.apply(more.outline, more.enemies).some(function (s) { return s.length !== sb; }))
                err('The player\'s outline and the enemies\' frames 3 and 4 must be whole sprites, one set for each.');
            var over = extraAt(p) + LF.XS_COUNT * LF.SPRITE_BYTES - LF.MUSIC_MAX;
            if (over > 0) err('The tune is ' + over + ' bytes too long for the player\'s outline and the enemies\' frames 3 and 4, which are kept after it.');
        }

        LF.PHYSICS_WORDS.forEach(function (k) {
            if (!inRange(p.physics[k], -32768, 32767)) err('Physics value "' + k + '" is out of range.');
        });
        if (!inRange(p.physics.coyote, 0, 255)) err('Coyote time must be 0-255 frames.');
        if (!inRange(p.physics.jumpBuffer, 0, 255)) err('The jump buffer must be 0-255 frames.');

        if (p.levels && (p.levels.length < 1 || p.levels.length > LF.MAX_LEVELS))
            err('A game has 1 to ' + LF.MAX_LEVELS + ' levels; this one has ' + p.levels.length + '.');
        if (!inRange(p.continues || 0, 0, LF.MAX_CONTINUES)) err('A game can give 0 to ' + LF.MAX_CONTINUES + ' continues.');
        SoundOps.check(p, err);
        var sh = p.shooting;
        if (sh && sh.on) {
            if (!inRange(sh.speed, 1, LF.SHOT_MAX_SPEED)) err('The shot speed must be 1/16 to ' + LF.SHOT_MAX_SPEED / 16 + ' pixels a frame.');
            if (!inRange(sh.range, 1, 255)) err('The shot range must be 1-255 frames.');
            if (!inRange(sh.count, 1, LF.SHOT_MAX_COUNT)) err('1 to ' + LF.SHOT_MAX_COUNT + ' shots at once.');
            if (!inRange(sh.colour, 0, 15)) err('The shot colour must be 0-15.');
            if (!inRange(sh.every, 1, 255)) err('Enemies must shoot every 1-255 steps.');
            if (!Array.isArray(sh.art) || sh.art.length !== 4 || !sh.art.every(function (v) { return inRange(v, 0, 255); }))
                err('The shot picture is damaged: it should be 4 bytes.');
        }
        p.enemyTypes.forEach(function (e, i) {
            if (!inRange(e.hits, 0, 255)) err('Enemy type ' + (i + 1) + ': the hits it takes must be 0-255.');
            if (e.shoots && !(sh && sh.on))
                warnings.push('Enemy type ' + (i + 1) + ' shoots at the player, but shooting is off (Settings, Shooting): it doesn\'t shoot.');
        });
        var bk = p.blocks;
        if (bk) {
            if (!inRange(bk.used, 0, p.tiles.length - 1)) err('The used-block tile does not exist.');
            if (!Array.isArray(bk.items) || bk.items.length !== LF.BK_NITEMS || !bk.items.every(function (t) { return inRange(t, 0, p.tiles.length - 1); }))
                err('An item tile does not exist.');
            BlockOps.check(p, function (m) { warnings.push(m); });
        }
        var hl = p.health;
        if (hl) {
            if (!inRange(hl.hearts, 1, LF.HL_MAX_HEARTS)) err('The player has 1 to ' + LF.HL_MAX_HEARTS + ' hearts.');
            if (!inRange(hl.ammo, 0, 99) || !inRange(hl.ammoMax, 0, 99) || !inRange(hl.ammoPickup, 0, 99))
                err('Shots to start with, at most and from a pickup must be 0-99.');
            else if (hl.ammoMax && hl.ammo > hl.ammoMax)
                warnings.push('The player starts with more shots (' + hl.ammo + ') than they can carry (' + hl.ammoMax + ').');
        }
        MusicOps.check(p, err, function (m) { warnings.push(m); });
        if (p.picture && (typeof p.picture !== 'string' || p.picture.length !== LF.PICTURE_SIZE * 2))
            err('The title picture is damaged: it should be ' + LF.PICTURE_SIZE + ' bytes.');
        if (p.anims.length > LF.MAX_ANIMS) err('At most ' + LF.MAX_ANIMS + ' animations; the level has ' + p.anims.length + '.');
        p.anims.forEach(function (a, i) {
            var n = 'Animation ' + (i + 1);
            if (!inRange(a.numChars, 1, LF.AN_MAX_CHARS)) err(n + ' must cover 1 to ' + LF.AN_MAX_CHARS + ' characters.');
            if (!inRange(a.firstChar, 0, 255) || a.firstChar + a.numChars > nChars) err(n + ' uses characters that do not exist.');
            if (a.frames.length === 1 && a.numChars === 2 && a.frames[0].length === 32) {      // a falling drop (src/anim.inc)
                var fall = parseInt(a.frames[0].substr(12, 2), 16);
                if (!inRange(fall, 2, 31) || a.firstChar + fall >= nChars) err(n + ', a falling drop, uses characters that do not exist.');
            } else if (!inRange(a.frames.length, 2, 255)) err(n + ' needs 2 to 255 frames.');
            if (!inRange(a.delay, 1, 255)) err(n + ': the delay must be 1-255 frames.');
            a.frames.forEach(function (f, k) { if (f.length !== a.numChars * 16) err(n + ', frame ' + (k + 1) + ', has the wrong size.'); });
        });
        return { errors: errors, warnings: warnings };
    }

    // More sprite frames (p.sprites.more = {enemies: [[frame 3, frame 4] for each type], outline: [the
    // player's 4 frames, hires]} or nothing): kept in memory after the tune (LF_XSPR in
    // src/level_format.inc), so they go with it in the game file, also without a tune.
    function mirrorHires(h) {
        var b = unhex(h), out = [];
        for (var y = 0; y < 21; y++) for (var k = 2; k >= 0; k--) {
            for (var v = b[y * 3 + k], r = 0, i = 0; i < 8; i++) r = r << 1 | (v >> i & 1);
            out.push(r);
        }
        return hex(out.concat(0));
    }
    function extraAt(p) { return Math.ceil((p.music ? p.music.data.length / 2 : 0) / LF.SPRITE_BYTES) * LF.SPRITE_BYTES; }
    function extraFrames(p) {
        var none = new Array(LF.SPRITE_BYTES * 2 + 1).join('0'), m = p.sprites.more, en = [];
        for (var t = 0; t < LF.MAX_ETYPES; t++) for (var f = 0; f < 2; f++) en.push(m.enemies[t] ? m.enemies[t][f] : none);
        return en.concat(en.map(SpriteOps.flip), m.outline, m.outline.map(mirrorHires));
    }
    function withExtra(p) {
        if (!p.sprites.more) return p.music;
        var m = p.music ? JSON.parse(JSON.stringify(p.music)) : { songs: 0, load: LF.MUSIC_ADDR, init: LF.MUSIC_ADDR, play: 0, data: '' };
        while (m.data.length < extraAt(p) * 2) m.data += '00';
        m.data += extraFrames(p).join('');
        return m;
    }
    function splitExtra(p, ptr) {
        var at = ptr * 64 + 0x4000 - LF.MUSIC_ADDR, SB = LF.SPRITE_BYTES, f = [];
        for (var i = 0; i < LF.XS_COUNT; i++) f.push(p.music.data.substr((at + i * SB) * 2, SB * 2));
        p.sprites.more = { enemies: p.enemyTypes.map(function (e, t) { return [f[t * 2], f[t * 2 + 1]]; }), outline: f.slice(16, 20) };
        p.music.data = p.music.data.substr(0, at * 2);
        if (!p.music.play) p.music = null;
    }

    // What a taken coin or key leaves in the rooms after the first: [character, colour], the
    // commonest there of those that do nothing (the wall behind things), those beside a coin
    // or a pickup first.
    function roomBack(p) {
        var n = {}, best = [p.coin.char, p.coin.colour], most = 0;
        if (p.rooms.length) p.map.rows.forEach(function (r) {
            for (var x = p.rooms[0]; x < r.length; x++) {
                var t = p.tiles[r[x]], beside = [r[x - 1], r[x + 1]].some(function (o) {
                    return o !== undefined && p.tiles[o].chars.some(function (c) { return p.charAttr[c] & LF.ATTR_COIN; });
                });
                t.chars.forEach(function (c, k) {
                    var key = c + ',' + t.colours[k];
                    if (p.charAttr[c]) return;
                    n[key] = (n[key] || 0) + (beside ? 10000 : 1);
                    if (n[key] > most) { most = n[key]; best = [c, t.colours[k]]; }
                });
            }
        });
        return best;
    }

    // A level may have enemy types of its own in place of the game's (such as an ore cart instead of the
    // vulture): p.levels[i].types = {type number: {behaviour, ..., frames: [hex, hex]}}. The project with
    // those of its level in place (itself, if there are none; read only)
    function ownTypes(p) {
        var L = p.levels && p.levels[p.level || 0], own = L && L.types;
        if (!own) return p;
        var q = Object.assign({}, p);
        q.enemyTypes = p.enemyTypes.map(function (e, i) { return own[i] || e; });
        q.sprites = Object.assign({}, p.sprites, { enemies: p.sprites.enemies.map(function (f, i) { return own[i] ? own[i].frames : f; }) });
        return q;
    }

    // ---- project -> level block --------------------------------------------
    // Section order matches levels/test/level.s, so the test level round-trips
    // byte for byte. Exports the level being edited, as level p.level + 1 of
    // the game (Levels.view gives the others). opts.play: start playing at once,
    // without the title screen; opts.start {x, y}: start the player there instead.
    function exportLevel(p, opts) {
        opts = opts || {};
        p = ownTypes(p);
        var res = check(p);
        if (res.errors.length) {
            var e = new Error('The level has problems:\n' + res.errors.join('\n'));
            e.problems = res.errors;
            throw e;
        }
        var out = new Array(LF.HEADER_SIZE).fill(0);
        function put(bytes) { var o = out.length; for (var i = 0; i < bytes.length; i++) out.push(bytes[i]); return o; }
        function ofs(field, o) { out[field] = o & 255; out[field + 1] = o >> 8; }

        var nChars = p.chars.length, nTiles = p.tiles.length, nTypes = p.enemyTypes.length, c = p.colours;
        out[0] = 0x4c; out[1] = 0x56; out[2] = 0x4c; out[LF.VER] = LF.VERSION;
        out[LF.BORDER] = c.border; out[LF.BG] = c.background; out[LF.MC1] = c.mc1; out[LF.MC2] = c.mc2;
        out[LF.FAR] = c.far || 0;
        if (c.bandRow) { out[LF.BAND_ROW] = c.bandRow; out[LF.BAND_LINE] = c.bandLine || 0; out[LF.BAND_END] = c.bandEnd; out[LF.BAND_COL] = c.band; }
        out[LF.SKY_ROW] = c.skyRow || 0; out[LF.SKY_COL] = c.sky === undefined ? c.background : c.sky;
        out[LF.SPR_MC1] = c.spriteMc1; out[LF.SPR_MC2] = c.spriteMc2; out[LF.PLAYER_COL] = c.player;
        out[LF.MAP_W] = p.map.width & 255; out[LF.MAP_WH] = p.map.width >> 8; out[LF.MAP_H] = p.map.height;
        var st = opts.start || p.start;
        out[LF.START_X] = st.x & 255; out[LF.START_XH] = st.x >> 8; out[LF.START_Y] = st.y;
        out[LF.COIN_CHAR] = p.coin.char; out[LF.COIN_COLOUR] = p.coin.colour;
        out[LF.NUM_CHARS] = nChars & 255; out[LF.NUM_TILES] = nTiles & 255; out[LF.NUM_ETYPES] = nTypes;
        out[LF.LEVEL_NUM] = (p.level || 0) + 1;
        out[LF.LEVEL_COUNT] = p.levels ? p.levels.length : 1;
        out[LF.FLAGS] = (opts.play ? LF.FLAG_PLAY : 0) | (p.continues || 0) * LF.FLAG_CONT;
        var title = LF.glyphs(typeof p.title === 'string' ? p.title : LF.titleText(p.name), LF.TITLE_LEN);
        for (var g = 0; g < LF.TITLE_LEN; g++) out[LF.TITLE + g] = title[g];

        var ph = [];
        LF.PHYSICS_WORDS.forEach(function (k) { var v = p.physics[k] & 0xffff; ph.push(v & 255, v >> 8); });
        ph.push(p.physics.coyote, p.physics.jumpBuffer);
        ofs(LF.OFS_PHYSICS, put(ph));

        var et = [];
        p.enemyTypes.forEach(function (e) { et.push(e.behaviour); });
        p.enemyTypes.forEach(function (e) {
            et.push((e.gravity ? LF.ET_GRAV : 0) | (e.ledge ? LF.ET_LEDGE : 0) | (e.stomp ? LF.ET_STOMP : 0) | (e.shoots ? LF.ET_SHOOT : 0));
        });
        p.enemyTypes.forEach(function (e) { et.push(e.speed); });
        p.enemyTypes.forEach(function (e) { et.push(e.colour); });
        p.enemyTypes.forEach(function (e) { et.push(toBCD(e.score)); });
        ofs(LF.OFS_ETYPES, put(et));

        var o;
        if (p.anims.length) {
            o = put([p.anims.length]);
            p.anims.forEach(function (a) {
                put([a.firstChar, a.numChars, a.frames.length, a.delay]);
                a.frames.forEach(function (f) { put(unhex(f)); });
            });
            ofs(LF.OFS_ANIMS, o);
        } else {
            ofs(LF.OFS_ANIMS, 0);
        }

        // (the tiles go after the map with the characters, below)
        var tiles = [];
        for (var k = 0; k < 4; k++) p.tiles.forEach(function (t) { tiles.push(t.chars[k]); });
        for (k = 0; k < 4; k++) p.tiles.forEach(function (t) { tiles.push(t.colours[k]); });

        o = out.length;
        p.objects.forEach(function (ob) { var ride = p.enemyTypes[ob.type].behaviour === LF.EB_RIDE;   // (a ride goes at least 2 tiles: src/rides.inc)
            out.push(ob.type + ((ride ? ob.travel || 1 : ob.again || 0) << 5), ob.x & 255, ob.x >> 8, ob.y); });
        out.push(0xff);
        ofs(LF.OFS_OBJECTS, o);

        o = put([p.sounds.length]);
        p.sounds.forEach(function (s) { put(SoundOps.toBytes(s)); });
        ofs(LF.OFS_SOUNDS, o);

        var sh = p.shooting;
        if (sh && sh.on) {
            var hits = [0, 0, 0, 0];
            p.enemyTypes.forEach(function (e, i) { hits[i] = e.hits; });
            ofs(LF.OFS_SHOTS, put([sh.speed, sh.range, sh.count, sh.colour].concat(sh.art, hits, [sh.every])));
        } else {
            ofs(LF.OFS_SHOTS, 0);
        }
        var bk = p.blocks;
        ofs(LF.OFS_BLOCKS, bk ? put([bk.used].concat(bk.items, [(bk.powerShoot ? LF.BKF_POWER_SHOOT : 0) | (bk.powerRapid ? LF.BKF_POWER_RAPID : 0)])) : 0);
        var hl = p.health;
        ofs(LF.OFS_HEALTH, hl ? put([hl.hearts, toBcd(hl.ammo), toBcd(hl.ammoMax), toBcd(hl.ammoPickup)]) : 0);
        var dr = [];
        if (p.rooms.length || p.doors.length) {
            dr.push.apply(dr, roomBack(p));
            dr.push(p.rooms.length);
            p.rooms.forEach(function (x) { dr.push(x * 2 & 255, x * 2 >> 8); });
            dr.push(p.doors.length * 2);
            p.doors.forEach(function (d) { dr.push(d.x * 2 & 255, d.x * 2 >> 8, d.y, d.tx * 2 & 255, d.tx * 2 >> 8, d.ty); });
        }
        ofs(LF.OFS_DOORS, dr.length ? put(dr) : 0);

        // the map, packed by columns, after everything the engine reads in place; then the tiles and
        // what it copies on when a level starts: characters, their behaviour, sprites. All of these
        // go after the map strips together first (LF.mapDataMax: more room for a low map), so they
        // take none of the room below $4000. When they are too much for it, sprites, behaviour and
        // then the tiles stay before the map, as many as needed.
        var packed = packMap(p.map), movable = [
            { field: LF.OFS_ATTR, bytes: p.charAttr },
            { field: LF.OFS_PLAYER, bytes: unhex(p.sprites.player.join('')) },
            { field: LF.OFS_ENEMY, bytes: unhex(p.sprites.enemies.map(function (f) { return f.join(''); }).join('')) },
            { field: LF.OFS_SQUASH, bytes: unhex(p.sprites.squash) },
            { field: LF.OFS_TILES, bytes: tiles }
        ], high = packed.length + nChars * 8 + movable.reduce(function (a, s) { return a + s.bytes.length; }, 0);
        [2, 1, 0, 3, 4].forEach(function (k) {
            if (high <= LF.mapDataMax(p.map.height)) return;
            movable[k].low = true;
            high -= movable[k].bytes.length;
            ofs(movable[k].field, put(movable[k].bytes));
        });
        ofs(LF.OFS_MAP, put(packed));
        o = out.length;
        p.chars.forEach(function (s) { put(unhex(s)); });
        ofs(LF.OFS_CHARS, o);

        movable.forEach(function (s) { if (!s.low) ofs(s.field, put(s.bytes)); });

        var L = p.levels && p.levels[p.level || 0];
        out[LF.SONG] = (L && L.song) || 0;
        out[LF.TITLE_SONG] = p.titleSong || 0;
        if (p.sprites.more) out[LF.XSPR] = (LF.MUSIC_ADDR + extraAt(p) - 0x4000) / 64;
        // the tune last: only the game file's level holds it (the engine copies
        // it into place at the start), so it may reach past $4000
        if ((p.music || p.sprites.more) && opts.music !== false) ofs(LF.OFS_MUSIC, put(MusicOps.toBytes(withExtra(p))));
        // and the title picture after it with its viewer, also only in the game file: the engine
        // shows it when the game loads, before anything is moved, and never again
        // (not with Play, which starts without the title)
        // (opts.picFile: on a disk or a cartridge the bitmap is a file of its own, titleFile, and the
        // block holds the rest of it)
        if (p.picture && opts.picture !== false && !opts.play) {
            var pk = packPicture(unhex(p.picture));
            if (opts.picFile) out[LF.FLAGS] |= LF.FLAG_PICFILE;
            ofs(LF.OFS_PICTURE, put(opts.picFile ? pk.slice(LF.PIC_SCREEN) : pk));
            put(PictureOps.viewer());
        }

        return new Uint8Array(out);
    }

    // ---- the game file ------------------------------------------------------
    // engine.prg (2-byte load address + engine) followed by the level block.
    // The engine moves the block down when it starts, over the code it copies
    // away first (src/main.s, boot), to the address in its word at $0810; the
    // level files are loaded there too. (An engine without it: straight after.)
    function levelAt(enginePrg) {
        var o = 2 + LF.LEVEL_ADDR_AT - LF.LOAD_ADDR, a = enginePrg[o] + 256 * enginePrg[o + 1];
        var end = LF.LOAD_ADDR + enginePrg.length - 2;
        return enginePrg[o - 3] === 0x4c && a >= LF.LOAD_ADDR && a <= end ? a : end;
    }
    function spaceFor(enginePrg) {
        return LF.END_LIMIT - levelAt(enginePrg);
    }
    // A level block's length without its tune and title picture (copied out of the way at the start)
    function levelLength(levelBytes) {
        var m = levelBytes[LF.VER] >= 4 ? u16(levelBytes, LF.OFS_MUSIC) : 0;
        var t = levelBytes[LF.VER] >= 6 ? u16(levelBytes, LF.OFS_PICTURE) : 0;
        return m || t || levelBytes.length;
    }
    // How a level block fits next to the engine. Everything before its map must
    // end below $4000 (screen memory); the map, characters and sprites come after
    // it and may reach past $4000, as the engine copies them after the map strips first, so
    // they must be at most LF.mapDataMax(its height) bytes together (f.map; the map alone:
    // f.packed). (The tune after them is copied away next.)
    function fit(enginePrg, levelBytes) {
        var room = spaceFor(enginePrg), before = u16(levelBytes, LF.OFS_MAP);
        var f = { room: room, before: before, map: levelLength(levelBytes) - before, mapMax: LF.mapDataMax(levelBytes[LF.MAP_H]), errors: [] };
        f.packed = levelBytes[LF.VER] >= 10 ? u16(levelBytes, LF.OFS_CHARS) - before : f.map;
        if (before > room) f.errors.push('is ' + before + ' bytes without its map, characters and sprites: ' + (before - room) +
            ' too many to fit after the engine (' + room + ' bytes free).');
        if (f.map > f.mapMax) f.errors.push('has a map, characters and sprites of ' + f.map + ' bytes together: ' + (f.map - f.mapMax) +
            ' too many (at most ' + f.mapMax + '). The map packs to ' + f.packed +
            ': repeat some columns more often, make it narrower, or use fewer characters.');
        // (The tune is copied to MUSIC_ADDR from wherever the block puts it, lower or higher:
        // src/music.inc sets aside the map's bytes in its way when it goes before the map.)
        // (src/level_format.inc says why)
        f.end = levelAt(enginePrg) + levelBytes.length;
        // (with its bitmap a file of its own, FLAG_PICFILE, the block is 8000 bytes shorter)
        if (levelBytes[LF.VER] >= 6 && u16(levelBytes, LF.OFS_PICTURE) && f.end > LF.PIC_END)
            f.errors.push('is ' + levelBytes.length + ' bytes with its tune and title picture: ' + (f.end - LF.PIC_END) +
                ' too many (the game must end below $' + LF.PIC_END.toString(16).toUpperCase() + '). Use a smaller tune or a narrower map, or leave out the title picture.');
        return f;
    }
    function buildGame(enginePrg, levelBytes) {
        var f = fit(enginePrg, levelBytes);
        if (f.errors.length) throw new Error('The level ' + f.errors.join(' It '));
        var g = new Uint8Array(enginePrg.length + levelBytes.length);
        g.set(enginePrg, 0);
        g.set(levelBytes, enginePrg.length);
        return g;
    }

    // A level as a file of its own for the disk ("LEVEL nn"): a .prg that loads
    // where the game file's level starts, straight after the engine.
    function levelFile(enginePrg, levelBytes) {
        var f = fit(enginePrg, levelBytes), at = levelAt(enginePrg);
        if (f.errors.length) throw new Error('A level ' + f.errors.join(' It '));
        var file = new Uint8Array(levelBytes.length + 2);
        file[0] = at & 255; file[1] = at >> 8;
        file.set(levelBytes, 2);
        return file;
    }
    // The disk name of level n's file
    // The title picture's bitmap as a file of its own (exportLevel with picFile), loaded to
    // PIC_FILE_AT; null without a picture
    function titleFile(p) {
        if (!p.picture) return null;
        var f = new Uint8Array(2 + LF.PIC_SCREEN);
        f[0] = LF.PIC_FILE_AT & 255; f[1] = LF.PIC_FILE_AT >> 8;
        f.set(unhex(p.picture).slice(0, LF.PIC_SCREEN), 2);
        return f;
    }
    function levelFileName(n) { return 'LEVEL ' + (n < 10 ? '0' : '') + n; }

    return {
        importLevel: importLevel, exportLevel: exportLevel, ownTypes: ownTypes, check: check, packMap: packMap, unpackMap: unpackMap,
        buildGame: buildGame, levelAt: levelAt, spaceFor: spaceFor, levelLength: levelLength, fit: fit, levelFile: levelFile, levelFileName: levelFileName, titleFile: titleFile,
        hex: hex, unhex: unhex, packPicture: packPicture, unpackPicture: unpackPicture
    };
})();
