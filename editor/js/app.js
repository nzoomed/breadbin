// app.js - the editor page: opening, saving, exporting, undo, and the level overview.
// The parts that edit things (mapeditor.js, ...) use the Editor object below.
var Editor = (function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var dirty = false;
    var undoStack = [], redoStack = [];
    var UNDO_LIMIT = 200;

    var E = { project: null };

    function b64bytes(s) {
        var bin = atob(s), b = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
        return b;
    }
    var engine = window.ENGINE_PRG_B64 ? b64bytes(window.ENGINE_PRG_B64) : null;

    E.status = function (msg, kind) {
        var f = $('status');
        f.textContent = msg;
        f.className = kind || '';
    };

    // ---- undo -----------------------------------------------------------------
    // Call before changing the project; label says what the change is.
    E.before = function (label) {
        undoStack.push({ label: label, state: JSON.stringify(E.project) });
        if (undoStack.length > UNDO_LIMIT) undoStack.shift();
        redoStack = [];
        showUndo();
    };
    // Call when a change started with before() turned out to change nothing.
    E.nothingChanged = function () {
        undoStack.pop();
        showUndo();
    };
    // Call after changing the project. what: 'map', 'colours', ... (what to redraw)
    var version = 0;
    E.version = function () { return version; };   // counts changes, so views can tell they're stale
    E.changed = function (what) {
        dirty = true;
        version++;
        if (what === 'colours' || what === 'tiles') MapEditor.rebuild();
        TileEditor.refresh(true);
        refreshOverview();
    };
    function step(from, to, verb) {
        var s = from.pop();
        if (!s) return;
        to.push({ label: s.label, state: JSON.stringify(E.project) });
        E.project = JSON.parse(s.state);
        dirty = true;
        version++;
        $('name').value = E.project.name || '';
        MapEditor.load(E.project, true);
        TileEditor.load(E.project);
        refreshOverview();
        showUndo();
        E.status(verb + ': ' + s.label + '.', 'ok');
    }
    E.undo = function () { step(undoStack, redoStack, 'Undone'); };
    E.redo = function () { step(redoStack, undoStack, 'Redone'); };
    function showUndo() {
        var u = undoStack[undoStack.length - 1], r = redoStack[redoStack.length - 1];
        $('btn-undo').disabled = !u;
        $('btn-redo').disabled = !r;
        $('btn-undo').title = u ? 'Undo ' + u.label.toLowerCase() + ' (Ctrl+Z)' : 'Nothing to undo';
        $('btn-redo').title = r ? 'Redo ' + r.label.toLowerCase() + ' (Ctrl+Y)' : 'Nothing to redo';
    }

    // ---- files ----------------------------------------------------------------
    function download(filename, data, type) {
        var url = URL.createObjectURL(new Blob([data], { type: type || 'application/octet-stream' }));
        var a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    function fileBase() {
        return (E.project.name || 'level').trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-') || 'level';
    }

    function setProject(p, msg) {
        E.project = p;
        dirty = false;
        undoStack = []; redoStack = [];
        showUndo();
        $('name').value = p.name || '';
        version++;
        MapEditor.load(p, false);
        TileEditor.load(p);
        refreshOverview();
        E.status(msg, 'ok');
    }

    function openExample() {
        if (!window.EXAMPLE_LEVEL_B64) {
            E.status('The example level is missing: run .\\build.ps1 once to make editor\\generated\\example.js.', 'error');
            return;
        }
        if (!confirmDiscard()) return;
        setProject(LevelIO.importLevel(b64bytes(window.EXAMPLE_LEVEL_B64), 'Test level'), 'Opened the example level.');
    }

    function confirmDiscard() {
        return !dirty || confirm('Your changes to "' + E.project.name + '" are not saved. Open another level anyway?');
    }

    function readFile(input, asText, then) {
        var f = input.files[0];
        input.value = '';
        if (!f) return;
        var r = new FileReader();
        r.onload = function () {
            try { then(r.result, f.name); } catch (e) { E.status(e.message, 'error'); }
        };
        r.onerror = function () { E.status('Could not read ' + f.name + '.', 'error'); };
        if (asText) r.readAsText(f); else r.readAsArrayBuffer(f);
    }

    // ---- overview -------------------------------------------------------------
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
                E.before('Change ' + f[1].toLowerCase());
                E.project.colours[f[0]] = +sel.value;
                E.changed('colours');
            });
            box.appendChild(label); box.appendChild(sel);
        });
    }

    function showColours() {
        COLOUR_FIELDS.forEach(function (f) {
            var sel = $('col-' + f[0]), c = E.project.colours[f[0]];
            sel.value = c;
            sel.style.backgroundImage = 'linear-gradient(' + C64.css(c) + ',' + C64.css(c) + ')';
        });
    }

    function showCounts() {
        var p = E.project;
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
        var res = LevelIO.check(E.project);
        res.warnings = res.warnings.concat(MapOps.placementWarnings(E.project));
        var list = $('problems');
        list.innerHTML = '';
        var bar = $('gauge-bar'), text = $('gauge-text');
        var size = null;
        if (!res.errors.length) size = LevelIO.exportLevel(E.project).length;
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

    function showSprites() {
        var box = $('sprites'), p = E.project;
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

    function refreshOverview() {
        showColours(); showCounts(); showChecks(); showSprites();
    }

    // ---- buttons and keys -----------------------------------------------------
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
            download(fileBase() + '.c64proj', Project.save(E.project), 'application/json');
            dirty = false;
            E.status('Saved ' + fileBase() + '.c64proj (look in your Downloads folder).', 'ok');
        };
        $('btn-game').onclick = function () {
            try {
                var game = LevelIO.buildGame(engine, LevelIO.exportLevel(E.project));
                download(fileBase() + '.prg', game);
                E.status('Exported ' + fileBase() + '.prg (' + game.length + ' bytes). Drop it onto VICE to play.', 'ok');
            } catch (e) { E.status(e.message, 'error'); }
        };
        $('btn-level').onclick = function () {
            try {
                var lvl = LevelIO.exportLevel(E.project);
                download(fileBase() + '.bin', lvl);
                E.status('Exported ' + fileBase() + '.bin (' + lvl.length + ' bytes).', 'ok');
            } catch (e) { E.status(e.message, 'error'); }
        };
        $('btn-undo').onclick = E.undo;
        $('btn-redo').onclick = E.redo;
        $('name').oninput = function () { E.project.name = this.value; dirty = true; };
        document.addEventListener('keydown', function (e) {
            var tag = (e.target.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
            var k = e.key.toLowerCase();
            if ((e.ctrlKey || e.metaKey) && k === 'z' && !e.shiftKey) { E.undo(); e.preventDefault(); }
            else if ((e.ctrlKey || e.metaKey) && (k === 'y' || (k === 'z' && e.shiftKey))) { E.redo(); e.preventDefault(); }
            else if (!e.ctrlKey && !e.metaKey && !e.altKey && (view === 'map' ? MapEditor : TileEditor).key(k)) e.preventDefault();
        });
        window.addEventListener('beforeunload', function (e) {
            if (dirty) { e.preventDefault(); e.returnValue = ''; }
        });
    }

    // ---- views (tabs) -----------------------------------------------------------
    var view = 'map';
    E.showView = function (name) {
        view = name;
        document.querySelectorAll('.tabs [data-view]').forEach(function (b) {
            b.classList.toggle('selected', b.dataset.view === name);
        });
        $('view-map').hidden = name !== 'map';
        $('view-tiles').hidden = name !== 'tiles';
        if (name === 'tiles') TileEditor.select(MapEditor.currentTile());
    };

    function start() {
        buildColourControls();
        document.querySelectorAll('.tabs [data-view]').forEach(function (b) {
            b.onclick = function () { E.showView(b.dataset.view); };
        });
        MapEditor.init(E);
        TileEditor.init(E);
        wire();
        showUndo();
        if (window.EXAMPLE_LEVEL_B64) {
            openExample();
            if (!engine) E.status('The engine is missing: run .\\build.ps1 once, then reload this page.', 'error');
        } else {
            document.querySelector('.work').innerHTML =
                '<p class="hint" style="margin-top:20px">Run <b>.\\build.ps1</b> in the project folder once, then reload this page. ' +
                'It makes editor\\generated\\, which holds the engine and the example level.</p>';
            E.status('The engine and the example level are missing.', 'error');
            ['btn-example', 'btn-open', 'btn-import', 'btn-save', 'btn-game', 'btn-level'].forEach(function (id) { $(id).disabled = true; });
        }
    }

    E.start = start;
    return E;
})();
