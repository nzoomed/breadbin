// spriteeditor.js - drawing the player and enemy sprites.
var SpriteEditor = (function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var E = null, p = null;
    var ref = { kind: 'player', i: 0 };
    var pen = 2;
    var PW = 32, PH = 16;       // screen pixels per wide sprite pixel in the big canvas
    var stroke = null, hover = null, clip = null;
    var tick = 0;

    // pen number = the bit pair it writes
    var PENS = [
        { name: 'Transparent', key: '1' },
        { name: 'Sprite colour 1', key: '2' },
        { name: 'Own colour', key: '3' },
        { name: 'Sprite colour 2', key: '4' }
    ];
    // hitboxes in hires pixels within the 24 x 21 sprite: x0, y0, width, height
    var HITBOX = { player: [6, 1, 12, 20], enemy: [4, 5, 16, 16] };

    function visible() { return !$('view-sprites').hidden; }

    function init(editor) {
        E = editor;
        var c = $('spr-canvas');
        c.addEventListener('mousedown', down);
        c.addEventListener('mousemove', move);
        c.addEventListener('mouseleave', function () { hover = null; draw(); showInfo(); });
        c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        window.addEventListener('mouseup', up);
        var pens = $('spr-pens');
        PENS.forEach(function (pd, i) {
            var b = document.createElement('button');
            b.className = 'pen';
            b.title = pd.name + ' (' + pd.key + ')' + (i ? '' : ' - the right mouse button always draws this');
            b.innerHTML = '<span class="sw"></span><span class="nm"></span>';
            b.onclick = function () { setPen(i); };
            pens.appendChild(b);
        });
        $('spr-flip').onclick = function () { change('Flip sprite', SpriteOps.flip); };
        $('spr-left').onclick = function () { change('Move sprite', function (h) { return SpriteOps.shift(h, -1, 0); }); };
        $('spr-right').onclick = function () { change('Move sprite', function (h) { return SpriteOps.shift(h, 1, 0); }); };
        $('spr-up').onclick = function () { change('Move sprite', function (h) { return SpriteOps.shift(h, 0, -1); }); };
        $('spr-down').onclick = function () { change('Move sprite', function (h) { return SpriteOps.shift(h, 0, 1); }); };
        $('spr-clear').onclick = function () { change('Clear sprite', SpriteOps.clear); };
        $('spr-copy').onclick = function () {
            clip = SpriteOps.get(p, ref);
            $('spr-paste').disabled = false;
            E.status('Copied. Choose another frame and click Paste.', 'ok');
        };
        $('spr-paste').onclick = function () { if (clip) change('Paste sprite', function () { return clip; }); };
        $('spr-paste').disabled = true;
        $('spr-onion').onchange = draw;
        $('spr-hitbox').onchange = draw;
        $('spr-own').onchange = function () {
            var c = +$('spr-own').value;
            E.before('Change sprite colour');
            SpriteOps.setOwnColour(p, ref, c);
            E.changed(ref.kind === 'player' ? 'colours' : 'sprites');
        };
        setInterval(animate, 20);
    }

    function load(project) {
        p = project;
        if (ref.kind === 'enemy' && ref.t >= p.enemyTypes.length) ref = { kind: 'player', i: 0 };
        refresh();
    }

    // A change to the whole frame: f(hex) -> new hex.
    function change(label, f) {
        var old = SpriteOps.get(p, ref), nw = f(old);
        if (nw === old) return;
        E.before(label);
        SpriteOps.set(p, ref, nw);
        E.changed('sprites');
    }

    function setPen(i) {
        pen = i;
        var bs = $('spr-pens').children;
        for (var k = 0; k < bs.length; k++) bs[k].classList.toggle('selected', k === i);
    }
    function key(k) {
        for (var i = 0; i < PENS.length; i++) if (PENS[i].key === k) { setPen(i); return true; }
        return false;
    }

    // ---- drawing --------------------------------------------------------------
    function pixelAt(e) {
        var r = $('spr-canvas').getBoundingClientRect();
        var x = Math.floor((e.clientX - r.left) / (r.width / SpriteOps.W)), y = Math.floor((e.clientY - r.top) / (r.height / SpriteOps.H));
        return x < 0 || y < 0 || x >= SpriteOps.W || y >= SpriteOps.H ? null : { x: x, y: y };
    }
    function plot(c) {
        var old = SpriteOps.get(p, ref), nw = SpriteOps.setPixel(old, c.x, c.y, stroke.pen);
        if (nw !== old) { SpriteOps.set(p, ref, nw); stroke.changed = true; }
    }
    function down(e) {
        var c = pixelAt(e);
        if (!c || stroke) return;
        e.preventDefault();
        E.before('Draw sprite');
        stroke = { pen: e.button === 2 ? 0 : pen, changed: false, last: c };
        plot(c);
        draw();
    }
    function move(e) {
        var c = pixelAt(e);
        hover = c;
        if (stroke && c) {
            // every pixel on the line from the last one
            var x0 = stroke.last.x, y0 = stroke.last.y, n = Math.max(Math.abs(c.x - x0), Math.abs(c.y - y0));
            for (var s = 1; s <= n; s++) plot({ x: Math.round(x0 + (c.x - x0) * s / n), y: Math.round(y0 + (c.y - y0) * s / n) });
            stroke.last = c;
        }
        draw();
        showInfo();
    }
    function up() {
        if (!stroke) return;
        var s = stroke;
        stroke = null;
        if (s.changed) E.changed('sprites'); else E.nothingChanged();
    }

    // ---- showing --------------------------------------------------------------
    function colourOf(pv, own) {
        return [null, p.colours.spriteMc1, own, p.colours.spriteMc2][pv];
    }

    function draw() {
        if (!p || !visible()) return;
        var c = $('spr-canvas'), ctx = c.getContext('2d'), hex = SpriteOps.get(p, ref), own = SpriteOps.ownColour(p, ref);
        ctx.fillStyle = C64.css(p.colours.background);
        ctx.fillRect(0, 0, c.width, c.height);
        var other = $('spr-onion').checked && SpriteOps.partner(ref);
        if (other) {
            var oh = SpriteOps.get(p, other);
            ctx.globalAlpha = 0.3;
            for (var y = 0; y < SpriteOps.H; y++) for (var x = 0; x < SpriteOps.W; x++) {
                var ov = SpriteOps.pixel(oh, x, y);
                if (ov) { ctx.fillStyle = C64.css(colourOf(ov, own)); ctx.fillRect(x * PW, y * PH, PW, PH); }
            }
            ctx.globalAlpha = 1;
        }
        for (y = 0; y < SpriteOps.H; y++) for (x = 0; x < SpriteOps.W; x++) {
            var v = SpriteOps.pixel(hex, x, y);
            if (v) { ctx.fillStyle = C64.css(colourOf(v, own)); ctx.fillRect(x * PW, y * PH, PW, PH); }
        }
        var over = SpriteOps.outline(p, ref);
        if (over) {                                     // the outline over it: shown, not drawn here
            var ob = LevelIO.unhex(over);
            ctx.fillStyle = C64.css(0);
            ctx.globalAlpha = 0.45;
            for (y = 0; y < SpriteOps.H; y++) for (x = 0; x < 24; x++)
                if (ob[y * 3 + (x >> 3)] & (128 >> (x & 7))) ctx.fillRect(x * PW / 2, y * PH, PW / 2, PH);
            ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (x = 1; x < SpriteOps.W; x++) { ctx.moveTo(x * PW + 0.5, 0); ctx.lineTo(x * PW + 0.5, c.height); }
        for (y = 1; y < SpriteOps.H; y++) { ctx.moveTo(0, y * PH + 0.5); ctx.lineTo(c.width, y * PH + 0.5); }
        ctx.stroke();
        var hb = HITBOX[ref.kind === 'player' ? 'player' : 'enemy'];
        if ($('spr-hitbox').checked) {
            ctx.strokeStyle = '#ff4d6d';
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 5]);
            ctx.strokeRect(hb[0] * PW / 2 + 1, hb[1] * PH + 1, hb[2] * PW / 2 - 2, hb[3] * PH - 2);
            ctx.setLineDash([]);
        }
        if (hover) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.strokeRect(hover.x * PW + 1, hover.y * PH + 1, PW - 2, PH - 2);
        }
    }

    function showInfo() {
        $('spr-info').textContent = hover
            ? 'Pixel ' + hover.x + ', row ' + hover.y + ': ' + PENS[SpriteOps.pixel(SpriteOps.get(p, ref), hover.x, hover.y)].name.toLowerCase()
            : 'Left button draws with the chosen colour; right button makes pixels transparent.';
    }

    function small(hex, own, flip, scale, over) {
        var c = document.createElement('canvas');
        c.width = 24; c.height = 21;
        var ctx = c.getContext('2d');
        ctx.fillStyle = C64.css(p.colours.background);
        ctx.fillRect(0, 0, 24, 21);
        Render.drawSprite(ctx, hex, own, p.colours, 0, 0, flip, over);
        if (scale) { c.style.width = 24 * scale + 'px'; c.style.height = 21 * scale + 'px'; }
        return c;
    }

    function showList() {
        var box = $('spr-list');
        box.innerHTML = '';
        var group = null, row = null;
        SpriteOps.list(p).forEach(function (it) {
            if (it.group !== group) {
                group = it.group;
                var h = document.createElement('div');
                h.className = 'spr-group';
                h.textContent = group;
                box.appendChild(h);
                row = document.createElement('div');
                row.className = 'spr-row';
                box.appendChild(row);
            }
            var b = document.createElement('button');
            b.className = 'spr-item' + (SpriteOps.same(it.ref, ref) ? ' selected' : '');
            b.appendChild(small(SpriteOps.get(p, it.ref), SpriteOps.ownColour(p, it.ref), false, 0, SpriteOps.outline(p, it.ref)));
            var s = document.createElement('span');
            s.textContent = it.label;
            b.appendChild(s);
            b.onclick = function () { ref = it.ref; refresh(); };
            row.appendChild(b);
        });
        var cur = SpriteOps.list(p).filter(function (it) { return SpriteOps.same(it.ref, ref); })[0];
        $('spr-title').textContent = cur.group + ': ' + cur.label;
    }

    function showPens() {
        var bs = $('spr-pens').children, own = SpriteOps.ownColour(p, ref);
        for (var i = 0; i < 4; i++) {
            var sw = bs[i].querySelector('.sw');
            sw.style.background = i ? C64.css(colourOf(i, own))
                : 'repeating-conic-gradient(#888 0 25%, #555 0 50%) 0 0 / 10px 10px';
            bs[i].querySelector('.nm').textContent = PENS[i].name;
            bs[i].classList.toggle('selected', i === pen);
        }
    }

    function showColours() {
        var sel = $('spr-own'), own = SpriteOps.ownColour(p, ref);
        if (!sel.options.length) {
            C64.names.forEach(function (n, i) {
                var o = document.createElement('option');
                o.value = i; o.textContent = i + '  ' + n;
                sel.appendChild(o);
            });
        }
        sel.value = own;
        sel.disabled = ref.kind === 'squash';
        sel.style.backgroundImage = 'linear-gradient(' + C64.css(own) + ',' + C64.css(own) + ')';
        $('spr-own-label').textContent = ref.kind === 'player' ? "Player's own colour"
            : ref.kind === 'enemy' ? 'Enemy ' + (ref.t + 1) + "'s own colour" : 'Shown in enemy 1’s colour';
    }

    // Preview: the frames as the game shows them, facing right and left.
    function showPreview() {
        var box = $('spr-preview');
        box.innerHTML = '';
        function add(label, id) {
            var d = document.createElement('div');
            d.className = 'pv';
            var c = document.createElement('canvas');
            c.width = 24; c.height = 21; c.id = id;
            d.appendChild(c);
            d.appendChild(document.createTextNode(label));
            box.appendChild(d);
        }
        if (ref.kind === 'player') {
            add('Running right', 'pv-0'); add('Running left', 'pv-1'); add('Standing', 'pv-2'); add('Jumping', 'pv-3');
        } else if (ref.kind === 'enemy') {
            add('Walking right', 'pv-0'); add('Walking left', 'pv-1');
        } else {
            add('Squashed', 'pv-0');
        }
        tick = 0;
        animate(true);
    }

    function paintPv(id, hex, own, flip, over) {
        var c = $(id);
        if (!c) return;
        var ctx = c.getContext('2d');
        ctx.fillStyle = C64.css(p.colours.background);
        ctx.fillRect(0, 0, 24, 21);
        Render.drawSprite(ctx, hex, own, p.colours, 0, 0, flip, over);
    }

    // The engine changes running and enemy frames every 8 game frames (50 a second).
    function animate(force) {
        if (!p || !visible()) return;
        tick++;
        if (!force && tick % 8) return;
        var ab = (tick >> 3) & 1, own = SpriteOps.ownColour(p, ref);
        if (ref.kind === 'player') {
            var ol = function (i) { return SpriteOps.outline(p, { kind: 'player', i: i }); };
            var run = p.sprites.player[1 + ab];
            paintPv('pv-0', run, own, false, ol(1 + ab)); paintPv('pv-1', run, own, true, ol(1 + ab));
            if (force) { paintPv('pv-2', p.sprites.player[0], own, false, ol(0)); paintPv('pv-3', p.sprites.player[3], own, false, ol(3)); }
        } else if (ref.kind === 'enemy') {
            var f = SpriteOps.get(p, { kind: 'enemy', t: ref.t, f: p.sprites.more ? (tick >> 3) & 3 : ab });
            paintPv('pv-0', f, own, false); paintPv('pv-1', f, own, true);
        } else if (force) {
            paintPv('pv-0', p.sprites.squash, own, false);
        }
    }

    function refresh() {
        if (!p || !visible()) return;
        showList(); showPens(); showColours(); showPreview(); draw(); showInfo();
    }

    return { init: init, load: load, refresh: refresh, key: key };
})();
