; ---------------------------------------------------------------------------
; sky.inc - a second background colour for the top of the map
;
; LF_SKY_ROW is a row of characters in the map: above it the background is
; LF_SKY_COL, below it LF_BG. The row moves with the camera. CIA 2's timer A,
; started by flip_irq in the bottom border, calls sky_nmi when the beam is in
; that row. An NMI needs no place in the chain of sprite IRQs (mux.inc) and only
; delays one by about 30 cycles. The change is right to about a line, so the
; level fills that row with other colours (the editor warns if it doesn't).
; ---------------------------------------------------------------------------

SKY_AIM         = 3     ; the line of the row where the colour should change
SKY_LATE        = 190   ; cycles from FLIP_LINE until the timer runs, and from its end to the new colour
SKY_LAST        = STRIP_LINE - 8 ; a change below this line isn't worth it (the status bar's IRQ is near)

.pushseg
.segment "BSS"
sm_lit:         .res 1  ; (stream.inc: the run being unpacked is a list of tiles)
next_sky:       .res 5  ; for the next flip: the timer's length, its control byte, the colour and $d016 at the top
sky_go:         .res 1  ; those being shown
sky_top:        .res 1
sky_d016:       .res 1
sky_fine:       .res 1  ; $d016 below the row (above it too, but for a sky that stands still: far.inc)
.popseg

sky_nmi:
        pha
        lda $dd0d               ; (the RESTORE key comes here too)
        bpl :+
        lda level_data + LF_BG
        sta $d021
        lda sky_fine
        sta $d016
:       pla
        rti

; next_sky for the camera at camy (from calc_fine, every frame)
sky_calc:
        ldx #0                  ; no timer
        ldy level_data + LF_BG
        lda level_data + LF_SKY_ROW
        beq @set
        stx src + 1             ; the raster line: row x 8 + the top line - camy
        asl a
        rol src + 1
        asl a
        rol src + 1
        asl a
        rol src + 1
        clc
        adc #55 + SKY_AIM
        bcc :+
        inc src + 1
:       sec
        sbc camy
        sta src
        lda src + 1
        sbc camy + 1
        bmi @set                ; above the screen
        bne @all
        lda src
        cmp #55
        bcc @set
        cmp #SKY_LAST
        bcs @all
        ; its length: that line x 63 (NTSC: x 65) cycles, and the lines from the flip to line 0
        and #3
        lsr a
        ror a
        ror a                   ; (the line x 64, low byte)
        sta dst
        lda src
        lsr a
        lsr a
        sta dst + 1
        ldx ntsc
        bne @ntsc
        lda dst
        sec
        sbc src
        bcs :+
        dec dst + 1
:       clc
        adc #<((312 - FLIP_LINE) * 63 - SKY_LATE)
        sta next_sky
        lda dst + 1
        adc #>((312 - FLIP_LINE) * 63 - SKY_LATE)
        bne @go                 ; (always)
@ntsc:  lda dst
        clc
        adc src
        bcc :+
        inc dst + 1
        clc
:       adc #<((263 - FLIP_LINE) * 65 - SKY_LATE)
        sta next_sky
        lda dst + 1
        adc #>((263 - FLIP_LINE) * 65 - SKY_LATE)
@go:    sta next_sky + 1
        ldx #%00011001          ; start, once, from the new length
@all:   ldy level_data + LF_SKY_COL
@set:   stx next_sky + 2
        sty next_sky + 3
        lda next_d016
        cpx #0
        beq :+
        ldy sky_lim
        beq :+
        lda #SKY_D016
:       sta next_sky + 4
        rts
