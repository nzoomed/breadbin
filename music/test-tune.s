; ---------------------------------------------------------------------------
; music/test-tune.s - the engine's test tune, an original one, with a small
; player of its own. build.ps1 assembles it into build\test-tune.sid: a .sid
; file (PSID) made for $5900 (MUSIC_ADDR), as a tracker would save one, and
; the test level holds its C64 data. It shows what a tune for the engine must
; be: made for $5900, ending below $6700, zero page only at $F0-$FF (it uses
; $FB-$FC), played once a frame, and voice 3 left to the sound effects.
;
; Song 1, for the level: a bass line (voice 1) and a tune (voice 2), 16 bars.
; Song 2, for the title screen: the bass of the second half under chords.
;
; The player (music/player.inc) plays it.
; ---------------------------------------------------------------------------

LOAD    = $5900
SONGS   = 2
ZP      = $fb           ; 2 bytes: a pointer

; --- the .sid file's header (PSID version 2; its numbers are big-endian) ----
.macro text32 s
        .byte s
        .res 32 - .strlen(s), 0
.endmacro

.segment "HEADER"
        .byte "PSID"
        .dbyt 2                 ; version
        .dbyt $7c               ; where the data starts
        .dbyt 0                 ; load address: the data's first two bytes
        .dbyt init, play
        .dbyt SONGS, 1          ; songs, the first one to play
        .dbyt 0, 0              ; speed: every song is played once a frame
        text32 "Engine Test Tune"
        text32 "C64 engine"
        text32 "2026"
        .dbyt $0014             ; flags: PAL, 6581
        .byte 0, 0, 0, 0

.segment "LOADADDR"
        .word LOAD

.segment "CODE"
        .include "player.inc"

;         AD   SR   wave fwave pulse sweep vib arp
ins:    .byte $0a, $00, $40, $80, $03, $10, 0, 0       ; 0 bass: a pluck, noise click
        .byte $09, $a9, $40, $00, $04, $18, 2, 0       ; 1 lead: sweeping pulse, vibrato
        .byte $2a, $8a, $20, $00, $00, $00, 0, 1       ; 2 major chord
        .byte $2a, $8a, $20, $00, $00, $00, 0, 5       ; 3 minor chord

arps:   .byte 0
        .byte 0, 4, 7, $80      ; 1: major
        .byte 0, 3, 7, $80      ; 5: minor

; songs: frames per row, then each voice's pattern list (0: not used)
songs:  .byte 6
        .word ord_game_bass, ord_game_lead, 0
        .byte 7
        .word ord_title_bass, ord_title_chords, 0


; --- pattern lists ---------------------------------------------------------
ord_game_bass:
        .byte 0, 1, 2, 3, 0, 1, 2, 3, 2, 3, 4, 1, 2, 3, 0, 0, $ff, 0
ord_game_lead:
        .byte 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, $ff, 0
ord_title_bass:
        .byte 2, 3, 4, 1, 2, 3, 0, 0, $ff, 0
ord_title_chords:
        .byte 21, 22, 23, 24, 21, 22, 25, 25, $ff, 0

; --- patterns: one bar (16 rows) each ---------------------------------------
.define PATTERNS p_bc, p_ba, p_bf, p_bg, p_be, m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11, m12, m13, m14, m15, m16, c_f, c_g, c_e, c_a, c_c
pat_lo: .lobytes PATTERNS
pat_hi: .hibytes PATTERNS

; bass: root, octave, root, octave, ..., the fifth, octave
p_bc:   .byte INS(0), DUR(2), C2, C3, C2, C3, C2, C3, G2, C3, END
p_ba:   .byte INS(0), DUR(2), A1, A2, A1, A2, A1, A2, E2, A2, END
p_bf:   .byte INS(0), DUR(2), F1, F2, F1, F2, F1, F2, C2, F2, END
p_bg:   .byte INS(0), DUR(2), G1, G2, G1, G2, G1, G2, D2, G2, END
p_be:   .byte INS(0), DUR(2), E2, E3, E2, E3, E2, E3, B2, E3, END

; the tune: C Am F G C Am F G, then F G Em Am F G C C
m1:     .byte INS(1), DUR(4), E4, DUR(2), G4, C5, B4, G4, DUR(4), E4, END
m2:     .byte INS(1), DUR(4), A4, DUR(2), C5, E5, DUR(4), D5, C5, END
m3:     .byte INS(1), DUR(2), C5, A4, DUR(4), F4, DUR(2), A4, C5, DUR(4), F5, END
m4:     .byte INS(1), DUR(2), E5, D5, DUR(4), B4, DUR(8), G4, END
m5:     .byte INS(1), DUR(4), E4, DUR(2), G4, C5, DUR(4), E5, DUR(2), D5, C5, END
m6:     .byte INS(1), DUR(2), B4, C5, DUR(4), A4, E4, A4, END
m7:     .byte INS(1), DUR(2), A4, C5, F5, E5, DUR(4), D5, C5, END
m8:     .byte INS(1), DUR(4), D5, B4, DUR(2), G4, B4, DUR(4), D5, END
m9:     .byte INS(1), DUR(6), F5, DUR(2), E5, DUR(4), C5, A4, END
m10:    .byte INS(1), DUR(2), G4, A4, B4, D5, DUR(8), G5, END
m11:    .byte INS(1), DUR(2), G5, E5, DUR(4), B4, E5, D5, END
m12:    .byte INS(1), DUR(6), C5, DUR(2), B4, DUR(8), A4, END
m13:    .byte INS(1), DUR(2), A4, C5, DUR(4), F5, A5, G5, END
m14:    .byte INS(1), DUR(2), F5, E5, DUR(4), D5, B4, D5, END
m15:    .byte INS(2), DUR(16), C4, END
m16:    .byte INS(1), DUR(8), REST, DUR(2), G4, A4, B4, D5, END

; chords for the title
c_f:    .byte INS(2), DUR(16), F4, END
c_g:    .byte INS(2), DUR(16), G4, END
c_e:    .byte INS(3), DUR(16), E4, END
c_a:    .byte INS(3), DUR(16), A4, END
c_c:    .byte INS(2), DUR(16), C4, END

        .include "player-data.inc"
