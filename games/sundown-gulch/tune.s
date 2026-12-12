; ---------------------------------------------------------------------------
; games/sundown-gulch/tune.s - Sundown Gulch's music, an original tune in
; A minor, for the music player of music/player.inc. make.ps1 assembles it
; into build\sundown-gulch\tune.sid: a .sid file made for $5900, as the engine
; needs (see music/test-tune.s), and make.js puts it in the game.
;
; Song 1, the title screen: a slow, lonely theme, whistled over strummed chords.
; Song 2, Main Street and Red Rock Canyon: a gallop under a bold tune.
; Song 3, the Silver Mine and the Hideout: a tense, darker theme.
; Two voices each: voice 3 is left to the sound effects.
; ---------------------------------------------------------------------------

LOAD    = $5900
SONGS   = 3
ZP      = $fb           ; 2 bytes: a pointer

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
        text32 "Sundown Gulch"
        text32 "Breadbin"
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
        .byte $28, $a9, $10, $00, $00, $00, 3, 0       ; 2 whistle: triangle, wide vibrato
        .byte $0a, $6a, $40, $00, $06, $08, 0, 5       ; 3 strum, minor
        .byte $0a, $6a, $40, $00, $06, $08, 0, 1       ; 4 strum, major
        .byte $08, $00, $40, $80, $02, $00, 0, 0       ; 5 gallop bass: short

arps:   .byte 0
        .byte 0, 4, 7, $80      ; 1: major
        .byte 0, 3, 7, $80      ; 5: minor

songs:  .byte 7                                 ; 1: the title
        .word ord_title_chords, ord_title_tune, 0
        .byte 5                                 ; 2: the gallop
        .word ord_gallop_bass, ord_gallop_lead, 0
        .byte 6                                 ; 3: the tense theme
        .word ord_tense_bass, ord_tense_lead, 0

; --- pattern lists ---------------------------------------------------------
ord_title_chords:
        .byte 7, 7, 8, 7, 9, 10, 11, 11, $ff, 0
ord_title_tune:
        .byte 12, 13, 14, 15, 16, 17, 18, 19, $ff, 0
ord_gallop_bass:
        .byte 0, 0, 1, 1, 2, 2, 3, 3, 0, 0, 1, 1, 2, 3, 0, 0, $ff, 0
ord_gallop_lead:
        .byte 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, $ff, 0
ord_tense_bass:
        .byte 4, 4, 5, 6, 4, 4, 5, 6, $ff, 0
ord_tense_lead:
        .byte 36, 37, 38, 39, 40, 41, 42, 43, $ff, 0

; --- patterns: one bar (16 rows) each ---------------------------------------
.define PATTERNS g_am, g_g, g_f, g_e, o_am, o_f, o_e, c_am, c_dm, c_f, c_g, c_e, t1, t2, t3, t4, t5, t6, t7, t8, l1, l2, l3, l4, l5, l6, l7, l8, l9, l10, l11, l12, l13, l14, l15, l16, m1, m2, m3, m4, m5, m6, m7, m8
pat_lo: .lobytes PATTERNS
pat_hi: .hibytes PATTERNS

; the gallop: da-da-DUM four times a bar (root, root, octave; root, root, fifth)
.macro gallop r, o, f
        .byte INS(5), DUR(1), r, r, DUR(2), o, DUR(1), r, r, DUR(2), f
        .byte DUR(1), r, r, DUR(2), o, DUR(1), r, r, DUR(2), f, END
.endmacro
g_am:   gallop A1, A2, E2
g_g:    gallop G1, G2, D2
g_f:    gallop F1, F2, C2
g_e:    gallop E1, E2, B1

; the tense bass: a rocking figure
o_am:   .byte INS(0), DUR(2), A1, E2, A2, E2, A1, E2, G2, E2, END
o_f:    .byte INS(0), DUR(2), F1, C2, F2, C2, F1, C2, E2, C2, END
o_e:    .byte INS(0), DUR(2), E1, B1, E2, B1, E1, B1, D2, GS2, END

; strummed chords for the title
c_am:   .byte INS(3), DUR(4), A3, A3, DUR(8), A3, END
c_dm:   .byte INS(3), DUR(4), D3, D3, DUR(8), D3, END
c_f:    .byte INS(4), DUR(4), F3, F3, DUR(8), F3, END
c_g:    .byte INS(4), DUR(4), G3, G3, DUR(8), G3, END
c_e:    .byte INS(4), DUR(4), E3, E3, DUR(8), E3, END

; the title's theme, whistled: Am Am Dm Am F G E E
t1:     .byte INS(2), DUR(8), E4, DUR(4), A4, B4, END
t2:     .byte INS(2), DUR(12), C5, DUR(2), B4, A4, END
t3:     .byte INS(2), DUR(8), D5, DUR(4), F5, E5, END
t4:     .byte INS(2), DUR(10), E5, DUR(2), D5, C5, B4, END
t5:     .byte INS(2), DUR(8), C5, DUR(4), A4, F4, END
t6:     .byte INS(2), DUR(8), D5, DUR(4), B4, G4, END
t7:     .byte INS(2), DUR(12), GS4, DUR(4), B4, END
t8:     .byte INS(2), DUR(12), E4, DUR(4), REST, END

; the gallop's tune: Am Am G G F F E E, Am Am G G F E Am Am
l1:     .byte INS(1), DUR(4), A4, DUR(2), A4, B4, DUR(4), C5, E5, END
l2:     .byte INS(1), DUR(6), D5, DUR(2), C5, DUR(8), E5, END
l3:     .byte INS(1), DUR(4), D5, DUR(2), D5, C5, DUR(4), B4, D5, END
l4:     .byte INS(1), DUR(6), G5, DUR(2), F5, DUR(8), D5, END
l5:     .byte INS(1), DUR(4), C5, DUR(2), C5, D5, DUR(4), C5, A4, END
l6:     .byte INS(1), DUR(6), F5, DUR(2), E5, DUR(8), C5, END
l7:     .byte INS(1), DUR(4), B4, DUR(2), GS4, B4, DUR(4), E5, D5, END
l8:     .byte INS(1), DUR(12), E5, DUR(2), D5, C5, END
l9:     .byte INS(1), DUR(4), A5, DUR(2), G5, E5, DUR(4), A5, E5, END
l10:    .byte INS(1), DUR(2), C5, D5, E5, G5, DUR(8), A5, END
l11:    .byte INS(1), DUR(4), G5, DUR(2), F5, D5, DUR(4), G5, D5, END
l12:    .byte INS(1), DUR(2), B4, C5, D5, F5, DUR(8), G5, END
l13:    .byte INS(1), DUR(4), F5, E5, D5, C5, END
l14:    .byte INS(1), DUR(4), E5, D5, C5, B4, END
l15:    .byte INS(1), DUR(8), A4, DUR(4), E4, A4, END
l16:    .byte INS(1), DUR(12), A4, DUR(4), REST, END

; the tense theme: Am Am F E Am Am F E
m1:     .byte INS(2), DUR(12), A4, DUR(4), C5, END
m2:     .byte INS(2), DUR(8), B4, E4, END
m3:     .byte INS(2), DUR(12), A4, DUR(4), C5, END
m4:     .byte INS(2), DUR(16), B4, END
m5:     .byte INS(2), DUR(4), E5, D5, C5, B4, END
m6:     .byte INS(2), DUR(8), C5, A4, END
m7:     .byte INS(2), DUR(4), A4, B4, C5, D5, END
m8:     .byte INS(2), DUR(12), GS4, DUR(4), B4, END

        .include "player-data.inc"
