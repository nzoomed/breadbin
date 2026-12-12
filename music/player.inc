; ---------------------------------------------------------------------------
; music/player.inc - a small music player for tunes made as .sid files for the
; engine (music/test-tune.s, games/sundown-gulch/tune.s). A tune file sets
; LOAD, SONGS and ZP, makes the .sid header, includes this file (the code),
; then gives its instruments (ins), arpeggios (arps), songs, pattern lists and
; patterns (pat_lo, pat_hi), then includes player-data.inc (the pitches and
; the player's variables).
;
; The player: each voice plays a list of patterns; a pattern is a list of
; events: a note ($00-$5F, C-0 to B-7), a length for the notes that follow
; (DUR n: n rows), an instrument (INS n), a rest (REST), the end ($FF). A row
; is `speed` frames (1 to 255 rows: an event of n rows lasts n x speed frames). An instrument: envelope, waveform (with another one for
; the first frame: a click of noise for the bass), pulse width and how fast it
; sweeps, vibrato, and an arpeggio (chords, played one note per frame). Two
; frames before each note the voice goes quiet with its envelope at zero (a
; "hard restart"), so every note starts cleanly.
;
; songs: for each song its frames per row, then each voice's pattern list (a
; .word, 0: not used). A pattern list is pattern numbers, then $FF n: go back
; to entry n.
; ---------------------------------------------------------------------------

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
