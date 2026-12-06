; ---------------------------------------------------------------------------
; hud.inc - status bar made of 7 hires sprites over the bottom of the screen
;
; Sprites 0-6 are switched to the status bar by a raster IRQ at HUD_IRQ_LINE
; (game sprites use them above that line).
; 21 glyph slots (3 per sprite, 8x8 each):
;   0 heart  1 lives  4 coin icon  5-6 coins  15-20 score
; ---------------------------------------------------------------------------

HUD_SLOT_LIVES  = 1
HUD_SLOT_COINS  = 5
HUD_SLOT_SCORE  = 15

.pushseg
.segment "BSS"
hud_cols:   .res 7              ; each sprite's colour (read by hud_irq)
.popseg

; (the sprite registers are set each frame by hud_irq in mux.inc)
; The normal status bar: lives, coins, score.
hud_init:
        ldx #6
:       lda hud_colour,x
        sta hud_cols,x
        dex
        bpl :-
        ldx #TITLE_LEN - 1      ; empty slots
:       stx msg_i
        lda #GLYPH_SPACE
        jsr draw_glyph
        ldx msg_i
        dex
        bpl :-
        ldx #0
        lda #GLYPH_HEART
        jsr draw_glyph
        ldx #4
        lda #GLYPH_COIN
        jsr draw_glyph
        lda #1
        sta hud_dirty
        lda gstate              ; (draw the numbers while playing)
        pha
        lda #GS_PLAY
        sta gstate
        jsr hud_update
        pla
        sta gstate
        rts

; A message instead of the status bar: A/Y -> TITLE_LEN glyph codes, X = colour
hud_message:
        sta msg_ptr
        sty msg_ptr + 1
        txa
        ldx #6
:       sta hud_cols,x
        dex
        bpl :-
        lda #0
        sta msg_i
@ch:    ldy msg_i
        lda (msg_ptr),y
        ldx msg_i
        jsr draw_glyph
        inc msg_i
        lda msg_i
        cmp #TITLE_LEN
        bne @ch
        rts

hud_update:
        lda gstate              ; a message is showing: the numbers wait
        beq :+
        rts
:       lda #0
        sta hud_dirty
        ldx #HUD_SLOT_LIVES
        lda lives
        and #$0f
        jsr draw_glyph
        ldx #HUD_SLOT_COINS
        lda coins
        jsr draw_bcd
        ldx #HUD_SLOT_SCORE
        lda score+2
        jsr draw_bcd
        ldx #HUD_SLOT_SCORE + 2
        lda score+1
        jsr draw_bcd
        ldx #HUD_SLOT_SCORE + 4
        lda score
        ; fall through

; Two BCD digits of A into slots X and X+1
draw_bcd:
        pha
        stx hslot
        lsr a
        lsr a
        lsr a
        lsr a
        jsr draw_glyph
        ldx hslot
        inx
        pla
        and #$0f
        ; fall through

; Glyph A into slot X
draw_glyph:
        sta fptr                ; fptr = font + A * 8
        lda #0
.repeat 3
        asl fptr
        rol a
.endrepeat
        sta fptr + 1
        lda fptr
        clc
        adc #<font
        sta fptr
        lda fptr + 1
        adc #>font
        sta fptr + 1
        lda slot_lo,x
        sta gptr2
        lda slot_hi,x
        sta gptr2+1
.repeat 8, r
        ldy #r
        lda (fptr),y
        ldy #r * 3
        sta (gptr2),y
.endrepeat
        rts

hud_x:      .byte HUD_X, HUD_X + 24, HUD_X + 48, HUD_X + 72, HUD_X + 96, HUD_X + 120, HUD_X + 144
hud_colour: .byte 10, 7, 7, 1, 1, 1, 1      ; light red, yellow, yellow, white...

slot_lo:
.repeat 21, k
        .byte <(SPR_HUD + (k / 3) * 64 + (k .mod 3))
.endrepeat
slot_hi:
.repeat 21, k
        .byte >(SPR_HUD + (k / 3) * 64 + (k .mod 3))
.endrepeat
