// mapeditor.js - the map: painting tiles, the player start and the enemies.
//
// Two canvases on top of each other, both one canvas pixel per C64 pixel and
// scaled up by CSS: #map holds the tiles (only changed tiles are redrawn),
// #overlay the player, the enemies and what the mouse is pointing at.
var MapEditor = (function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var E = null, p = null;
    var tiles = [];             // tile canvases
    var sprites = {};           // player and enemy sprite canvases
    var base = null, over = null;
    var tool = 'paint', tile = 0, etype = 0;
    var hover = null;           // {x, y} cell under the mouse
    var chosen = null;          // the enemy clicked last (its "Comes back" can be changed)
    var doorFrom = null;        // the first tile of a door being placed
    var drag = null;            // what the mouse is doing while a button is held

    var TOOLS = {
        paint: { key: 'b', name: 'Paint', help: 'Paint tiles. Right-click picks up the tile under the mouse.' },
        fill:  { key: 'f', name: 'Fill', help: 'Fill an area of the same tile. Right-click picks up a tile.' },
        rect:  { key: 'r', name: 'Rectangle', help: 'Drag to fill a rectangle. Right-click picks up a tile.' },
        pick:  { key: 'i', name: 'Pick', help: 'Click a tile on the map to paint with it.' },
        start: { key: 'p', name: 'Player start', help: 'Click or drag to set where the player starts.' },
        enemy: { key: 'e', name: 'Enemies', help: 'Click to place an enemy, drag one to move it, right-click to remove it. Click one to choose it and change how often it comes back.' },
        door:  { key: 'd', name: 'Doors', help: 'Click the two tiles a door joins, where the player stands (up goes through it). Drag one to move it, right-click to remove the door.' },
        room:  { key: 'o', name: 'Rooms', help: 'Click a column to start a new room there, or a room\u2019s edge to remove it. The player and the camera stay inside a room; doors lead to the others.' },
        play:  { key: 'g', name: 'Play from here', help: 'Click where the player should start: the game starts there in VICE. The level is not changed. (Shift+F9 plays from the mouse in any tool.)' }
    };

    function zoom() { return +$('zoom').value; }

    // ---- setting up -------------------------------------------------------------
    function init(editor) {
        E = editor;
        base = $('map');
        over = $('overlay');
        var bar = $('tools');
        Object.keys(TOOLS).forEach(function (id) {
            var t = TOOLS[id], b = document.createElement('button');
            b.dataset.tool = id;
            b.textContent = t.name;
            b.title = t.help + ' (' + t.key.toUpperCase() + ')';
            b.onclick = function () { setTool(id); };
            bar.appendChild(b);
        });
        $('zoom').onchange = function () { var c = centre(); sizeCanvases(); centreOn(c.x, c.y); };
        $('show-screen').onchange = drawOverlay;
        $('animate').onchange = function () { animState = []; rebuild(); };
        $('map-w').min = LF.MAP_MIN_W; $('map-w').max = LF.MAP_MAX_W;
        $('map-h').min = LF.MAP_MIN_H; $('map-h').max = LF.MAP_MAX_H;
        $('map-resize').onclick = resize;
        $('again').max = LF.MAX_AGAIN;
        $('again').onchange = function () {
            var el = $('again');
            el.value = Math.max(0, Math.min(LF.MAX_AGAIN, Math.floor(+el.value) || 0));
            var i = p.objects.indexOf(chosen);
            if (tool !== 'enemy' || i < 0) return;      // (for the next one placed)
            E.before('Change how often an enemy comes back');
            if (MapOps.setAgain(p, i, +el.value)) E.changed('map'); else E.nothingChanged();
            drawOverlay();
        };
        setInterval(animStep, 20);
        over.addEventListener('mousedown', down);
        over.addEventListener('mousemove', move);
        over.addEventListener('mouseleave', function () { hover = null; showInfo(); drawOverlay(); });
        over.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        window.addEventListener('mouseup', up);
        setTool('paint');
    }

    // A new project (keepView: stay where the view is, e.g. after undo).
    function load(project, keepView) {
        p = project;
        chosen = null;
        doorFrom = null;
        if (tile >= p.tiles.length) tile = 0;
        if (etype >= p.enemyTypes.length) etype = 0;
        var c = keepView ? centre() : null;
        rebuild();
        if (c) centreOn(c.x, c.y);
        else centreOn(p.start.x * 16 + 8, p.start.y * 16 + 8);
    }

    // Redraw everything (after colours or graphics changed).
    function rebuild() {
        if (etype >= p.enemyTypes.length) etype = 0;
        if (tile >= p.tiles.length) tile = 0;
        tiles = Render.tileCanvases(p);
        sprites.player = Render.spriteCanvas(p.sprites.player[0], p.colours.player, p.colours, false, SpriteOps.outline(p, { kind: 'player', i: 0 }));
        var own = LevelIO.ownTypes(p);
        sprites.enemies = own.enemyTypes.map(function (et, i) {
            return Render.spriteCanvas(own.sprites.enemies[i][0], et.colour, p.colours);
        });
        Render.drawMap(base, p, tiles);
        over.width = base.width; over.height = base.height;
        sizeCanvases();
        $('map-w').value = p.map.width;
        $('map-h').value = p.map.height;
        showPalette();
        showEnemyTypes();
        drawOverlay();
    }

    function sizeCanvases() {
        var z = zoom();
        [base, over].forEach(function (c) {
            c.style.width = c.width * z + 'px';
            c.style.height = c.height * z + 'px';
        });
        $('map-stack').style.width = base.width * z + 'px';
        $('map-stack').style.height = base.height * z + 'px';
    }

    // The middle of the view, in map pixels; and scrolling to put a point there.
    function centre() {
        var v = $('map-scroll'), z = zoom();
        return { x: (v.scrollLeft + v.clientWidth / 2) / z, y: (v.scrollTop + v.clientHeight / 2) / z };
    }
    function centreOn(x, y) {
        var v = $('map-scroll'), z = zoom();
        v.scrollLeft = Math.max(0, x * z - v.clientWidth / 2);
        v.scrollTop = Math.max(0, y * z - v.clientHeight / 2);
    }

    // ---- the map's size ---------------------------------------------------------
    function resize() {
        var w = +$('map-w').value, h = +$('map-h').value;
        if (w === p.map.width && h === p.map.height) { E.status('The map is already ' + w + ' x ' + h + ' tiles.', 'ok'); return; }
        var left = $('map-wside').value === 'left', top = $('map-hside').value === 'top';
        var c = centre(), ox = left ? (w - p.map.width) * 16 : 0, oy = top ? (h - p.map.height) * 16 : 0;
        E.before('Resize the map');
        var r = MapOps.resize(p, w, h, left, top);
        if (r.error) {
            E.nothingChanged();
            $('map-w').value = p.map.width; $('map-h').value = p.map.height;
            E.status(r.error, 'error');
            return;
        }
        rebuild();
        centreOn(c.x + ox, c.y + oy);
        E.changed('map');
        E.status('The map is now ' + w + ' x ' + h + ' tiles' +
            (r.removed ? '; ' + r.removed + (r.removed === 1 ? ' enemy was' : ' enemies were') + ' outside it and taken away' : '') + '.', 'ok');
    }

    // ---- side panel -------------------------------------------------------------
    function showPalette() {
        var box = $('palette');
        box.innerHTML = '';
        p.tiles.forEach(function (t, i) {
            var b = document.createElement('button');
            b.className = 'tile' + (i === tile ? ' selected' : '');
            b.title = 'Tile ' + i + ': ' + MapOps.tileWords(p, i);
            var c = document.createElement('canvas');
            c.width = 16; c.height = 16;
            c.getContext('2d').drawImage(tiles[i], 0, 0);
            b.appendChild(c);
            var n = document.createElement('span');
            n.textContent = i;
            b.appendChild(n);
            var a = MapOps.tileAttr(p, i);
            if (a) {
                var tag = document.createElement('i');
                tag.textContent = ((a & LF.ATTR_BLOCK) && (a & LF.ATTR_SOLID) ? 'B' : a & LF.ATTR_SOLID ? 'S' : a & LF.ATTR_HURT ? 'H' : '') + (a & LF.ATTR_ONEWAY ? 'P' : '') + (a & LF.ATTR_COIN ? 'C' : '') + (a & LF.ATTR_GOAL ? ((a & LF.ATTR_GIVES) === LF.GOAL_CHECK ? 'K' : (a & LF.ATTR_GIVES) ? 'L' : 'G') : '');
                b.appendChild(tag);
            }
            b.onclick = function () { selectTile(i); };
            b.ondblclick = function () { E.showView('tiles'); };
            b.title += ' (double-click to draw it)';
            box.appendChild(b);
        });
    }

    function selectTile(i, quiet) {
        tile = i;
        var bs = $('palette').children;
        for (var k = 0; k < bs.length; k++) bs[k].classList.toggle('selected', k === i);
        if (!quiet && (tool === 'pick' || tool === 'start' || tool === 'enemy' || tool === 'play')) setTool('paint');
    }

    function showEnemyTypes() {
        var box = $('etypes');
        box.innerHTML = '';
        p.enemyTypes.forEach(function (et, i) {
            var b = document.createElement('button');
            b.className = 'etype' + (i === etype ? ' selected' : '');
            var c = document.createElement('canvas');
            c.width = 24; c.height = 21;
            c.getContext('2d').drawImage(sprites.enemies[i], 0, 0);
            b.appendChild(c);
            var s = document.createElement('span');
            s.textContent = (i + 1) + ' ' + LF.BEHAVIOURS[et.behaviour] + (et.stomp ? '' : ' (can’t be stomped)');
            b.appendChild(s);
            b.onclick = function () {
                etype = i;
                setTool('enemy');
                showEnemyTypes();
            };
            box.appendChild(b);
        });
    }

    function setTool(id) {
        tool = id;
        doorFrom = null;
        var bs = $('tools').children;
        for (var k = 0; k < bs.length; k++) bs[k].classList.toggle('selected', bs[k].dataset.tool === id);
        $('tool-help').textContent = TOOLS[id].help;
        over.style.cursor = id === 'pick' ? 'copy' : 'crosshair';
        drawOverlay();
    }

    // Keyboard shortcuts for the tools; returns true if the key was used.
    function key(k) {
        for (var id in TOOLS) if (TOOLS[id].key === k) { setTool(id); return true; }
        return false;
    }

    // ---- mouse ----------------------------------------------------------------
    function cellOf(e) {
        var r = over.getBoundingClientRect(), z = zoom();
        var x = Math.floor((e.clientX - r.left) / (16 * z)), y = Math.floor((e.clientY - r.top) / (16 * z));
        return MapOps.inside(p, x, y) ? { x: x, y: y } : null;
    }

    function paintCell(x, y) {
        if (MapOps.paint(p, x, y, tile)) {
            Render.drawTile(base.getContext('2d'), tiles, x, y, tile);
            drag.changed = true;
        }
    }

    function pickAt(c) {
        selectTile(MapOps.tileAt(p, c.x, c.y));
        E.status('Picked tile ' + tile + ' (' + MapOps.tileWords(p, tile) + ').');
    }

    function down(e) {
        var c = cellOf(e);
        if (!c || drag) return;
        e.preventDefault();
        if (e.button === 2) {
            if (tool === 'enemy') {
                var i = MapOps.enemyAt(p, c.x, c.y);
                if (i >= 0) {
                    E.before('Remove enemy');
                    MapOps.removeEnemy(p, i);
                    E.changed('map');
                    drawOverlay();
                }
            } else if (tool === 'door') {
                var old = MapOps.doorAt(p, c.x, c.y);
                doorFrom = null;
                if (old) {
                    E.before('Remove door');
                    p.doors.splice(old.i, 1);
                    E.changed('map');
                }
                drawOverlay();
            } else {
                pickAt(c);
            }
            return;
        }
        if (e.button !== 0) return;
        switch (tool) {
        case 'paint':
            E.before('Paint');
            drag = { tool: 'paint', last: c, changed: false };
            paintCell(c.x, c.y);
            break;
        case 'fill':
            E.before('Fill');
            if (MapOps.fill(p, c.x, c.y, tile)) { Render.drawMap(base, p, tiles); E.changed('map'); }
            else E.nothingChanged();
            break;
        case 'rect':
            drag = { tool: 'rect', from: c, to: c };
            break;
        case 'pick':
            pickAt(c);
            break;
        case 'start':
            E.before('Move the player start');
            drag = { tool: 'start', changed: MapOps.setStart(p, c.x, c.y) };
            break;
        case 'play':
            E.play(c);
            break;
        case 'door':
            var d = MapOps.doorAt(p, c.x, c.y);
            if (d && !doorFrom) {
                E.before('Move a door');
                drag = { tool: 'door', at: d, changed: false };
            } else if (!doorFrom) {
                doorFrom = c;
                E.status('Now click the tile this door leads to (right-click: never mind).');
            } else {
                E.before('Place a door');
                var no = MapOps.addDoor(p, doorFrom.x, doorFrom.y, c.x, c.y);
                doorFrom = null;
                if (no) { E.nothingChanged(); E.status(no, 'error'); }
                else { E.changed('map'); E.status('Door ' + p.doors.length + ' placed: up in front of it goes to the other side.', 'ok'); }
            }
            break;
        case 'room':
            E.before('Change the rooms');
            var bad = MapOps.toggleRoom(p, c.x);
            if (bad) { E.nothingChanged(); E.status(bad, 'error'); }
            else E.changed('map');
            break;
        case 'enemy':
            var k = MapOps.enemyAt(p, c.x, c.y);
            E.before(k >= 0 ? 'Move enemy' : 'Place enemy');
            if (k >= 0) {
                drag = { tool: 'enemy', index: k, changed: false };
                chosen = p.objects[k];
                $('again').value = chosen.again || 0;
            } else {
                var why = MapOps.addEnemy(p, etype, c.x, c.y, $('again').value);
                if (why) { E.nothingChanged(); E.status(why, 'error'); }
                else { chosen = p.objects[p.objects.length - 1]; E.changed('map'); }
            }
            break;
        }
        drawOverlay();
    }

    function move(e) {
        var c = cellOf(e);
        if (c && (!hover || hover.x !== c.x || hover.y !== c.y)) {
            hover = c;
            showInfo();
            if (drag) dragTo(c);
            drawOverlay();
        }
    }

    function dragTo(c) {
        if (drag.tool === 'paint') {
            // every cell on the line from the last one, so fast strokes leave no gaps
            var x0 = drag.last.x, y0 = drag.last.y, n = Math.max(Math.abs(c.x - x0), Math.abs(c.y - y0));
            for (var s = 1; s <= n; s++)
                paintCell(Math.round(x0 + (c.x - x0) * s / n), Math.round(y0 + (c.y - y0) * s / n));
            drag.last = c;
        } else if (drag.tool === 'rect') {
            drag.to = c;
        } else if (drag.tool === 'start') {
            if (MapOps.setStart(p, c.x, c.y)) drag.changed = true;
        } else if (drag.tool === 'enemy') {
            if (MapOps.moveEnemy(p, drag.index, c.x, c.y)) drag.changed = true;
        } else if (drag.tool === 'door') {
            if (MapOps.moveDoor(p, drag.at, c.x, c.y)) drag.changed = true;
        }
    }

    function up() {
        if (!drag) return;
        var d = drag;
        drag = null;
        if (d.tool === 'rect') {
            E.before('Rectangle');
            if (MapOps.rect(p, d.from.x, d.from.y, d.to.x, d.to.y, tile)) { Render.drawMap(base, p, tiles); E.changed('map'); }
            else E.nothingChanged();
        } else if (d.changed) {
            E.changed('map');
        } else {
            E.nothingChanged();
        }
        drawOverlay();
    }

    function showInfo() {
        var el = $('map-info');
        if (!hover) { el.textContent = ''; return; }
        var t = MapOps.tileAt(p, hover.x, hover.y);
        var s = 'Column ' + hover.x + ', row ' + hover.y + ': tile ' + t + ' (' + MapOps.tileWords(p, t) + ')';
        var i = MapOps.enemyAt(p, hover.x, hover.y);
        if (i >= 0) {
            s += ', enemy ' + (i + 1) + ' (' + LF.BEHAVIOURS[LevelIO.ownTypes(p).enemyTypes[p.objects[i].type].behaviour] + ')';
            if (p.objects[i].again) s += ', comes back ' + (p.objects[i].again === 1 ? 'once' : p.objects[i].again + ' times');
        }
        if (p.start.x === hover.x && p.start.y === hover.y) s += ', player start';
        var d = MapOps.doorAt(p, hover.x, hover.y);
        if (d) {
            var q = p.doors[d.i];
            s += ', door ' + (d.i + 1) + ' to column ' + (d.end ? q.x : q.tx) + ', row ' + (d.end ? q.y : q.ty);
        }
        if (p.rooms.length) s += ', room ' + (MapOps.roomOf(p, hover.x) + 1);
        el.textContent = s;
    }

    // ---- overlay --------------------------------------------------------------
    // Sprites stand in their tile: bottom of the sprite on the bottom of the tile.
    // The enemy hitbox (16 wide) starts 4 pixels into its sprite, the player's (12 wide) 6.
    function drawSpriteAt(ctx, img, x, y, alpha) {
        ctx.globalAlpha = alpha || 1;
        ctx.drawImage(img, x * 16 - (img === sprites.player ? 6 : 4), (y + 1) * 16 - 21);
        ctx.globalAlpha = 1;
    }

    function box(ctx, x, y, w, h, colour) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1;
        ctx.strokeRect(x * 16 + 0.5, y * 16 + 0.5, w * 16 - 1, h * 16 - 1);
    }

    // how often an enemy comes back, in the corner of its tile
    function label(ctx, x, y, text) {
        ctx.font = 'bold 9px sans-serif';
        ctx.fillStyle = '#000';
        ctx.fillRect(x * 16 + 5, y * 16 - 6, 12, 9);
        ctx.fillStyle = '#ffd34d';
        ctx.fillText(text, x * 16 + 6, y * 16 + 2);
    }

    function drawOverlay() {
        if (!p) return;
        var ctx = over.getContext('2d');
        ctx.clearRect(0, 0, over.width, over.height);

        // a preview of the tool's result under the mouse
        if (drag && drag.tool === 'rect') {
            var x0 = Math.min(drag.from.x, drag.to.x), y0 = Math.min(drag.from.y, drag.to.y);
            var w = Math.abs(drag.to.x - drag.from.x) + 1, h = Math.abs(drag.to.y - drag.from.y) + 1;
            ctx.globalAlpha = 0.7;
            for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) ctx.drawImage(tiles[tile], (x0 + x) * 16, (y0 + y) * 16);
            ctx.globalAlpha = 1;
            box(ctx, x0, y0, w, h, '#fff');
        } else if (hover && (tool === 'paint' || tool === 'rect') && !drag) {
            ctx.globalAlpha = 0.7;
            ctx.drawImage(tiles[tile], hover.x * 16, hover.y * 16);
            ctx.globalAlpha = 1;
            box(ctx, hover.x, hover.y, 1, 1, '#fff');
        } else if (hover && (tool === 'fill' || tool === 'pick' || (tool === 'paint' && drag))) {
            box(ctx, hover.x, hover.y, 1, 1, '#fff');
        }

        p.objects.forEach(function (o, i) {
            var img = sprites.enemies[o.type];
            if (img) drawSpriteAt(ctx, img, o.x, o.y);
            if (o.again) label(ctx, o.x, o.y, '+' + o.again);
            if (tool === 'enemy' && o === chosen) box(ctx, o.x, o.y, 1, 1, '#ffd34d');
            if (i >= LF.MAX_OBJECTS) box(ctx, o.x, o.y, 1, 1, '#ff5050');
            if (tool === 'enemy' && hover && hover.x === o.x && hover.y === o.y) box(ctx, o.x, o.y, 1, 1, '#fff');
        });
        drawSpriteAt(ctx, sprites.player, p.start.x, p.start.y);
        if (tool === 'start') box(ctx, p.start.x, p.start.y - 1, 1, 2, '#fff');

        if (hover && !drag && tool === 'enemy' && MapOps.enemyAt(p, hover.x, hover.y) < 0 && sprites.enemies[etype]) {
            drawSpriteAt(ctx, sprites.enemies[etype], hover.x, hover.y, 0.6);
            box(ctx, hover.x, hover.y, 1, 1, '#fff');
        }
        if (hover && !drag && (tool === 'start' || tool === 'play') && (hover.x !== p.start.x || hover.y !== p.start.y)) {
            drawSpriteAt(ctx, sprites.player, hover.x, hover.y, 0.6);
        }

        // rooms: their edges; doors: both tiles, with the door's number
        p.rooms.forEach(function (r) { ctx.fillStyle = '#ffe060'; for (var y = 0; y < over.height; y += 6) ctx.fillRect(r * 16 - 1, y, 2, 4); });
        ctx.font = 'bold 9px sans-serif';
        p.doors.forEach(function (d, i) {
            [[d.x, d.y], [d.tx, d.ty]].forEach(function (e) {
                box(ctx, e[0], e[1] - 1, 1, 2, '#60ffff');
                ctx.fillStyle = '#000'; ctx.fillRect(e[0] * 16 + 1, e[1] * 16 - 15, 10, 9);
                ctx.fillStyle = '#60ffff'; ctx.fillText(i + 1, e[0] * 16 + 2, e[1] * 16 - 7);
            });
        });
        if (doorFrom) box(ctx, doorFrom.x, doorFrom.y - 1, 1, 2, '#fff');
        if (hover && !drag && tool === 'door') box(ctx, hover.x, hover.y - 1, 1, 2, '#fff');
        if (hover && tool === 'room') { ctx.fillStyle = '#fff'; ctx.fillRect(hover.x * 16 - 1, 0, 2, over.height); }

        if ($('show-screen').checked) {
            // what one screen shows (38 x 22 characters), around the mouse or the player start
            var at = hover || p.start, sw = 38 * 8, sh = 22 * 8;
            var sx = Math.max(0, Math.min(over.width - sw, at.x * 16 + 8 - sw / 2));
            var sy = Math.max(0, Math.min(over.height - sh, at.y * 16 + 8 - sh / 2));
            ctx.strokeStyle = 'rgba(255,255,255,0.8)';
            ctx.setLineDash([6, 4]);
            ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
            ctx.setLineDash([]);
        }
    }

    // ---- animated tiles ---------------------------------------------------------
    // Plays the level's animations on the map at game speed (50 frames a second).
    var animState = [];         // per animation: {tick, frame}
    function animStep() {
        if (!p || $('view-map').hidden || !$('animate').checked || drag) return;
        var due = {};
        p.anims.forEach(function (a, i) {
            var s = animState[i] || (animState[i] = { tick: 0, frame: 0 });
            if (++s.tick >= a.delay) {
                s.tick = 0;
                s.frame = (s.frame + 1) % a.frames.length;
                due[i] = s.frame;
            }
        });
        var redraw = {};
        p.tiles.forEach(function (t, i) {
            var a = TileOps.tileAnim(p, i);
            if (a >= 0 && due.hasOwnProperty(a)) { tiles[i] = Render.tileCanvasAt(p, i, due[a]); redraw[i] = true; }
        });
        if (!Object.keys(redraw).length) return;
        var ctx = base.getContext('2d');
        p.map.rows.forEach(function (row, y) {
            row.forEach(function (t, x) { if (redraw[t]) Render.drawTile(ctx, tiles, x, y, t); });
        });
    }

    return { init: init, load: load, rebuild: rebuild, key: key, selectTile: selectTile, currentTile: function () { return tile; },
        hoverCell: function () { return hover; } };
})();
