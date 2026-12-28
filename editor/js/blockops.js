// blockops.js - blocks and pickups (level format version 8; hearts, ammunition, checkpoints and locked goals 9): the cell
// behaviours that make them, their settings and their problems.
//
// A block is a tile of solid cells with the block bit: bumped from below it
// turns into the used-block tile and gives what its cells say (a coin at once,
// or an item that appears on top of it). A pickup is a coin whose cells say
// which item it is. The item tiles in Settings are what appears on a block.
var BlockOps = (function () {
    'use strict';

    var ITEMS = ['extra life', 'power-up', '1000-point bonus', 'heart', 'ammunition'];
    var GIVES = [LF.GIVE_LIFE, LF.GIVE_POWER, LF.GIVE_BONUS, LF.GIVE_HEART, LF.GIVE_AMMO];
    var N = ITEMS.length;
    var BLOCK = LF.ATTR_SOLID | LF.ATTR_BLOCK;

    // Every cell behaviour, as the Tiles view offers them: [value, name, short word]
    var BEHAVIOURS = [
        [0, 'Empty', 'empty'],
        [LF.ATTR_SOLID, 'Solid', 'solid'],
        [LF.ATTR_ONEWAY, 'Platform (solid from above)', 'platform'],
        [LF.ATTR_HURT, 'Hurts (spikes, fire: a heart or a life)', 'hurts'],
        [LF.ATTR_COIN, 'Coin', 'coin'],
        [LF.ATTR_COIN | LF.GIVE_LIFE, 'Pickup: extra life', 'extra life'],
        [LF.ATTR_COIN | LF.GIVE_POWER, 'Pickup: power-up', 'power-up'],
        [LF.ATTR_COIN | LF.GIVE_BONUS, 'Pickup: 1000 points', '1000 points'],
        [LF.ATTR_COIN | LF.GIVE_HEART, 'Pickup: a heart', 'heart'],
        [LF.ATTR_COIN | LF.GIVE_AMMO, 'Pickup: ammunition', 'ammunition'],
        [LF.ATTR_COIN | LF.GIVE_KEY, 'Pickup: the key (for goals that need it)', 'key'],
        [BLOCK | LF.GIVE_COIN, 'Block: gives a coin (bump it from below)', 'block (a coin)'],
        [BLOCK | LF.GIVE_LIFE, 'Block: gives an extra life', 'block (extra life)'],
        [BLOCK | LF.GIVE_POWER, 'Block: gives the power-up', 'block (power-up)'],
        [BLOCK | LF.GIVE_BONUS, 'Block: gives 1000 points', 'block (1000 points)'],
        [BLOCK | LF.GIVE_HEART, 'Block: gives a heart', 'block (heart)'],
        [BLOCK | LF.GIVE_AMMO, 'Block: gives ammunition', 'block (ammunition)'],
        [LF.ATTR_GOAL, 'Goal (touching it finishes the level)', 'goal'],
        [LF.ATTR_GOAL | LF.GOAL_LOCKED, 'Goal, locked until the enemies near it are beaten', 'locked goal'],
        [LF.ATTR_GOAL | LF.GOAL_KEY, 'Goal, locked until the player has the key', 'goal (key)'],
        [LF.ATTR_GOAL | LF.GOAL_KEY | LF.GOAL_LOCKED, 'Goal, locked until the player has the key and the enemies near it are beaten', 'locked goal (key)'],
        [LF.ATTR_GOAL | LF.GOAL_CHECK, 'Checkpoint (the player starts here again after a life)', 'checkpoint']
    ];

    function word(a) {
        for (var i = 0; i < BEHAVIOURS.length; i++) if (BEHAVIOURS[i][0] === a) return BEHAVIOURS[i][2];
        return 'behaviour ' + a;
    }

    function word2(a) {
        for (var i = 0; i < BEHAVIOURS.length; i++) if (BEHAVIOURS[i][0] === a) return BEHAVIOURS[i][1];
        return 'behaviour ' + a;
    }
    function isBlock(a) { return (a & BLOCK) === BLOCK; }
    // (the key is not one of the blocks' items: it works in any level)
    function isKey(a) { return (a & LF.ATTR_COIN) !== 0 && (a & LF.ATTR_GIVES) === LF.GIVE_KEY; }
    function isPickup(a) { return (a & LF.ATTR_COIN) !== 0 && (a & LF.ATTR_GIVES) !== 0 && !isKey(a); }
    // the item (1-5) a block or pickup cell gives; 0 none (a coin)
    function itemOf(a) { return (a & LF.ATTR_GIVES) >> 5; }

    function attrs(p, t) { return p.tiles[t] ? p.tiles[t].chars.map(function (c) { return p.charAttr[c]; }) : []; }
    // the item (1-5) a tile gives if it is a block, 0 a coin; -1 not a block
    function blockItem(p, t) {
        var a = attrs(p, t);
        for (var k = 0; k < a.length; k++) if (isBlock(a[k])) return itemOf(a[k]);
        return -1;
    }
    // a tile of four pickup cells of item i (1-5)
    function isItemTile(p, t, i) {
        var a = attrs(p, t);
        return a.length === 4 && a.every(function (v) { return v === (LF.ATTR_COIN | GIVES[i - 1]); });
    }
    function usesBlocks(p, t) {
        return attrs(p, t).some(function (a) { return isBlock(a) || isPickup(a); });
    }

    // Settings for a game that starts using blocks: the first tile of solid
    // cells (not blocks) as the used block, the first tile of each pickup as its item.
    function defaults(p) {
        var used = 0, items = [0, 0, 0, 0, 0], k;
        for (k = p.tiles.length - 1; k >= 0; k--)
            if (attrs(p, k).every(function (a) { return a === LF.ATTR_SOLID; })) used = k;
        for (var i = 1; i <= N; i++)
            for (k = p.tiles.length - 1; k >= 0; k--) if (isItemTile(p, k, i)) items[i - 1] = k;
        return { used: used, items: items, powerShoot: false, powerRapid: false };
    }

    // is there a pickup cell of item i?
    function anyPickup(p, i) {
        return p.tiles.some(function (tl, t) { return attrs(p, t).some(function (a) { return isPickup(a) && !isBlock(a) && itemOf(a) === i; }); });
    }

    // Problems of the settings (all levels share them), for LevelIO.check
    function check(p, warn) {
        var bk = p.blocks, i, t;
        if (!bk) return;
        if (blockItem(p, bk.used) >= 0)
            warn('The used-block tile (tile ' + bk.used + ') is itself a block: the player could bump it again and again. Give it Solid cells (Tiles).');
        var gives = [];
        for (t = 0; t < p.tiles.length; t++) {
            var b = blockItem(p, t);
            if (b > 0) gives[b] = true;
        }
        for (i = 1; i <= N; i++)
            if (gives[i] && !isItemTile(p, bk.items[i - 1], i))
                warn('A block gives the ' + ITEMS[i - 1] + ', but its tile (tile ' + bk.items[i - 1] + ', Settings) isn\'t made of "' +
                    word2(LF.ATTR_COIN | GIVES[i - 1]) + '" cells, so the player can\'t take it as one.');
        var hl = p.health;
        if (gives[4] || gives[5] || anyPickup(p, 4) || anyPickup(p, 5)) {
            if (!hl) warn('A block or pickup gives a heart or ammunition, but hearts are off (Settings, Hearts and ammunition): it gives nothing.');
            else if ((gives[5] || anyPickup(p, 5)) && !hl.ammoMax)
                warn('A block or pickup gives ammunition, but shots are unlimited (Shots at most 0): it gives nothing.');
        }
        if (bk.powerRapid && (!p.shooting || !p.shooting.on))
            warn('"Rapid fire with the power-up" is on, but shooting is off (Settings, Shooting).');
        if (bk.powerShoot) {
            var power = false;
            for (t = 0; t < p.tiles.length; t++)
                attrs(p, t).forEach(function (a) { if ((isBlock(a) || isPickup(a)) && itemOf(a) === 2) power = true; });
            if (!p.shooting || !p.shooting.on)
                warn('"Shoot only after the power-up" is on, but shooting is off (Settings, Shooting).');
            else if (!power)
                warn('The player can only shoot after the power-up, but no block or pickup gives one: the player can never shoot.');
        }
    }

    // Problems of a level's map (MapOps.placementWarnings)
    function mapWarnings(p) {
        var w = [], m = p.map, x, y;
        if (!p.blocks) {
            var any = {};
            p.tiles.forEach(function (tl, t) { if (usesBlocks(p, t)) any[t] = true; });
            if (m.rows.some(function (r) { return r.some(function (t) { return any[t]; }); }))
                w.push('The map has blocks or pickups, but they are off in Settings (Blocks and pickups): there, blocks are only solid and pickups only coins.');
            return w;
        }
        var item = p.tiles.map(function (tl, t) { return blockItem(p, t); }), bad = [];
        for (y = 1; y < m.height; y++)
            for (x = 0; x < m.width; x++) {
                var it = item[m.rows[y][x]];
                if (it > 0 && MapOps.tileAttr(p, m.rows[y - 1][x])) bad.push([x, y, it]);
            }
        if (bad.length)
            w.push('The block at column ' + bad[0][0] + ', row ' + bad[0][1] + ' gives the ' + ITEMS[bad[0][2] - 1] +
                ', but the tile above it isn\'t empty: the item will replace it' +
                (bad.length > 1 ? ' (and ' + (bad.length - 1) + ' more blocks like it).' : '.'));
        return w;
    }

    return {
        ITEMS: ITEMS, BEHAVIOURS: BEHAVIOURS, word: word, isBlock: isBlock, isPickup: isPickup, itemOf: itemOf,
        blockItem: blockItem, isItemTile: isItemTile, defaults: defaults, check: check, mapWarnings: mapWarnings
    };
})();
