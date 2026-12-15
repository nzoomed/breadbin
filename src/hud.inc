; ---------------------------------------------------------------------------
; hud.inc - status bar made of 7 hires sprites over the bottom of the screen
;
; Sprites 0-6 are switched to the status bar by a raster IRQ at HUD_IRQ_LINE
; (game sprites use them above that line).
; 21 glyph slots (3 per sprite, 8x8 each):
;   0 heart  1 lives  4 coin icon  5-6 coins  15-20 score
; With hearts (hearts.inc), one group in each sprite, each in its own colour:
;   0-2 hearts  3 a little man  4 lives  6 bullet  7-8 shots (unlimited: none)
;   9 coin icon  10-11 coins (that sprite 8 pixels further right)  15-20 score
; ---------------------------------------------------------------------------

HUD_SLOT_LIVES  = 1
HUD_SLOT_COINS  = 5
HUD_SLOT_SCORE  = 15

.pushseg
.segment "BSS"
hud_cols:   .res 7              ; each sprite's colour (read by hud_irq)
.segment "BSS3"
hud_g:      .res TITLE_LEN      ; the glyph each slot shows (cleared at each level's setup,
                                ; then hud_init draws every slot)
.popseg

.pushseg
.segment "HUDCODE"            ; (copied to $9450 at the start: main.s, boot)
; (the sprite registers are set each frame by hud_irq in mux.inc)
; The normal status bar: lives, coins, score.
hud_init:
        ldy #6                  ; the colours: without hearts or with them
        lda #HUD_X + 72         ; (and the coins' place)
        ldx hl_on
        beq :+
        ldy #13
        lda #HUD_X + 80
:       sta hud_x + 3
        ldx #6
:       lda hud_colour,y
        sta hud_cols,x
        dey
        dex
        bpl :-
        ldx #TITLE_LEN - 1      ; empty slots
:       stx msg_i
        lda #GLYPH_SPACE
        jsr draw_glyph
        ldx msg_i
        dex
        bpl :-
        lda hl_on
        bne @hl
        ldx #0
        lda #GLYPH_HEART
        jsr draw_glyph
        ldx #4
        bne @coin              ; (always)
@hl:    ldx #3
        lda #GLYPH_MAN
        jsr draw_glyph
        lda hl_amax
        beq :+
        ldx #6
        lda #GLYPH_BULLET
        jsr draw_glyph
:       ldx #9
@coin:  lda #GLYPH_COIN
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
        lda #HUD_X + 72         ; evenly spaced (hud_init moves the coins with hearts)
        sta hud_x + 3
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

.popseg

hud_update:
        lda gstate              ; a message is showing: the numbers wait
        ora gl_msg              ; (a locked goal's: goals.inc)
        beq :+
        rts
:       lda #0
        sta hud_dirty
        ldx #HUD_SLOT_LIVES
        ldy #HUD_SLOT_COINS
        lda hl_on
        beq @lives
        ldx #0                  ; the hearts: full, lost, or none
@heart: lda #GLYPH_SPACE
        cpx hl_hearts
        bcs :+
        lda #GLYPH_HEART0
        cpx hearts
        bcs :+
        lda #GLYPH_HEART
:       jsr draw_glyph          ; (keeps X)
        inx
        cpx #HL_MAX_HEARTS
        bne @heart
        lda hl_amax             ; the shots
        beq :+
        ldx #7
        lda ammo
        jsr draw_bcd
:       ldx #4
        ldy #10
@lives: sty msg_i
        lda lives
        and #$0f
        jsr draw_glyph
        ldx msg_i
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

; Glyph A into slot X (keeps X), unless it is there already: a shot changes one or
; two of the status bar's digits, and drawing them all takes about 45 raster lines
draw_glyph:
        cmp hud_g,x
        beq @same
        sta hud_g,x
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
@same:  rts

.pushseg
.segment "HLCODE"                       ; (copied to $C080 at the start: main.s, boot)
hud_x:      .byte HUD_X, HUD_X + 24, HUD_X + 48, HUD_X + 72, HUD_X + 96, HUD_X + 120, HUD_X + 144
.popseg
hud_colour: .byte 10, 7, 7, 1, 1, 1, 1      ; light red, yellow, yellow, white...
            .byte 10, 1, 15, 7, 1, 1, 1     ; with hearts: light red, white, light grey, yellow, white...

slot_lo:
.repeat 21, k
        .byte <(SPR_HUD + (k / 3) * 64 + (k .mod 3))
.endrepeat
slot_hi:
.repeat 21, k
        .byte >(SPR_HUD + (k / 3) * 64 + (k .mod 3))
.endrepeat
