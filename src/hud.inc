; ---------------------------------------------------------------------------
; hud.inc - status bar made of 7 hires sprites over the bottom of the screen
;
; 21 glyph slots (3 per sprite, 8x8 each):
;   0 heart  1 lives  4 coin icon  5-6 coins  15-20 score
; ---------------------------------------------------------------------------

HUD_SLOT_LIVES  = 1
HUD_SLOT_COINS  = 5
HUD_SLOT_SCORE  = 15

hud_init:
        ; sprite positions, colours, pointers for sprites 1-7
        ldx #0
        ldy #0
@spr:   lda hud_x,x
        sta $d002,y
        lda #HUD_Y
        sta $d003,y
        lda hud_colour,x
        sta $d028,x
        txa
        clc
        adc #PTR_HUD
        sta SCREEN_A + $3f9,x
        sta SCREEN_B + $3f9,x
        iny
        iny
        inx
        cpx #7
        bne @spr

        ldx #0
        lda #GLYPH_HEART
        jsr draw_glyph
        ldx #4
        lda #GLYPH_COIN
        jsr draw_glyph
        ; fall through: draw the numbers

hud_update:
        lda #0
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
        asl a
        asl a
        asl a
        sta gidx
        lda slot_lo,x
        sta gptr2
        lda slot_hi,x
        sta gptr2+1
        ldx gidx
.repeat 8, r
        lda font + r,x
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
