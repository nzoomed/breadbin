; ---------------------------------------------------------------------------
; blocks.inc - blocks the player bumps from below, and pickups (format 8; hearts and ammunition 9)
;
; A character with ATTR_BLOCK (and ATTR_SOLID) is part of a block: a 2 x 2
; tile on even cells, like a coin. When the player's head hits one from
; below, the tile turns into the level's used-block tile (BK_USED) and gives
; what its ATTR_GIVES bits say: a coin is counted at once, with its sound;
; an item (extra life, power-up, bonus, heart, ammunition) appears on top of the block, as the
; level's tile for it (BK_ITEMS), to be taken like a coin. A block in the
; top two rows has no room for it: the item is given at once.
;
; A pickup is a coin whose ATTR_GIVES bits name an item (player.inc,
; collect_coin): an extra life (up to 9), the power-up (the player takes the
; power-up tile's colour; in a level with BKF_POWER_SHOOT it can shoot only
; while it has it; lost with a life and at the end of the level) or 1000
; points, or (hearts.inc) a heart or ammunition, with the pickup sound. Items
; stand still.
;
; The changes are kept in the taken list (stream.inc, TAKEN_ROW bits 6-7), so
; they are still there when the column is filled again: TK_USED a used block,
; TK_ITEM a used block with its item still on top (which item: the block's
; own character says). Taking that item makes it TK_USED, and the item's
; cells show the map again (box_item).
; A level without a blocks section (LF_OFS_BLOCKS 0) has no blocks or
; pickups: those characters are only solid, those coins only coins.
; ---------------------------------------------------------------------------

TK_USED     = $40               ; TAKEN_ROW: a used block (else a taken coin)
TK_ITEM     = $80               ;   a used block with its item on top
TK_LIT      = $c0               ;   a checkpoint that was touched (goals.inc)
TK_ROW      = $3f               ;   and the row
CP_LIT      = 7                 ; the colour it takes: yellow

BT_SIZE     = 8                 ; bk_t: 4 tiles of 8 bytes: characters tl, tr,
                                ; bl, br, then their colours
BT_POWER    = 2 * BT_SIZE       ; the power-up tile (item 2)

.pushseg
.segment "BSS3"
bk_on:      .res 1              ; the level has blocks and pickups
bk_t:       .res (1 + BK_NITEMS) * BT_SIZE ; tile 0 the used block, 1-5 the items
bk_flags:   .res 1
pw_on:      .res 1              ; the player has the power-up (player_init clears it)
bk_a:       .res 1              ; the bumped cell's behaviour
bk_i:       .res 1              ; its item (0: a coin), 1-5
bk_k:       .res 1              ; what the taken list holds for it
bk_b:       .res 1              ; the tile being written: its place in bk_t
bk_x:       .res 1              ; stream_unpack: the list entry
bk_r:       .res 1              ;   its TAKEN_ROW
bk_h:       .res 1              ;   the half of the tile (0 left, 1 right)
.popseg

; At the start of a level (setup, after stream_init: tl_ptr): the 6 tiles'
; characters and colours, from the 8 tile tables, and the flags.
blocks_init:
        lda #0
        sta bk_on
        lda level_data + LF_OFS_BLOCKS
        ora level_data + LF_OFS_BLOCKS + 1
        bne :+
        rts
:       LV_PTR LF_OFS_BLOCKS, lv_src
        ldy #BK_FLAGS
        lda (lv_src),y
        sta bk_flags
        ldx #(1 + BK_NITEMS) * BT_SIZE - 1
@byte:  txa                     ; tile X / 8 (BK_USED, then BK_ITEMS)
        lsr a
        lsr a
        lsr a
        tay
        lda (lv_src),y
        sta bk_k                ; its number
        txa                     ; table X & 7
        and #7
        asl a
        tay
        lda tl_ptr,y
        sta gptr
        lda tl_ptr + 1,y
        sta gptr + 1
        ldy bk_k
        lda (gptr),y
        sta bk_t,x
        dex
        bpl @byte
        lda #1
        sta bk_on
        rts
.assert BK_USED = 0 .and BK_ITEMS = 1 .and BK_FLAGS = 1 + BK_NITEMS, error, "blocks_init reads BK_* in this order"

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
        and #ATTR_BLOCK | ATTR_SOLID    ; (ATTR_HURT is not solid)
        cmp #ATTR_BLOCK | ATTR_SOLID    ; (carry set: it is one)
        rts

@hit:   lda bk_a                ; what it gives: 0 a coin, 1-5 an item
        and #ATTR_GIVES
        lsr a
        lsr a
        lsr a
        lsr a
        lsr a
        sta bk_i
        lda sc_col              ; the tile's top-left cell
        and #$fe
        sta sc_col
        lda crow
        and #$fe
        sta sc_row
        ldx #TK_USED
        lda bk_i
        beq @mark
        lda sc_row
        cmp #2
        bcc @mark               ; no room above it: the item is given at once
        ldx #TK_ITEM
@mark:  stx bk_k
        lda sc_row              ; remembered
        ora bk_k
        sta sc_row
        lda bk_a
        jsr stream_take
        lda sc_row
        and #TK_ROW
        sta sc_row
        lda #0                  ; the used tile in its place
        sta bk_b
        jsr bk_tile
        lda #SFX_BLOCK
        jsr sfx_play
        lda bk_i
        bne :+
        jmp add_coin            ; a coin: counted at once (player.inc)
:       ldx bk_k
        cpx #TK_ITEM
        beq :+
        jmp give_item           ; no room: at once
:       lda sc_row              ; the item on top (bk_tile left sc_row on the
        sec                     ; block's lower row)
        sbc #3
        sta sc_row
        lda bk_i
        asl a
        asl a
        asl a
        sta bk_b
        ; fall through
.assert BT_SIZE = 8, error, "block_bump: the item's place in bk_t is item x 8"

; Write tile bk_b of bk_t into the map at (sc_col, sc_row), its top-left
; cell: tl, tr, br, bl (leaves sc_row on the lower row)
bk_tile:
        ldx bk_b
        jsr @cell
        inc sc_col
        ldx bk_b
        inx
        jsr @cell
        inc sc_row
        lda bk_b
        ora #3
        tax
        jsr @cell
        dec sc_col
        lda bk_b
        ora #2
        tax
@cell:  lda bk_t,x
        sta sc_char
        lda bk_t + 4,x
        sta sc_colour
        jmp set_cell

; The player touches a coin or pickup whose top-left cell is (sc_col, sc_row). Is it an
; item standing on a block? Then the block's entry in the taken list loses it, its cells
; show the map again (a rope, the sky) and the carry is set.
.pushseg
.segment "EXCODE"
box_item:
        lda sc_row              ; the block's row: 2 below the item's top
        clc
        adc #2
        ora #TK_ITEM
        sta bk_k
        ldx taken_n
@find:  txa
        clc
        beq @no
        dex
        lda TAKEN_ROW,x
        cmp bk_k
        bne @find
        lda TAKEN_LO,x
        cmp sc_col
        bne @find
        lda TAKEN_HI,x
        and #TK_COL
        cmp sc_colh
        bne @find
        lda TAKEN_ROW,x         ; now only a used block
        eor #TK_ITEM | TK_USED
        sta TAKEN_ROW,x
        lda sc_col              ; its two columns, unpacked again
        sta sm_c
        lda sc_colh
        sta sm_c + 1
        jsr @col
        inc sc_col
        inc sm_c                ; (an even column before: no carry)
        jsr @col
        dec sc_col
        lda #0                  ; a column unpacked for the strips is gone: again
        sta sm_phase
        sec
@no:    rts
@col:   jsr stream_unpack
        jsr @cell
        inc sc_row
        jsr @cell
        dec sc_row
        rts
@cell:  ldy sc_row
        lda SM_CBUF,y
        sta sc_char
        lda SM_OBUF,y
        sta sc_colour
        jmp set_cell
.popseg

; The player took a pickup (collect_coin, player.inc): cattr is its
; character's behaviour
take_item:
        lda cattr
        and #ATTR_GIVES
        lsr a
        lsr a
        lsr a
        lsr a
        lsr a
        ; fall through

; Give item A (1 extra life, 2 the power-up, 3 a bonus of 1000 points, 4 a
; heart, 5 ammunition: hearts.inc)
give_item:
        tax
        lda #SFX_POWER
        jsr sfx_play            ; (keeps X)
        dex
        beq @life
        dex
        beq @power
        dex
        dex
        bmi @bonus
        bne :+
        jmp give_heart
:       jmp give_ammo
@bonus:
        sed                     ; 1000 points: score digits 3-4 are its
        lda score + 1           ; second byte
        clc
        adc #$10
        sta score + 1
        lda score + 2
        adc #0
        sta score + 2
        cld
        lda #1
        sta hud_dirty
        rts
@life:  lda lives               ; (BCD, one digit: up to 9)
        cmp #9
        bcs :+
        adc #1
        sta lives
        lda #1
        sta hud_dirty
:       rts
@power: lda #1
        sta pw_on
        lda #<msg_rapid         ; and it says so in the status bar (goals.inc)
        ldy #>msg_rapid
        ldx #SFX_POWER
        jmp gl_say

; stream_unpack (stream.inc): a used block, or a checkpoint that is lit, in the column being filled.
; A = its TAKEN_ROW, X = its place in the list (kept), sm_c the column.
bk_restore:
        stx bk_x
        sta bk_r
        and #TK_ROW
        tay
        lda bk_r
        cmp #TK_LIT
        bcs @lit
        lda SM_CBUF,y           ; the block's own character: its item
        tax
        lda char_attr,x
        and #ATTR_GIVES
        lsr a                   ; (item x 8: its place in bk_t)
        lsr a
        sta bk_b
        lda sm_c
        and #1
        sta bk_h
        tax                     ; the used tile's left or right half
        jsr @put
        bit bk_r
        bpl @done               ; no item on top
        lda bk_b
        ora bk_h
        tax
        dey
        dey
        jsr @put
@done:  ldx bk_x
        rts
@lit:   jsr @l1
        iny
@l1:    lda SM_OBUF,y
        and #8
        ora #CP_LIT
        sta SM_OBUF,y
        rts
@put:   lda bk_t,x
        sta SM_CBUF,y
        lda bk_t + 2,x
        sta SM_CBUF + 1,y
        lda bk_t + 4,x
        sta SM_OBUF,y
        lda bk_t + 6,x
        sta SM_OBUF + 1,y
        rts
.assert ATTR_GIVES = $E0 .and TK_ITEM = $80, error, "bk_restore: item x 8 = GIVES >> 2; bit tests bit 7"
