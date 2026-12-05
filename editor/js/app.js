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

    // A message in the bar at the bottom; it fades after a while (errors stay longer).
    var statusTimer = null;
    E.status = function (msg, kind) {
        var f = $('status');
        f.textContent = msg;
        f.className = kind || '';
        clearTimeout(statusTimer);
        statusTimer = setTimeout(function () { f.textContent = ''; f.className = ''; }, kind === 'error' ? 15000 : 8000);
    };

    // ---- autosave ---------------------------------------------------------------
    // The project is kept in the browser's storage after every change, so closing
    // the page loses nothing. It is put back when the editor opens.
    var AUTOSAVE_KEY = 'c64-level-editor-autosave';
    var autosaveTimer = null, autosaveOk = true;
    function autosaveNow() {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
        try {
            localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ savedAt: Date.now(), dirty: dirty, project: E.project }));
            if (!autosaveOk) E.status('Your work is being kept in the browser again.', 'ok');
            autosaveOk = true;
        } catch (e) {
            if (autosaveOk) E.status('The browser would not keep a copy of your work (' + e.name + '). Save the project to a file.', 'error');
            autosaveOk = false;
        }
    }
    function scheduleAutosave() {
        if (!autosaveTimer) autosaveTimer = setTimeout(autosaveNow, 400);
    }
    function readAutosave() {
        try {
            var s = JSON.parse(localStorage.getItem(AUTOSAVE_KEY));
            if (s && s.project && s.project.map && LevelIO.check(s.project).errors.length === 0) return s;
        } catch (e) { /* nothing kept, or unreadable: start fresh */ }
        return null;
    }

    function markDirty() {
        dirty = true;
        showTitle();
        scheduleAutosave();
    }
    function showTitle() {
        document.title = (dirty ? '• ' : '') + (E.project && E.project.name || 'level') + ' - C64 Level Editor';
    }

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
        markDirty();
        version++;
        if (what === 'colours' || what === 'tiles' || what === 'sprites') MapEditor.rebuild();
        TileEditor.refresh(true);
        SpriteEditor.refresh();
        SettingsEditor.refresh();
        refreshOverview();
    };
    function step(from, to, verb) {
        var s = from.pop();
        if (!s) return;
        to.push({ label: s.label, state: JSON.stringify(E.project) });
        E.project = JSON.parse(s.state);
        markDirty();
        version++;
        $('name').value = E.project.name || '';
        MapEditor.load(E.project, true);
        TileEditor.load(E.project);
        SpriteEditor.load(E.project);
        SettingsEditor.load(E.project);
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

    // ---- playing ------------------------------------------------------------------
    // Builds the game and runs it in VICE (through the helper that editor.bat starts).
    // at: {x, y} to start the player there instead (the level itself is not changed).
    var KEYS = 'A / D run, W or Space jump (or a joystick in port 2).';
    var playing = false;
    E.play = function (at) {
        if (playing) return;
        var p = E.project;
        if (at) {
            p = JSON.parse(JSON.stringify(p));
            p.start = { x: at.x, y: at.y };
            var inWall = MapOps.placementWarnings(p).filter(function (w) { return /player starts/.test(w); });
            if (inWall.length) { E.status("Can't start there: it is inside a solid tile. Pick a spot with room for the player.", 'error'); return; }
        }
        var game;
        try { game = LevelIO.buildGame(engine, LevelIO.exportLevel(p)); }
        catch (e) { E.status(e.message, 'error'); return; }
        var where = at ? ' from column ' + at.x + ', row ' + at.y : '';
        if (!ViceLink.available()) {
            download(fileBase() + '.prg', game);
            E.status('Saved ' + fileBase() + '.prg' + where + ': drop it onto VICE to play. To play in VICE with one click, ' +
                'start the editor with editor.bat (in the project folder).', 'ok');
            return;
        }
        playing = true;
        $('btn-play').disabled = true;
        E.status('Starting VICE…');
        ViceLink.play(game).then(function (r) {
            if (r.ok) E.status('Playing "' + (E.project.name || 'level') + '"' + where + ' in VICE. ' + KEYS, 'ok');
            else E.status(r.error || 'VICE did not start.', 'error');
        }, function (e) {
            E.status(e.message, 'error');
        }).then(function () {
            playing = false;
            $('btn-play').disabled = false;
        });
    };

    // wasDirty: the project has changes not saved to a file (a restored autosave)
    function setProject(p, msg, wasDirty) {
        E.project = p;
        dirty = !!wasDirty;
        showTitle();
        autosaveNow();
        undoStack = []; redoStack = [];
        showUndo();
        $('name').value = p.name || '';
        version++;
        MapEditor.load(p, false);
        TileEditor.load(p);
        SpriteEditor.load(p);
        SettingsEditor.load(p);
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

    // A new level: the example's tiles, sprites and settings with an empty map:
    // sky, and ground along the bottom (grass on dirt). No enemies.
    function newLevel() {
        if (!window.EXAMPLE_LEVEL_B64 || !confirmDiscard()) return;
        var p = LevelIO.importLevel(b64bytes(window.EXAMPLE_LEVEL_B64), 'New level');
        var w = p.map.width, h = p.map.height;
        p.map.rows = [];
        for (var y = 0; y < h; y++) p.map.rows.push(new Array(w).fill(y === h - 3 ? 2 : y > h - 3 ? 3 : 0));
        p.objects = [];
        p.start = { x: 2, y: h - 4 };
        setProject(p, 'A new level: draw the map, then add enemies with the Enemies tool.');
    }

    function confirmDiscard() {
        return !dirty || confirm('Your changes to "' + E.project.name + '" are not saved to a file. ' +
            'Opening another level replaces them. Open it anyway?');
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
        res.warnings = res.warnings.concat(MapOps.placementWarnings(E.project), SettingsOps.physicsWarnings(E.project));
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

    function refreshOverview() {
        showColours(); showCounts(); showChecks();
    }

    // ---- buttons and keys -----------------------------------------------------
    function saveProject() {
        download(fileBase() + '.c64proj', Project.save(E.project), 'application/json');
        dirty = false;
        showTitle();
        autosaveNow();
        E.status('Saved ' + fileBase() + '.c64proj (look in your Downloads folder).', 'ok');
    }

    function wire() {
        $('btn-new').onclick = newLevel;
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
        $('btn-save').onclick = saveProject;
        $('btn-play').onclick = function () { E.play(); };
        $('btn-play').title = ViceLink.available() ? 'Play the level in VICE (F9)' :
            'Play the level (F9). Opened from the folder, this saves the game file; start the editor with editor.bat to play in VICE with one click.';
        // Packing (a choice kept in this browser, on unless switched off) makes exports load faster.
        try { $('pack').checked = localStorage.getItem('c64-level-editor-pack') !== 'off'; } catch (e) { /* fine */ }
        $('pack').onchange = function () {
            try { localStorage.setItem('c64-level-editor-pack', this.checked ? 'on' : 'off'); } catch (e) { /* fine */ }
        };
        // The game to export, packed if chosen: { prg, note }
        function exportedGame() {
            var game = LevelIO.buildGame(engine, LevelIO.exportLevel(E.project));
            if (!$('pack').checked) return { prg: game, note: game.length + ' bytes' };
            var packed = Pack.pack(game);
            return { prg: packed, note: 'packed: ' + packed.length + ' bytes instead of ' + game.length };
        }
        $('btn-game').onclick = function () {
            try {
                var g = exportedGame();
                download(fileBase() + '.prg', g.prg);
                E.status('Exported ' + fileBase() + '.prg (' + g.note + '). Drop it onto VICE to play.', 'ok');
            } catch (e) { E.status(e.message, 'error'); }
        };
        $('btn-disk').onclick = function () {
            try {
                var name = E.project.name || 'game', g = exportedGame();
                var disk = D64.make(name, name, g.prg);
                download(fileBase() + '.d64', disk);
                var file = String.fromCharCode.apply(null, D64.petscii(name, 16).filter(function (c) { return c !== 0xa0; }));
                E.status('Exported ' + fileBase() + '.d64, a 1541 disk holding the game (' + g.note + ', ' + Math.ceil(g.prg.length / 254) +
                    ' blocks). On a C64: LOAD"' + file + '",8 then RUN (or LOAD"*",8 and RUN). In VICE, drop the disk onto the window.', 'ok');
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
        $('btn-help').onclick = function () { Help.toggle(); };
        $('name').oninput = function () { E.project.name = this.value; markDirty(); };
        document.addEventListener('keydown', function (e) {
            var k = e.key.toLowerCase();
            if ((e.ctrlKey || e.metaKey) && k === 's') { saveProject(); e.preventDefault(); return; }
            if (k === 'escape' && Help.isOpen()) { Help.toggle(false); e.preventDefault(); return; }
            if (k === 'f1') { Help.toggle(); e.preventDefault(); return; }
            if (k === 'f9' && !Help.isOpen()) {
                E.play(e.shiftKey && view === 'map' ? MapEditor.hoverCell() || undefined : undefined);
                e.preventDefault(); return;
            }
            var tag = (e.target.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'select' || tag === 'textarea' || Help.isOpen()) return;
            if ((e.ctrlKey || e.metaKey) && k === 'z' && !e.shiftKey) { E.undo(); e.preventDefault(); }
            else if ((e.ctrlKey || e.metaKey) && (k === 'y' || (k === 'z' && e.shiftKey))) { E.redo(); e.preventDefault(); }
            else if (!e.ctrlKey && !e.metaKey && !e.altKey && ({ map: MapEditor, tiles: TileEditor, sprites: SpriteEditor, settings: SettingsEditor })[view].key(k)) e.preventDefault();
        });
        // Work is kept in the browser after every change; warn only if that failed.
        window.addEventListener('beforeunload', function (e) {
            if (autosaveTimer) autosaveNow();
            if (dirty && !autosaveOk) { e.preventDefault(); e.returnValue = ''; }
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
        $('view-sprites').hidden = name !== 'sprites';
        if (name === 'sprites') SpriteEditor.refresh();
        $('view-settings').hidden = name !== 'settings';
        if (name === 'settings') SettingsEditor.refresh();
        if (name === 'tiles') TileEditor.select(MapEditor.currentTile());
    };

    function start() {
        buildColourControls();
        document.querySelectorAll('.tabs [data-view]').forEach(function (b) {
            b.onclick = function () { E.showView(b.dataset.view); };
        });
        MapEditor.init(E);
        TileEditor.init(E);
        SpriteEditor.init(E);
        SettingsEditor.init(E);
        wire();
        showUndo();
        var kept = readAutosave();
        if (kept) {
            var when = new Date(kept.savedAt);
            setProject(kept.project, 'Welcome back: "' + (kept.project.name || 'level') + '" is as you left it (' +
                when.toLocaleDateString() + ' ' + when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ').', kept.dirty);
            if (!engine) E.status('The engine is missing: run .\\build.ps1 once, then reload this page.', 'error');
        } else if (window.EXAMPLE_LEVEL_B64) {
            openExample();
            if (!engine) E.status('The engine is missing: run .\\build.ps1 once, then reload this page.', 'error');
            else if (!localStorage.getItem('c64-level-editor-seen-help')) {
                try { localStorage.setItem('c64-level-editor-seen-help', '1'); } catch (e) { /* fine */ }
                Help.toggle(true);
            }
        } else {
            document.querySelector('.work').innerHTML =
                '<p class="hint" style="margin-top:20px">Run <b>.\\build.ps1</b> in the project folder once, then reload this page. ' +
                'It makes editor\\generated\\, which holds the engine and the example level.</p>';
            E.status('The engine and the example level are missing.', 'error');
            ['btn-new', 'btn-example', 'btn-open', 'btn-import', 'btn-save', 'btn-play', 'btn-game', 'btn-disk', 'btn-level'].forEach(function (id) { $(id).disabled = true; });
        }
    }

    E.start = start;
    return E;
})();
