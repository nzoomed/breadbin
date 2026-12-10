// sounds.js - sound effects: one for each game event, played by the engine on
// SID voice 3 (src/sfx.inc). Presets, the bytes of the level block, plain-words
// descriptions, and a preview that imitates the SID closely enough to judge a
// sound by ear.
//
// A sound in a project: {wave, attack, decay, sustain, release, pitch, slide,
// pulse, length, stepAt, step}
//   wave: 0 off, 16 triangle, 32 sawtooth, 64 pulse, 128 noise
//   attack, decay, sustain, release: the SID's envelope, 0-15 each
//   pitch: SID frequency value (PAL: Hz x 17.03); slide: added every frame (signed)
//   pulse: pulse width / 16 (128 = square); length: frames the note is held
//   stepAt: the frame the pitch steps by step (0 = never)
var SoundOps = (function () {
    'use strict';

    var EVENTS = [
        { key: 'jump', name: 'Jump' },
        { key: 'coin', name: 'Coin' },
        { key: 'stomp', name: 'Stomp' },
        { key: 'hurt', name: 'Losing a life' },
        { key: 'goal', name: 'Level complete' },
        { key: 'over', name: 'Game over' },
        { key: 'shoot', name: 'Shooting' },
        { key: 'block', name: 'Block bumped' },
        { key: 'power', name: 'Pickup (life, power-up, bonus)' }
    ];
    var WAVES = [[0, 'Off'], [16, 'Triangle (soft)'], [32, 'Sawtooth (buzzy)'], [64, 'Pulse (bright)'], [128, 'Noise']];
    var CLOCK = 985248;                     // PAL
    var HZ = CLOCK / 16777216;              // Hz per unit of pitch
    var ATTACK_MS = [2, 8, 16, 24, 38, 56, 68, 80, 100, 250, 500, 800, 1000, 3000, 5000, 8000];

    function S(name, wave, ad, sr, pitch, slide, pulse, length, stepAt, step) {
        return {
            name: name, sound: {
                wave: wave, attack: ad >> 4, decay: ad & 15, sustain: sr >> 4, release: sr & 15,
                pitch: pitch, slide: slide, pulse: pulse, length: length, stepAt: stepAt, step: step
            }
        };
    }
    // The first preset of each event is the test level's (levels/test/level.s).
    var PRESETS = [
        [S('Blip', 64, 0x09, 0x00, 0x1a90, 0xc0, 0x80, 8, 0, 0),
         S('Boing', 16, 0x0a, 0x00, 0x0c00, 0x60, 0x80, 14, 0, 0),
         S('Laser', 32, 0x08, 0x00, 0x6000, -0x400, 0x80, 10, 0, 0)],
        [S('Ding', 64, 0x08, 0x00, 0x41be, 0, 0x20, 12, 4, 0x1606),
         S('Chime', 16, 0x0a, 0x00, 0x5000, 0, 0x80, 16, 6, 0x2000),
         S('Bleep', 64, 0x05, 0x00, 0x3000, 0x200, 0x40, 6, 0, 0)],
        [S('Thump', 64, 0x06, 0x00, 0x2000, -0x180, 0x80, 6, 0, 0),
         S('Squish', 128, 0x07, 0x00, 0x1000, -0x40, 0x80, 6, 0, 0),
         S('Pop', 64, 0x04, 0x00, 0x3000, 0x300, 0x40, 4, 0, 0)],
        [S('Buzz', 32, 0x0a, 0x00, 0x1800, -0x60, 0x80, 20, 8, 0x0800),
         S('Crash', 128, 0x0a, 0x00, 0x0800, -0x10, 0x80, 20, 0, 0),
         S('Ouch', 16, 0x09, 0x00, 0x2800, -0x100, 0x80, 15, 6, -0x800)],
        [S('Fanfare', 16, 0x08, 0xa8, 0x22cf, 0, 0x80, 30, 10, 0x1158),
         S('Rising', 64, 0x08, 0xa8, 0x1000, 0x80, 0x80, 40, 0, 0),
         S('Chime', 16, 0x0b, 0x00, 0x3500, 0, 0x80, 24, 8, 0x1500)],
        [S('Fall', 16, 0x0a, 0xa9, 0x1800, -0x20, 0x80, 60, 0, 0),
         S('Low buzz', 32, 0x0a, 0xa9, 0x0800, -0x08, 0x80, 70, 0, 0),
         S('Sad notes', 16, 0x08, 0xa8, 0x1a00, 0, 0x80, 45, 20, -0x600)],
        [S('Zap', 64, 0x05, 0x00, 0x3400, -0x400, 0x40, 4, 0, 0),
         S('Pew', 32, 0x06, 0x00, 0x5000, -0x600, 0x80, 6, 0, 0),
         S('Puff', 128, 0x04, 0x00, 0x2800, -0x100, 0x80, 3, 0, 0)],
        [S('Knock', 128, 0x05, 0x00, 0x0c00, -0x80, 0x80, 4, 0, 0),
         S('Bonk', 16, 0x06, 0x00, 0x1000, -0x100, 0x80, 6, 0, 0),
         S('Tock', 64, 0x04, 0x00, 0x2000, 0, 0x40, 3, 0, 0)],
        [S('Whoop', 16, 0x08, 0x00, 0x1800, 0x180, 0x80, 16, 0, 0),
         S('Sparkle', 64, 0x08, 0x00, 0x3000, 0, 0x20, 18, 6, 0x1800),
         S('Level up', 32, 0x08, 0xa8, 0x1000, 0x100, 0x80, 24, 12, 0x1000)]
    ];

    function copy(v) { return JSON.parse(JSON.stringify(v)); }
    function defaults() { return PRESETS.map(function (list) { return copy(list[0].sound); }); }
    // Which preset a sound is (its index), or -1 if it has been changed; -2 = off
    function presetOf(e, s) {
        if (!s.wave) return -2;
        var j = JSON.stringify(s);
        for (var i = 0; i < PRESETS[e].length; i++) if (JSON.stringify(PRESETS[e][i].sound) === j) return i;
        return -1;
    }
    function applyPreset(p, e, i) { p.sounds[e] = copy(PRESETS[e][i].sound); }
    function setOff(p, e) { p.sounds[e].wave = 0; }

    // ---- bytes (SF_* in src/level_format.inc) ----------------------------------
    function toBytes(s) {
        var sl = s.slide & 0xffff, st = s.step & 0xffff;
        return [s.wave, s.attack << 4 | s.decay, s.sustain << 4 | s.release, s.pitch & 255, s.pitch >> 8,
            sl & 255, sl >> 8, s.pulse, s.length, s.stepAt, st & 255, st >> 8];
    }
    function fromBytes(b, o) {
        function s16(v) { return v >= 0x8000 ? v - 0x10000 : v; }
        return {
            wave: b[o], attack: b[o + 1] >> 4, decay: b[o + 1] & 15, sustain: b[o + 2] >> 4, release: b[o + 2] & 15,
            pitch: b[o + 3] | b[o + 4] << 8, slide: s16(b[o + 5] | b[o + 6] << 8), pulse: b[o + 7], length: b[o + 8],
            stepAt: b[o + 9], step: s16(b[o + 10] | b[o + 11] << 8)
        };
    }

    // ---- checks -----------------------------------------------------------------
    function check(p, err) {
        function inRange(v, lo, hi) { return typeof v === 'number' && v === Math.floor(v) && v >= lo && v <= hi; }
        if (!Array.isArray(p.sounds) || p.sounds.length !== EVENTS.length) { err('There must be ' + EVENTS.length + ' sound effects.'); return; }
        p.sounds.forEach(function (s, i) {
            var n = 'Sound "' + EVENTS[i].name + '"';
            if (WAVES.every(function (w) { return w[0] !== s.wave; })) err(n + ' has an unknown waveform.');
            ['attack', 'decay', 'sustain', 'release'].forEach(function (k) { if (!inRange(s[k], 0, 15)) err(n + ': ' + k + ' must be 0-15.'); });
            if (!inRange(s.pitch, 0, 65535)) err(n + ': the pitch is out of range.');
            if (!inRange(s.slide, -32768, 32767) || !inRange(s.step, -32768, 32767)) err(n + ': the slide or step is out of range.');
            if (!inRange(s.pulse, 0, 255)) err(n + ': the pulse width is out of range.');
            if (!inRange(s.length, 1, 205)) err(n + ': the length must be 1-205 frames.');
            if (!inRange(s.stepAt, 0, 255)) err(n + ': the step frame is out of range.');
        });
    }

    // ---- plain words --------------------------------------------------------------
    function hz(v) { return Math.round(v * HZ); }
    function ms(frames) { return Math.round(frames * 20); }
    var describe = {
        pitch: function (v) { return hz(v) + ' Hz'; },
        slide: function (v) { return v ? (v > 0 ? 'up ' : 'down ') + Math.abs(Math.round(v * HZ * 50)) + ' Hz a second' : 'steady'; },
        length: function (v) { return v + ' frames (' + ms(v) + ' ms)'; },
        attack: function (v) { return ATTACK_MS[v] + ' ms'; },
        decay: function (v) { return ATTACK_MS[v] * 3 + ' ms'; },
        sustain: function (v) { return Math.round(v / 15 * 100) + '% while held'; },
        release: function (v) { return ATTACK_MS[v] * 3 + ' ms'; },
        pulse: function (v) { return Math.round(v / 2.56) + '% (50% is square)'; },
        stepAt: function (v) { return v ? 'after ' + v + ' frames (' + ms(v) + ' ms)' : 'none'; },
        step: function (v) { return (v >= 0 ? 'up ' : 'down ') + Math.abs(hz(v)) + ' Hz'; }
    };

    // ---- preview ------------------------------------------------------------------
    // The sound as samples, following src/sfx.inc frame by frame: a frame of
    // silence (the hard restart), the note held for length frames, the pitch
    // sliding and stepping, then the release. The oscillator and noise work like
    // the SID's; the envelope is a close approximation.
    function render(s, rate) {
        rate = rate || 44100;
        var perFrame = Math.round(rate / 50), frames = 1 + Math.min(255, s.length + 50);
        var out = new Float32Array(perFrame * frames);
        if (!s.wave) return out;
        var acc = 0, lfsr = 0x7ffff8, prevBit = 0, env = 0, phase = 'attack';
        var f = s.pitch, step = CLOCK / rate, pw = (s.pulse << 4) & 0xfff;
        var att = 1 / (ATTACK_MS[s.attack] / 1000 * rate), sus = s.sustain / 15;
        var dec = Math.pow(0.001, 1 / (ATTACK_MS[s.decay] * 3 / 1000 * rate));
        var rel = Math.pow(0.001, 1 / (ATTACK_MS[s.release] * 3 / 1000 * rate));
        var noise = 0;
        for (var fr = 1; fr < frames; fr++) {
            var t = fr - 1;                                       // frames since the start (sfx_t)
            if (t > 0) {
                if (t === s.length) phase = 'release';
                if (t === s.stepAt) f = (f + s.step) & 0xffff;
                f += s.slide;
                if (f > 0xffff) f = 0xffff;                       // the engine stops at the top and bottom
                if (f < 0) f = 0;
            }
            for (var i = 0; i < perFrame; i++) {
                acc = (acc + f * step) % 16777216;
                var a = Math.floor(acc), v;
                var bit = a >> 19 & 1;
                if (bit && !prevBit) {                            // the noise register moves on
                    var fb = ((lfsr >> 22) ^ (lfsr >> 17)) & 1;
                    lfsr = ((lfsr << 1) | fb) & 0x7fffff;
                    noise = ((lfsr >> 22 & 1) << 7 | (lfsr >> 20 & 1) << 6 | (lfsr >> 16 & 1) << 5 | (lfsr >> 13 & 1) << 4 |
                        (lfsr >> 11 & 1) << 3 | (lfsr >> 7 & 1) << 2 | (lfsr >> 4 & 1) << 1 | (lfsr >> 2 & 1)) / 127.5 - 1;
                }
                prevBit = bit;
                if (s.wave & 128) v = noise;
                else if (s.wave & 64) v = (a >> 12) >= pw ? 1 : -1;
                else if (s.wave & 32) v = a / 8388608 - 1;
                else v = (a < 8388608 ? a : 16777215 - a) / 4194304 - 1;
                if (phase === 'attack') { env += att; if (env >= 1) { env = 1; phase = 'decay'; } }
                else if (phase === 'decay') { env = sus + (env - sus) * dec; }
                else env *= rel;
                out[fr * perFrame + i] = v * env * 0.35;
            }
        }
        return out;
    }

    var ctx = null, playing = null;
    function play(s) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        if (!ctx) ctx = new AC();
        if (ctx.state === 'suspended') ctx.resume();
        if (playing) { try { playing.stop(); } catch (e) { /* ended */ } }
        var data = render(s, ctx.sampleRate), buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
        buf.getChannelData(0).set(data);
        var src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start();
        playing = src;
        return true;
    }

    return {
        EVENTS: EVENTS, WAVES: WAVES, PRESETS: PRESETS, ATTACK_MS: ATTACK_MS, HZ: HZ,
        defaults: defaults, presetOf: presetOf, applyPreset: applyPreset, setOff: setOff,
        toBytes: toBytes, fromBytes: fromBytes, check: check, describe: describe, render: render, play: play
    };
})();
