// make.js - turns the Sundown Gulch sources (art.js and the level files) into
// an editor project, with the editor's own code (editor/js). make.html runs
// it in a browser and make.ps1 saves what it makes.
//
// What the sources hold (see art.js):
//   SG.colours        the sprite colours (shared by every level)
//   SG.tileSets       the tile sets: each with its name, colours (border, background,
//                     shared colours 1 and 2), symbols for the maps, blocks, and
//                     tiles drawn as 16 rows of 8 double-wide pixels:
//                       .  background   b  shared colour 1   k  shared colour 2
//                       Y  the tile's own colour (colour RAM)
//                     The characters are made from them: the same 8 x 8 picture
//                     with the same behaviour is one character.
//                     An animated tile has frames (each 16 rows) and a delay instead of rows;
//                     share: ['name', [quarters]] takes those quarters from an animated tile before it.
//   SG.player, SG.enemies, SG.squash   sprites drawn as 21 rows of 12 pixels:
//                       .  transparent   K  sprite colour 1   R  own colour
//                       S  sprite colour 2
//   SG.levels         each level's tile set (by name), and its map as text, one symbol
//                     per tile (its set's symbols), with the enemies and the player's
//                     start drawn in it too
var SG = window.SG || (window.SG = {});

SG.make = function () {
    'use strict';
    var notes = [];
    if (window.LOAD_ERRORS && LOAD_ERRORS.length) throw new Error(LOAD_ERRORS.join('\n'));

    // ---- characters and tiles --------------------------------------------------
    var PIX = { '.': 0, 'b': 1, 'k': 2, 'Y': 3 };
    var GIVES = { coin: LF.GIVE_COIN, life: LF.GIVE_LIFE, power: LF.GIVE_POWER, bonus: LF.GIVE_BONUS,
                  heart: LF.GIVE_HEART, ammo: LF.GIVE_AMMO };
    // a behaviour in words: '', solid, oneway, hurts, coin, goal, locked (a goal that opens once the enemies
    // near it are beaten), checkpoint, block:<gives>, pickup:<gives>; key (a pickup), goal+key and locked+key (goals that need it)
    function attrOf(w) {
        if (!w) return 0;
        var m = /^(block|pickup):(\w+)$/.exec(w);
        if (m) {
            if (!(m[2] in GIVES)) throw new Error('Unknown item "' + m[2] + '"');
            return m[1] === 'block' ? LF.ATTR_SOLID | LF.ATTR_BLOCK | GIVES[m[2]] : LF.ATTR_COIN | GIVES[m[2]];
        }
        var a = { solid: LF.ATTR_SOLID, oneway: LF.ATTR_ONEWAY, hurts: LF.ATTR_HURT, coin: LF.ATTR_COIN, goal: LF.ATTR_GOAL,
              locked: LF.ATTR_GOAL | LF.GOAL_LOCKED, checkpoint: LF.ATTR_GOAL | LF.GOAL_CHECK, key: LF.ATTR_COIN | LF.GIVE_KEY,
              'goal+key': LF.ATTR_GOAL | LF.GOAL_KEY, 'locked+key': LF.ATTR_GOAL | LF.GOAL_LOCKED | LF.GOAL_KEY }[w];
        if (a === undefined) throw new Error('Unknown behaviour "' + w + '"');
        return a;
    }
    function hex(bytes) {
        return bytes.map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('');
    }
    // the 8 bytes of quarter k (0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right) of a drawing
    function quarter(rows, k, what) {
        if (rows.length !== 16) throw new Error(what + ': ' + rows.length + ' rows instead of 16');
        var out = [];
        for (var y = 0; y < 8; y++) {
            var r = rows[(k >> 1) * 8 + y];
            if (r.length !== 8) throw new Error(what + ', row ' + ((k >> 1) * 8 + y + 1) + ': "' + r + '" is not 8 pixels');
            var v = 0;
            for (var x = 0; x < 4; x++) {
                var c = r[(k & 1) * 4 + x];
                if (!(c in PIX)) throw new Error(what + ': "' + c + '" is not a pixel (. b k Y)');
                v = v << 2 | PIX[c];
            }
            out.push(v);
        }
        return out;
    }

    // A tile set (see art.js): its characters, tiles, animations and blocks, as the editor keeps them
    function makeSet(def) {
        var chars = [], attrs = [], seen = {}, tiles = [], tileIndex = {}, anims = [];
        function addChar(bytes, attr, own) {
            var key = hex(bytes) + '/' + attr;
            if (!own && key in seen) return seen[key];
            chars.push(hex(bytes)); attrs.push(attr);
            if (!own) seen[key] = chars.length - 1;
            return chars.length - 1;
        }
        // the empty background first: character 0, left behind by a taken coin
        addChar([0, 0, 0, 0, 0, 0, 0, 0], 0);
        // then what moves more slowly (src/far.inc), in single pixels (96 of # and .): a ridge, characters 1-12 its
        // upper half, 13-24 the lower, and mountains 8 rows high, 25-36. A tile that shows them says which (far: 4 numbers)
        if (def.ridge) {
            def.ridge.concat(def.mountains).forEach(function (r, y) {
                if (!/^[#.]{96}$/.test(r) || (y < 2 && /#/.test(r)) || (y > 12 && y < 16 && /\./.test(r))) throw new Error(def.name + ': row ' + (y + 1) + ' of the ridge and the mountains (96 of # and .; rows 1-2 empty, 14-16 full)');
            });
            for (var n = 0; n < LF.FAR_CHARS; n++) addChar(def.ridge.concat(def.mountains).slice(Math.floor(n / 12) * 8).slice(0, 8).map(function (r) {
                return parseInt(r.substr(n % 12 * 8, 8).replace(/#/g, '1').replace(/\./g, '0'), 2);
            }), 0, true);
        }
        // animated tiles first, so each one's characters are in a row of their own
        var order = def.tiles.filter(function (t) { return t.frames; }).concat(def.tiles.filter(function (t) { return !t.frames; }));
        order.forEach(function (t) {
            var what = def.name + ', tile "' + t.name + '"';
            var a = Array.isArray(t.attr) ? t.attr : [t.attr, t.attr, t.attr, t.attr];
            var cols = Array.isArray(t.colour) ? t.colour : [t.colour, t.colour, t.colour, t.colour];
            var rows = t.frames ? t.frames[0] : t.rows;
            var tile = { chars: [], colours: [] };
            for (var k = 0; k < 4; k++) {
                if (!(cols[k] >= 0 && cols[k] <= 7)) throw new Error(what + ': colour ' + cols[k] + ' (a multicolour tile has colours 0-7)');
                // (far: `rows` is what shows of it behind something else, which can't move)
                var far = t.far ? t.far[k] : 0;
                // (share: which quarters are the same characters as an animated tile's, drawn before it)
                var shared = t.share && t.share[1].indexOf(k) >= 0;
                tile.chars.push(far || (shared ? tiles[tileIndex[t.share[0]]].chars[k] : addChar(quarter(rows, k, what), attrOf(a[k] || ''), !!t.frames)));
                tile.colours.push(far ? cols[k] : 8 + cols[k]);
            }
            var own = [0, 1, 2, 3].filter(function (k) { return !t.share || t.share[1].indexOf(k) < 0; });
            if (t.frames && own.length) {
                anims.push({
                    firstChar: tile.chars[own[0]], numChars: own.length, delay: t.delay || 6,
                    frames: t.frames.map(function (f, i) {
                        var b = [];
                        own.forEach(function (k) { b = b.concat(quarter(f, k, what + ', frame ' + (i + 1))); });
                        return hex(b);
                    })
                });
            }
            if (t.name in tileIndex) throw new Error(def.name + ': two tiles are called "' + t.name + '"');
            tileIndex[t.name] = def.tiles.indexOf(t);
            tiles[def.tiles.indexOf(t)] = tile;
        });
        var charAttr = attrs.slice();
        while (charAttr.length < 256) charAttr.push(0);
        function tileNamed(n) {
            if (!(n in tileIndex)) throw new Error(def.name + ': no tile called "' + n + '"');
            return tileIndex[n];
        }
        // A tile in front of another (a level's backdrop): its see-through pixels show the one behind.
        // A character has one colour of its own, so where both need theirs and these differ, the
        // pixels behind become brown (solid tiles) or stay see-through. Returns the new tile's number.
        var byName = {}, made = {};
        def.tiles.forEach(function (t) { byName[t.name] = t; });
        function four(v) { return Array.isArray(v) ? v : [v, v, v, v]; }
        function inFront(front, behind) {
            var f = byName[front], b = byName[behind], key = front + '/' + (f.outline ? 'outline' : behind);
            if (f.frames || f.share || !f.rows.some(function (r) { return r.indexOf('.') >= 0; }) || !b.rows.some(function (r) { return /[^.]/.test(r); })) return tileIndex[front];
            if (key in made) return made[key];
            // (a tile with an outline, such as a cliff's edge: brown there, whatever is behind, which saves characters)
            if (f.outline) b = { rows: f.rows.map(function () { return 'kkkkkkkk'; }), colour: f.colour };
            var fc = four(f.colour), bc = four(b.colour), fa = four(f.attr), tile = { chars: [], colours: [] };
            for (var k = 0; k < 4; k++) {
                var x0 = (k & 1) * 4, y0 = (k >> 1) * 8, fr = f.rows.slice(y0, y0 + 8), br = b.rows.slice(y0, y0 + 8), own = false, y;
                for (y = 0; y < 8; y++) if (fr[y].substr(x0, 4).indexOf('Y') >= 0) own = true;
                var clash = own && fc[k] !== bc[k], rows = [];
                for (y = 0; y < 16; y++) {
                    var s = '';
                    for (var x = 0; x < 8; x++) {
                        var p = (fr[y & 7] || '')[x], q = (br[y & 7] || '')[x];
                        s += p !== '.' ? p : q !== 'Y' || !clash ? q : /solid|oneway/.test(fa[k] || '') ? 'k' : '.';
                    }
                    rows.push(s);
                }
                tile.chars.push(addChar(quarter(rows, k & 1, key), attrOf(fa[k] || '')));
                tile.colours.push(8 + (own ? fc[k] : bc[k]));
            }
            attrs.forEach(function (v, i) { charAttr[i] = v; });
            tiles.push(tile);
            return made[key] = tiles.length - 1;
        }
        // Is there nothing of the backdrop's tile to see (only the background)?
        function plain(n) { return !byName[n] || !byName[n].rows.some(function (r) { return /[^.]/.test(r); }); }
        // Is the tile gone once the player takes it: a coin, a pickup, a key?
        function taken(n) {
            tileNamed(n);
            var a = four(byName[n].attr).map(attrOf).reduce(function (s, v) { return s | v; }, 0);
            return !!(a & LF.ATTR_COIN) && !(a & (LF.ATTR_BLOCK | LF.ATTR_GOAL));
        }
        // Once every map is made (their rows, changed here to the new numbers): only the tiles they use
        // stay, with the items their blocks and pickups give, and only the characters of those
        // (character 0, left by a taken coin, stays first).
        // a drop that falls down column x of a map, over the backdrop, from row y0 to the ground: the right half of those
        // tiles gets characters of its own (the same ones for every column, so what is behind must be the same)
        var drip = null;
        function dripDown(rows, x, y0, what) {
            var y1 = y0, of = [];
            while (!rowsSolid(rows, x, y1)) { of.push(rows[y1][x]); y1++; }
            if (!drip) {
                var d = def.drip, first = chars.length, made = of.map(function (t) {
                    var old = tiles[t], own = [1, 3].map(function (k) {
                        if (charAttr[old.chars[k]]) throw new Error(what + ' goes through something');
                        return addChar(chars[old.chars[k]].match(/../g).map(function (b) { return parseInt(b, 16); }), 0, true);
                    });
                    tiles.push({ chars: [old.chars[0], own[0], old.chars[2], own[1]], colours: [old.colours[0], 8 + d.colour, old.colours[2], 8 + d.colour] });
                    return tiles.length - 1;
                });
                function six(r) { return r.map(function (s) { return PIX[s[0]] << 6 | PIX[s[1]] << 4 | PIX[s[2]] << 2 | PIX[s[3]]; }); }
                var tail = [of.length * 2, d.wait];
                anims.push({ firstChar: first - 1, numChars: 2, delay: d.delay, frames: [hex(six(d.drop).concat(tail, six(d.splash), tail))] });
                drip = { of: of.join(), tiles: made };
            }
            if (of.join() !== drip.of) throw new Error(what + ': not the same behind it as at the first drip');
            drip.tiles.forEach(function (t, i) { rows[y0 + i][x] = t; });
        }
        function rowsSolid(rows, x, y) {
            if (y >= rows.length) throw new Error(def.name + ': a drip at column ' + x + ' without ground');
            return tiles[rows[y][x]].chars.some(function (c) { return charAttr[c] & (LF.ATTR_SOLID | LF.ATTR_ONEWAY); });
        }
        function compact(maps) {
            var S = this.stored, use = { 0: true }, gives = {}, newTile = {}, newChar = { 0: 0 }, keptTiles = [], keptChars = [S.chars[0]], keptAttr = [S.charAttr[0]], keptAnims = [];
            function take(t) {
                use[t] = true;
                S.tiles[t].chars.forEach(function (c) { var a = S.charAttr[c]; if (a & (LF.ATTR_BLOCK | LF.ATTR_COIN)) gives[(a & LF.ATTR_GIVES) >> 5] = true; });
            }
            function char(c) { if (!(c in newChar)) { newChar[c] = keptChars.length; keptChars.push(S.chars[c]); keptAttr.push(S.charAttr[c]); } return newChar[c]; }
            maps.forEach(function (rows) { rows.forEach(function (r) { r.forEach(function (t) { if (!use[t]) take(t); }); }); });
            if (S.blocks) {
                take(S.blocks.used);
                S.blocks.items.forEach(function (t, i) { if (gives[i + 1]) use[t] = true; });
            }
            // (the ridge's keep their numbers)
            if (def.ridge) for (var n = 1; n <= LF.FAR_CHARS; n++) char(n);
            // (an animation's characters must stay in a row: these first)
            S.anims.forEach(function (a) {
                var r = TileOps.animChars(a), before = r[0] - a.firstChar;      // (1 for a falling drop)
                if (!S.tiles.some(function (t, i) { return use[i] && t.chars.some(function (c) { return c >= r[0] && c < r[0] + r[1]; }); })) return;
                for (var c = r[0]; c < r[0] + r[1]; c++) char(c);
                a.firstChar = newChar[r[0]] - before;
                keptAnims.push(a);
            });
            S.tiles.forEach(function (t, i) {
                if (!use[i]) return;
                newTile[i] = keptTiles.length;
                keptTiles.push({ chars: t.chars.map(char), colours: t.colours });
            });
            if (keptChars.length > 256 || keptTiles.length > 256) throw new Error(def.name + ': ' + keptChars.length + ' characters and ' + keptTiles.length + ' tiles, at most 256 of each');
            while (keptAttr.length < 256) keptAttr.push(0);
            maps.forEach(function (rows) { rows.forEach(function (r) { r.forEach(function (t, x) { r[x] = newTile[t]; }); }); });
            if (S.blocks) {
                S.blocks.used = newTile[S.blocks.used];
                S.blocks.items = S.blocks.items.map(function (t) { return t in newTile ? newTile[t] : S.blocks.used; });
            }
            S.chars = keptChars; S.charAttr = keptAttr; S.tiles = keptTiles; S.anims = keptAnims;
        }
        return {
            compact: compact,
            describe: function () { return 'Tile set ' + def.name + ': ' + this.stored.chars.length + ' characters, ' + this.stored.tiles.length + ' tiles, ' + this.stored.anims.length + ' animation(s)'; },
            inFront: inFront, plain: plain, taken: taken,
            stored: {
                name: def.name, chars: chars, charAttr: charAttr, tiles: tiles, anims: anims,
                blocks: def.blocks ? { used: tileNamed(def.blocks.used), items: def.blocks.items.map(tileNamed), powerShoot: !!def.blocks.powerShoot, powerRapid: !!def.blocks.powerRapid } : null,
                coin: { char: 0, colour: 8 },
                colours: JSON.parse(JSON.stringify(def.colours))
            },
            dripDown: dripDown, tileNamed: tileNamed, symbols: def.symbols
        };
    }
    var sets = SG.tileSets.map(makeSet), setIndex = {};
    SG.tileSets.forEach(function (d, i) { setIndex[d.name] = i; });


    // ---- sprites ------------------------------------------------------------------
    var SPIX = { '.': 0, 'K': 1, 'R': 2, 'S': 3 };
    function sprite(rows, what) {
        if (rows.length !== 21) throw new Error(what + ': ' + rows.length + ' rows instead of 21');
        var b = [];
        rows.forEach(function (r, y) {
            if (r.length !== 12) throw new Error(what + ', row ' + (y + 1) + ': "' + r + '" is not 12 pixels');
            for (var i = 0; i < 12; i += 4) {
                var v = 0;
                for (var x = 0; x < 4; x++) {
                    if (!(r[i + x] in SPIX)) throw new Error(what + ': "' + r[i + x] + '" is not a pixel (. K R S)');
                    v = v << 2 | SPIX[r[i + x]];
                }
                b.push(v);
            }
        });
        b.push(0);
        return hex(b);
    }

    // The sheriff's picture, 24 pixels a row (art.js): its colours, 12 double-wide pixels a row ...
    function colours(rows, what) {
        return rows.map(function (r, y) {
            return r.match(/../g).map(function (two) {
                var c = two.replace(/[K.]/g, '');
                if (c.length === 2 && c[0] !== c[1]) throw new Error(what + ', row ' + (y + 1) + ': two colours in the pair "' + two + '"');
                return c ? c[0] : two === 'KK' ? 'K' : '.';
            }).join('');
        });
    }
    // ... and its black, a sprite of 24 pixels a row
    function outline(rows, what) {
        if (rows.length !== 21) throw new Error(what + ': ' + rows.length + ' rows instead of 21');
        var b = [];
        rows.forEach(function (r, y) {
            if (!/^[.KSR]{24}$/.test(r)) throw new Error(what + ', row ' + (y + 1) + ': "' + r + '" is not 24 pixels (. K R S)');
            for (var i = 0; i < 24; i += 8) b.push(parseInt(r.substr(i, 8).replace(/[^K]/g, '0').replace(/K/g, '1'), 2));
        });
        return hex(b.concat(0));
    }

    // ---- levels ---------------------------------------------------------------------
    var ENEMY = {}, holes = [];
    SG.enemies.forEach(function (e, i) { ENEMY[e.symbol] = i; });
    var STANDS = /^(cactus|spikes|bones|ribs|scrub|fire|campfire|fence|rail|trough .*|wheel|boulder|dead tree|pine|spire|stones|tools|ore|wheelbarrow|crate|barrel|cart .*|rails|tunnel|lamp post|coach wheel .*|coach under)$/;
    // something to ride on, in place of one of the enemies that the level doesn't have
    function rideType(r) {
        return { behaviour: LF.EB_RIDE, gravity: !!r.down, ledge: false, stomp: false, speed: 16, colour: r.colour, score: 0, hits: 0, shoots: false,
                 frames: r.frames.map(function (f, i) { return sprite(f, r.name + ' frame ' + (i + 1)); }) };
    }
    function level(L) {
        if (!(L.tileSet in setIndex)) throw new Error(L.name + ': no tile set called "' + L.tileSet + '"');
        var set = sets[setIndex[L.tileSet]];
        var text = L.map.replace(/^\n+|\s+$/g, '').split('\n').map(function (r) { return r.replace(/\s+$/, ''); });
        var w = Math.max.apply(null, text.map(function (r) { return r.length; })), h = text.length;
        if (h < 12 || h > 25) throw new Error(L.name + ': the map is ' + h + ' rows high (12-25)');
        var rows = [], objects = [], start = null, types;
        text.forEach(function (r, y) {
            var row = [];
            for (var x = 0; x < w; x++) {
                var c = r[x] || ' ';
                if (c === '@') {
                    if (start) throw new Error(L.name + ': two player starts (@)');
                    start = { x: x, y: y }; c = null;
                } else if (L.rides && c in L.rides) {               // (what he rides on: art.js, SG.rides)
                    var ride = SG.rides[L.rides[c]];
                    var far = 0;                                            // (from there to the wall, or as far as it is told)
                    if (ride.down) while (text[y + far + 1] && text[y + far + 1][x] === ride.behind) far++;     // (a lift: to the end of its chain)
                    else while ((r[x + far + 1] || '#') === '.') far++;
                    if (far % 2 || far < 2 || far > 14) throw new Error(L.name + ': the ' + L.rides[c] + ' at column ' + x + ' goes ' + far + ' tiles ' + (ride.down ? 'down' : 'to the right') + ' (an even number, 2-14)');
                    objects.push({ type: ENEMY[ride.as], x: x, y: y, travel: far / 2 });
                    (types = types || {})[ENEMY[ride.as]] = rideType(ride);
                    c = ride.behind || null;
                } else if (c in ENEMY) {
                    objects.push({ type: ENEMY[c], x: x, y: y }); c = null;
                }
                // under an enemy or the start: the tile on its left (or L.under, or the set's first tile)
                // (with a backdrop: what it has there)
                var back = L.backdrop ? L.backdrop(x, y) : null;
                if (c === null) { row.push(back ? set.tileNamed(back) : x ? row[x - 1] : L.under ? set.tileNamed(L.under) : 0); continue; }
                if (!(c in set.symbols)) throw new Error(L.name + ', row ' + (y + 1) + ', column ' + (x + 1) + ': "' + c + '" is not a tile symbol of ' + L.tileSet);
                var name = set.symbols[c];
                // a coin or pickup leaves plain background when it is taken (and a coin has it around it), so it
                // would cut a hole in the scenery. (In the rooms the engine puts their wall back.)
                if (back && !(L.rooms && x >= L.rooms[0]) && set.taken(name) && !set.plain(back))
                    holes.push(L.name + ': the ' + name + ' at column ' + x + ', row ' + y + ' is in front of ' + back);
                row.push(!back ? set.tileNamed(name) : c === '.' ? set.tileNamed(back) : set.inFront(name, back));
            }
            rows.push(row);
        });
        // a lamp post (q) is 2 tiles high: its lantern above it
        text.forEach(function (r, y) {
            for (var x = 0; x < r.length; x++) {
                if (set.symbols[r[x]] !== 'lamp post') continue;
                if (!y || (text[y - 1][x] || '.') !== '.') throw new Error(L.name + ': no room for the lantern at column ' + x + ', row ' + (y - 1));
                var b = L.backdrop ? L.backdrop(x, y - 1) : null;
                rows[y - 1][x] = b ? set.inFront('lamp post top', b) : set.tileNamed('lamp post top');
            }
        });
        (L.drips || []).forEach(function (x) { set.dripDown(rows, x, 6, L.name + ': the drip at column ' + x); });
        if (!start) throw new Error(L.name + ': no player start (@)');
        // ambush: { from, to, times }: the enemies of those columns, from the left, come back so often
        if (L.ambush) {
            var gang = objects.filter(function (o) { return o.x >= L.ambush.from && o.x < L.ambush.to; }).sort(function (a, b) { return a.x - b.x || a.y - b.y; });
            if (gang.length !== L.ambush.times.length) throw new Error(L.name + ': ' + gang.length + ' enemies in the ambush, not ' + L.ambush.times.length);
            L.again = gang.map(function (o, i) { return { x: o.x, y: o.y, times: L.ambush.times[i] }; }).filter(function (a) { return a.times; });
        }
        // again: [{x, y, times}]: the enemies that come back once beaten
        (L.again || []).forEach(function (a) {
            var e = objects.filter(function (o) { return o.x === a.x && o.y === a.y; })[0];
            if (!e) throw new Error(L.name + ': no enemy at column ' + a.x + ', row ' + a.y + ' to come back');
            e.again = a.times;
        });
        // what stands on the ground does: the enemies are let down to it, and scenery in the air is a fault
        function land(x, y) {
            var t = y < h && set.stored.tiles[rows[y][x]];
            return !!t && t.chars.some(function (ch) { return set.stored.charAttr[ch] & (LF.ATTR_SOLID | LF.ATTR_ONEWAY); });
        }
        objects.forEach(function (o) {
            if (!SG.enemies[o.type].gravity) return;
            for (var y = o.y; y < h - 1 && !land(o.x, y + 1); y++);
            if (y < h - 1) o.y = y;
        });
        text.forEach(function (r, y) {
            for (var x = 0; x < r.length; x++) if (STANDS.test(set.symbols[r[x]] || '') && !land(x, y + 1)) SG.faults.push(L.name + ': the ' + set.symbols[r[x]] + ' at column ' + x + ', row ' + y + ' hangs in the air');
        });
        notes.push(L.name + ' (' + L.tileSet + '): ' + w + ' x ' + h + ' tiles, ' + objects.length + ' enemies' +
            (L.again ? ', ' + L.again.reduce(function (n, a) { return n + a.times; }, objects.length) + ' with those that come back' : ''));
        return { name: L.name, map: { width: w, height: h, rows: rows }, objects: objects, doors: L.doors || [], rooms: L.rooms || [], start: start, song: L.song || 0,
                 tileSet: setIndex[L.tileSet], types: types };
    }

    // ---- the project -------------------------------------------------------------------
    // Start from the editor's example (so every setting has a value), then replace it all:
    // made in the shape of a project file (every level and tile set in its list).
    var p = LevelIO.importLevel(Uint8Array.from(atob(window.EXAMPLE_LEVEL_B64), function (c) { return c.charCodeAt(0); }), SG.name);
    p.name = SG.name;
    p.title = LF.titleText(SG.name);
    p.colours = JSON.parse(JSON.stringify(SG.colours));
    ['chars', 'charAttr', 'tiles', 'anims', 'blocks', 'coin'].forEach(function (k) { delete p[k]; });
    p.tileSets = sets.map(function (s) { return s.stored; });
    p.enemyTypes = SG.enemies.map(function (e) {
        var beh = LF.BEHAVIOURS.indexOf(e.behaviour);
        return { behaviour: beh < 0 ? undefined : beh, gravity: !!e.gravity, ledge: !!e.ledge, stomp: !!e.stomp,
                 speed: e.speed, colour: e.colour, score: e.score, hits: e.hits, shoots: !!e.shoots };
    });
    p.enemyTypes.forEach(function (e, i) { if (e.behaviour === undefined) throw new Error('Enemy ' + SG.enemies[i].name + ': unknown behaviour'); });
    p.sprites = {
        player: SG.player.map(function (f, i) { return sprite(colours(f, 'Player frame ' + (i + 1)), 'Player frame ' + (i + 1)); }),
        enemies: SG.enemies.map(function (e) { return e.frames.slice(0, 2).map(function (f, i) { return sprite(f, e.name + ' frame ' + (i + 1)); }); }),
        squash: sprite(SG.squash, 'Squashed enemy'),
        more: {
            enemies: SG.enemies.map(function (e) { return e.frames.slice(2).map(function (f, i) { return sprite(f, e.name + ' frame ' + (i + 3)); }); }),
            outline: SG.player.map(function (f, i) { return outline(f, 'Player frame ' + (i + 1)); })
        }
    };
    if (SG.physics) Object.keys(SG.physics).forEach(function (k) { p.physics[k] = SG.physics[k]; });
    p.shooting = JSON.parse(JSON.stringify(SG.shooting));
    p.continues = SG.continues || 0;
    p.health = SG.health ? JSON.parse(JSON.stringify(SG.health)) : null;
    if (SG.sounds) Object.keys(SG.sounds).forEach(function (e) { p.sounds[+e] = SG.sounds[e]; });
    // the tune (tune.s: make.ps1 assembles it and hands it over as SG_TUNE_B64)
    p.music = null;
    p.titleSong = 0;
    if (window.SG_TUNE_B64) {
        p.music = MusicOps.parseSid(Uint8Array.from(atob(window.SG_TUNE_B64), function (c) { return c.charCodeAt(0); }));
        var rep = MusicOps.report(p.music);
        if (rep.errors.length) throw new Error('The tune: ' + rep.errors.join(' '));
        p.titleSong = SG.titleSong || 0;
        notes.push(MusicOps.describe(p.music));
    }
    p.picture = SG.titlePicture ? LevelIO.hex(SG.titlePicture(notes)) : null;      // (title.js)
    delete p.map; delete p.objects; delete p.start;
    p.levels = SG.levels.map(level);
    if (holes.length) throw new Error('These would cut a hole in the scenery:\n' + holes.join('\n'));
    sets.forEach(function (s, i) { s.compact(p.levels.filter(function (L) { return L.tileSet === i; }).map(function (L) { return L.map.rows; })); });
    sets.forEach(function (s) { notes.push(s.describe()); });
    p.level = 0;
    p = Levels.adopt(p);
    p.tileSets.forEach(function (S, k) {
        if (!Levels.setUsers(p, k).length) throw new Error('No level uses the tile set ' + S.name);
    });

    var res = Levels.check(p);
    if (res.errors.length) throw new Error(res.errors.join('\n'));
    // everything in each level within reach (reach.js)
    var far = SG.faults.slice();                                 // (the buildings: town.js, hideout.js)
    p.levels.forEach(function (L, i) {
        // a sky that stands still (docs/level-format.md) repeats every 32 tiles, up to 6 tiles past the first room's end
        var V = Levels.view(p, i), c = V.colours, R = V.map.rows;
        if (c.far & 2) for (var y = 0; y < c.skyRow >> 1; y++) for (var x = 32; x < Math.min(R[y].length, (V.rooms[0] || R[y].length) + 6); x++)
            if (R[y][x] !== R[y][x % 32]) { far.push(L.name + ': the still sky is broken at column ' + x + ', row ' + y); x = 1e9; }
        SG.unreachable(Levels.view(p, i)).forEach(function (m) { far.push(L.name + ': out of reach: ' + m); });
        SG.boxedIn(V).forEach(function (m) { far.push(L.name + ': ' + m); });
        var gang = Levels.view(p, i).objects.filter(function (o) { return o.again; });
        if (gang.length) SG.noWayIn(Levels.view(p, i), Math.min.apply(null, gang.map(function (o) { return o.x; })) - 4, Math.max.apply(null, gang.map(function (o) { return o.x; })) + 5)
            .forEach(function (m) { far.push(L.name + ': no way in for ' + m); });
    });
    if (far.length) throw new Error(far.join('\n'));
    notes.push('Every coin, pickup, box, gunman, bandit and goal is within reach');
    notes = notes.concat(res.warnings.map(function (m) { return 'warning: ' + m; }));
    return { project: p, notes: notes };
};
