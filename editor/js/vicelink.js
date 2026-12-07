// vicelink.js - talks to helper.ps1 (started by editor.bat), which runs games in VICE.
// The helper opens the editor as http://localhost:6464/#key=...; the key proves to the
// helper that a request comes from this page. It is kept for this tab only.
var ViceLink = (function () {
    'use strict';
    var STORE = 'c64-level-editor-helper-key';
    var key = null;

    function init() {
        var m = /[#&]key=([0-9a-f]{32})/.exec(location.hash);
        try {
            if (m) sessionStorage.setItem(STORE, m[1]);
            key = sessionStorage.getItem(STORE);
        } catch (e) { key = m ? m[1] : null; }
        // keep the key out of the address bar (and out of bookmarks)
        if (m && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
    }

    // True when the page was opened by the helper (so Play can start VICE).
    function available() { return /^https?:$/.test(location.protocol) && !!key; }

    function request(method, path, body) {
        if (!available()) return Promise.reject(new Error('Start the editor with editor.bat to play in VICE.'));
        return fetch(path, {
            method: method, body: body, cache: 'no-store',
            headers: { 'X-Editor-Key': key, 'Content-Type': 'application/octet-stream' }
        }).then(function (r) {
            return r.json().catch(function () { return { ok: false, error: 'The helper gave no answer (' + r.status + ').' }; });
        }, function () {
            throw new Error('The helper is not running: start the editor again with editor.bat.');
        }).then(function (j) {
            if (j.error === 'refused') throw new Error('The helper did not accept this page: start the editor again with editor.bat.');
            return j;
        });
    }

    // { ok, vice: 'x64sc.exe' or null }
    function status() { return request('GET', '/helper/status'); }

    // Runs a game (Uint8Array, a .prg) in VICE. Resolves { ok, vice, bytes } or { ok: false, error }.
    function play(prg) { return request('POST', '/helper/play', prg); }

    // Plays a tune (Uint8Array, a .sid file) in VSID, VICE's tune player.
    function listen(sid) { return request('POST', '/helper/listen', sid); }

    init();
    return { available: available, status: status, play: play, listen: listen };
})();
