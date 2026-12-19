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
            if (s && s.project && s.project.map) {
                Levels.adopt(s.project);
                if (LevelIO.check(s.project).errors.length === 0) return s;
            }
        } catch (e) { /* nothing kept, or unreadable: start fresh */ }
        return null;
    }

    function markDirty() {
        dirty = true;
        showTitle();
        scheduleAutosave();
    }
    function showTitle() {
        document.title = (dirty ? '• ' : '') + (E.project && E.project.name || 'game') + ' - Breadbin';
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
        var lv = E.project.level;
        E.project = JSON.parse(s.state);
        markDirty();
        version++;
        $('name').value = E.project.name || '';
        showLevels();
        MapEditor.load(E.project, E.project.level === lv);    // (another level: start at its top-left)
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
    E.download = download;

    function fileBase() {
        return (E.project.name || 'game').trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-') || 'game';
    }

    // ---- the game's files -------------------------------------------------------
    // The game file (the engine and a level; 'packed' to pack it) and, for a game
    // of several levels, every level as a file of its own ("LEVEL 01" ...) that
    // the game loads from the disk. first: the level in the game file (index),
    // with opts for LevelIO.exportLevel. separate: for a disk or a cartridge, where
    // the title picture's bitmap is a file of its own ("TITLE"), loaded at the start;
    // a game file alone holds the whole picture, or none if the level is too big for
    // it (dropped). Returns { prg, note, levels: [prg, ...], title, dropped }.
    function gameFiles(first, opts, packed, separate) {
        var p = E.project, levels = [], title = null, dropped = false, view = Levels.view(p, first);
        var o = Object.assign({}, opts), pic = p.picture && !o.play;
        if (separate && pic) { o.picFile = true; title = LevelIO.titleFile(p); }
        var block = LevelIO.exportLevel(view, o);
        if (!separate && pic && LevelIO.fit(engine, block).errors.length) {
            var without = LevelIO.exportLevel(view, Object.assign({}, o, { picture: false }));
            if (!LevelIO.fit(engine, without).errors.length) { block = without; dropped = true; }
        }
        var game = LevelIO.buildGame(engine, block);
        if (p.levels.length > 1)
            levels = Levels.exportAll(p).map(function (b) { return LevelIO.levelFile(engine, b); });
        if (!packed) return { prg: game, note: game.length + ' bytes', levels: levels, title: title, dropped: dropped };
        var pk = Pack.pack(game);
        return { prg: pk, note: 'packed: ' + pk.length + ' bytes instead of ' + game.length, levels: levels, title: title, dropped: dropped };
    }
    // A disk holding the game file first (so LOAD"*",8 finds it), then the title
    // picture's bitmap and the levels
    function gameDisk(g) {
        var name = E.project.name || 'game', files = [{ name: name, data: g.prg }];
        if (g.title) files.push({ name: LF.TITLE_FILE, data: g.title });
        g.levels.forEach(function (f, i) { files.push({ name: LevelIO.levelFileName(i + 1), data: f }); });
        return D64.make(name, files);
    }
    // An EasyFlash cartridge: the game file, then the levels (the same files as on a disk)
    function gameCartridge(g) {
        return CRT.make(E.project.name || 'game', [g.prg].concat(g.levels), g.title);
    }

    // ---- playing ------------------------------------------------------------------
    // Builds the game and runs it in VICE (through the helper that editor.bat starts),
    // starting at once on the level being edited (no title screen). In a game of
    // several levels the next ones load from a disk, so VICE gets a disk.
    // at: {x, y} to start the player there instead (the level itself is not changed).
    var KEYS = 'A / D run, W or Space jump (or a joystick in port 2).';
    var playing = false;
    E.play = function (at) {
        if (playing) return;
        var p = E.project;
        if (at) {
            var t = Object.assign({}, p, { start: { x: at.x, y: at.y } });     // (read only)
            var inWall = MapOps.placementWarnings(t).filter(function (w) { return /player starts/.test(w); });
            if (inWall.length) { E.status("Can't start there: it is inside a solid tile. Pick a spot with room for the player.", 'error'); return; }
        }
        var g, file, several = p.levels.length > 1;
        try {
            g = gameFiles(p.level, { play: true, start: at });
            file = several ? gameDisk(g) : g.prg;
        } catch (e) { E.status(e.message, 'error'); return; }
        var where = (several ? ' level ' + (p.level + 1) : '') + (at ? ' from column ' + at.x + ', row ' + at.y : '');
        if (!ViceLink.available()) {
            var fn = fileBase() + (several ? '.d64' : '.prg');
            download(fn, file);
            E.status('Saved ' + fn + where + ': drop it onto VICE to play. To play in VICE with one click, ' +
                'start the editor with editor.bat (in the project folder).', 'ok');
            return;
        }
        playing = true;
        $('btn-play').disabled = true;
        E.status('Starting VICE…');
        ViceLink.play(file).then(function (r) {
            if (r.ok) E.status('Playing "' + (E.project.name || 'game') + '"' + where + ' in VICE. ' + KEYS, 'ok');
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
        E.project = Levels.adopt(p);
        dirty = !!wasDirty;
        showTitle();
        autosaveNow();
        undoStack = []; redoStack = [];
        showUndo();
        $('name').value = p.name || '';
        version++;
        showLevels();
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

    // A new game: the example's tiles, sprites and settings, and one level with an
    // empty map: sky, and ground along the bottom (grass on dirt). No enemies.
    function newGame() {
        if (!window.EXAMPLE_LEVEL_B64 || !confirmDiscard()) return;
        var p = LevelIO.importLevel(b64bytes(window.EXAMPLE_LEVEL_B64), 'New game');
        p.title = LF.titleText(p.name);
        var w = p.map.width, h = p.map.height;
        p.map.rows = [];
        for (var y = 0; y < h; y++) p.map.rows.push(new Array(w).fill(y === h - 3 ? 2 : y > h - 3 ? 3 : 0));
        p.objects = []; p.doors = []; p.rooms = [];
        p.start = { x: 2, y: h - 4 };
        setProject(p, 'A new game: draw the map, then add enemies with the Enemies tool. Add levels in the Levels panel.');
    }

    function confirmDiscard() {
        return !dirty || confirm('Your changes to "' + E.project.name + '" are not saved to a file. ' +
            'Opening another game replaces them. Open it anyway?');
    }

    // ---- levels ---------------------------------------------------------------
    function showLevels() {
        var p = E.project, list = $('level-list');
        list.innerHTML = '';
        p.levels.forEach(function (L, i) {
            var o = document.createElement('option');
            o.value = i;
            o.textContent = (i + 1) + '. ' + L.name;
            list.appendChild(o);
        });
        list.value = p.level;
        list.size = Math.max(2, Math.min(8, p.levels.length));
        if (document.activeElement !== $('level-name')) $('level-name').value = p.levels[p.level].name;
        $('lv-del').disabled = p.levels.length < 2;
        $('lv-up').disabled = p.level === 0;
        $('lv-down').disabled = p.level === p.levels.length - 1;
        $('lv-add').disabled = $('lv-dup').disabled = p.levels.length >= LF.MAX_LEVELS;
        // the tile sets, with the levels that use each
        var ts = $('tile-set');
        ts.innerHTML = '';
        p.tileSets.forEach(function (S, k) {
            var o = document.createElement('option'), u = Levels.setUsers(p, k).map(function (i) { return i + 1; });
            o.value = k;
            o.textContent = S.name + ' (level' + (u.length > 1 ? 's ' : ' ') + u.join(', ') + ')';
            ts.appendChild(o);
        });
        ts.value = p.tileSet;
        $('ts-own').disabled = Levels.setUsers(p, p.tileSet).length < 2 || p.tileSets.length >= Levels.MAX_SETS;
        if (document.activeElement !== $('tile-set-name')) $('tile-set-name').value = p.tileSets[p.tileSet].name;
    }
    // Shows level i (or the current one again, after a change to the list)
    function switchLevel(i) {
        if (i !== undefined) Levels.select(E.project, i);
        version++;
        showLevels();
        MapEditor.load(E.project, false);
        TileEditor.load(E.project);          // (another level may use another tile set)
        SettingsEditor.load(E.project);
        refreshOverview();
        scheduleAutosave();
    }
    // A change to the list of levels (undoable)
    function levelAction(label, fn) {
        E.before(label);
        try { fn(E.project); } catch (e) { E.nothingChanged(); E.status(e.message, 'error'); return; }
        markDirty();
        switchLevel();
    }
    function wireLevels() {
        $('level-list').onchange = function () { switchLevel(+this.value); };
        $('lv-add').onclick = function () { levelAction('Add a level', Levels.add); };
        $('lv-dup').onclick = function () { levelAction('Duplicate a level', Levels.duplicate); };
        $('lv-del').onclick = function () {
            var p = E.project;
            if (!confirm('Delete level ' + (p.level + 1) + ', "' + p.levels[p.level].name + '"? (Undo brings it back.)')) return;
            levelAction('Delete a level', Levels.remove);
        };
        $('lv-up').onclick = function () { levelAction('Move a level', function (p) { Levels.move(p, -1); }); };
        $('lv-down').onclick = function () { levelAction('Move a level', function (p) { Levels.move(p, 1); }); };
        var renaming = false;
        $('level-name').oninput = function () {
            if (!renaming) { E.before('Rename a level'); renaming = true; }
            E.project.levels[E.project.level].name = this.value;
            markDirty();
            showLevels();
        };
        $('level-name').onchange = function () {
            renaming = false;
            if (!this.value.trim()) { this.value = E.project.levels[E.project.level].name = 'Level ' + (E.project.level + 1); showLevels(); }
            refreshOverview();
        };
        // tile sets
        $('tile-set').onchange = function () {
            var k = +this.value, gone = [];
            E.before('Change the level\'s tile set');
            try { gone = Levels.useTileSet(E.project, k); } catch (e) {
                E.nothingChanged(); E.status(e.message, 'error'); showLevels(); return;
            }
            markDirty();
            switchLevel();
            E.status('This level now uses "' + E.project.tileSets[E.project.tileSet].name + '".' + (gone.length ?
                ' No level used "' + gone.join('", "') + '" any more, so it is gone (Undo brings it back).' : ''), 'ok');
        };
        $('ts-own').onclick = function () {
            var name;
            levelAction('Give the level its own tile set', function (p) { name = Levels.ownTileSet(p); });
            if (name) E.status('This level has its own tile set now, "' + name + '": changing its tiles changes no other level.', 'ok');
        };
        var renamingSet = false;
        $('tile-set-name').oninput = function () {
            if (!renamingSet) { E.before('Rename a tile set'); renamingSet = true; }
            Levels.renameTileSet(E.project, this.value);
            markDirty();
            showLevels();
        };
        $('tile-set-name').onchange = function () {
            renamingSet = false;
            if (!this.value.trim()) { Levels.renameTileSet(E.project, this.value = 'Tile set ' + (E.project.tileSet + 1)); showLevels(); }
        };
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
        ['player', 'Player colour'], ['sky', 'Upper background']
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
        // where the upper background ends
        var rl = document.createElement('label'), row = document.createElement('input');
        rl.textContent = 'ends at row (0: off)'; rl.htmlFor = 'sky-row';
        row.id = 'sky-row'; row.type = 'number'; row.min = 0; row.max = 255;
        row.title = 'The background has the upper colour down to this row of 8 x 8 characters (a tile is 2 rows). Fill that row with other colours.';
        row.addEventListener('change', function () {
            E.before('Change the upper background');
            E.project.colours.skyRow = Math.max(0, Math.min(255, Math.floor(+row.value) || 0));
            E.changed('colours');
        });
        box.appendChild(rl); box.appendChild(row);
    }

    function showColours() {
        $('sky-row').value = E.project.colours.skyRow || 0;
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
            ['Levels', p.levels.length + (p.levels.length > 1 ? ' (editing level ' + (p.level + 1) + ')' : '')],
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

    // Exports the levels to measure them and lists any problems.
    function showChecks() {
        var p = E.project, several = p.levels.length > 1;
        var res = Levels.check(p);
        p.levels.forEach(function (L, i) {
            var v = Levels.view(p, i), label = several && i !== p.level ? 'Level ' + (i + 1) + ' (' + L.name + '): ' : '';
            MapOps.placementWarnings(v).forEach(function (m) { res.warnings.push(label + m); });
        });
        res.warnings = res.warnings.concat(SettingsOps.physicsWarnings(p));
        var list = $('problems');
        list.innerHTML = '';
        var bar = $('gauge-bar'), text = $('gauge-text');
        var lv = null;
        if (!res.errors.length) lv = LevelIO.exportLevel(p, { music: false, picture: false });     // (the tune and picture go elsewhere)
        if (engine && lv !== null) {
            // the bar: whichever is fuller, the room after the engine or the map's room
            var f = LevelIO.fit(engine, lv), used = Math.max(f.before / f.room, f.map / f.mapMax);
            var pct = Math.min(100, used * 100);
            bar.style.width = pct + '%';
            bar.className = f.errors.length ? 'full' : pct > 90 ? 'near' : '';
            var what = several ? 'Level ' + (p.level + 1) : 'The level';
            text.textContent = f.errors.length ? what + ' ' + f.errors.join(' It ')
                : what + ' uses ' + f.before + ' of the ' + f.room + ' bytes free after the engine (' + (f.room - f.before) +
                  ' left); its map, characters and sprites ' + f.map + ' of ' + f.mapMax + ' bytes.';
            Levels.exportAll(p).forEach(function (b, i) {
                LevelIO.fit(engine, b).errors.forEach(function (m) {
                    res.errors.push((several ? 'Level ' + (i + 1) + ' (' + p.levels[i].name + ')' : 'The level') + ' ' + m);
                });
            });
            // the game file's level 1 carries the tune and the title picture: on a disk or a
            // cartridge the picture's bitmap is a file of its own; a game file alone (Export game)
            // holds all of it, or none if it doesn't fit
            if (p.picture) try {
                var one = several ? 'Level 1' : 'The level', v0 = Levels.view(p, 0);
                LevelIO.fit(engine, LevelIO.exportLevel(v0, { picFile: true })).errors.forEach(function (m) {
                    if (/title picture/.test(m)) res.errors.push(one + ' ' + m);
                });
                if (!res.errors.length && LevelIO.fit(engine, LevelIO.exportLevel(v0)).errors.length)
                    res.warnings.push(one + ' is too big to hold the whole title picture in one file: Export game makes a game without it ' +
                        '(Export disk and Export cartridge keep it, as a file of its own).');
            } catch (e) { /* (reported elsewhere) */ }
        } else {
            bar.style.width = '0';
            text.textContent = engine ? 'Fix the problems below to measure the level.'
                : 'The engine is missing: run .\\build.ps1 once to make editor\\generated\\engine.js.';
        }
        function add(cls, m) { var li = document.createElement('li'); li.className = cls; li.textContent = m; list.appendChild(li); }
        res.errors.forEach(function (m) { add('error', m); });
        res.warnings.forEach(function (m) { add('warning', m); });
        if (!res.errors.length && !res.warnings.length) add('ok', 'No problems found.');
        $('btn-game').disabled = $('btn-disk').disabled = $('btn-crt').disabled = !engine || res.errors.length > 0;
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
        $('btn-new').onclick = newGame;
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
        $('btn-play').title = ViceLink.available() ? 'Play the level being edited in VICE, starting at once (F9)' :
            'Play the level being edited (F9). Opened from the folder, this saves the game file; start the editor with editor.bat to play in VICE with one click.';
        // Packing (a choice kept in this browser, on unless switched off) makes exports load faster.
        try { $('pack').checked = localStorage.getItem('c64-level-editor-pack') !== 'off'; } catch (e) { /* fine */ }
        $('pack').onchange = function () {
            try { localStorage.setItem('c64-level-editor-pack', this.checked ? 'on' : 'off'); } catch (e) { /* fine */ }
        };
        // The game to export (from its title screen, level 1), packed if chosen
        function exportedGame(separate) { return gameFiles(0, {}, $('pack').checked, separate); }
        var DROPPED = ' It has no title picture: with it the level is too big for one file. Export disk or Export cartridge to have it, as a file of its own.';
        $('btn-game').onclick = function () {
            try {
                var g = exportedGame(), n = E.project.levels.length;
                download(fileBase() + '.prg', g.prg);
                if (n > 1) E.status('Exported ' + fileBase() + '.prg (' + g.note + '). It holds only level 1: the game loads its other ' +
                    (n - 1) + ' level' + (n > 2 ? 's' : '') + ' from a disk, so use Export disk to play them all.' + (g.dropped ? DROPPED : ''), 'ok');
                else E.status('Exported ' + fileBase() + '.prg (' + g.note + '). Drop it onto VICE to play.' + (g.dropped ? DROPPED : ''), 'ok');
            } catch (e) { E.status(e.message, 'error'); }
        };
        $('btn-disk').onclick = function () {
            try {
                var name = E.project.name || 'game', g = exportedGame(true);
                var disk = gameDisk(g), blocks = Math.ceil(g.prg.length / 254) + (g.title ? Math.ceil(g.title.length / 254) : 0);
                g.levels.forEach(function (f) { blocks += Math.ceil(f.length / 254); });
                download(fileBase() + '.d64', disk);
                var file = String.fromCharCode.apply(null, D64.petscii(name, 16).filter(function (c) { return c !== 0xa0; }));
                E.status('Exported ' + fileBase() + '.d64, a 1541 disk holding the game (' + g.note + ')' +
                    (g.levels.length ? ' and its ' + g.levels.length + ' levels' : '') + ', ' + blocks +
                    ' blocks. On a C64: LOAD"' + file + '",8 then RUN (or LOAD"*",8 and RUN). In VICE, drop the disk onto the window.', 'ok');
            } catch (e) { E.status(e.message, 'error'); }
        };
        // A cartridge holds the game unpacked: it is copied from the cartridge in a moment
        $('btn-crt').onclick = function () {
            try {
                var g = gameFiles(0, {}, false, true), crt = gameCartridge(g);
                download(fileBase() + '.crt', crt);
                E.status('Exported ' + fileBase() + '.crt, an EasyFlash cartridge holding the game' +
                    (g.levels.length ? ' and its ' + g.levels.length + ' levels' : '') + ' (' + Math.round(crt.length / 1024) +
                    ' KB). In VICE, drop it onto the window (or File, Attach cartridge image, CRT). On a real C64: an Ultimate 64, ' +
                    'Kung Fu Flash or EasyFlash (written with EasyProg).', 'ok');
            } catch (e) { E.status(e.message, 'error'); }
        };
        $('btn-level').onclick = function () {
            try {
                var lvl = LevelIO.exportLevel(E.project), n = E.project.levels.length;
                var fn = fileBase() + (n > 1 ? '-level' + (E.project.level + 1) : '') + '.bin';
                download(fn, lvl);
                E.status('Exported ' + fn + ' (' + lvl.length + ' bytes).', 'ok');
            } catch (e) { E.status(e.message, 'error'); }
        };
        $('btn-undo').onclick = E.undo;
        $('btn-redo').onclick = E.redo;
        $('btn-help').onclick = function () { Help.toggle(); };
        $('name').oninput = function () {
            E.project.name = this.value;
            E.project.title = LF.titleText(this.value);
            markDirty();
        };
        wireLevels();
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
            ['btn-new', 'btn-example', 'btn-open', 'btn-import', 'btn-save', 'btn-play', 'btn-game', 'btn-disk', 'btn-crt', 'btn-level'].forEach(function (id) { $(id).disabled = true; });
        }
    }

    E.start = start;
    return E;
})();
