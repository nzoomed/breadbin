// cpu6502.js - a 6502 (the C64's processor), enough to run a tune's code:
// the editor runs an imported .sid to see how much processor time it takes
// each frame and which memory it uses (music.js). It counts cycles (with the
// extra cycle for crossing a page and for a branch taken), knows every
// documented instruction and the undocumented ones players use (LAX, SAX,
// DCP, ISC, SLO, RLA, SRE, RRA, ANC, ALR, ARR, SBX, the NOPs). No interrupts.
//
//   var cpu = CPU6502.create(read, write);   // read(addr) -> byte, write(addr, byte)
//   cpu.call(addr, a, maxCycles)             // JSR addr with A set; returns the cycles it took
var CPU6502 = (function () {
    'use strict';

    // opcode -> [operation, addressing mode, cycles]
    var OPS = {};
    function def(list) {
        list.trim().split(/\s+/).forEach(function (e) {
            var f = e.split(':');
            OPS[parseInt(f[0], 16)] = [f[1], f[2], +f[3]];
        });
    }
    def('00:BRK:imp:7 01:ORA:izx:6 05:ORA:zp:3 06:ASL:zp:5 08:PHP:imp:3 09:ORA:imm:2 0A:ASL:acc:2 0D:ORA:abs:4 0E:ASL:abs:6 ' +
        '10:BPL:rel:2 11:ORA:izy:5 15:ORA:zpx:4 16:ASL:zpx:6 18:CLC:imp:2 19:ORA:aby:4 1D:ORA:abx:4 1E:ASL:abx:7 ' +
        '20:JSR:abs:6 21:AND:izx:6 24:BIT:zp:3 25:AND:zp:3 26:ROL:zp:5 28:PLP:imp:4 29:AND:imm:2 2A:ROL:acc:2 2C:BIT:abs:4 2D:AND:abs:4 2E:ROL:abs:6 ' +
        '30:BMI:rel:2 31:AND:izy:5 35:AND:zpx:4 36:ROL:zpx:6 38:SEC:imp:2 39:AND:aby:4 3D:AND:abx:4 3E:ROL:abx:7 ' +
        '40:RTI:imp:6 41:EOR:izx:6 45:EOR:zp:3 46:LSR:zp:5 48:PHA:imp:3 49:EOR:imm:2 4A:LSR:acc:2 4C:JMP:abs:3 4D:EOR:abs:4 4E:LSR:abs:6 ' +
        '50:BVC:rel:2 51:EOR:izy:5 55:EOR:zpx:4 56:LSR:zpx:6 58:CLI:imp:2 59:EOR:aby:4 5D:EOR:abx:4 5E:LSR:abx:7 ' +
        '60:RTS:imp:6 61:ADC:izx:6 65:ADC:zp:3 66:ROR:zp:5 68:PLA:imp:4 69:ADC:imm:2 6A:ROR:acc:2 6C:JMP:ind:5 6D:ADC:abs:4 6E:ROR:abs:6 ' +
        '70:BVS:rel:2 71:ADC:izy:5 75:ADC:zpx:4 76:ROR:zpx:6 78:SEI:imp:2 79:ADC:aby:4 7D:ADC:abx:4 7E:ROR:abx:7 ' +
        '81:STA:izx:6 84:STY:zp:3 85:STA:zp:3 86:STX:zp:3 88:DEY:imp:2 8A:TXA:imp:2 8C:STY:abs:4 8D:STA:abs:4 8E:STX:abs:4 ' +
        '90:BCC:rel:2 91:STA:izy:6 94:STY:zpx:4 95:STA:zpx:4 96:STX:zpy:4 98:TYA:imp:2 99:STA:aby:5 9A:TXS:imp:2 9D:STA:abx:5 ' +
        'A0:LDY:imm:2 A1:LDA:izx:6 A2:LDX:imm:2 A4:LDY:zp:3 A5:LDA:zp:3 A6:LDX:zp:3 A8:TAY:imp:2 A9:LDA:imm:2 AA:TAX:imp:2 AC:LDY:abs:4 AD:LDA:abs:4 AE:LDX:abs:4 ' +
        'B0:BCS:rel:2 B1:LDA:izy:5 B4:LDY:zpx:4 B5:LDA:zpx:4 B6:LDX:zpy:4 B8:CLV:imp:2 B9:LDA:aby:4 BA:TSX:imp:2 BC:LDY:abx:4 BD:LDA:abx:4 BE:LDX:aby:4 ' +
        'C0:CPY:imm:2 C1:CMP:izx:6 C4:CPY:zp:3 C5:CMP:zp:3 C6:DEC:zp:5 C8:INY:imp:2 C9:CMP:imm:2 CA:DEX:imp:2 CC:CPY:abs:4 CD:CMP:abs:4 CE:DEC:abs:6 ' +
        'D0:BNE:rel:2 D1:CMP:izy:5 D5:CMP:zpx:4 D6:DEC:zpx:6 D8:CLD:imp:2 D9:CMP:aby:4 DD:CMP:abx:4 DE:DEC:abx:7 ' +
        'E0:CPX:imm:2 E1:SBC:izx:6 E4:CPX:zp:3 E5:SBC:zp:3 E6:INC:zp:5 E8:INX:imp:2 E9:SBC:imm:2 EA:NOP:imp:2 EC:CPX:abs:4 ED:SBC:abs:4 EE:INC:abs:6 ' +
        'F0:BEQ:rel:2 F1:SBC:izy:5 F5:SBC:zpx:4 F6:INC:zpx:6 F8:SED:imp:2 F9:SBC:aby:4 FD:SBC:abx:4 FE:INC:abx:7 ' +
        // undocumented
        'A3:LAX:izx:6 A7:LAX:zp:3 AF:LAX:abs:4 B3:LAX:izy:5 B7:LAX:zpy:4 BF:LAX:aby:4 83:SAX:izx:6 87:SAX:zp:3 8F:SAX:abs:4 97:SAX:zpy:4 ' +
        '0B:ANC:imm:2 2B:ANC:imm:2 4B:ALR:imm:2 6B:ARR:imm:2 CB:SBX:imm:2 EB:SBC:imm:2 ' +
        '1A:NOP:imp:2 3A:NOP:imp:2 5A:NOP:imp:2 7A:NOP:imp:2 DA:NOP:imp:2 FA:NOP:imp:2 80:NOP:imm:2 82:NOP:imm:2 89:NOP:imm:2 C2:NOP:imm:2 E2:NOP:imm:2 ' +
        '04:NOP:zp:3 44:NOP:zp:3 64:NOP:zp:3 14:NOP:zpx:4 34:NOP:zpx:4 54:NOP:zpx:4 74:NOP:zpx:4 D4:NOP:zpx:4 F4:NOP:zpx:4 ' +
        '0C:NOP:abs:4 1C:NOP:abx:4 3C:NOP:abx:4 5C:NOP:abx:4 7C:NOP:abx:4 DC:NOP:abx:4 FC:NOP:abx:4');
    // the read-modify-write pairs: SLO, RLA, SRE, RRA, DCP, ISC
    [['SLO', 0x00], ['RLA', 0x20], ['SRE', 0x40], ['RRA', 0x60], ['DCP', 0xc0], ['ISC', 0xe0]].forEach(function (r) {
        [[0x03, 'izx', 8], [0x07, 'zp', 5], [0x0f, 'abs', 6], [0x13, 'izy', 8], [0x17, 'zpx', 6], [0x1b, 'aby', 7], [0x1f, 'abx', 7]]
            .forEach(function (m) { OPS[r[1] + m[0]] = [r[0], m[1], m[2]]; });
    });
    // these never take the extra cycle for a page crossing
    var WRITES = { STA: 1, STX: 1, STY: 1, SAX: 1, ASL: 1, LSR: 1, ROL: 1, ROR: 1, INC: 1, DEC: 1,
        SLO: 1, RLA: 1, SRE: 1, RRA: 1, DCP: 1, ISC: 1 };

    function create(read, write) {
        var c = { a: 0, x: 0, y: 0, sp: 0xff, pc: 0, cycles: 0, n: 0, v: 0, d: 0, i: 1, z: 0, cf: 0 };

        function rd16(a) { return read(a & 0xffff) | (read((a + 1) & 0xffff) << 8); }
        function rd16zp(a) { return read(a & 0xff) | (read((a + 1) & 0xff) << 8); }
        function push(v) { write(0x100 | c.sp, v & 255); c.sp = (c.sp - 1) & 255; }
        function pull() { c.sp = (c.sp + 1) & 255; return read(0x100 | c.sp); }
        function nz(v) { v &= 255; c.n = v >> 7; c.z = v ? 0 : 1; return v; }
        function flags() { return (c.n << 7) | (c.v << 6) | 0x20 | (c.d << 3) | (c.i << 2) | (c.z << 1) | c.cf; }
        function setFlags(v) { c.n = v >> 7 & 1; c.v = v >> 6 & 1; c.d = v >> 3 & 1; c.i = v >> 2 & 1; c.z = v >> 1 & 1; c.cf = v & 1; }

        function adc(m) {
            if (c.d) {                              // decimal
                var lo = (c.a & 15) + (m & 15) + c.cf, hi = (c.a >> 4) + (m >> 4);
                if (lo > 9) { lo += 6; hi++; }
                c.z = ((c.a + m + c.cf) & 255) ? 0 : 1;
                c.n = (hi >> 3) & 1;
                c.v = (~(c.a ^ m) & (c.a ^ (hi << 4)) & 0x80) ? 1 : 0;
                if (hi > 9) hi += 6;
                c.cf = hi > 15 ? 1 : 0;
                c.a = ((hi << 4) | (lo & 15)) & 255;
                return;
            }
            var r = c.a + m + c.cf;
            c.v = (~(c.a ^ m) & (c.a ^ r) & 0x80) ? 1 : 0;
            c.cf = r > 255 ? 1 : 0;
            c.a = nz(r);
        }
        function sbc(m) {
            if (c.d) {
                var r = c.a - m - (1 - c.cf), lo = (c.a & 15) - (m & 15) - (1 - c.cf), hi = (c.a >> 4) - (m >> 4);
                if (lo < 0) { lo -= 6; hi--; }
                if (hi < 0) hi -= 6;
                c.v = ((c.a ^ m) & (c.a ^ r) & 0x80) ? 1 : 0;
                c.cf = r >= 0 ? 1 : 0;
                nz(r);
                c.a = ((hi << 4) | (lo & 15)) & 255;
                return;
            }
            adc(m ^ 255);
        }
        function cmp(r, m) { var t = r - m; c.cf = t >= 0 ? 1 : 0; nz(t); }

        function step() {
            var at = c.pc, op = read(at), e = OPS[op];
            if (!e) { var err = new Error('unknown instruction $' + hex2(op) + ' at $' + hex4(at)); err.unknown = true; throw err; }
            var name = e[0], mode = e[1], cyc = e[2], addr = 0, base, t, m;
            c.pc = (at + 1) & 0xffff;
            switch (mode) {
                case 'imm': addr = c.pc; c.pc = (c.pc + 1) & 0xffff; break;
                case 'zp': addr = read(c.pc); c.pc = (c.pc + 1) & 0xffff; break;
                case 'zpx': addr = (read(c.pc) + c.x) & 255; c.pc = (c.pc + 1) & 0xffff; break;
                case 'zpy': addr = (read(c.pc) + c.y) & 255; c.pc = (c.pc + 1) & 0xffff; break;
                case 'abs': addr = rd16(c.pc); c.pc = (c.pc + 2) & 0xffff; break;
                case 'abx': base = rd16(c.pc); addr = (base + c.x) & 0xffff; c.pc = (c.pc + 2) & 0xffff;
                    if (!WRITES[name] && (base & 0xff00) !== (addr & 0xff00)) cyc++; break;
                case 'aby': base = rd16(c.pc); addr = (base + c.y) & 0xffff; c.pc = (c.pc + 2) & 0xffff;
                    if (!WRITES[name] && (base & 0xff00) !== (addr & 0xff00)) cyc++; break;
                case 'izx': addr = rd16zp(read(c.pc) + c.x); c.pc = (c.pc + 1) & 0xffff; break;
                case 'izy': base = rd16zp(read(c.pc)); addr = (base + c.y) & 0xffff; c.pc = (c.pc + 1) & 0xffff;
                    if (!WRITES[name] && (base & 0xff00) !== (addr & 0xff00)) cyc++; break;
                case 'ind': t = rd16(c.pc); addr = read(t) | (read((t & 0xff00) | ((t + 1) & 255)) << 8); c.pc = (c.pc + 2) & 0xffff; break;
                case 'rel': t = read(c.pc); c.pc = (c.pc + 1) & 0xffff; addr = (c.pc + (t < 128 ? t : t - 256)) & 0xffff; break;
            }
            function branch(cond) {
                if (!cond) return;
                cyc += (c.pc & 0xff00) === (addr & 0xff00) ? 1 : 2;
                c.pc = addr;
            }
            function rmw(f) { var v = f(read(addr)); write(addr, v); return v; }
            function asl(v) { c.cf = v >> 7; return nz(v << 1); }
            function lsr(v) { c.cf = v & 1; return nz(v >> 1); }
            function rol(v) { var r = (v << 1) | c.cf; c.cf = v >> 7; return nz(r); }
            function ror(v) { var r = (v >> 1) | (c.cf << 7); c.cf = v & 1; return nz(r); }
            switch (name) {
                case 'LDA': c.a = nz(read(addr)); break;
                case 'LDX': c.x = nz(read(addr)); break;
                case 'LDY': c.y = nz(read(addr)); break;
                case 'LAX': c.a = c.x = nz(read(addr)); break;
                case 'STA': write(addr, c.a); break;
                case 'STX': write(addr, c.x); break;
                case 'STY': write(addr, c.y); break;
                case 'SAX': write(addr, c.a & c.x); break;
                case 'TAX': c.x = nz(c.a); break;
                case 'TAY': c.y = nz(c.a); break;
                case 'TXA': c.a = nz(c.x); break;
                case 'TYA': c.a = nz(c.y); break;
                case 'TSX': c.x = nz(c.sp); break;
                case 'TXS': c.sp = c.x; break;
                case 'PHA': push(c.a); break;
                case 'PHP': push(flags() | 0x10); break;
                case 'PLA': c.a = nz(pull()); break;
                case 'PLP': setFlags(pull()); break;
                case 'ORA': c.a = nz(c.a | read(addr)); break;
                case 'AND': c.a = nz(c.a & read(addr)); break;
                case 'EOR': c.a = nz(c.a ^ read(addr)); break;
                case 'ADC': adc(read(addr)); break;
                case 'SBC': sbc(read(addr)); break;
                case 'CMP': cmp(c.a, read(addr)); break;
                case 'CPX': cmp(c.x, read(addr)); break;
                case 'CPY': cmp(c.y, read(addr)); break;
                case 'BIT': m = read(addr); c.n = m >> 7; c.v = (m >> 6) & 1; c.z = (c.a & m) ? 0 : 1; break;
                case 'INC': rmw(function (v) { return nz(v + 1); }); break;
                case 'DEC': rmw(function (v) { return nz(v - 1); }); break;
                case 'INX': c.x = nz(c.x + 1); break;
                case 'INY': c.y = nz(c.y + 1); break;
                case 'DEX': c.x = nz(c.x - 1); break;
                case 'DEY': c.y = nz(c.y - 1); break;
                case 'ASL': if (mode === 'acc') c.a = asl(c.a); else rmw(asl); break;
                case 'LSR': if (mode === 'acc') c.a = lsr(c.a); else rmw(lsr); break;
                case 'ROL': if (mode === 'acc') c.a = rol(c.a); else rmw(rol); break;
                case 'ROR': if (mode === 'acc') c.a = ror(c.a); else rmw(ror); break;
                case 'SLO': m = rmw(asl); c.a = nz(c.a | m); break;
                case 'RLA': m = rmw(rol); c.a = nz(c.a & m); break;
                case 'SRE': m = rmw(lsr); c.a = nz(c.a ^ m); break;
                case 'RRA': m = rmw(ror); adc(m); break;
                case 'DCP': m = rmw(function (v) { return (v - 1) & 255; }); cmp(c.a, m); break;
                case 'ISC': m = rmw(function (v) { return (v + 1) & 255; }); sbc(m); break;
                case 'ANC': c.a = nz(c.a & read(addr)); c.cf = c.n; break;
                case 'ALR': c.a = lsr(c.a & read(addr)); break;
                case 'ARR': c.a = nz(((c.a & read(addr)) >> 1) | (c.cf << 7)); c.cf = (c.a >> 6) & 1; c.v = ((c.a >> 6) ^ (c.a >> 5)) & 1; break;
                case 'SBX': t = (c.a & c.x) - read(addr); c.cf = t >= 0 ? 1 : 0; c.x = nz(t); break;
                case 'JMP': c.pc = addr; break;
                case 'JSR': t = (c.pc - 1) & 0xffff; push(t >> 8); push(t); c.pc = addr; break;
                case 'RTS': t = pull(); t |= pull() << 8; c.pc = (t + 1) & 0xffff; break;
                case 'RTI': setFlags(pull()); t = pull(); t |= pull() << 8; c.pc = t; break;
                case 'BRK': t = (c.pc + 1) & 0xffff; push(t >> 8); push(t); push(flags() | 0x10); c.i = 1; c.pc = rd16(0xfffe); break;
                case 'BPL': branch(!c.n); break;
                case 'BMI': branch(c.n); break;
                case 'BVC': branch(!c.v); break;
                case 'BVS': branch(c.v); break;
                case 'BCC': branch(!c.cf); break;
                case 'BCS': branch(c.cf); break;
                case 'BNE': branch(!c.z); break;
                case 'BEQ': branch(c.z); break;
                case 'CLC': c.cf = 0; break;
                case 'SEC': c.cf = 1; break;
                case 'CLI': c.i = 0; break;
                case 'SEI': c.i = 1; break;
                case 'CLV': c.v = 0; break;
                case 'CLD': c.d = 0; break;
                case 'SED': c.d = 1; break;
                case 'NOP': break;
            }
            c.cycles += cyc;
            return cyc;
        }

        // JSR to addr with A set, until it returns (to $FFFF); the cycles it took
        // (the JSR and RTS included). Throws if it runs past maxCycles.
        c.call = function (addr, a, maxCycles) {
            var start = c.cycles;
            c.a = a & 255; c.x = 0; c.y = 0; c.d = 0; c.i = 1;
            push(0xff); push(0xfe);
            c.pc = addr;
            c.cycles += 6;
            while (c.pc !== 0xffff) {
                step();
                if (c.cycles - start > maxCycles) {
                    var e = new Error('runs on for more than ' + maxCycles + ' cycles');
                    e.timeout = true; throw e;
                }
            }
            return c.cycles - start;
        };
        c.step = step;
        return c;
    }

    function hex2(v) { return (v < 16 ? '0' : '') + v.toString(16).toUpperCase(); }
    function hex4(v) { return hex2(v >> 8) + hex2(v & 255); }

    return { create: create, hex2: hex2, hex4: hex4 };
})();
