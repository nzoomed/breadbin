// settingsops.js - enemy types, player physics and level settings.
// Plain functions, testable without the page.
var SettingsOps = (function () {
    'use strict';

    // Physics values are in 1/256 pixel per frame (speeds) and per frame per
    // frame (gravity, acceleration). The game runs at 50 frames a second.
    var PRESETS = [
        { name: 'Test level', values: { accel: 28, friction: 40, maxRun: 400, gravity: 38, jumpVel: -1088, jumpCut: -320, maxFall: 1024, stompBounce: -800, coyote: 6, jumpBuffer: 6 } },
        { name: 'Floaty', values: { accel: 20, friction: 24, maxRun: 352, gravity: 22, jumpVel: -800, jumpCut: -260, maxFall: 640, stompBounce: -620, coyote: 8, jumpBuffer: 8 } },
        { name: 'Snappy', values: { accel: 48, friction: 64, maxRun: 448, gravity: 56, jumpVel: -1344, jumpCut: -360, maxFall: 1024, stompBounce: -960, coyote: 5, jumpBuffer: 6 } },
        { name: 'Heavy', values: { accel: 16, friction: 20, maxRun: 320, gravity: 48, jumpVel: -1024, jumpCut: -400, maxFall: 1024, stompBounce: -880, coyote: 4, jumpBuffer: 4 } }
    ];

    // The camera scrolls at most 4 pixels a frame (src/engine.inc CAM_MAX);
    // above that the player can run or fall out of view.
    var CAM_LIMIT = 4 * 256;
    var ENEMY_SPEED_LIMIT = 64;     // 2 pixels a frame (enemy speeds are in 1/32 pixel)

    function applyPreset(p, i) {
        var v = PRESETS[i].values;
        Object.keys(v).forEach(function (k) { p.physics[k] = v[k]; });
    }

    // A jump the way the engine does it (src/player.inc): each frame the jump
    // starts or is cut short, gravity is added (up to the top falling speed),
    // then the player moves. Running at top speed the whole time.
    //   held: frames the button is held (1 = a quick tap)
    // Returns {path: [[x, y], ...] in pixels (y up), height, distance, frames}.
    function simulateJump(ph, held) {
        var x = 0, y = 0, vy = ph.jumpVel, path = [[0, 0]], top = 0;
        for (var f = 1; f < 400; f++) {
            if (f > held && vy < ph.jumpCut) vy = ph.jumpCut;
            vy = Math.min(vy + ph.gravity, ph.maxFall);
            x += ph.maxRun;
            y -= vy;                            // y up
            if (y <= 0 && f > 1) { path.push([x / 256, 0]); break; }
            path.push([x / 256, y / 256]);
            top = Math.max(top, y);
        }
        return { path: path, height: top / 256, distance: x / 256, frames: path.length - 1 };
    }

    // Plain-language descriptions of the values.
    function describe(ph) {
        function f(n) { return n === 1 ? '1 frame' : n + ' frames'; }
        function secs(n) { return (n / 50).toFixed(2).replace(/0$/, '') + ' s'; }
        function pps(v) { return Math.round(v / 256 * 50) + ' pixels a second'; }
        var full = simulateJump(ph, 400), hop = simulateJump(ph, 1);
        var bounce = simulateJump({ jumpVel: ph.stompBounce, jumpCut: ph.stompBounce, gravity: ph.gravity, maxFall: ph.maxFall, maxRun: 0 }, 400);
        var up = Math.ceil(ph.maxRun / Math.max(1, ph.accel)), stop = Math.ceil(ph.maxRun / Math.max(1, ph.friction));
        return {
            maxRun: pps(ph.maxRun) + ' (' + (ph.maxRun / 256 * 50 / 16).toFixed(1) + ' tiles)',
            accel: 'top speed after ' + f(up) + ' (' + secs(up) + ')',
            friction: 'stops in ' + f(stop) + ' (' + secs(stop) + ')',
            jumpVel: (full.height / 16).toFixed(1) + ' tiles high, ' + (full.distance / 16).toFixed(1) + ' tiles across at top speed',
            jumpCut: 'a quick tap jumps ' + (hop.height / 16).toFixed(1) + ' tiles high',
            gravity: 'a full jump takes ' + f(full.frames) + ' (' + secs(full.frames) + ')',
            maxFall: (ph.maxFall / 256).toFixed(1) + ' pixels a frame',
            stompBounce: (bounce.height / 16).toFixed(1) + ' tiles high (holding jump bounces higher)',
            coyote: f(ph.coyote) + ' (' + secs(ph.coyote) + ') after walking off a ledge',
            jumpBuffer: f(ph.jumpBuffer) + ' (' + secs(ph.jumpBuffer) + ') before landing'
        };
    }

    function physicsWarnings(p) {
        var ph = p.physics, w = [];
        if (ph.maxRun > CAM_LIMIT) w.push('The player runs faster than the camera can scroll (4 pixels a frame): it can run off the screen.');
        if (ph.maxFall > CAM_LIMIT) w.push('The player falls faster than 4 pixels a frame: the camera can fall behind.');
        if (ph.jumpVel >= 0) w.push('The jump strength is zero: the player cannot jump.');
        if (ph.jumpCut < ph.jumpVel) w.push('The short jump is stronger than the full jump.');
        p.enemyTypes.forEach(function (et, i) {
            if (et.speed > ENEMY_SPEED_LIMIT) w.push('Enemy ' + (i + 1) + ' is faster than 2 pixels a frame: it may pass through thin walls.');
        });
        var coin = p.charAttr[p.coin.char] & LF.ATTR_COIN;
        if (coin) w.push('A collected coin leaves behind another coin.');
        return w;
    }

    // ---- enemy types ----------------------------------------------------------
    function enemyCount(p, t) {
        return p.objects.filter(function (o) { return o.type === t; }).length;
    }

    // A new type: a copy of type t (its settings and sprites). Returns its number.
    function addEnemyType(p, t) {
        if (p.enemyTypes.length >= LF.MAX_ETYPES) throw new Error('A level can have ' + LF.MAX_ETYPES + ' enemy types.');
        p.enemyTypes.push(JSON.parse(JSON.stringify(p.enemyTypes[t])));
        p.sprites.enemies.push(p.sprites.enemies[t].slice());
        if (p.sprites.more) p.sprites.more.enemies.push(p.sprites.more.enemies[t].slice());
        return p.enemyTypes.length - 1;
    }

    // Removes a type and every enemy of that type on the map. Returns how many enemies went.
    function removeEnemyType(p, t) {
        if (p.enemyTypes.length <= 1) throw new Error('A level needs at least one enemy type.');
        var before = p.objects.length;
        p.objects = p.objects.filter(function (o) { return o.type !== t; });
        p.objects.forEach(function (o) { if (o.type > t) o.type--; });
        p.enemyTypes.splice(t, 1);
        p.sprites.enemies.splice(t, 1);
        if (p.sprites.more) p.sprites.more.enemies.splice(t, 1);
        return before - p.objects.length;
    }

    // What a collected coin leaves: the top-left character and colour of a tile.
    function setCoinLeftover(p, tile) {
        p.coin.char = p.tiles[tile].chars[0];
        p.coin.colour = p.tiles[tile].colours[0];
    }
    // The tile whose top-left cell matches what a coin leaves, or -1.
    function coinLeftoverTile(p) {
        for (var i = 0; i < p.tiles.length; i++)
            if (p.tiles[i].chars[0] === p.coin.char && p.tiles[i].colours[0] === p.coin.colour) return i;
        return -1;
    }

    // Hearts and ammunition for a game that turns them on: 3 hearts, unlimited shots
    function defaultHealth() { return { hearts: 3, ammo: 10, ammoMax: 0, ammoPickup: 10 }; }

    // ---- shooting (format version 7) ----------------------------------------------
    // p.shooting: {on, speed (pixels a frame x 16), range (frames), count, colour,
    // art: 4 rows of 4 multicolour pixels, a byte each, every (version 9: enemy steps of
    // 2 frames between the shots of an enemy that shoots)}; p.enemyTypes[i].hits, .shoots
    function defaultShooting() {
        return { on: false, speed: 64, range: 40, count: 2, colour: 7, art: [0x28, 0xaa, 0xaa, 0x28], every: 40 };
    }
    // Plain words: how fast and how far a shot goes
    function describeShot(s) {
        var px = s.speed / 16, dist = Math.round(px * s.range);
        return {
            speed: (px % 1 ? px.toFixed(2).replace(/0$/, '') : px) + ' pixels a frame (' + Math.round(px * 50) + ' a second)',
            range: s.range + ' frames (' + (s.range / 50).toFixed(1) + ' s): about ' + dist + ' pixels, ' +
                (dist / 16).toFixed(1).replace(/\.0$/, '') + ' tiles' + (dist >= 320 ? ' (it leaves the screen first)' : ''),
            every: (s.every * 2 / 50).toFixed(1) + ' s between the shots of each enemy that shoots (' + s.every * 2 + ' frames)'
        };
    }
    // The colour of pixel x (0-3) of art row y: 0 none, 1 sprite colour 1, 2 own, 3 sprite colour 2
    function shotPixel(s, x, y) { return (s.art[y] >> (6 - 2 * x)) & 3; }
    function setShotPixel(s, x, y, v) {
        var sh = 6 - 2 * x;
        s.art[y] = (s.art[y] & ~(3 << sh) & 255) | (v << sh);
    }

    return {
        PRESETS: PRESETS, CAM_LIMIT: CAM_LIMIT, ENEMY_SPEED_LIMIT: ENEMY_SPEED_LIMIT,
        applyPreset: applyPreset, simulateJump: simulateJump, describe: describe, physicsWarnings: physicsWarnings,
        enemyCount: enemyCount, addEnemyType: addEnemyType, removeEnemyType: removeEnemyType,
        setCoinLeftover: setCoinLeftover, coinLeftoverTile: coinLeftoverTile,
        defaultHealth: defaultHealth, defaultShooting: defaultShooting, describeShot: describeShot, shotPixel: shotPixel, setShotPixel: setShotPixel
    };
})();
