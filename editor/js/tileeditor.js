// tileeditor.js - drawing tiles: pixels, cell colours, behaviour, animation.
var TileEditor = (function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var E = null, p = null;
    var tile = 0, frame = 0, pen = 3;
    var S = 24;                 // screen pixels per C64 pixel in the big canvas
    var stroke = null;          // while drawing: {changed, warned}
    var hover = null;           // {k, x, y}
    var previewTimer = null, previewTick = 0, previewFrame = 0;

    var PENS = [
        { name: 'Background', key: '1' },
        { name: 'Shared colour 1', key: '2' },
        { name: 'Shared colour 2', key: '3' },
        { name: 'Cell colour', key: '4' }
    ];
    // the cell behaviours: BlockOps.BEHAVIOURS (empty, solid, platform, coin, pickups, blocks, goal)

    function visible() { return !$('view-tiles').hidden; }

    function init(editor) {
        E = editor;
        var c = $('tile-canvas');
        c.addEventListener('mousedown', down);
        c.addEventListener('mousemove', move);
        c.addEventListener('mouseleave', function () { hover = null; drawBig(); showInfo(); });
        c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        window.addEventListener('mouseup', up);
        $('tl-new').onclick = function () { act('New tile', function () { select(TileOps.addTile(p)); }); };
        $('tl-dup').onclick = function () { act('Duplicate tile', function () { select(TileOps.duplicateTile(p, tile)); }); };
        $('tl-del').onclick = deleteTile;
        var pens = $('pens');
        PENS.forEach(function (pd, i) {
            var b = document.createElement('button');
            b.className = 'pen';
            b.title = pd.name + ' (' + pd.key + ')' + (i ? '' : ' - the right mouse button always draws this');
            b.innerHTML = '<span class="sw"></span><span class="nm"></span>';
            b.onclick = function () { setPen(i); };
            pens.appendChild(b);
        });
        setInterval(animatePreview, 20);
    }

    function load(project) {
        p = project;
        if (tile >= p.tiles.length) tile = 0;
        frame = Math.min(frame, TileOps.frameCount(p, tile) - 1);
        refresh(true);
    }

    function select(i) {
        tile = i;
        frame = 0;
        MapEditor.selectTile(i, true);
        refresh(true);
    }
    function current() { return tile; }

    // Runs a change to the project with undo, then tidies the characters.
    function act(label, f) {
        E.before(label);
        try {
            f();
            TileOps.tidy(p);
            E.changed('tiles');
        } catch (e) {
            E.nothingChanged();
            E.status(e.message, 'error');
        }
    }

    // where a tile's uses are counted
    function where() {
        return p.levels && Levels.setUsers(p, p.tileSet || 0).length > 1 ? 'on the maps of the levels with this tile set' : 'on the map';
    }
    function deleteTile() {
        if (p.tiles.length <= 1) { E.status('A level needs at least one tile.', 'error'); return; }
        var uses = TileOps.tileUses(p, tile), repl = tile === 0 ? 1 : 0;
        if (uses && !confirm('Tile ' + tile + ' is used ' + uses + ' times ' + where() + '. Delete it and put tile ' + repl +
            ' there instead?')) return;
        var t = tile;
        act('Delete tile', function () {
            TileOps.deleteTile(p, t, repl);
            tile = Math.min(t, p.tiles.length - 1);
            MapEditor.selectTile(tile, true);
        });
    }

    function setPen(i) {
        pen = i;
        var bs = $('pens').children;
        for (var k = 0; k < bs.length; k++) bs[k].classList.toggle('selected', k === i);
    }

    function key(k) {
        for (var i = 0; i < PENS.length; i++) if (PENS[i].key === k) { setPen(i); return true; }
        return false;
    }

    // ---- drawing --------------------------------------------------------------
    function cellPixel(e) {
        var r = $('tile-canvas').getBoundingClientRect();
        var px = Math.floor((e.clientX - r.left) / (r.width / 16)), py = Math.floor((e.clientY - r.top) / (r.height / 16));
        if (px < 0 || py < 0 || px > 15 || py > 15) return null;
        return { k: (py >> 3) * 2 + (px >> 3), x: px & 7, y: py & 7 };
    }

    function plot(c, which) {
        var why = TileOps.setPixel(p, tile, c.k, frame, c.x, c.y, which);
        if (why) {
            if (!stroke.warned) E.status(why, 'error');
            stroke.warned = true;
        } else {
            stroke.changed = true;
        }
    }

    function down(e) {
        var c = cellPixel(e);
        if (!c || stroke) return;
        e.preventDefault();
        E.before('Draw tile ' + tile);
        stroke = { changed: false, warned: false, pen: e.button === 2 ? 0 : pen };
        try { plot(c, stroke.pen); } catch (err) { E.status(err.message, 'error'); }
        drawBig();
    }

    function move(e) {
        var c = cellPixel(e);
        hover = c;
        if (stroke && c) {
            try { plot(c, stroke.pen); } catch (err) { E.status(err.message, 'error'); }
        }
        drawBig();
        showInfo();
    }

    function up() {
        if (!stroke) return;
        var s = stroke;
        stroke = null;
        if (s.changed) {
            TileOps.tidy(p);
            E.changed('tiles');
        } else {
            E.nothingChanged();
        }
    }

    // ---- showing --------------------------------------------------------------
    // 16x16 colour numbers of the tile in a frame.
    function pixels(t, f) {
        var px = new Array(256), tl = p.tiles[t];
        for (var k = 0; k < 4; k++) {
            var cp = Render.charPixels(TileOps.cellBytes(p, t, k, f), tl.colours[k], p.colours);
            var ox = (k & 1) * 8, oy = (k >> 1) * 8;
            for (var i = 0; i < 64; i++) px[(oy + (i >> 3)) * 16 + ox + (i & 7)] = cp[i];
        }
        return px;
    }

    function paintSmall(canvas, t, f) {
        canvas.width = 16; canvas.height = 16;
        var ctx = canvas.getContext('2d'), img = ctx.createImageData(16, 16), px = pixels(t, f);
        for (var i = 0; i < 256; i++) {
            var v = C64.rgb[px[i]];
            img.data[i * 4] = v[0]; img.data[i * 4 + 1] = v[1]; img.data[i * 4 + 2] = v[2]; img.data[i * 4 + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
    }

    function drawBig() {
        if (!p) return;
        var c = $('tile-canvas'), ctx = c.getContext('2d'), px = pixels(tile, frame), tl = p.tiles[tile];
        for (var i = 0; i < 256; i++) {
            ctx.fillStyle = C64.css(px[i]);
            ctx.fillRect((i & 15) * S, (i >> 4) * S, S, S);
        }
        // pixel grid: multicolour pixels are 2 wide
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var k = 0; k < 4; k++) {
            var ox = (k & 1) * 8, oy = (k >> 1) * 8, step = (tl.colours[k] & 8) ? 2 : 1;
            for (var x = step; x < 8; x += step) { ctx.moveTo((ox + x) * S + 0.5, oy * S); ctx.lineTo((ox + x) * S + 0.5, (oy + 8) * S); }
            for (var y = 1; y < 8; y++) { ctx.moveTo(ox * S, (oy + y) * S + 0.5); ctx.lineTo((ox + 8) * S, (oy + y) * S + 0.5); }
        }
        ctx.stroke();
        // the four 8x8 cells
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(8 * S, 0); ctx.lineTo(8 * S, 16 * S);
        ctx.moveTo(0, 8 * S); ctx.lineTo(16 * S, 8 * S);
        ctx.stroke();
        if (hover) {
            var hx = ((hover.k & 1) * 8 + ((tl.colours[hover.k] & 8) ? hover.x & 6 : hover.x)) * S;
            var hy = ((hover.k >> 1) * 8 + hover.y) * S;
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.strokeRect(hx + 1, hy + 1, ((tl.colours[hover.k] & 8) ? 2 : 1) * S - 2, S - 2);
        }
    }

    function attrWord(a) { return BlockOps.word(a); }

    function showInfo() {
        var el = $('tile-info');
        if (!hover) { el.textContent = 'Left button draws with the chosen colour; right button draws the background.'; return; }
        var tl = p.tiles[tile], k = hover.k, ch = tl.chars[k];
        var a = TileOps.animOf(p, ch);
        el.textContent = 'Cell ' + TileOps.CELL_NAMES[k] + ': ' + ((tl.colours[k] & 8) ? 'multicolour' : 'hires') + ', ' +
            C64.names[tl.colours[k] & 7] + ', ' + attrWord(p.charAttr[ch]) + ' - character ' + ch +
            (a >= 0 ? ' (animated)' : '');
    }

    function showList() {
        var box = $('tl-grid');
        box.innerHTML = '';
        p.tiles.forEach(function (t, i) {
            var b = document.createElement('button');
            b.className = 'tile' + (i === tile ? ' selected' : '');
            b.title = 'Tile ' + i + ': ' + MapOps.tileWords(p, i);
            var c = document.createElement('canvas');
            paintSmall(c, i, 0);
            b.appendChild(c);
            var n = document.createElement('span');
            n.textContent = i;
            b.appendChild(n);
            if (TileOps.tileAnim(p, i) >= 0) {
                var tag = document.createElement('i');
                tag.textContent = 'anim';
                b.appendChild(tag);
            }
            b.onclick = function () { select(i); };
            box.appendChild(b);
        });
        $('tl-chars').textContent = p.tiles.length + ' tiles, ' + p.chars.length + ' of 256 characters. ' +
            'Tile ' + tile + ' is used ' + TileOps.tileUses(p, tile) + ' times ' + where() + '.';
        $('tl-del').disabled = p.tiles.length <= 1;
        $('tile-title').textContent = 'Tile ' + tile;
    }

    function showPens() {
        var bs = $('pens').children;
        var cols = [p.colours.background, p.colours.mc1, p.colours.mc2];
        for (var i = 0; i < 4; i++) {
            var sw = bs[i].querySelector('.sw'), nm = bs[i].querySelector('.nm');
            if (i < 3) {
                sw.style.background = C64.css(cols[i]);
                nm.textContent = PENS[i].name;
            } else {
                // the cell colours of this tile, side by side
                var cs = p.tiles[tile].colours.map(function (v) { return C64.css(v & 7); });
                sw.style.background = 'linear-gradient(90deg,' + cs[0] + ' 25%,' + cs[1] + ' 25% 50%,' + cs[2] + ' 50% 75%,' + cs[3] + ' 75%)';
                nm.textContent = PENS[i].name;
            }
            bs[i].classList.toggle('selected', i === pen);
        }
    }

    function showCells() {
        var box = $('cells');
        box.innerHTML = '';
        var tl = p.tiles[tile];
        for (var k = 0; k < 4; k++) (function (k) {
            var card = document.createElement('div');
            card.className = 'cell';
            var h = document.createElement('div');
            h.className = 'cell-name';
            h.textContent = TileOps.CELL_NAMES[k].replace(/^./, function (s) { return s.toUpperCase(); });
            card.appendChild(h);

            var sel = document.createElement('select');
            for (var c = 0; c < 8; c++) {
                var o = document.createElement('option');
                o.value = c; o.textContent = c + '  ' + C64.names[c];
                sel.appendChild(o);
            }
            sel.value = tl.colours[k] & 7;
            sel.className = 'swatch';
            sel.style.backgroundImage = 'linear-gradient(' + C64.css(tl.colours[k] & 7) + ',' + C64.css(tl.colours[k] & 7) + ')';
            sel.title = 'The colour of this cell (the C64 allows the first 8 colours here)';
            sel.onchange = function () {
                act('Change cell colour', function () { TileOps.setCellColour(p, tile, k, (tl.colours[k] & 8) | +sel.value); });
            };
            card.appendChild(sel);

            var lab = document.createElement('label');
            var cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = (tl.colours[k] & 8) !== 0;
            cb.onchange = function () {
                act(cb.checked ? 'Make cell multicolour' : 'Make cell hires', function () {
                    TileOps.setCellColour(p, tile, k, (tl.colours[k] & 7) | (cb.checked ? 8 : 0));
                });
            };
            lab.appendChild(cb);
            lab.appendChild(document.createTextNode(' Multicolour'));
            lab.title = 'Multicolour: 4 wide pixels per row in 4 colours. Hires: 8 thin pixels in 2 colours.';
            card.appendChild(lab);

            var bsel = document.createElement('select');
            var cur = p.charAttr[tl.chars[k]], known = false;
            BlockOps.BEHAVIOURS.forEach(function (b) {
                var o = document.createElement('option');
                o.value = b[0]; o.textContent = b[1];
                bsel.appendChild(o);
                if (b[0] === cur) known = true;
            });
            if (!known) {
                var ob = document.createElement('option');
                ob.value = cur; ob.textContent = 'Other (' + cur + ')';
                bsel.appendChild(ob);
            }
            bsel.value = cur;
            bsel.title = 'What the player feels when touching this cell. A block is bumped from below and gives a coin or an item ' +
                '(the item tiles: Settings, Blocks and pickups); a pickup is a coin that gives an item.';
            bsel.onchange = function () {
                act('Change cell behaviour', function () { TileOps.setCellAttr(p, tile, k, +bsel.value); });
            };
            card.appendChild(bsel);
            box.appendChild(card);
        })(k);
        var all = document.createElement('div');
        all.className = 'cell-all';
        var b = document.createElement('button');
        b.textContent = 'Same as top left for all cells';
        b.title = 'Copy the top-left cell’s colour, mode and behaviour to the other three cells';
        b.onclick = function () {
            act('Copy cell settings', function () {
                var a = p.charAttr[tl.chars[0]];
                for (var k = 1; k < 4; k++) {
                    TileOps.setCellColour(p, tile, k, tl.colours[0]);
                    TileOps.setCellAttr(p, tile, k, a);
                }
            });
        };
        all.appendChild(b);
        box.appendChild(all);
    }

    function showAnim() {
        var box = $('anim-box'), a = TileOps.tileAnim(p, tile);
        box.innerHTML = '';
        if (a < 0) {
            frame = 0;
            var b = document.createElement('button');
            b.textContent = 'Animate this tile';
            b.title = 'Water, waterfalls, flames, spinning coins... every copy on the map moves at once';
            b.onclick = function () { act('Animate tile ' + tile, function () { TileOps.animateTile(p, tile); frame = 1; }); };
            box.appendChild(b);
            var h = document.createElement('p');
            h.className = 'hint';
            h.textContent = 'A level can have ' + LF.MAX_ANIMS + ' animations (' + p.anims.length + ' used). Each frame takes 32 bytes.';
            box.appendChild(h);
            return;
        }
        var an = p.anims[a];
        frame = Math.min(frame, an.frames.length - 1);
        var strip = document.createElement('div');
        strip.className = 'frames';
        an.frames.forEach(function (f, i) {
            var fb = document.createElement('button');
            fb.className = 'frame' + (i === frame ? ' selected' : '');
            var c = document.createElement('canvas');
            paintSmall(c, tile, i);
            fb.appendChild(c);
            var n = document.createElement('span');
            n.textContent = i + 1;
            fb.appendChild(n);
            fb.title = 'Frame ' + (i + 1);
            fb.onclick = function () { frame = i; refresh(false); };
            strip.appendChild(fb);
        });
        box.appendChild(strip);

        var row = document.createElement('div');
        row.className = 'anim-buttons';
        function btn(label, title, f) {
            var b = document.createElement('button');
            b.textContent = label; b.title = title; b.onclick = f;
            row.appendChild(b);
            return b;
        }
        btn('Add frame', 'Add a copy of this frame after it', function () {
            act('Add frame', function () { frame = TileOps.addFrame(p, a, frame); });
        });
        btn('Delete frame', 'Delete this frame', function () {
            E.before('Delete frame');
            var why = TileOps.deleteFrame(p, a, frame);
            if (why) { E.nothingChanged(); E.status(why, 'error'); return; }
            frame = Math.max(0, frame - 1);
            TileOps.tidy(p);
            E.changed('tiles');
        });
        btn('◀', 'Move this frame earlier', function () {
            if (frame > 0) act('Move frame', function () { TileOps.moveFrame(p, a, frame, frame - 1); frame--; });
        });
        btn('▶', 'Move this frame later', function () {
            if (frame < an.frames.length - 1) act('Move frame', function () { TileOps.moveFrame(p, a, frame, frame + 1); frame++; });
        });
        btn('Stop animating', 'Keep frame 1 and make the tile still', function () {
            act('Stop animating tile ' + tile, function () { TileOps.stopAnimating(p, a); frame = 0; });
        });
        box.appendChild(row);

        var sp = document.createElement('label');
        sp.className = 'speed';
        sp.appendChild(document.createTextNode('Next frame every '));
        var inp = document.createElement('input');
        inp.type = 'number'; inp.min = 1; inp.max = 255; inp.value = an.delay;
        sp.appendChild(inp);
        var per = document.createElement('span');
        function perText(d) { return ' game frames (' + (50 / d).toFixed(d > 10 ? 1 : 0) + ' a second)'; }
        per.textContent = perText(an.delay);
        sp.appendChild(per);
        inp.onchange = function () {
            var d = Math.max(1, Math.min(255, Math.round(+inp.value) || 1));
            act('Change animation speed', function () { an.delay = d; });
        };
        box.appendChild(sp);

        var users = p.tiles.filter(function (t, i) { return i !== tile && TileOps.tileAnim(p, i) === a; }).length;
        if (users) {
            var note = document.createElement('p');
            note.className = 'hint';
            note.textContent = 'This animation is shared with ' + users + ' other tile' + (users > 1 ? 's' : '') + ': drawing here changes them too.';
            box.appendChild(note);
        }
    }

    function animatePreview() {
        if (!p || !visible()) return;
        var c = $('tile-preview'), a = TileOps.tileAnim(p, tile);
        if (a < 0) previewFrame = 0;
        else if (++previewTick >= p.anims[a].delay) {
            previewTick = 0;
            previewFrame = (previewFrame + 1) % p.anims[a].frames.length;
        }
        if (c.dataset.state !== tile + ':' + previewFrame + ':' + E.version()) {
            c.dataset.state = tile + ':' + previewFrame + ':' + E.version();
            paintSmall(c, tile, a < 0 ? 0 : previewFrame);
        }
    }

    // Redraws the view (full: also the tile list).
    function refresh(full) {
        if (!p || !visible()) return;
        if (tile >= p.tiles.length) tile = p.tiles.length - 1;
        showList(); showPens(); showCells(); showAnim(); drawBig(); showInfo();
    }

    return { init: init, load: load, refresh: refresh, select: select, current: current, key: key };
})();
