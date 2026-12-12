// project.js - saving and opening project files (.c64proj, JSON).
// Version 3 holds tile sets, version 2 a game of several levels (levels.js);
// files of versions 1 and 2 still open.
var Project = (function () {
    'use strict';
    var KIND = 'c64-engine project';
    var VERSION = 3;

    // JSON with arrays of numbers kept on one line (a map row per line),
    // so project files stay readable and diff well.
    function format(v, indent) {
        var pad = new Array(indent + 1).join('  '), pad2 = pad + '  ';
        if (Array.isArray(v)) {
            if (v.every(function (x) { return typeof x !== 'object' || x === null; }))
                return '[' + v.map(function (x) { return JSON.stringify(x); }).join(', ') + ']';
            return '[\n' + v.map(function (x) { return pad2 + format(x, indent + 1); }).join(',\n') + '\n' + pad + ']';
        }
        if (v && typeof v === 'object') {
            var keys = Object.keys(v);
            if (!keys.length) return '{}';
            return '{\n' + keys.map(function (k) {
                return pad2 + JSON.stringify(k) + ': ' + format(v[k], indent + 1);
            }).join(',\n') + '\n' + pad + '}';
        }
        return JSON.stringify(v);
    }

    function save(p) {
        return format({ kind: KIND, version: VERSION, project: Levels.forFile(Levels.adopt(p)) }, 0) + '\n';
    }

    function open(text) {
        var d;
        try { d = JSON.parse(text); } catch (e) { throw new Error('This file is not a project file (it is not valid JSON).'); }
        if (!d || d.kind !== KIND || !d.project) throw new Error('This file is not a project file for this editor.');
        if (d.version > VERSION) throw new Error('This project was saved by a newer editor (version ' + d.version + ').');
        return Levels.adopt(d.project);
    }

    return { save: save, open: open };
})();
