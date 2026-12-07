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
; The player: each voice plays a list of patterns; a pattern is a list of
; events: a note ($00-$5F, C-0 to B-7), a length for the notes that follow
; (DUR n: n rows), an instrument (INS n), a rest (REST), the end ($FF). A row
; is `speed` frames (1 to 255 rows: an event of n rows lasts n x speed frames). An instrument: envelope, waveform (with another one for
; the first frame: a click of noise for the bass), pulse width and how fast it
; sweeps, vibrato, and an arpeggio (chords, played one note per frame). Two
; frames before each note the voice goes quiet with its envelope at zero (a
; "hard restart"), so every note starts cleanly.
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
init:   jmp do_init             ; A = song - 1
play:   jmp do_play             ; once a frame

NV      = 3                     ; voices
VIB_DELAY = 12                  ; frames before a note's vibrato starts

; instruments: 8 bytes each
I_AD    = 0                     ; attack/decay
I_SR    = 1                     ; sustain/release
I_WAVE  = 2                     ; waveform, without the gate bit
I_FWAVE = 3                     ; waveform of the first frame (0: the same)
I_PULSE = 4                     ; pulse width / 256, at the start of a note
I_PSPD  = 5                     ; pulse sweep per frame, up and down (0: none)
I_VIB   = 6                     ; vibrato depth (0: none)
I_ARP   = 7                     ; arpeggio: its start in `arps` (0: none)

do_init:
        sta tmp
        asl a
        asl a
        asl a
        sec
        sbc tmp                 ; song x 7
        tay
        lda songs,y
        sta speed
        lda #0
        sta tick                ; a new row in the first frame
        sta $d417               ; no filter
        lda #$0f
        sta $d418               ; full volume
        ldx #0
@voice: lda songs + 1,y
        sta v_ord_lo,x
        lda songs + 2,y
        sta v_ord_hi,x
        ora v_ord_lo,x
        sta v_on,x
        beq @next               ; this song doesn't use the voice
        lda #0
        sta v_opos,x
        sta v_gate,x
        sta v_wave,x
        lda #1
        sta v_rows,x            ; the first event comes in the first frame
        lda #$ff
        sta v_insn,x
        sta v_dur,x
        sty tmp
        jsr next_pattern
        lda regofs,x            ; quiet
        tay
        lda #0
        sta $d404,y
        sta $d405,y
        sta $d406,y
        ldy tmp
@next:  iny
        iny
        inx
        cpx #NV
        bne @voice
        rts

; The next pattern of voice X's list ($FF n: go back to entry n).
next_pattern:
        lda v_ord_lo,x
        sta ZP
        lda v_ord_hi,x
        sta ZP + 1
@again: ldy v_opos,x
        lda (ZP),y
        cmp #$ff
        bne :+
        iny
        lda (ZP),y
        sta v_opos,x
        jmp @again
:       tay
        lda pat_lo,y
        sta v_pat_lo,x
        lda pat_hi,y
        sta v_pat_hi,x
        inc v_opos,x
        lda #0
        sta v_ppos,x
        rts

do_play:
        ldx #0
@v:     lda v_on,x
        beq :+
        jsr voice
:       inx
        cpx #NV
        bne @v
        lda tick                ; frames left in this row: speed - 1 ... 0
        bne :+
        lda speed
        sta tick
:       dec tick
        rts

; One frame of voice X. An event lasts its length in rows; a row ends when
; tick reaches 0.
voice:
        lda regofs,x
        sta vreg
        lda tick
        bne @mid
        dec v_rows,x            ; a new row
        bne effects
        jmp fetch               ; the next event
@mid:   cmp #2
        bne effects
        lda v_rows,x
        cmp #1
        bne effects
        ldy vreg                ; hard restart: 2 frames before the next note
        lda #0
        sta $d405,y
        sta $d406,y
        sta v_gate,x
        lda v_wave,x
        sta $d404,y
        rts

; A note that sounds: the first frame's waveform, the pitch, the pulse sweep.
effects:
        lda v_gate,x
        bne :+
        rts
:       inc v_t,x
        ldy vreg
        lda v_t,x
        cmp #1
        bne @freq
        lda v_fwave,x
        beq @freq
        lda v_wave,x
        ora #1
        sta $d404,y
@freq:  jsr set_freq
        lda v_pspd,x
        beq @done
        lda v_pdir,x
        bne @down
        lda v_pw_lo,x
        clc
        adc v_pspd,x
        sta v_pw_lo,x
        lda v_pw_hi,x
        adc #0
        sta v_pw_hi,x
        cmp #$0e
        bcc @pw
        inc v_pdir,x            ; turn at $0E00
        bne @pw
@down:  lda v_pw_lo,x
        sec
        sbc v_pspd,x
        sta v_pw_lo,x
        lda v_pw_hi,x
        sbc #0
        sta v_pw_hi,x
        cmp #$02
        bcs @pw
        dec v_pdir,x            ; turn at $0200
@pw:    ldy vreg
        lda v_pw_lo,x
        sta $d402,y
        lda v_pw_hi,x
        sta $d403,y
@done:  rts

; Voice X's pitch: its note, plus the arpeggio, with vibrato.
set_freq:
        ldy v_arp,x
        beq @plain
        lda arps,y
        bpl :+
        ldy v_arps,x            ; $80: back to the start of the arpeggio
        lda arps,y
:       iny
        sta tmp
        tya
        sta v_arp,x
        lda tmp
        clc
        adc v_note,x
        jmp @have
@plain: lda v_note,x
@have:  tay
        lda flo,y
        sta frq
        lda fhi,y
        sta frq + 1
        sta unit                ; vibrato steps: 1/256 of the pitch
        lda v_vib,x
        beq @write
        lda v_t,x
        cmp #VIB_DELAY
        bcc @write
        and #7
        tay
        lda vibtab,y
        beq @write
        sta tmp
        ldy v_vib,x             ; x depth
        lda #0
:       clc
        adc tmp
        dey
        bne :-
        tay
        bmi @vdown
@vup:   lda frq
        clc
        adc unit
        sta frq
        bcc :+
        inc frq + 1
:       dey
        bne @vup
        beq @write
@vdown: eor #$ff
        clc
        adc #1
        tay
@vd:    lda frq
        sec
        sbc unit
        sta frq
        bcs :+
        dec frq + 1
:       dey
        bne @vd
@write: ldy vreg
        lda frq
        sta $d400,y
        lda frq + 1
        sta $d401,y
        rts

; Voice X's next event(s), until a note or a rest.
fetch:
        lda v_pat_lo,x
        sta ZP
        lda v_pat_hi,x
        sta ZP + 1
        ldy v_ppos,x
@read:  lda (ZP),y
        iny
        cmp #$60
        bcc @note
        cmp #$80
        bcs @cmd
        sbc #$5e                ; DUR n (carry is clear: A - $5F)
        sta v_dur,x
        bne @read
@cmd:   cmp #END
        bne :+
        jsr next_pattern
        jmp fetch
:       cmp #REST
        beq @rest
        cmp v_insn,x            ; INS n: take its settings (if it is another one)
        beq @read
        sta v_insn,x
        sty tmp
        and #$0f
        asl a
        asl a
        asl a
        tay
        lda ins + I_AD,y
        sta v_ad,x
        lda ins + I_SR,y
        sta v_sr,x
        lda ins + I_WAVE,y
        sta v_wave,x
        lda ins + I_FWAVE,y
        sta v_fwave,x
        lda ins + I_PULSE,y
        sta v_pws,x
        lda ins + I_PSPD,y
        sta v_pspd,x
        lda ins + I_VIB,y
        sta v_vib,x
        lda ins + I_ARP,y
        sta v_arps,x
        ldy tmp
        jmp @read
@rest:  tya
        sta v_ppos,x
        lda v_dur,x
        sta v_rows,x
        lda #0
        sta v_gate,x
        ldy vreg
        lda v_wave,x
        sta $d404,y
        rts
@note:  sta v_note,x
        tya
        sta v_ppos,x
        lda v_dur,x
        sta v_rows,x
        lda v_arps,x
        sta v_arp,x
        lda #0
        sta v_pw_lo,x
        sta v_pdir,x
        sta v_t,x
        lda #1
        sta v_gate,x
        ldy vreg
        lda v_ad,x
        sta $d405,y
        lda v_sr,x
        sta $d406,y
        lda #0
        sta $d402,y
        lda v_pws,x
        sta v_pw_hi,x
        sta $d403,y
        jsr set_freq
        ldy vreg
        lda v_fwave,x
        bne :+
        lda v_wave,x
:       ora #1                  ; gate on
        sta $d404,y
        rts

regofs: .byte 0, 7, 14
vibtab: .byte 0, 1, 2, 1, 0, $ff, $fe, $ff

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

; --- notes -----------------------------------------------------------------
.repeat 8, o
        .ident(.sprintf("C%d", o))  = o * 12
        .ident(.sprintf("CS%d", o)) = o * 12 + 1
        .ident(.sprintf("D%d", o))  = o * 12 + 2
        .ident(.sprintf("DS%d", o)) = o * 12 + 3
        .ident(.sprintf("E%d", o))  = o * 12 + 4
        .ident(.sprintf("F%d", o))  = o * 12 + 5
        .ident(.sprintf("FS%d", o)) = o * 12 + 6
        .ident(.sprintf("G%d", o))  = o * 12 + 7
        .ident(.sprintf("GS%d", o)) = o * 12 + 8
        .ident(.sprintf("A%d", o))  = o * 12 + 9
        .ident(.sprintf("AS%d", o)) = o * 12 + 10
        .ident(.sprintf("B%d", o))  = o * 12 + 11
.endrepeat
.define DUR(n) ($5f + (n))
.define INS(n) ($80 + (n))
REST    = $90
END     = $ff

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

; --- note pitches (PAL), C-0 to B-7 ----------------------------------------
flo:    .byte $16,$27,$39,$4b,$5f,$74,$8a,$a1,$ba,$d4,$f0,$0e
        .byte $2d,$4e,$71,$96,$be,$e7,$14,$42,$74,$a9,$e0,$1b
        .byte $5a,$9c,$e2,$2d,$7b,$cf,$27,$85,$e8,$51,$c1,$37
        .byte $b4,$38,$c4,$59,$f7,$9d,$4e,$0a,$d0,$a2,$81,$6d
        .byte $67,$70,$89,$b2,$ed,$3b,$9c,$13,$a0,$45,$02,$da
        .byte $ce,$e0,$11,$64,$da,$76,$39,$26,$40,$89,$04,$b4
        .byte $9c,$c0,$23,$c8,$b4,$eb,$72,$4c,$80,$12,$08,$68
        .byte $39,$80,$45,$90,$68,$d6,$e3,$99,$00,$24,$10,$ff
fhi:    .byte $01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$02
        .byte $02,$02,$02,$02,$02,$02,$03,$03,$03,$03,$03,$04
        .byte $04,$04,$04,$05,$05,$05,$06,$06,$06,$07,$07,$08
        .byte $08,$09,$09,$0a,$0a,$0b,$0c,$0d,$0d,$0e,$0f,$10
        .byte $11,$12,$13,$14,$15,$17,$18,$1a,$1b,$1d,$1f,$20
        .byte $22,$24,$27,$29,$2b,$2e,$31,$34,$37,$3a,$3e,$41
        .byte $45,$49,$4e,$52,$57,$5c,$62,$68,$6e,$75,$7c,$83
        .byte $8b,$93,$9c,$a5,$af,$b9,$c4,$d0,$dd,$ea,$f8,$ff

; --- the player's variables -------------------------------------------------
speed:  .res 1
tick:   .res 1                  ; frames left in this row
vreg:   .res 1                  ; the voice's SID register offset
tmp:    .res 1
unit:   .res 1
frq:    .res 2
v_on:     .res NV
v_ord_lo: .res NV
v_ord_hi: .res NV
v_opos:   .res NV
v_pat_lo: .res NV
v_pat_hi: .res NV
v_ppos:   .res NV
v_rows:   .res NV
v_dur:    .res NV
v_insn:   .res NV              ; the instrument (INS n), $FF: none yet
v_ad:     .res NV              ; the instrument's settings (INS n)
v_sr:     .res NV
v_pws:    .res NV
v_note:   .res NV
v_gate:   .res NV
v_t:      .res NV
v_wave:   .res NV
v_fwave:  .res NV
v_pspd:   .res NV
v_vib:    .res NV
v_arps:   .res NV
v_arp:    .res NV
v_pw_lo:  .res NV
v_pw_hi:  .res NV
v_pdir:   .res NV
