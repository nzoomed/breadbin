; ---------------------------------------------------------------------------
; blocks.inc - blocks the player bumps from below (format version 8)
;
; A character with ATTR_BLOCK (and ATTR_SOLID) is part of a block: a 2 x 2
; tile on even cells, like a coin. When the player's head hits one from
; below, the tile turns into the level's used-block tile (BK_USED) and gives
; what its ATTR_GIVES bits say: a coin is counted at once, with its sound.
; The change is kept in the taken list (stream.inc, TAKEN_ROW bits 6-7:
; TK_USED), so the block is still used when its column is filled again.
; A level without a blocks section (LF_OFS_BLOCKS 0) has no blocks: those
; characters are only solid.
; ---------------------------------------------------------------------------

TK_USED     = $40               ; TAKEN_ROW: a used block (else a taken coin)
TK_ROW      = $3f               ;   and the row

.pushseg
.segment "BSS3"
bk_on:      .res 1              ; the level has blocks
bk_c:       .res 4              ; the used-block tile: characters tl, tr, bl, br
bk_o:       .res 4              ;   and colours
bk_items:   .res 3              ; the item tiles (BK_ITEMS)
bk_flags:   .res 1
bk_a:       .res 1              ; the bumped cell's behaviour
bk_k:       .res 1
.popseg

; At the start of a level (setup, after stream_init: tl_ptr): the settings.
blocks_init:
        lda #0
        sta bk_on
        lda level_data + LF_OFS_BLOCKS
        ora level_data + LF_OFS_BLOCKS + 1
        bne :+
        rts
:       LV_PTR LF_OFS_BLOCKS, lv_src
        ldy #BK_FLAGS           ; the item tiles and the flags
:       lda (lv_src),y
        sta bk_items - BK_ITEMS,y
        dey
        bne :-
        lda (lv_src),y          ; (Y = BK_USED) the used tile: its characters and
        tay                     ; colours from the 8 tile tables
        ldx #0
:       lda tl_ptr,x
        sta lv_src
        lda tl_ptr + 1,x
        sta lv_src + 1
        lda (lv_src),y
        sta bk_k
        txa
        lsr a
        tax
        lda bk_k
        sta bk_c,x
        txa
        asl a
        tax
        inx
        inx
        cpx #16
        bne :-
        lda #1
        sta bk_on
        rts
.assert bk_o = bk_c + 4, error, "bk_o must follow bk_c"
.assert BK_USED = 0 .and BK_FLAGS = BK_ITEMS + 3, error, "blocks_init reads BK_* in this order"

; The player's head hit something solid in row crow (collide_y). If a block
; is there - under the middle of the player, else under its left or right
; edge - bump it.
block_bump:
        lda bk_on
        bne :+
        rts
:       ldx #PL_W / 2
        jsr @try
        bcs @hit
        ldx #0
        jsr @try
        bcs @hit
        ldx #PL_W - 1
        jsr @try
        bcs @hit
        rts
; the column at px + X: sc_col (low byte), sc_colh; carry set if a block
@try:   txa
        clc
        adc px
        sta t16
        lda px + 1
        adc #0
        sta t16 + 1
        jsr shr3
        sta sc_col
        lda t16 + 1
        lsr a
        lsr a
        lsr a
        sta sc_colh
        ldx sc_col
        ldy crow
        jsr get_attr
        sta bk_a
        and #ATTR_BLOCK
        cmp #ATTR_BLOCK         ; (carry set: it is one)
        rts

@hit:   lda sc_col              ; the tile's top-left cell
        and #$fe
        sta sc_col
        lda crow
        and #$fe
        ora #TK_USED            ; remembered as a used block
        sta sc_row
        jsr stream_take
        lda sc_row
        and #TK_ROW
        sta sc_row
        ldx #0                  ; the used tile in its place: tl, tr, br, bl
        jsr @cell
        inc sc_col
        ldx #1
        jsr @cell
        inc sc_row
        ldx #3
        jsr @cell
        dec sc_col
        ldx #2
        jsr @cell
        lda #SFX_BLOCK
        jsr sfx_play
        lda bk_a                ; what it gives
        and #ATTR_GIVES
        bne @none               ; (items: not yet)
        jmp add_coin
@none:  rts
@cell:  lda bk_c,x
        sta sc_char
        lda bk_o,x
        sta sc_colour
        jmp set_cell
