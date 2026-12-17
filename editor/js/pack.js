// pack.js - makes game files smaller, so they load faster from a disk.
//
// The packed game starts with a small unpacker (src/unpack.s, built by build.ps1
// into editor/generated/unpack.js), followed by the packed bytes. On the C64 it
// moves the packed bytes to the top of memory, unpacks them to $0801 and starts
// the game as if it had been loaded unpacked.
//
// The packed format: a stream of bits (taken 8 at a time from bytes, highest bit
// first), with whole bytes (literal bytes, the low byte of a distance) in the
// same stream at the point the unpacker needs them. Numbers of 1 and more are
// written in an interleaved Elias gamma code: for each bit of the number after
// its leading 1, a 0 and that bit; then a 1. So 1 is "1", 2 is "001", 3 is
// "011", 4 is "00001", ... (small numbers are short).
//
//   Before the first item, and after a copy:  0 = literals, 1 = a copy from a new distance
//   After literals:                           0 = a copy from the last distance, 1 = from a new one
//   literals:         gamma(count), then the bytes
//   copy, new:        gamma(((distance - 1) >> 8) + 1), a byte (distance - 1) & 255,
//                     then gamma(length - 1): 2 bytes and more
//   copy, last:       gamma(length): 1 byte and more, from the distance of the copy before
//   the end:          a copy from a new distance with gamma(256) (so distances go up to 65280)
//
// The packer picks the cheapest way through the whole file: for each position
// the cheapest way to arrive there after literals and after a copy (each with
// its last distance), trying every length of every copy it finds.
var Pack = (function () {
    'use strict';
    var MAX_DIST = 65280, MAX_TRIES = 512, MAX_LEN = 4096, LIT_STARTS = 48, LEN_STEPS = 64;

    function gammaBits(v) { var b = 1; while (v > 1) { b += 2; v >>>= 1; } return b; }

    function compress(data) {
        var n = data.length, i, k;
        // the copies found at each position: lengths and distances (hash chains of 2 bytes)
        var head = new Int32Array(65536).fill(-1), prev = new Int32Array(Math.max(n, 1)).fill(-1);
        var found = new Array(n), carry = null;
        for (i = 0; i + 1 < n; i++) {
            var h = data[i] << 8 | data[i + 1], list = [], best = 1, max = Math.min(MAX_LEN, n - i);
            if (carry && carry.len > 256) {              // inside a long copy: it goes on, one shorter
                carry = { len: carry.len - 1, dist: carry.dist };
                list.push(carry);
            } else {
                for (var j = head[h], tries = 0; j >= 0 && i - j <= MAX_DIST && tries < MAX_TRIES; j = prev[j], tries++) {
                    for (k = 2; k < max && data[j + k] === data[i + k]; k++) { /* longer */ }
                    if (k > best) { best = k; list.push({ len: k, dist: i - j }); if (k >= max) break; }
                }
                carry = list.length ? list[list.length - 1] : null;
            }
            found[i] = list;
            prev[i] = head[h]; head[h] = i;
        }

        // two ways to arrive at each position: after literals (L) and after a copy (M)
        var INF = 1e18;
        var lCost = new Float64Array(n + 1).fill(INF), lStart = new Int32Array(n + 1), lDist = new Int32Array(n + 1);
        var mCost = new Float64Array(n + 1).fill(INF), mDist = new Int32Array(n + 1), mFrom = new Int32Array(n + 1),
            mKind = new Int8Array(n + 1), mLen = new Int32Array(n + 1);
        mCost[0] = 0; mDist[0] = 1;
        function arriveM(at, cost, dist, from, kind, len) {
            if (cost < mCost[at]) { mCost[at] = cost; mDist[at] = dist; mFrom[at] = from; mKind[at] = kind; mLen[at] = len; }
        }
        for (i = 0; i <= n; i++) {
            // literals ending at i: the run before, one longer, or a new run from a copy shortly before
            if (i > 0) {
                var s = lStart[i - 1], c;
                if (lCost[i - 1] < INF) {
                    c = mCost[s] + 1 + gammaBits(i - s) + 8 * (i - s);
                    if (c < lCost[i]) { lCost[i] = c; lStart[i] = s; lDist[i] = mDist[s]; }
                }
                for (s = Math.max(0, i - LIT_STARTS); s < i; s++) {
                    if (mCost[s] >= INF) continue;
                    c = mCost[s] + 1 + gammaBits(i - s) + 8 * (i - s);
                    if (c < lCost[i]) { lCost[i] = c; lStart[i] = s; lDist[i] = mDist[s]; }
                }
            }
            if (i === n) break;
            // a copy from a new distance, after literals or after a copy
            var fromL = lCost[i] < mCost[i], base = fromL ? lCost[i] : mCost[i], lo = 2;
            if (base < INF && found[i]) {
                found[i].forEach(function (f) {
                    var dc = base + 1 + gammaBits(((f.dist - 1) >> 8) + 1) + 8, hi = f.len;
                    for (var L = lo; L <= hi; L++) {
                        if (L - lo >= LEN_STEPS && L < hi) continue;          // (very long ones: only the longest)
                        arriveM(i + L, dc + gammaBits(L - 1), f.dist, i, fromL ? 1 : 2, L);
                    }
                    lo = hi + 1;
                });
            }
            // a copy from the last distance, after literals
            if (lCost[i] < INF) {
                var d = lDist[i], m = 0;
                if (d <= i) while (i + m < n && m < MAX_LEN && data[i + m] === data[i + m - d]) m++;
                for (var L = 1; L <= m; L++) {
                    if (L > LEN_STEPS && L < m) continue;
                    arriveM(i + L, lCost[i] + 1 + gammaBits(L), d, i, 3, L);
                }
            }
        }

        // back from the end: the items in order
        var items = [], at = n, inL = lCost[n] < mCost[n];
        while (at > 0) {
            if (inL) { var st = lStart[at]; items.push({ lit: at - st, at: st }); at = st; inL = false; }
            else { items.push({ kind: mKind[at], len: mLen[at], dist: mDist[at] }); inL = mKind[at] === 1 || mKind[at] === 3; at = mFrom[at]; }
        }
        items.reverse();

        // write the bits and bytes
        var out = [], bitAt = -1, bits = 8;
        function bit(b) {
            if (bits === 8) { out.push(0); bitAt = out.length - 1; bits = 0; }
            if (b) out[bitAt] |= 0x80 >> bits;
            bits++;
        }
        function gamma(v) {
            var top = 31 - Math.clz32(v);
            for (var b = top - 1; b >= 0; b--) { bit(0); bit(v >> b & 1); }
            bit(1);
        }
        items.forEach(function (it) {
            if (it.lit) {
                bit(0);                                    // literals (only ever after a copy)
                gamma(it.lit);
                for (var q = 0; q < it.lit; q++) out.push(data[it.at + q]);
            } else if (it.kind === 3) {
                bit(0);                                    // after literals: the last distance
                gamma(it.len);
            } else {
                bit(1);                                    // a new distance
                gamma(((it.dist - 1) >> 8) + 1);
                out.push((it.dist - 1) & 255);
                gamma(it.len - 1);
            }
        });
        bit(1);
        gamma(256);                                        // the end
        return new Uint8Array(out);
    }

    // The same as the 6502 unpacker does. info.lead: how far the unpacked bytes ever get ahead of the packed
    // ones read (the packed bytes may lie over the end of the game if they start that far after its start).
    function decompress(packed, info) {
        var out = [], p = 0, bits = 0, cnt = 0, dist = 1, afterLit = false, lead = 0;
        function byte() { return packed[p++]; }
        function bit() {
            if (cnt === 0) { bits = byte(); cnt = 8; }
            cnt--;
            return bits >> cnt & 1;
        }
        function gamma() { var v = 1; while (!bit()) v = v * 2 + bit(); return v; }
        for (var guard = 0; p <= packed.length && guard < 1e7; guard++) {
            var b = bit(), len;
            if (!afterLit && !b) {                         // literals
                for (len = gamma(); len--;) { out.push(byte()); lead = Math.max(lead, out.length - p); }
                afterLit = true;
                continue;
            }
            if (afterLit && !b) len = gamma();             // the last distance
            else {
                var hi = gamma();
                if (hi === 256) break;
                dist = ((hi - 1) << 8 | byte()) + 1;
                len = gamma() + 1;
            }
            for (var from = out.length - dist; len--; from++) out.push(out[from]);
            lead = Math.max(lead, out.length - p);
            afterLit = false;
        }
        if (info) info.lead = lead;
        return new Uint8Array(out);
    }

    // The address a .prg starts at: the number after SYS in its BASIC line.
    function sysAddress(prg) {
        for (var i = 2; i < Math.min(prg.length, 40); i++) {
            if (prg[i] === 0x9e) {
                var s = '';
                for (i++; prg[i] === 0x20; i++) { /* spaces */ }
                for (; prg[i] >= 0x30 && prg[i] <= 0x39; i++) s += String.fromCharCode(prg[i]);
                if (s) return +s;
            }
        }
        throw new Error('The game file has no SYS line to start it with.');
    }

    // A packed game (.prg) from a game (.prg loading at $0801) and the unpacker (.prg).
    function pack(prg, stub) {
        if (prg[0] !== 0x01 || prg[1] !== 0x08) throw new Error('Only games that load at $0801 can be packed.');
        if (!stub) throw new Error('The unpacker is missing: run .\\build.ps1 once, then reload the editor.');
        var entry = sysAddress(prg), data = prg.subarray(2), packed = compress(data);
        var dataAt = 0x0801 + stub.length - 2, pages = Math.ceil(packed.length / 256);
        var first = 0x100 - pages;                        // packed bytes go to the top of memory
        var info = {};
        decompress(packed, info);
        if ((first << 8) < 0x0801 + info.lead || (first << 8) < dataAt + packed.length)
            throw new Error('The game is too big to pack.');
        var out = new Uint8Array(stub.length + packed.length);
        out.set(stub, 0);
        out.set(packed, stub.length);
        // the unpacker's parameters, the last 7 bytes of it
        var p = stub.length - 7, srcLast = dataAt + (pages - 1) * 256;
        out[p] = pages;
        out[p + 1] = srcLast & 255; out[p + 2] = srcLast >> 8;
        out[p + 3] = 0xff;                                // the last page in high memory
        out[p + 4] = first;
        out[p + 5] = entry & 255; out[p + 6] = entry >> 8;
        return out;
    }

    function stub() {
        if (!window.UNPACK_PRG_B64) return null;
        var s = atob(window.UNPACK_PRG_B64), b = new Uint8Array(s.length);
        for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
        return b;
    }

    return {
        compress: compress, decompress: decompress, sysAddress: sysAddress,
        pack: function (prg) { return pack(prg, stub()); }
    };
})();
