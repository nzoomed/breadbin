// pack.js - makes game files smaller, so they load faster from a disk.
//
// The packed game starts with a small unpacker (src/unpack.s, built by build.ps1
// into editor/generated/unpack.js), followed by the packed bytes. On the C64 it
// moves the packed bytes to the top of memory, unpacks them to $0801 and starts
// the game as if it had been loaded unpacked.
//
// The packed format, a sequence of tokens (byte-sized, so it unpacks quickly):
//   $00-$7F  t+1 bytes follow as they are (1-128)
//   $80-$BF  copy (t & $3F) + 2 bytes (2-65) from 1-256 bytes back: one byte follows, distance - 1
//   $C0-$FE  copy (t & $3F) + 3 bytes (3-65) from further back: two bytes follow, the distance (low, high)
//   $FF      the end
// The packer picks the cheapest sequence of tokens for the whole file (optimal parsing).
var Pack = (function () {
    'use strict';
    var MAX_LIT = 128, MAX_SHORT = 65, MAX_LONG = 65, MAX_DIST = 65535, MAX_TRIES = 1024;

    function compress(data) {
        var n = data.length, i, k;
        // positions with the same two bytes, newest first (hash chains)
        var head = new Int32Array(65536).fill(-1), prev = new Int32Array(n).fill(-1);
        var sLen = new Int32Array(n), sDist = new Int32Array(n), lLen = new Int32Array(n), lDist = new Int32Array(n);
        for (i = 0; i + 1 < n; i++) {
            var h = data[i] << 8 | data[i + 1], bestS = 0, bestL = 0, dS = 0, dL = 0, tries = 0;
            for (var j = head[h]; j >= 0 && i - j <= MAX_DIST && tries < MAX_TRIES; j = prev[j], tries++) {
                var max = Math.min(MAX_LONG, n - i);
                for (k = 2; k < max && data[j + k] === data[i + k]; k++) { /* longer */ }
                if (i - j <= 256 && k > bestS) { bestS = Math.min(k, MAX_SHORT); dS = i - j; }
                if (k > bestL) { bestL = k; dL = i - j; }
                if (bestL >= max) break;
            }
            sLen[i] = bestS; sDist[i] = dS; lLen[i] = bestL; lDist[i] = dL;
            prev[i] = head[h]; head[h] = i;
        }
        // cost[i]: fewest bytes for data[i..]; how[i]: the token chosen there
        var cost = new Float64Array(n + 1), kind = new Int8Array(n), len = new Int32Array(n);
        cost[n] = 0;
        for (i = n - 1; i >= 0; i--) {
            var best = Infinity, bk = 0, bl = 0, c;
            for (k = 1; k <= MAX_LIT && i + k <= n; k++) {
                c = 1 + k + cost[i + k];
                if (c < best) { best = c; bk = 0; bl = k; }
            }
            for (k = 2; k <= sLen[i]; k++) {
                c = 2 + cost[i + k];
                if (c < best) { best = c; bk = 1; bl = k; }
            }
            for (k = 3; k <= lLen[i]; k++) {
                c = 3 + cost[i + k];
                if (c < best) { best = c; bk = 2; bl = k; }
            }
            cost[i] = best; kind[i] = bk; len[i] = bl;
        }
        var out = [];
        for (i = 0; i < n; i += len[i]) {
            if (kind[i] === 0) {
                out.push(len[i] - 1);
                for (k = 0; k < len[i]; k++) out.push(data[i + k]);
            } else if (kind[i] === 1) {
                out.push(0x80 | (len[i] - 2), sDist[i] - 1);
            } else {
                out.push(0xc0 | (len[i] - 3), lDist[i] & 255, lDist[i] >> 8);
            }
        }
        out.push(0xff);
        return new Uint8Array(out);
    }

    // The same as the 6502 unpacker does (for the tests).
    function decompress(packed) {
        var out = [], i = 0;
        for (;;) {
            var t = packed[i++], n, d;
            if (t === 0xff || t === undefined) break;
            if (t < 0x80) { for (n = t + 1; n--;) out.push(packed[i++]); continue; }
            if (t < 0xc0) { n = (t & 0x3f) + 2; d = packed[i++] + 1; }
            else { n = (t & 0x3f) + 3; d = packed[i] | packed[i + 1] << 8; i += 2; }
            for (var from = out.length - d; n--; from++) out.push(out[from]);
        }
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
        var first = 0xd0 - pages;                         // packed bytes go just below $D000 (I/O)
        if ((first << 8) < 0x0801 + data.length || (first << 8) < dataAt + packed.length)
            throw new Error('The game is too big to pack.');
        var out = new Uint8Array(stub.length + packed.length);
        out.set(stub, 0);
        out.set(packed, stub.length);
        // the unpacker's parameters, the last 7 bytes of it
        var p = stub.length - 7, srcLast = dataAt + (pages - 1) * 256;
        out[p] = pages;
        out[p + 1] = srcLast & 255; out[p + 2] = srcLast >> 8;
        out[p + 3] = 0xcf;                                // the last page in high memory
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
