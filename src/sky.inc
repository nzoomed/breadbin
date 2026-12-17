; ---------------------------------------------------------------------------
; sky.inc - other background colours in bands of the map
;
; LF_SKY_ROW is a row of characters in the map: above it the background is
; LF_SKY_COL, below it LF_BG. A band (LF_BAND_*) can have another colour, from
; line LF_BAND_LINE of row LF_BAND_ROW to row LF_BAND_END. The rows move with
; the camera. CIA 2's timer A, started by flip_irq in the bottom border, calls
; sky_nmi when the beam reaches the first change on the screen, which starts it
; again for the next. An NMI needs no place in the chain of sprite IRQs (mux.inc)
; and only delays one by about 40 cycles. A change is right to about two lines,
; so the level has other colours where it happens (the editor warns about the
; sky's row). Neither changes the scroll register, but for a sky that stands
; still (far.inc).
; ---------------------------------------------------------------------------

SKY_AIM         = 3     ; the line of the row where the colour should change
SKY_LATE        = 206   ; cycles from FLIP_LINE until the timer runs, and from its end to the new colour
SKY_NEXT        = 75    ; cycles from a change's timer running out to sky_nmi starting the next
SKY_LAST        = STRIP_LINE - 8 ; a change below this line isn't worth it (the status bar's IRQ is near)

.pushseg
.segment "BSS"
sm_lit:         .res 1  ; (stream.inc: the run being unpacked is a list of tiles)
next_sky:       .res 5 + 8  ; for the next flip: the timer's length, its control byte, the colour and
                        ; $d016 at the top; then as sky_cols ... sky_n
sky_t:          .res 2  ; those being shown
sky_go:         .res 1
sky_top:        .res 1
sky_d016:       .res 1
sky_fine:       .res 1  ; $d016 below the row (above it too, but for a sky that stands still: far.inc)
sky_cols:       .res 3  ; the colours of the changes on the screen, top down
sky_gl:         .res 2  ; the timer from each of them to the next
sky_gh:         .res 2
sky_n:          .res 1  ; how many there are
sky_k:          .res 1  ; the next one
sky_band:       .res 1  ; LF_BAND_ROW, or 0 in the level's other rooms (sky_still, far.inc)
sky_prev:       .res 1  ; (sky_calc: the line of the last change)
sky_camy:       .res 2  ; the camera row they were worked out for ($FFxx: none)
sky_still_top:  .res 1  ; the top of the screen stands still
.popseg

.pushseg
.segment "FARCODE"
sky_nmi:
        pha
        lda $dd0d               ; (the RESTORE key comes here too)
        bpl @out
        txa
        pha
        ldx sky_k
        lda sky_cols,x
        sta $d021
        lda sky_fine
        sta $d016
        inx
        stx sky_k
        cpx sky_n
        bcs @end
        lda sky_gl - 1,x        ; the next one
        sta $dd04
        lda sky_gh - 1,x
        sta $dd05
        lda #%00011001          ; start, once, from the new length
        sta $dd0e
@end:   pla
        tax
@out:   pla
        rti
.popseg

.pushseg
.segment "HUDCODE"
; A x 63 cycles (NTSC: x 65): low byte in A, high byte in dst + 1
sky_cycles:
        sta dst
        lsr a
        lsr a
        sta dst + 1
        lda dst
        and #3
        lsr a
        ror a
        ror a                   ; (A x 64)
        ldy ntsc
        bne @ntsc
        sec
        sbc dst
        bcs @ok
        dec dst + 1
@ok:    rts
@ntsc:  clc
        adc dst
        bcc @ok
        inc dst + 1
        rts
.popseg

; next_sky for the camera at camy (from calc_fine, every frame; the changes are worked
; out again only when camy changes, or after sky_still)
sky_calc:
        lda next_d016
        ldx sky_still_top
        beq :+
        lda #SKY_D016
:       sta next_sky + 4
        lda camy
        cmp sky_camy
        bne @new
        lda camy + 1
        cmp sky_camy + 1
        beq @same
@new:   lda camy
        sta sky_camy
        lda camy + 1
        sta sky_camy + 1
        ldy level_data + LF_BG
        lda level_data + LF_SKY_ROW
        beq :+
        ldy level_data + LF_SKY_COL
:       sty next_sky + 3
        ldx #0
        stx sky_still_top
        stx next_sky + 2        ; no timer
        stx next_sky + 12
@ev:    jsr sky_one
        bcs @done
        inx
        cpx #3
        bne @ev
@done:  lda sky_still_top
        beq @same
        lda #SKY_D016
        sta next_sky + 4
@same:  rts

.pushseg
.segment "SKYCODE"
; Change X (0-2): carry set if none further down is on the screen
sky_one:
        ldy sky_rows,x          ; its row
        lda level_data,y
        bne :+
        clc                     ; (none)
        rts
:
        cpx #0
        beq :+
        ldy sky_band            ; (no band here)
        beq @stop
:       ldy #0                  ; the raster line: row x 8 + its line + the top line - camy
        sty src + 1
        asl a
        rol src + 1
        asl a
        rol src + 1
        asl a
        rol src + 1
        ldy #SKY_AIM
        cpx #1
        bne :+
        ldy level_data + LF_BAND_LINE
:       sty src
        clc                     ; (cpx set it: the change came a line late)
        adc src
        bcc :+
        inc src + 1
        clc
:       adc #55
        bcc :+
        inc src + 1
:       sec
        sbc camy
        sta src
        lda src + 1
        sbc camy + 1
        bmi @above
        bne @stop               ; below the screen
        lda src
        cmp #55
        bcc @above
        cmp #SKY_LAST
        bcc :+
@stop:  sec
        rts
:
        ldy next_sky + 12
        bne @gap
        jsr sky_cycles          ; the first: from the flip
        ldy ntsc
        clc
        adc sky_base_lo,y
        sta next_sky
        lda dst + 1
        adc sky_base_hi,y
        sta next_sky + 1
        lda #%00011001          ; start, once, from the new length
        sta next_sky + 2
        bne @col
@gap:   sec                     ; the next: from the last
        sbc sky_prev
        jsr sky_cycles
        ldy next_sky + 12
        sec
        sbc #SKY_NEXT
        sta next_sky + 5 + 3 - 1,y
        lda dst + 1
        sbc #0
        sta next_sky + 5 + 5 - 1,y
@col:   lda src
        sta sky_prev
        ldy sky_cols_at,x
        lda level_data,y
        ldy next_sky + 12
        sta next_sky + 5,y
        inc next_sky + 12
        txa                     ; the sky's row, standing still above it?
        bne @next
        lda sky_lim
        beq @next
        inc sky_still_top
@next:  clc
        rts
@above: ldy sky_cols_at,x       ; above the screen: from the top
        lda level_data,y
        sta next_sky + 3
        clc
        rts

sky_rows:       .byte LF_SKY_ROW, LF_BAND_ROW, LF_BAND_END
sky_cols_at:    .byte LF_BG, LF_BAND_COL, LF_BG
sky_base_lo:    .byte <((312 - FLIP_LINE) * 63 - SKY_LATE), <((263 - FLIP_LINE) * 65 - SKY_LATE)
sky_base_hi:    .byte >((312 - FLIP_LINE) * 63 - SKY_LATE), >((263 - FLIP_LINE) * 65 - SKY_LATE)
.popseg
