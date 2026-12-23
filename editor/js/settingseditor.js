// settingseditor.js - the Settings view: player physics, enemy types, coins, blocks and pickups, sound effects, music, title picture.
var SettingsEditor = (function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var E = null, p = null;

    // Physics sliders. neg: stored negative (upwards), shown positive.
    var SLIDERS = [
        { key: 'maxRun', label: 'Top running speed', min: 128, max: 1024, step: 8 },
        { key: 'accel', label: 'Speeding up', min: 4, max: 256, step: 1 },
        { key: 'friction', label: 'Slowing down', min: 4, max: 256, step: 1 },
        { key: 'jumpVel', label: 'Jump strength', min: 256, max: 1792, step: 8, neg: true },
        { key: 'jumpCut', label: 'Short jump (button let go early)', min: 0, max: 1792, step: 8, neg: true },
        { key: 'gravity', label: 'Gravity', min: 8, max: 128, step: 1 },
        { key: 'maxFall', label: 'Top falling speed', min: 256, max: 1792, step: 8 },
        { key: 'stompBounce', label: 'Bounce after a stomp', min: 0, max: 1792, step: 8, neg: true },
        { key: 'coyote', label: 'Late jump allowance', min: 0, max: 20, step: 1 },
        { key: 'jumpBuffer', label: 'Early jump press remembered', min: 0, max: 20, step: 1 }
    ];
    var BEHAVIOUR_HELP = [
        'Walks, and turns at walls.',
        'Hops forward once a second.',
        'Flies back and forth up to 4 tiles from where it starts, bobbing.',
        'Walks towards the player when the player is within 8 tiles.'
    ];

    function visible() { return !$('view-settings').hidden; }

    function init(editor) {
        E = editor;
        var sel = $('ph-preset');
        SettingsOps.PRESETS.forEach(function (pr, i) {
            var o = document.createElement('option');
            o.value = i; o.textContent = pr.name;
            sel.appendChild(o);
        });
        $('ph-apply').onclick = function () {
            var i = +sel.value;
            commit('Use ' + SettingsOps.PRESETS[i].name.toLowerCase() + ' physics', function () { SettingsOps.applyPreset(p, i); }, 'settings');
        };
        var box = $('ph-sliders');
        SLIDERS.forEach(function (s) {
            var row = document.createElement('div');
            row.className = 'slider';
            row.innerHTML = '<label for="ph-' + s.key + '">' + s.label + '</label><input type="range" id="ph-' + s.key + '" min="' + s.min +
                '" max="' + s.max + '" step="' + s.step + '"><span class="val" id="ph-' + s.key + '-v"></span><div class="desc" id="ph-' + s.key + '-d"></div>';
            box.appendChild(row);
            var inp = row.querySelector('input');
            inp.oninput = function () { showPhysics(trial(s, +inp.value)); };
            inp.onchange = function () {
                var v = +inp.value;
                commit('Change ' + s.label.toLowerCase(), function () {
                    p.physics[s.key] = s.neg ? -v : v;
                    // the short jump can't be stronger than the full one
                    if (p.physics.jumpCut < p.physics.jumpVel) p.physics.jumpCut = p.physics.jumpVel;
                }, 'settings');
            };
        });
        $('et-add').onclick = function () {
            commit('Add enemy type', function () { SettingsOps.addEnemyType(p, p.enemyTypes.length - 1); }, 'sprites');
        };
        wireMusic();
        wirePicture();
        wireContinues();
        wireShooting();
        wireBlocks();
        wireHealth();
    }

    // ---- shooting ------------------------------------------------------------------
    function wireShooting() {
        $('sh-on').onchange = function () {
            var on = $('sh-on').checked;
            commit(on ? 'Turn shooting on' : 'Turn shooting off', function () { p.shooting.on = on; }, 'settings');
        };
        ['speed', 'range', 'every'].forEach(function (k) {
            var inp = $('sh-' + k);
            inp.oninput = function () {
                var s = JSON.parse(JSON.stringify(p.shooting));
                s[k] = +inp.value;
                showShotWords(s);
            };
            inp.onchange = function () {
                var v = +inp.value;
                commit(k === 'every' ? 'Change how often enemies shoot' : 'Change the shot ' + k, function () { p.shooting[k] = v; }, 'settings');
            };
        });
        $('sh-count').onchange = function () {
            var v = +$('sh-count').value;
            commit('Change how many shots at once', function () { p.shooting.count = v; }, 'settings');
        };
        var col = $('sh-colour');
        C64.names.forEach(function (nm, i) {
            var o = document.createElement('option');
            o.value = i; o.textContent = i + '  ' + nm;
            col.appendChild(o);
        });
        col.onchange = function () {
            var v = +col.value;
            commit('Change the shot colour', function () { p.shooting.colour = v; }, 'settings');
        };
        $('sh-art').onclick = function (ev) {
            var c = $('sh-art'), r = c.getBoundingClientRect();
            var x = Math.min(3, Math.floor((ev.clientX - r.left) / r.width * 4));
            var y = Math.min(3, Math.floor((ev.clientY - r.top) / r.height * 4));
            commit('Draw the shot', function () {
                SettingsOps.setShotPixel(p.shooting, x, y, (SettingsOps.shotPixel(p.shooting, x, y) + 1) & 3);
            }, 'settings');
        };
    }
    function showShotWords(s) {
        var d = SettingsOps.describeShot(s);
        $('sh-speed-v').textContent = s.speed / 16;
        $('sh-speed-d').textContent = d.speed;
        $('sh-range-v').textContent = s.range;
        $('sh-range-d').textContent = d.range;
        $('sh-every-v').textContent = (s.every * 2 / 50).toFixed(1) + ' s';
        $('sh-every-d').textContent = d.every;
    }
    function showShooting() {
        var s = p.shooting;
        $('sh-on').checked = s.on;
        $('sh-box').hidden = !s.on;
        $('sh-off-hint').hidden = s.on;
        ['speed', 'range', 'every'].forEach(function (k) { if (document.activeElement !== $('sh-' + k)) $('sh-' + k).value = s[k]; });
        showShotWords(s);
        $('sh-count').value = s.count;
        var col = $('sh-colour');
        col.value = s.colour;
        col.style.backgroundImage = 'linear-gradient(' + C64.css(s.colour) + ',' + C64.css(s.colour) + ')';
        // the shot, its wide pixels over the sky, with a grid
        var c = $('sh-art'), ctx = c.getContext('2d'), W = c.width / 4, H = c.height / 4;
        var cols = [p.colours.background, p.colours.spriteMc1, s.colour, p.colours.spriteMc2];
        for (var y = 0; y < 4; y++)
            for (var x = 0; x < 4; x++) {
                ctx.fillStyle = C64.css(cols[SettingsOps.shotPixel(s, x, y)]);
                ctx.fillRect(x * W, y * H, W, H);
            }
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var i = 1; i < 4; i++) {
            ctx.moveTo(i * W + 0.5, 0); ctx.lineTo(i * W + 0.5, c.height);
            ctx.moveTo(0, i * H + 0.5); ctx.lineTo(c.width, i * H + 0.5);
        }
        ctx.stroke();
    }

    function load(project) { p = project; refresh(); }

    function commit(label, f, what) {
        E.before(label);
        try { f(); E.changed(what); } catch (e) { E.nothingChanged(); E.status(e.message, 'error'); }
    }

    // Physics with one slider's value changed (while it is being dragged).
    function trial(s, v) {
        var ph = JSON.parse(JSON.stringify(p.physics));
        ph[s.key] = s.neg ? -v : v;
        if (ph.jumpCut < ph.jumpVel) ph.jumpCut = ph.jumpVel;
        return ph;
    }

    // ---- physics ----------------------------------------------------------------
    function showPhysics(ph) {
        var d = SettingsOps.describe(ph);
        SLIDERS.forEach(function (s) {
            var v = s.neg ? -ph[s.key] : ph[s.key];
            var inp = $('ph-' + s.key);
            if (document.activeElement !== inp) inp.value = v;
            $('ph-' + s.key + '-v').textContent = v;
            $('ph-' + s.key + '-d').textContent = d[s.key];
        });
        drawJump(ph);
    }

    // The jump arcs over a tile grid: a full jump (held) and a quick tap, running at top speed.
    function drawJump(ph) {
        var c = $('ph-jump'), ctx = c.getContext('2d'), S = 2;
        var full = SettingsOps.simulateJump(ph, 400), hop = SettingsOps.simulateJump(ph, 1);
        var ground = c.height - 24, x0 = 16;
        ctx.fillStyle = C64.css(p.colours.background);
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var x = x0; x < c.width; x += 16 * S) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, ground); }
        for (var y = ground; y > 0; y -= 16 * S) { ctx.moveTo(0, y + 0.5); ctx.lineTo(c.width, y + 0.5); }
        ctx.stroke();
        ctx.fillStyle = C64.css(p.colours.mc1);
        ctx.fillRect(0, ground, c.width, c.height - ground);
        function path(j, colour, dash) {
            ctx.strokeStyle = colour;
            ctx.lineWidth = 2;
            ctx.setLineDash(dash);
            ctx.beginPath();
            j.path.forEach(function (pt, i) {
                var px = x0 + (pt[0] + 6) * S, py = ground - (pt[1] + 10) * S;   // the middle of the player
                if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
            });
            ctx.stroke();
            ctx.setLineDash([]);
        }
        path(hop, 'rgba(255,255,255,0.8)', [6, 4]);
        path(full, '#fff', []);
        // the player, 12 x 20, at the start and at the top of the full jump
        ctx.strokeStyle = C64.css(p.colours.player);
        ctx.lineWidth = 2;
        ctx.strokeRect(x0, ground - 20 * S, 12 * S, 20 * S);
        var topPt = full.path.reduce(function (a, b) { return b[1] > a[1] ? b : a; });
        ctx.strokeRect(x0 + topPt[0] * S, ground - (topPt[1] + 20) * S, 12 * S, 20 * S);
        ctx.fillStyle = '#fff';
        ctx.font = '12px Segoe UI, sans-serif';
        ctx.fillText('Each square is one tile. Solid line: jump held; dashed: a quick tap.', 8, c.height - 7);
    }

    // ---- enemy types -------------------------------------------------------------
    function showEnemies() {
        var box = $('et-cards');
        box.innerHTML = '';
        p.enemyTypes.forEach(function (et, t) {
            var card = document.createElement('div');
            card.className = 'et-card';
            var head = document.createElement('div');
            head.className = 'et-head';
            var cv = Render.spriteCanvas(p.sprites.enemies[t][0], et.colour, p.colours);
            cv.className = 'et-sprite';
            head.appendChild(cv);
            var title = document.createElement('div');
            var n = SettingsOps.enemyCount(p, t);
            title.innerHTML = '<b>Enemy ' + (t + 1) + '</b><br><span class="hint">' + n + ' on the map</span>';
            head.appendChild(title);
            var rm = document.createElement('button');
            rm.textContent = 'Remove';
            rm.className = 'et-remove';
            rm.disabled = p.enemyTypes.length <= 1;
            rm.title = 'Remove this enemy type (and its enemies on the map)';
            rm.onclick = function () {
                if (n && !confirm('Enemy type ' + (t + 1) + ' has ' + n + ' enemies on the map. Remove the type and them?')) return;
                commit('Remove enemy type', function () { SettingsOps.removeEnemyType(p, t); }, 'sprites');
            };
            head.appendChild(rm);
            card.appendChild(head);

            function field(label, el, help) {
                var row = document.createElement('label');
                row.className = 'et-field';
                var s = document.createElement('span');
                s.textContent = label;
                row.appendChild(s);
                row.appendChild(el);
                card.appendChild(row);
                if (help) {
                    var h = document.createElement('div');
                    h.className = 'hint et-help';
                    h.textContent = help;
                    card.appendChild(h);
                }
                return el;
            }

            var beh = document.createElement('select');
            LF.BEHAVIOURS.forEach(function (b, i) {
                var o = document.createElement('option');
                o.value = i; o.textContent = b.charAt(0).toUpperCase() + b.slice(1);
                beh.appendChild(o);
            });
            beh.value = et.behaviour;
            beh.onchange = function () { commit('Change enemy behaviour', function () { et.behaviour = +beh.value; }, 'sprites'); };
            field('Behaviour', beh, BEHAVIOUR_HELP[et.behaviour]);

            [['gravity', 'Falls (gravity)'], ['ledge', 'Turns at ledges'], ['stomp', 'Can be stomped']]
                .concat(p.shooting.on ? [['shoots', 'Shoots at the player']] : []).forEach(function (f) {
                var row = document.createElement('label');
                row.className = 'et-check';
                var cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.checked = et[f[0]];
                cb.onchange = function () { commit('Change enemy: ' + f[1].toLowerCase(), function () { et[f[0]] = cb.checked; }, 'sprites'); };
                row.appendChild(cb);
                row.appendChild(document.createTextNode(' ' + f[1]));
                card.appendChild(row);
            });

            var sp = document.createElement('input');
            sp.type = 'range'; sp.min = 0; sp.max = SettingsOps.ENEMY_SPEED_LIMIT; sp.value = Math.min(et.speed, SettingsOps.ENEMY_SPEED_LIMIT);
            var spv = document.createElement('div');
            spv.className = 'hint et-help';
            function spText(v) { return Math.round(v / 32 * 50) + ' pixels a second' + (v ? '' : ' (stands still)'); }
            spv.textContent = spText(et.speed);
            sp.oninput = function () { spv.textContent = spText(+sp.value); };
            sp.onchange = function () { commit('Change enemy speed', function () { et.speed = +sp.value; }, 'sprites'); };
            field('Speed', sp);
            card.appendChild(spv);

            var col = document.createElement('select');
            col.className = 'swatch';
            C64.names.forEach(function (nm, i) {
                var o = document.createElement('option');
                o.value = i; o.textContent = i + '  ' + nm;
                col.appendChild(o);
            });
            col.value = et.colour;
            col.style.backgroundImage = 'linear-gradient(' + C64.css(et.colour) + ',' + C64.css(et.colour) + ')';
            col.onchange = function () { commit('Change enemy colour', function () { et.colour = +col.value; }, 'sprites'); };
            field('Own colour', col);

            var pts = document.createElement('input');
            pts.type = 'number'; pts.min = 0; pts.max = 99; pts.value = et.score;
            pts.onchange = function () {
                var v = Math.max(0, Math.min(99, Math.round(+pts.value) || 0));
                commit('Change enemy points', function () { et.score = v; }, 'settings');
            };
            field(p.shooting.on ? 'Points' : 'Points for a stomp', pts);

            if (p.shooting.on) {
                var hits = document.createElement('input');
                hits.type = 'number'; hits.min = 0; hits.max = LF.SHOT_MAX_HITS; hits.value = et.hits;
                hits.onchange = function () {
                    var v = Math.max(0, Math.min(LF.SHOT_MAX_HITS, Math.round(+hits.value) || 0));
                    commit('Change the hits an enemy takes', function () { et.hits = v; }, 'settings');
                };
                field('Shots to beat it', hits, et.hits ? (et.hits === 1 ? 'One shot beats it.' :
                    'It flashes white at each hit; the ' + ['', '', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][et.hits] + ' beats it.') :
                    '0: shots can’t hurt it; they stop at it.');
            }
            box.appendChild(card);
        });
        $('et-add').disabled = p.enemyTypes.length >= LF.MAX_ETYPES;
    }

    // ---- blocks and pickups ----------------------------------------------------------
    function wireBlocks() {
        $('bk-on').onchange = function () {
            var on = $('bk-on').checked;
            commit(on ? 'Turn blocks and pickups on' : 'Turn blocks and pickups off', function () {
                p.blocks = on ? BlockOps.defaults(p) : null;
            }, 'settings');
        };
        ['used', 'item0', 'item1', 'item2', 'item3', 'item4'].forEach(function (k, i) {
            $('bk-' + k).onchange = function () {
                var v = +$('bk-' + k).value;
                commit(i ? 'Change the ' + BlockOps.ITEMS[i - 1] + ' tile' : 'Change the used-block tile', function () {
                    if (i) p.blocks.items[i - 1] = v; else p.blocks.used = v;
                }, 'settings');
            };
        });
        $('bk-power').onchange = function () {
            var on = $('bk-power').checked;
            commit(on ? 'Shoot only after the power-up' : 'Shoot without the power-up', function () { p.blocks.powerShoot = on; }, 'settings');
        };
        $('bk-rapid').onchange = function () {
            var on = $('bk-rapid').checked;
            commit(on ? 'Rapid fire with the power-up' : 'No rapid fire', function () { p.blocks.powerRapid = on; }, 'settings');
        };
    }
    function showBlocks() {
        var bk = p.blocks;
        $('bk-on').checked = !!bk;
        $('bk-box').hidden = !bk;
        $('bk-off-hint').hidden = !!bk;
        if (!bk) return;
        [bk.used].concat(bk.items).forEach(function (cur, i) {
            var sel = $('bk-' + (i ? 'item' + (i - 1) : 'used'));
            sel.innerHTML = '';
            p.tiles.forEach(function (t, k) {
                var o = document.createElement('option');
                o.value = k; o.textContent = 'Tile ' + k + ' (' + MapOps.tileWords(p, k) + ')';
                sel.appendChild(o);
            });
            sel.value = cur;
        });
        $('bk-power').checked = bk.powerShoot;
        $('bk-rapid').checked = !!bk.powerRapid;
        // the four tiles side by side
        var c = $('bk-tiles'), ctx = c.getContext('2d');
        ctx.clearRect(0, 0, c.width, c.height);
        [bk.used].concat(bk.items).forEach(function (t, i) {
            if (p.tiles[t]) ctx.drawImage(Render.tileCanvasAt(p, t, 0), i * 16, 0);
        });
    }

    // ---- hearts and ammunition -----------------------------------------------------
    function wireHealth() {
        $('hl-on').onchange = function () {
            var on = $('hl-on').checked;
            commit(on ? 'Turn hearts on' : 'Turn hearts off', function () {
                p.health = on ? SettingsOps.defaultHealth() : null;
            }, 'settings');
        };
        [['hl-hearts', 'hearts', 1, LF.HL_MAX_HEARTS, 'Change the hearts'], ['hl-max', 'ammoMax', 0, 99, 'Change the most shots'],
         ['hl-ammo', 'ammo', 0, 99, 'Change the shots to start with'], ['hl-pick', 'ammoPickup', 0, 99, 'Change the shots from a pickup']].forEach(function (f) {
            $(f[0]).onchange = function () {
                var v = Math.max(f[2], Math.min(f[3], Math.round(+$(f[0]).value) || 0));
                commit(f[4], function () { p.health[f[1]] = v; }, 'settings');
            };
        });
    }
    function showHealth() {
        var hl = p.health;
        $('hl-on').checked = !!hl;
        $('hl-box').hidden = !hl;
        $('hl-off-hint').hidden = !!hl;
        if (!hl) return;
        $('hl-hearts').value = hl.hearts;
        $('hl-max').value = hl.ammoMax;
        $('hl-ammo').value = hl.ammo;
        $('hl-pick').value = hl.ammoPickup;
        $('hl-ammo-row').style.display = hl.ammoMax ? '' : 'none';   // (.sh-row's display beats hidden)
    }

    // ---- coins ---------------------------------------------------------------------
    function showCoins() {
        var sel = $('coin-left'), cur = SettingsOps.coinLeftoverTile(p);
        sel.innerHTML = '';
        if (cur < 0) {
            var o0 = document.createElement('option');
            o0.value = -1; o0.textContent = 'Character ' + p.coin.char + ' (no tile starts with it)';
            sel.appendChild(o0);
        }
        p.tiles.forEach(function (t, i) {
            var o = document.createElement('option');
            o.value = i; o.textContent = 'Tile ' + i + ' (' + MapOps.tileWords(p, i) + ')';
            sel.appendChild(o);
        });
        sel.value = cur;
        sel.onchange = function () {
            var i = +sel.value;
            if (i >= 0) commit('Change what a coin leaves', function () { SettingsOps.setCoinLeftover(p, i); }, 'settings');
        };
        // the 8x8 cell a collected coin turns into, scaled up
        var c = $('coin-cell'), ctx = c.getContext('2d');
        var px = Render.charPixels(LevelIO.unhex(p.chars[p.coin.char]), p.coin.colour, p.colours), img = ctx.createImageData(8, 8);
        for (var i = 0; i < 64; i++) {
            var v = C64.rgb[px[i]];
            img.data[i * 4] = v[0]; img.data[i * 4 + 1] = v[1]; img.data[i * 4 + 2] = v[2]; img.data[i * 4 + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
    }

    // ---- sound effects -------------------------------------------------------------
    // pos: slider position <-> value (the pitch slider is logarithmic, like notes)
    var PITCH_LOG = Math.log(1024);
    var SFX_SLIDERS = [
        { key: 'pitch', label: 'Pitch', min: 0, max: 1000, step: 1,
          pos: function (v) { return Math.round(1000 * Math.log(Math.max(64, v) / 64) / PITCH_LOG); },
          val: function (x) { return Math.min(65535, Math.round(64 * Math.exp(x / 1000 * PITCH_LOG))); } },
        { key: 'slide', label: 'Slide', min: -1024, max: 1024, step: 8 },
        { key: 'length', label: 'Note held', min: 1, max: 100, step: 1 },
        { key: 'attack', label: 'Attack', min: 0, max: 15, step: 1 },
        { key: 'decay', label: 'Decay', min: 0, max: 15, step: 1 },
        { key: 'sustain', label: 'Sustain', min: 0, max: 15, step: 1 },
        { key: 'release', label: 'Release', min: 0, max: 15, step: 1 },
        { key: 'pulse', label: 'Pulse width', min: 8, max: 248, step: 8 },
        { key: 'stepAt', label: 'Second note', min: 0, max: 60, step: 1 },
        { key: 'step', label: 'Second note pitch', min: -16384, max: 16384, step: 64 }
    ];
    var openSfx = {};
    function showSounds() {
        var box = $('sfx-cards');
        box.innerHTML = '';
        SoundOps.EVENTS.forEach(function (ev, e) {
            var s = p.sounds[e], card = document.createElement('div');
            card.className = 'sfx-card';
            var head = document.createElement('div');
            head.className = 'sfx-head';
            var name = document.createElement('b');
            name.textContent = ev.name;
            head.appendChild(name);
            var sel = document.createElement('select');
            sel.title = 'Pick a ready-made sound';
            var cur = SoundOps.presetOf(e, s);
            SoundOps.PRESETS[e].forEach(function (pr, i) {
                var o = document.createElement('option');
                o.value = i; o.textContent = pr.name;
                sel.appendChild(o);
            });
            if (cur === -1) {
                var oc = document.createElement('option');
                oc.value = -1; oc.textContent = 'Your own'; oc.disabled = true;
                sel.appendChild(oc);
            }
            var off = document.createElement('option');
            off.value = -2; off.textContent = 'No sound';
            sel.appendChild(off);
            sel.value = cur;
            sel.onchange = function () {
                var i = +sel.value;
                commit(i === -2 ? 'Turn off the ' + ev.name.toLowerCase() + ' sound' : 'Use the ' + SoundOps.PRESETS[e][i].name.toLowerCase() + ' sound',
                    function () { if (i === -2) SoundOps.setOff(p, e); else SoundOps.applyPreset(p, e, i); }, 'settings');
                if (i !== -2) SoundOps.play(p.sounds[e]);
            };
            head.appendChild(sel);
            var play = document.createElement('button');
            play.innerHTML = '&#9654;';
            play.title = 'Listen (an imitation of the C64’s sound chip; VICE plays the real thing)';
            play.disabled = !s.wave;
            play.onclick = function () { SoundOps.play(p.sounds[e]); };
            head.appendChild(play);
            card.appendChild(head);

            var det = document.createElement('details');
            det.open = !!openSfx[e];
            det.ontoggle = function () { openSfx[e] = det.open; };
            det.innerHTML = '<summary>Adjust</summary>';
            var sl = document.createElement('div');
            sl.className = 'sliders';
            var wrow = document.createElement('div');
            wrow.className = 'slider';
            wrow.innerHTML = '<label>Waveform</label>';
            var wsel = document.createElement('select');
            SoundOps.WAVES.forEach(function (w) {
                var o = document.createElement('option');
                o.value = w[0]; o.textContent = w[1];
                wsel.appendChild(o);
            });
            wsel.value = s.wave;
            wsel.onchange = function () {
                commit('Change the ' + ev.name.toLowerCase() + ' sound', function () { p.sounds[e].wave = +wsel.value; }, 'settings');
                SoundOps.play(p.sounds[e]);
            };
            wrow.appendChild(wsel);
            sl.appendChild(wrow);
            SFX_SLIDERS.forEach(function (d) {
                if (d.key === 'pulse' && s.wave !== 64) return;
                if (d.key === 'step' && !s.stepAt) return;
                var row = document.createElement('div');
                row.className = 'slider';
                row.innerHTML = '<label>' + d.label + '</label><input type="range" min="' + d.min + '" max="' + d.max + '" step="' + d.step +
                    '"><span></span><div class="desc"></div>';
                var inp = row.querySelector('input'), desc = row.querySelector('.desc');
                function val() { return d.val ? d.val(+inp.value) : +inp.value; }
                inp.value = d.pos ? d.pos(s[d.key]) : s[d.key];
                desc.textContent = SoundOps.describe[d.key](s[d.key]);
                inp.oninput = function () { desc.textContent = SoundOps.describe[d.key](val()); };
                inp.onchange = function () {
                    var v = val();
                    commit('Change the ' + ev.name.toLowerCase() + ' sound', function () { p.sounds[e][d.key] = v; }, 'settings');
                    SoundOps.play(p.sounds[e]);
                };
                sl.appendChild(row);
            });
            det.appendChild(sl);
            card.appendChild(det);
            box.appendChild(card);
        });
    }

    // ---- music ------------------------------------------------------------------
    function wireMusic() {
        $('mu-load').onclick = function () { $('mu-file').click(); };
        $('mu-file').onchange = function () {
            var f = this.files[0];
            this.value = '';
            if (!f) return;
            var r = new FileReader();
            r.onload = function () {
                var m;
                try { m = MusicOps.parseSid(new Uint8Array(r.result)); } catch (e) { E.status(f.name + ': ' + e.message, 'error'); return; }
                if (!m.name) m.name = f.name.replace(/\.[^.]*$/, '');
                commit('Load music', function () {
                    var first = !p.music;
                    p.music = m;
                    // a first tune: song 1 everywhere; another: songs it hasn't become song 1
                    p.levels.forEach(function (L) { if ((first && !L.song) || L.song > m.songs) L.song = 1; });
                    if ((first && !p.titleSong) || p.titleSong > m.songs) p.titleSong = 1;
                }, 'settings');
                var rep = MusicOps.report(m);
                E.status('Loaded ' + f.name + '. ' + MusicOps.describe(m) + (rep.errors.length ? ' ' + rep.errors.join(' ') : ''),
                    rep.errors.length ? 'error' : 'ok');
            };
            r.onerror = function () { E.status('Could not read ' + f.name + '.', 'error'); };
            r.readAsArrayBuffer(f);
        };
        $('mu-remove').onclick = function () {
            commit('Remove the music', function () { p.music = null; }, 'settings');
        };
        $('mu-listen').onclick = function () {
            if (!p.music) return;
            if (!ViceLink.available()) { E.status('To listen in VSID, start the editor with editor.bat.', 'error'); return; }
            var L = p.levels[p.level], song = (L && L.song) || p.titleSong || 1;
            ViceLink.listen(MusicOps.sidFile(p.music, song)).then(function (r) {
                E.status(r.ok ? 'Playing song ' + song + ' in VSID (VICE\'s tune player). Its window can play the other songs too.' : r.error,
                    r.ok ? 'ok' : 'error');
            }, function (e) { E.status(e.message, 'error'); });
        };
        $('mu-title').onchange = function () {
            var v = +this.value;
            commit(v ? 'Play song ' + v + ' on the title screen' : 'No music on the title screen', function () { p.titleSong = v; }, 'settings');
        };
        $('mu-level').onchange = function () {
            var v = +this.value;
            commit(v ? 'Play song ' + v + ' in this level' : 'No music in this level', function () { p.levels[p.level].song = v; }, 'settings');
        };
    }

    // ---- continues after a game over ---------------------------------------------
    function wireContinues() {
        var sel = $('continues');
        for (var i = 0; i <= LF.MAX_CONTINUES; i++) {
            var o = document.createElement('option');
            o.value = i; o.textContent = i || 'None';
            sel.appendChild(o);
        }
        sel.onchange = function () {
            var v = +this.value;
            commit(v ? 'Give ' + v + (v > 1 ? ' continues' : ' continue') : 'No continues', function () { p.continues = v; }, 'settings');
        };
    }

    // ---- the title picture --------------------------------------------------------
    var picSource = null;           // the last picture converted {rgba, name}: dithering converts it again
    function wirePicture() {
        $('pic-load').onclick = function () { $('pic-file').click(); };
        $('pic-file').onchange = function () {
            var f = this.files[0];
            this.value = '';
            if (!f) return;
            if (/\.(kla|koa)$/i.test(f.name)) {
                var r = new FileReader();
                r.onload = function () {
                    var pic;
                    try { pic = PictureOps.fromKoala(new Uint8Array(r.result)); } catch (e) { E.status(f.name + ': ' + e.message, 'error'); return; }
                    picSource = null;
                    setPicture('Load a title picture', pic);
                    E.status('Loaded ' + f.name + '. ' + PictureOps.describe(pic), 'ok');
                };
                r.onerror = function () { E.status('Could not read ' + f.name + '.', 'error'); };
                r.readAsArrayBuffer(f);
                return;
            }
            var url = URL.createObjectURL(f), img = new Image();
            img.onload = function () {
                URL.revokeObjectURL(url);
                picSource = { rgba: PictureOps.fit(img), name: f.name };
                convert('Load a title picture');
                E.status('Converted ' + f.name + ' (' + img.naturalWidth + ' x ' + img.naturalHeight + ') to the C64\'s multicolour bitmap. ' +
                    'If it looks wrong, try Smooth shading, or draw it in a C64 paint program and load the .kla.', 'ok');
            };
            img.onerror = function () { URL.revokeObjectURL(url); E.status(f.name + ' is not a picture the browser can read.', 'error'); };
            img.src = url;
        };
        $('pic-dither').onchange = function () {
            if (picSource) convert(this.checked ? 'Smooth shading on the title picture' : 'No smooth shading on the title picture');
        };
        $('pic-remove').onclick = function () {
            picSource = null;
            commit('Remove the title picture', function () { p.picture = null; }, 'settings');
        };
        $('pic-save').onclick = function () {
            if (!p.picture) return;
            E.download((p.name || 'title').trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-') + '-title.kla',
                PictureOps.toKoala(LevelIO.unhex(p.picture)));
        };
    }
    function convert(label) {
        setPicture(label, PictureOps.fromRGBA(picSource.rgba, { dither: $('pic-dither').checked }));
    }
    function setPicture(label, pic) {
        commit(label, function () { p.picture = LevelIO.hex(pic); }, 'settings');
    }
    function showPicture() {
        var has = !!p.picture, cv = $('pic-view');
        $('pic-save').disabled = $('pic-remove').disabled = !has;
        $('pic-dither').disabled = !picSource;
        if (has) {
            var pic = LevelIO.unhex(p.picture);
            PictureOps.draw(pic, cv);
            $('pic-info').textContent = PictureOps.describe(pic);
        } else {
            cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
            $('pic-info').textContent = 'No title picture: the game starts on the title screen.';
        }
    }

    function songOptions(sel, value) {
        var n = p.music ? p.music.songs : 0;
        sel.innerHTML = '';
        for (var i = 0; i <= n; i++) {
            var o = document.createElement('option');
            o.value = i; o.textContent = i ? 'Song ' + i : 'None';
            sel.appendChild(o);
        }
        sel.value = value <= n ? value : 0;
        sel.disabled = !n;
    }

    function showMusic() {
        var m = p.music, L = p.levels[p.level];
        $('mu-info').textContent = m ? MusicOps.describe(m) : 'No music: the game is quiet apart from its sound effects.';
        $('mu-listen').disabled = $('mu-remove').disabled = !m;
        songOptions($('mu-title'), p.titleSong || 0);
        songOptions($('mu-level'), (L && L.song) || 0);
        $('mu-level-label').textContent = p.levels.length > 1 ? 'Level ' + (p.level + 1) + ' (' + L.name + ')' : 'The level';
    }

    function refresh() {
        if (!p || !visible()) return;
        showPhysics(p.physics);
        showEnemies();
        showShooting();
        showCoins();
        showBlocks();
        showHealth();
        showSounds();
        showMusic();
        showPicture();
        $('continues').value = p.continues || 0;
    }

    return { init: init, load: load, refresh: refresh, key: function () { return false; } };
})();
