; ---------------------------------------------------------------------------
; colourmix.s - test screen for colour mixing (standalone, not part of the engine)
;
; Each row is one pair of colours, shown four ways:
;   A, B      the two colours on their own
;   FLICKER   A and B swapped every frame (50 times a second on PAL)
;   LINES     A and B on alternating raster lines (a PAL TV blends them)
; The first six pairs have about the same brightness; the last pair
; (black + white) is there to show what a badly matched pair looks like.
;
; Keys: SPACE pauses / restarts the flicker.
; ---------------------------------------------------------------------------

SCREEN   = $0400
SPRDATA  = $3000
PAIRS    = 7
COL_A    = 13           ; screen columns of each swatch
COL_B    = 17
COL_FLK  = 22
COL_LIN  = 30           ; the line swatch is a sprite (x-expanded, 48 px)

.segment "LOADADDR"
        .word $0801
.segment "EXEHDR"                       ; 10 SYS2061
        .word basic_end
        .word 10
        .byte $9e, "2061", 0
basic_end:
        .word 0

; screen codes for the labels
.charmap $41, 1
.charmap $42, 2
.charmap $43, 3
.charmap $44, 4
.charmap $45, 5
.charmap $46, 6
.charmap $47, 7
.charmap $48, 8
.charmap $49, 9
.charmap $4a, 10
.charmap $4b, 11
.charmap $4c, 12
.charmap $4d, 13
.charmap $4e, 14
.charmap $4f, 15
.charmap $50, 16
.charmap $51, 17
.charmap $52, 18
.charmap $53, 19
.charmap $54, 20
.charmap $55, 21
.charmap $56, 22
.charmap $57, 23
.charmap $58, 24
.charmap $59, 25
.charmap $5a, 26

.segment "ZEROPAGE"
ptr:     .res 2
cptr:    .res 2
frow:    .res 1
fcol:    .res 1
fw:      .res 1
fcolour: .res 1
fchar:   .res 1         ; 0 = colour only
phase:   .res 1
paused:  .res 1
spcwas:  .res 1
pi:      .res 1

.segment "CODE"
start:
        sei
        lda #$7f                ; no CIA interrupts: this program polls
        sta $dc0d
        lda $dc0d
        lda #0
        sta $d020
        sta $d021
        sta phase
        sta paused
        sta spcwas
        lda #$1b
        sta $d011
        lda #$c8
        sta $d016
        lda #$15                ; screen $0400, ROM upper-case charset
        sta $d018

        ldx #0                  ; clear the screen
@clr:   lda #32
        sta SCREEN,x
        sta SCREEN + $100,x
        sta SCREEN + $200,x
        sta SCREEN + $2e8,x
        lda #1
        sta $d800,x
        sta $d900,x
        sta $da00,x
        sta $dae8,x
        inx
        bne @clr

        ; texts: row, column, screen codes, 0 ... $ff
        lda #<texts
        sta ptr
        lda #>texts
        sta ptr+1
@text:  ldy #0
        lda (ptr),y
        cmp #$ff
        beq @texts_done
        tax
        iny
        lda (ptr),y
        clc
        adc rowlo,x
        sta cptr
        lda rowhi,x
        adc #0
        sta cptr+1
        lda ptr                 ; ptr -> first character
        clc
        adc #2
        sta ptr
        bcc :+
        inc ptr+1
:       ldy #0
@ch:    lda (ptr),y
        beq @end
        sta (cptr),y
        iny
        bne @ch
@end:   iny                     ; skip the 0
        tya
        clc
        adc ptr
        sta ptr
        bcc @text
        inc ptr+1
        jmp @text
@texts_done:

        ; sprite data: 16 rows alternating full / empty, then empty
        ldx #0
        ldy #0                  ; sprite row (3 bytes each)
@sd:    lda #0
        cpy #16
        bcs :+
        tya
        lsr a                   ; C = odd row
        lda #$ff
        bcc :+
        lda #0
:       sta SPRDATA,x
        sta SPRDATA + 1,x
        sta SPRDATA + 2,x
        inx
        inx
        inx
        iny
        cpy #21
        bne @sd

        ; swatches and sprites
        lda #0
        sta pi
@pair:  ldx pi
        lda pair_row,x
        sta frow
        lda #160                ; solid block
        sta fchar
        lda #3
        sta fw
        lda #COL_A
        sta fcol
        lda pair_a,x
        sta fcolour
        jsr fill
        ldx pi
        lda #COL_B
        sta fcol
        lda pair_b,x
        sta fcolour
        jsr fill
        ldx pi
        lda #6
        sta fw
        lda #COL_FLK
        sta fcol
        lda pair_a,x
        sta fcolour
        jsr fill
        ldx pi                  ; behind the line sprite: colour B
        lda #COL_LIN
        sta fcol
        lda pair_b,x
        sta fcolour
        jsr fill
        ; sprite pi: colour A on every other line
        ldx pi
        lda #SPRDATA / 64
        sta SCREEN + $3f8,x
        lda pair_a,x
        sta $d027,x
        txa
        asl a
        tay
        lda #<(24 + COL_LIN * 8)
        sta $d000,y
        lda pair_row,x          ; Y = 51 + row * 8
        asl a
        asl a
        asl a
        clc
        adc #51
        sta $d001,y
        inc pi
        lda pi
        cmp #PAIRS
        bne @pair

        lda #(1 << PAIRS) - 1
        sta $d010               ; X = 264: the 9th bit
        sta $d01d               ; double width
        sta $d015
        lda #0
        sta $d017
        sta $d01c               ; hires
        sta $d01b               ; in front of the characters

; Every frame, in the bottom border: swap the flicker swatches.
main:
@w1:    lda $d012
        cmp #250
        bne @w1
        jsr keys
        lda paused
        bne @wait
        lda phase
        eor #1
        sta phase
        lda #0
        sta fchar
        lda #6
        sta fw
        lda #COL_FLK
        sta fcol
        ldx #0
@sw:    stx pi
        lda pair_row,x
        sta frow
        lda phase
        bne :+
        lda pair_a,x
        jmp @set
:       lda pair_b,x
@set:   sta fcolour
        jsr fill
        ldx pi
        inx
        cpx #PAIRS
        bne @sw
@wait:  lda $d012
        cmp #250
        beq @wait
        jmp main

; SPACE toggles the pause (on the key going down)
keys:
        lda #$7f                ; keyboard column 7
        sta $dc00
        lda $dc01
        and #$10                ; row 4: space
        eor #$10                ; 1 = pressed
        tax
        cmp spcwas
        beq @same
        stx spcwas
        cpx #0
        beq @same
        lda paused
        eor #1
        sta paused
@same:  rts

; Fill a 2-row block at frow/fcol, fw wide: colour fcolour, and the
; character fchar unless it is 0.
fill:
        ldy #2
@row:   ldx frow
        lda fcol
        clc
        adc rowlo,x
        sta cptr
        sta ptr
        lda rowhi,x
        adc #0
        sta ptr+1
        clc
        adc #$d4                ; $0400 + $d400 = $d800 (colour RAM)
        sta cptr+1
        tya
        pha
        ldy fw
        dey
@col:   lda fcolour
        sta (cptr),y
        lda fchar
        beq :+
        sta (ptr),y
:       dey
        bpl @col
        pla
        tay
        inc frow
        dey
        bne @row
        dec frow
        dec frow
        rts

.segment "RODATA"
rowlo:
.repeat 25, r
        .byte <(SCREEN + r * 40)
.endrepeat
rowhi:
.repeat 25, r
        .byte >(SCREEN + r * 40)
.endrepeat

pair_row: .byte 3, 6, 9, 12, 15, 18, 21
pair_a:   .byte 6, 2, 4, 12, 5, 15, 0
pair_b:   .byte 9, 11, 8, 14, 10, 3, 1

texts:
        .byte 0, 12, "COLOUR MIX TEST", 0
        .byte 1, COL_A + 1, "A", 0
        .byte 1, COL_B + 1, "B", 0
        .byte 1, COL_FLK - 1, "FLICKER", 0
        .byte 1, COL_LIN, "LINES", 0
        .byte 3, 0, "BLUE", 0
        .byte 4, 0, "+BROWN", 0
        .byte 6, 0, "RED", 0
        .byte 7, 0, "+DARK GREY", 0
        .byte 9, 0, "PURPLE", 0
        .byte 10, 0, "+ORANGE", 0
        .byte 12, 0, "GREY", 0
        .byte 13, 0, "+LIGHT BLUE", 0
        .byte 15, 0, "GREEN", 0
        .byte 16, 0, "+LIGHT RED", 0
        .byte 18, 0, "LIGHT GREY", 0
        .byte 19, 0, "+CYAN", 0
        .byte 21, 0, "BLACK", 0
        .byte 22, 0, "+WHITE", 0
        .byte 24, 3, "SPACE: PAUSE THE FLICKER", 0
        .byte $ff
