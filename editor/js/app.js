// app.js - the editor page: opening, saving, exporting, and the level overview.
(function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var project = null;
    var dirty = false;

    function b64bytes(s) {
        var bin = atob(s), b = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
        return b;
    }
    var engine = window.ENGINE_PRG_B64 ? b64bytes(window.ENGINE_PRG_B64) : null;

    function status(msg, kind) {
        var f = $('status');
        f.textContent = msg;
        f.className = kind || '';
    }

    function download(filename, data, type) {
        var url = URL.createObjectURL(new Blob([data], { type: type || 'application/octet-stream' }));
        var a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    function fileBase() {
        return (project.name || 'level').trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-') || 'level';
    }

    // ---- opening ------------------------------------------------------------
    function setProject(p, msg) {
        project = p;
        dirty = false;
        $('name').value = p.name || '';
        refresh();
        // show the start of the level
        var zoom = +$('zoom').value, view = $('map-scroll');
        view.scrollLeft = Math.max(0, (p.start.x * 16 + 8) * zoom - view.clientWidth / 2);
        view.scrollTop = Math.max(0, (p.start.y * 16 + 8) * zoom - view.clientHeight / 2);
        status(msg, 'ok');
    }

    function openExample() {
        if (!window.EXAMPLE_LEVEL_B64) {
            status('The example level is missing: run .\\build.ps1 once to make editor\\generated\\example.js.', 'error');
            return;
        }
        if (!confirmDiscard()) return;
        setProject(LevelIO.importLevel(b64bytes(window.EXAMPLE_LEVEL_B64), 'Test level'), 'Opened the example level.');
    }

    function confirmDiscard() {
        return !dirty || confirm('Your changes to "' + project.name + '" are not saved. Open another level anyway?');
    }

    function readFile(input, asText, then) {
        var f = input.files[0];
        input.value = '';
        if (!f) return;
        var r = new FileReader();
        r.onload = function () {
            try { then(r.result, f.name); } catch (e) { status(e.message, 'error'); }
        };
        r.onerror = function () { status('Could not read ' + f.name + '.', 'error'); };
        if (asText) r.readAsText(f); else r.readAsArrayBuffer(f);
    }

    // ---- overview -----------------------------------------------------------
    var COLOUR_FIELDS = [
        ['background', 'Background'], ['mc1', 'Shared colour 1'], ['mc2', 'Shared colour 2'],
        ['border', 'Border'], ['spriteMc1', 'Sprite colour 1'], ['spriteMc2', 'Sprite colour 2'],
        ['player', 'Player colour']
    ];

    function buildColourControls() {
        var box = $('colours');
        COLOUR_FIELDS.forEach(function (f) {
            var label = document.createElement('label');
            label.textContent = f[1];
            label.htmlFor = 'col-' + f[0];
            var sel = document.createElement('select');
            sel.id = 'col-' + f[0];
            C64.names.forEach(function (n, i) {
                var o = document.createElement('option');
                o.value = i; o.textContent = i + '  ' + n;
                sel.appendChild(o);
            });
            sel.addEventListener('change', function () {
                project.colours[f[0]] = +sel.value;
                changed();
            });
            box.appendChild(label); box.appendChild(sel);
        });
    }

    function showColours() {
        COLOUR_FIELDS.forEach(function (f) {
            var sel = $('col-' + f[0]), c = project.colours[f[0]];
            sel.value = c;
            sel.style.backgroundImage = 'linear-gradient(' + C64.css(c) + ',' + C64.css(c) + ')';
        });
    }

    function showCounts() {
        var p = project;
        var used = {};
        p.map.rows.forEach(function (r) { r.forEach(function (t) { used[t] = 1; }); });
        var rows = [
            ['Map size', p.map.width + ' x ' + p.map.height + ' tiles'],
            ['Tiles', p.tiles.length + ' (' + Object.keys(used).length + ' used on the map)'],
            ['Characters', p.chars.length + ' of 256'],
            ['Animations', p.anims.length + ' of ' + LF.MAX_ANIMS],
            ['Enemy types', p.enemyTypes.length + ' of ' + LF.MAX_ETYPES],
            ['Enemies placed', p.objects.length + ' of ' + LF.MAX_OBJECTS],
            ['Player start', 'column ' + p.start.x + ', row ' + p.start.y]
        ];
        var t = $('counts');
        t.innerHTML = '';
        rows.forEach(function (r) {
            var tr = t.insertRow();
            tr.insertCell().textContent = r[0];
            tr.insertCell().textContent = r[1];
        });
    }

    // Exports the level to measure it and lists any problems.
    function showChecks() {
        var res = LevelIO.check(project);
        var list = $('problems');
        list.innerHTML = '';
        var bar = $('gauge-bar'), text = $('gauge-text');
        var size = null;
        if (!res.errors.length) size = LevelIO.exportLevel(project).length;
        if (engine && size !== null) {
            var room = LevelIO.spaceFor(engine), pct = Math.min(100, size / room * 100);
            bar.style.width = pct + '%';
            bar.className = size > room ? 'full' : pct > 90 ? 'near' : '';
            text.textContent = size > room
                ? 'The level is ' + size + ' bytes: ' + (size - room) + ' too many to fit after the engine (' + room + ' bytes free).'
                : 'The level uses ' + size + ' of the ' + room + ' bytes free after the engine (' + (room - size) + ' left).';
            if (size > room) res.errors.push('The level is too big: ' + (size - room) + ' bytes too many.');
        } else {
            bar.style.width = '0';
            text.textContent = engine ? 'Fix the problems below to measure the level.'
                : 'The engine is missing: run .\\build.ps1 once to make editor\\generated\\engine.js.';
        }
        function add(cls, m) { var li = document.createElement('li'); li.className = cls; li.textContent = m; list.appendChild(li); }
        res.errors.forEach(function (m) { add('error', m); });
        res.warnings.forEach(function (m) { add('warning', m); });
        if (!res.errors.length && !res.warnings.length) add('ok', 'No problems found.');
        $('btn-game').disabled = !engine || res.errors.length > 0;
        $('btn-level').disabled = res.errors.length > 0;
    }

    // ---- map and sprites ----------------------------------------------------
    function showMap() {
        var canvas = $('map'), p = project, zoom = +$('zoom').value;
        var ctx = Render.drawMap(canvas, p);
        if ($('show-objects').checked) {
            // the player and enemies standing in their tiles
            Render.drawSprite(ctx, p.sprites.player[0], p.colours.player, p.colours, p.start.x * 16 - 4, (p.start.y + 1) * 16 - 21);
            p.objects.forEach(function (ob, i) {
                var f = p.sprites.enemies[ob.type], et = p.enemyTypes[ob.type];
                if (!f || !et) return;
                Render.drawSprite(ctx, f[0], et.colour, p.colours, ob.x * 16 - 4, (ob.y + 1) * 16 - 21);
                if (i >= LF.MAX_OBJECTS) {
                    ctx.strokeStyle = '#ff5050';
                    ctx.strokeRect(ob.x * 16 - 4.5, (ob.y + 1) * 16 - 21.5, 25, 22);
                }
            });
        }
        if ($('show-screen').checked) {
            // what one screen shows (38 x 22 characters), placed at the player start
            var sw = 38 * 8, sh = 22 * 8;
            var sx = Math.max(0, Math.min(canvas.width - sw, p.start.x * 16 - sw / 2));
            var sy = Math.max(0, Math.min(canvas.height - sh, (p.start.y + 1) * 16 - sh / 2));
            ctx.strokeStyle = 'rgba(255,255,255,0.85)';
            ctx.setLineDash([6, 4]);
            ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
            ctx.setLineDash([]);
        }
        canvas.style.width = canvas.width * zoom + 'px';
        canvas.style.height = canvas.height * zoom + 'px';
    }

    function showSprites() {
        var box = $('sprites'), p = project;
        box.innerHTML = '';
        function add(hexBytes, own, label) {
            var d = document.createElement('div');
            d.className = 'sprite';
            var c = document.createElement('canvas');
            c.width = 24; c.height = 21;
            var ctx = c.getContext('2d');
            ctx.fillStyle = C64.css(p.colours.background);
            ctx.fillRect(0, 0, 24, 21);
            Render.drawSprite(ctx, hexBytes, own, p.colours, 0, 0);
            d.appendChild(c);
            d.appendChild(document.createTextNode(label));
            box.appendChild(d);
        }
        ['idle', 'run A', 'run B', 'jump'].forEach(function (n, i) { add(p.sprites.player[i], p.colours.player, 'Player: ' + n); });
        p.enemyTypes.forEach(function (et, i) {
            (p.sprites.enemies[i] || []).forEach(function (f, k) {
                add(f, et.colour, 'Enemy ' + (i + 1) + ' (' + LF.BEHAVIOURS[et.behaviour] + ') ' + (k + 1));
            });
        });
        add(p.sprites.squash, p.enemyTypes[0] ? p.enemyTypes[0].colour : 1, 'Squashed');
    }

    function refresh() {
        showColours(); showCounts(); showChecks(); showMap(); showSprites();
    }

    function changed() {
        dirty = true;
        refresh();
    }

    // ---- buttons ------------------------------------------------------------
    function wire() {
        $('btn-example').onclick = openExample;
        $('btn-open').onclick = function () { if (confirmDiscard()) $('file-project').click(); };
        $('btn-import').onclick = function () { if (confirmDiscard()) $('file-level').click(); };
        $('file-project').onchange = function () {
            readFile(this, true, function (text, name) { setProject(Project.open(text), 'Opened ' + name + '.'); });
        };
        $('file-level').onchange = function () {
            readFile(this, false, function (buf, name) {
                setProject(LevelIO.importLevel(new Uint8Array(buf), name.replace(/\.[^.]*$/, '')), 'Imported ' + name + '.');
            });
        };
        $('btn-save').onclick = function () {
            download(fileBase() + '.c64proj', Project.save(project), 'application/json');
            dirty = false;
            status('Saved ' + fileBase() + '.c64proj (look in your Downloads folder).', 'ok');
        };
        $('btn-game').onclick = function () {
            try {
                var game = LevelIO.buildGame(engine, LevelIO.exportLevel(project));
                download(fileBase() + '.prg', game);
                status('Exported ' + fileBase() + '.prg (' + game.length + ' bytes). Drop it onto VICE to play.', 'ok');
            } catch (e) { status(e.message, 'error'); }
        };
        $('btn-level').onclick = function () {
            try {
                var lvl = LevelIO.exportLevel(project);
                download(fileBase() + '.bin', lvl);
                status('Exported ' + fileBase() + '.bin (' + lvl.length + ' bytes).', 'ok');
            } catch (e) { status(e.message, 'error'); }
        };
        $('name').oninput = function () { project.name = this.value; dirty = true; };
        $('zoom').onchange = showMap;
        $('show-objects').onchange = showMap;
        $('show-screen').onchange = showMap;
        window.addEventListener('beforeunload', function (e) {
            if (dirty) { e.preventDefault(); e.returnValue = ''; }
        });
    }

    buildColourControls();
    wire();
    if (window.EXAMPLE_LEVEL_B64) {
        openExample();
        if (!engine) status('The engine is missing: run .\\build.ps1 once, then reload this page.', 'error');
    } else {
        document.querySelector('.work').innerHTML =
            '<p class="hint" style="margin-top:20px">Run <b>.\\build.ps1</b> in the project folder once, then reload this page. ' +
            'It makes editor\\generated\\, which holds the engine and the example level.</p>';
        status('The engine and the example level are missing.', 'error');
        ['btn-example', 'btn-save', 'btn-game', 'btn-level'].forEach(function (id) { $(id).disabled = true; });
        $('btn-open').onclick = $('btn-import').onclick = null;
        $('btn-open').disabled = $('btn-import').disabled = true;
    }
})();
