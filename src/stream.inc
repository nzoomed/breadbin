; ---------------------------------------------------------------------------
; stream.inc - the map, unpacked around the camera
;
; The level's map stays packed by columns (MP_* in level_format.inc) at
; mapdata (level.inc). Only RING_COLS (64) character columns of it are unpacked, into the
; character strip (CHARMAP) and the colour strip (COLMAP): map column c in
; place c & 63 of each row, places 0-39 also in 64-103 (engine.inc). The strips
; hold the columns sm_rs .. sm_rs + 63, from STREAM_BEHIND left of the screen.
; As the camera moves, the column at the end it moves towards is filled (in the
; place of the one at the other end, 64 columns away), in two steps that can
; fall on different frames: unpacking it into a buffer (stream_unpack), then
; copying the buffer into the strips (stream_copy) with straight-line code made
; at the start (stream_init). Each takes about 20 raster lines.
;
; Coins the player takes and blocks it bumps are written into the strips
; (set_cell, player.inc; blocks.inc) and remembered in the TAKEN_* list, so a
; column filled again later shows them taken (or used: TK_USED).
; ---------------------------------------------------------------------------

SM_CBUF     = $C400             ; a column being filled: its characters ...
SM_OBUF     = $C440             ; ... and colours, one a row (MAP_H)
SM_CCODE    = $C480             ; the copy code: characters (MAP_H x 6 + 1 bytes)
SM_OCODE    = $C5C0             ;   and colours
.assert SM_CBUF + MAP_H <= SM_OBUF, error, "stream buffers overlap"
.assert SM_OBUF + MAP_H <= SM_CCODE, error, "stream buffer runs into its code"
.assert SM_CCODE + MAP_H * 6 + 1 <= SM_OCODE, error, "stream copy codes overlap"
.assert SM_OCODE + MAP_H * 6 + 1 <= $CA00, error, "stream copy code runs into BSS"
.assert TAKEN_ROW + 256 <= SM_CBUF, error, "the taken coins run into the stream buffers"

.pushseg
.segment "BSS2"
sm_rs:      .res 2              ; the first column in the strips
sm_max:     .res 2              ; the largest sm_rs: map_cw - 64 (0 for a narrow map)
sm_n:       .res 1              ; columns kept: 64, or map_cw if less
sm_c:       .res 2              ; the column being filled
sm_phase:   .res 1              ; 1: sm_c is unpacked, to be copied
sm_dir:     .res 1              ;   then sm_rs moves: 0 one on, $FF one back
sm_fill:    .res 1              ; 1 while stream_reset fills the strips (run_track)
sm_t:       .res 2              ; stream_target: the wanted sm_rs
sm_k:       .res 1              ; stream_frame: steps left this frame
sm_cvec:    .res 2              ; the copy codes' entries for this map's height
sm_ovec:    .res 2
ring_lo:    .res 2              ; the strips hold what an enemy from this x ...
ring_hi:    .res 2              ; ... to this one looks at (stream_bounds)
act_lo:     .res 2              ; enemies are updated from this x ...
act_hi:     .res 2              ; ... to this one (stream_active)
lv_ids:     .res 2              ; the map's column numbers (one per tile column)
taken_n:    .res 1              ; coins in the TAKEN_* list
.pushseg
.segment "BSS3"                  ; (0 at the start of a level)
tk_keep:    .res 1              ; how many of them were there at the last checkpoint
.popseg
.popseg

; At the start of a level, after level_init (the map is at mapdata)
.segment "HICODE"
stream_init:
        ; tl_ptr: the 8 tile tables, NUM_TILES bytes apart (0 = 256)
        lda lv_tiles
        sta tl_ptr
        lda lv_tiles + 1
        sta tl_ptr + 1
        ldx #0
@tp:    lda tl_ptr,x
        clc
        adc level_data + LF_NUM_TILES
        sta tl_ptr + 2,x
        lda tl_ptr + 1,x
        adc #0
        ldy level_data + LF_NUM_TILES
        bne :+
        clc
        adc #1                  ; 256 tiles
:       sta tl_ptr + 3,x
        inx
        inx
        cpx #14
        bne @tp
        jsr map_ids             ; lv_ids (level.inc)
        ; how many columns are kept, and how far the strips go
        lda #RING_COLS
        sta sm_n
        lda map_cw
        sec
        sbc #RING_COLS
        sta sm_max
        lda map_cw + 1
        sbc #0
        sta sm_max + 1
        bcs :+
        lda map_cw              ; a map narrower than the strips
        sta sm_n
        lda #0
        sta sm_max
        sta sm_max + 1
:       lda #0
        sta taken_n
        sta sm_phase
        sta key_on              ; (doors.inc: nor the key)

        ; the copy codes: for each row r, from the last up,
        ;   lda buffer + r / sta strip + r * RING_STRIDE,x
        lda #<SM_CCODE
        sta gen
        lda #>SM_CCODE
        sta gen + 1
        lda #<SM_CBUF
        sta tmp2
        lda #>CHARMAP
        sta tmp
        jsr @gen
        lda #<SM_OCODE
        sta gen
        lda #>SM_OCODE
        sta gen + 1
        lda #<SM_OBUF
        sta tmp2
        lda colmap_hi
        sta tmp
        jsr @gen
        ; entered at the map's last row: (MAP_H - map_ch) x 6 bytes in
        lda #MAP_H
        sec
        sbc map_ch
        sta tmp
        asl a
        adc tmp
        asl a                   ; x 6
        tax
        clc
        adc #<SM_CCODE
        sta sm_cvec
        lda #>SM_CCODE
        adc #0
        sta sm_cvec + 1
        txa
        clc
        adc #<SM_OCODE
        sta sm_ovec
        lda #>SM_OCODE
        adc #0
        sta sm_ovec + 1
        rts

; One copy code at (gen): buffer at SM_CBUF page + tmp2, strip page tmp
@gen:   ldx #MAP_H - 1
@grow:  ldy #0
        lda #$ad                ; lda abs
        sta (gen),y
        iny
        txa
        clc
        adc tmp2
        sta (gen),y
        iny
        lda #>SM_CBUF
        sta (gen),y
        iny
        lda #$9d                ; sta abs,x
        sta (gen),y
        iny
        lda maprow_lo,x
        sta (gen),y
        iny
        lda maprow_hi,x
        clc
        adc tmp
        sta (gen),y
        lda gen
        clc
        adc #6
        sta gen
        bcc :+
        inc gen + 1
:       dex
        bpl @grow
        ldy #0
        lda #$60                ; rts
        sta (gen),y
        rts
.assert >SM_CBUF = >(SM_OBUF + MAP_H), error, "stream buffers must share a page"

.segment "CODE"

; sm_t = clamp(cx - STREAM_BEHIND, 0, sm_max)
stream_target:
        lda cx
        sec
        sbc #STREAM_BEHIND
        sta sm_t
        lda cxh
        sbc #0
        sta sm_t + 1
        bcs :+
        lda #0                  ; left of the map
        sta sm_t
        sta sm_t + 1
        rts
:       lda sm_t                ; past sm_max?
        cmp sm_max
        lda sm_t + 1
        sbc sm_max + 1
        bcc :+
        lda sm_max
        sta sm_t
        lda sm_max + 1
        sta sm_t + 1
:       rts

; Fill the strips around the camera (cx), all at once: at the start, and when
; the camera jumps (camera_reset).
stream_reset:
        jsr stream_target
        lda #0
        sta sm_phase            ; (a column half done is forgotten)
        lda sm_t
        sta sm_rs
        sta sm_c
        lda sm_t + 1
        sta sm_rs + 1
        sta sm_c + 1
        lda sm_n
        sta sm_k                ; (the count)
        lda #1
        sta sm_fill             ; (BSS2 is not cleared)
@col:   jsr stream_unpack
        jsr stream_copy
        inc sm_c
        bne :+
        inc sm_c + 1
:       dec sm_k
        bne @col
        lda #0
        sta sm_fill
        ; fall through

; ring_lo .. ring_hi - 1: where an enemy (its x) may be updated: columns
; sm_rs + ACT_FROM to sm_rs + ACT_TO - 1, as pixels; at either end of the
; map, on to the end (past it is solid: eprobe).
stream_bounds:
        lda #0
        sta ring_lo
        sta ring_lo + 1
        lda sm_rs
        ora sm_rs + 1
        beq :+                  ; the map's left end
        lda sm_rs
        clc
        adc #ACT_FROM
        ldx #ring_lo - ring_lo
        jsr @x8
:       lda sm_rs
        cmp sm_max
        bne :+
        lda sm_rs + 1
        cmp sm_max + 1
        bne :+
        lda #$7f                ; the map's right end
        sta ring_hi + 1
        rts
:       lda sm_rs
        clc
        adc #ACT_TO
        ldx #ring_hi - ring_lo
        ; fall through
; ring_lo + X = (sm_rs high byte + the carry : A) x 8
@x8:    sta ring_lo,x
        lda sm_rs + 1
        adc #0
        asl ring_lo,x
        rol a
        asl ring_lo,x
        rol a
        asl ring_lo,x
        rol a
        sta ring_lo + 1,x
        rts

; act_lo .. act_hi - 1: where an enemy (its x) is updated and drawn this frame:
; ACTIVE_LEFT left of the screen to ACTIVE_RIGHT right of its left edge, but
; inside ring_lo .. ring_hi - 1, and inside the room the player is in
; (doors.inc: camx_min .. camx_max + the screen's width), so an enemy just
; behind a room's wall doesn't wake up. Called once a frame, before the enemies move.
stream_active:
        lda camx
        sec
        sbc #<ACTIVE_LEFT
        sta act_lo
        lda camx + 1
        sbc #>ACTIVE_LEFT
        sta act_lo + 1
        bmi @lo                 ; left of the map: from ring_lo
        lda act_lo
        cmp ring_lo
        lda act_lo + 1
        sbc ring_lo + 1
        bcs :+
@lo:    lda ring_lo
        sta act_lo
        lda ring_lo + 1
        sta act_lo + 1
:       lda camx
        clc
        adc #<ACTIVE_RIGHT
        sta act_hi
        lda camx + 1
        adc #>ACTIVE_RIGHT
        sta act_hi + 1
        lda act_hi
        cmp ring_hi
        lda act_hi + 1
        sbc ring_hi + 1
        bcc :+
        lda ring_hi
        sta act_hi
        lda ring_hi + 1
        sta act_hi + 1
:       lda act_lo              ; the room's left end
        cmp camx_min
        lda act_lo + 1
        sbc camx_min + 1
        bcs :+
        lda camx_min
        sta act_lo
        lda camx_min + 1
        sta act_lo + 1
:       lda camx_max            ; and its right end
        clc
        adc #<(SCR_COLS * 8)
        tax
        lda camx_max + 1
        adc #>(SCR_COLS * 8)
        tay
        cpx act_hi
        sbc act_hi + 1
        bcs :+
        stx act_hi
        sty act_hi + 1
:       rts

; Once a frame, after the logic: up to 3 steps (unpack or copy a column) while
; there is time before the flip (STREAM_LINES each), or one if the strips have
; fallen STREAM_FORCE columns behind.
stream_frame:
        lda #3
        sta sm_k
@loop:  lda tick
        bne @force              ; the frame has flipped already
        lda $d011
        bmi @force              ; lines 256 on: the flip has passed
        lda $d012
        cmp #FLIP_LINE - STREAM_LINES
        bcs @force
        lda #1
        jsr stream_work
        bcc @done               ; nothing to do
        dec sm_k
        bne @loop
@done:  rts
@force: lda #STREAM_FORCE
        ; fall through

; One step, if the strips are at least A columns from where they should be:
; unpack the next column, or copy the one unpacked. Carry set if it did one.
stream_work:
        sta tmp
        jsr stream_target
        lda sm_t                ; sm_t - sm_rs
        sec
        sbc sm_rs
        tax
        lda sm_t + 1
        sbc sm_rs + 1
        bmi @neg
        bne @fwd
        cpx tmp
        bcs @fwd
        rts                     ; (the carry is clear)
@neg:   cmp #$ff
        bne @back
        txa                     ; -256 < difference < 0: is it <= -A?
        clc
        adc tmp
        bcc @back
        bne @none
@back:  lda sm_phase
        bne @copy
        lda #$ff
        sta sm_dir
        lda sm_rs               ; the column before sm_rs
        sec
        sbc #1
        sta sm_c
        lda sm_rs + 1
        sbc #0
        sta sm_c + 1
        jmp @unp
@none:  clc
        rts
@fwd:   lda sm_phase
        bne @copy
        sta sm_dir              ; (0)
        lda sm_rs               ; the column 64 on: in place of sm_rs
        clc
        adc #RING_COLS
        sta sm_c
        lda sm_rs + 1
        adc #0
        sta sm_c + 1
@unp:   jsr stream_unpack
        lda #1
        sta sm_phase
        sec
        rts
@copy:  jsr stream_copy         ; then sm_rs moves on (or back) one
        lda #0
        sta sm_phase
        lda sm_dir
        bne :+
        inc sm_rs
        bne @bnd
        inc sm_rs + 1
        jmp @bnd
:       lda sm_rs
        bne :+
        dec sm_rs + 1
:       dec sm_rs
@bnd:   jsr stream_bounds
        sec
        rts

; Copy the unpacked column into its places in the strips
stream_copy:
        jsr run_track
        ldx sm_pl
        jsr @c
        jsr @o
        ldx sm_mir
        bmi @done
        jsr @c
@o:     jmp (sm_ovec)
@c:     jmp (sm_cvec)
@done:  rts

.pushseg
.segment "COLCODE"                      ; (main.s, c64.cfg)
; Colour runs (col_skip, main.s), for each map row two columns (their low bytes), both kept to
; the strips' right end:
;   RUN_R  from here on the row is one colour
;   DIF_R  from here on it has the same colours as the row below it
; They stay near the strips, so columns compare as signed bytes. Kept up to date as each
; column comes in, before stream_copy puts column sm_c in place (and in set_cell, player.inc).
; Either may be a column or so late, never early.
.macro RUN_KEEP tab                     ; row X; Z set: column sm_c goes on with the run
        .local same, end, next
        beq same
        bit tmp2                ; it doesn't: on, a run can start at the next column
        bmi end
        lda q1 + 1
        sta tab,x
        bvc end                 ; (always)
same:   bit tmp2                ; it does: back, a run from the next column starts here
        bpl end
        lda q1 + 1
        cmp tab,x
        bne end
        dec tab,x
end:    lda tmp                 ; a run from the column that goes: from the next
        cmp tab,x
        bne next
        adc tmp2                ; (the carry is set: + 1, or - 1)
        sta tab,x
next:
.endmacro
run_track:
        lda sm_c
        ldx sm_fill
        beq @strm
        cmp sm_rs
        bne @fwd
        adc #0                  ; the first column: no runs yet (the carry is set: c + 1)
        ldx #0
@init:  sta RUN_R,x
        sta DIF_R,x
        inx
        cpx map_ch
        bne @init
        rts
@strm:  ldx sm_dir
        bne @bwd
@fwd:   sec                     ; on: the left end, column c - 64, goes
        sbc #RING_COLS
        ldx #0
        ldy #$ff
        bne @go
@bwd:   clc                     ; back: the right end goes; a run past it starts at c + 65
        adc #RING_COLS + 1
        ldx #$fe
        ldy #1
@go:    sta tmp
        stx tmp2
        ldx sm_c
        inx
        stx q1 + 1              ; c + 1
        tya                     ; the place of the column next to c
        clc
        adc sm_c
        and #RING_COLS - 1
        tay
        lda colmap_hi
        sta q0 + 1
        ldx #0
        stx q0
rt_row: lda (q0),y
        cmp SM_OBUF,x
        RUN_KEEP RUN_R
        lda SM_OBUF + 1,x       ; (the last row's is never asked for)
        cmp SM_OBUF,x
        RUN_KEEP DIF_R
        lda q0
        clc
        adc #MAP_W
        sta q0
        bcc :+
        inc q0 + 1
:       inx
        cpx map_ch
        bne rt_row
        rts

.popseg

; Unpack map column sm_c (characters) into SM_CBUF / SM_OBUF, with the coins
; taken there, and find its places (sm_pl, sm_mir)
stream_unpack:
        ; the four tile tables for this half of the tile: p0 top, p1 bottom
        ; characters, q0 top, q1 bottom colours
        lda sm_c
        and #1
        asl a
        tax
        lda tl_ptr,x
        sta p0
        lda tl_ptr + 1,x
        sta p0 + 1
        lda tl_ptr + 4,x
        sta p1
        lda tl_ptr + 5,x
        sta p1 + 1
        lda tl_ptr + 8,x
        sta q0
        lda tl_ptr + 9,x
        sta q0 + 1
        lda tl_ptr + 12,x
        sta q1
        lda tl_ptr + 13,x
        sta q1 + 1
        ; lvl = the runs of the tile column (sm_c / 2)
        lda sm_c + 1
        lsr a
        sta lvl + 1
        lda sm_c
        ror a
        clc
        adc lv_ids
        sta lvl
        lda lvl + 1
        adc lv_ids + 1
        sta lvl + 1
        ldy #0
        lda (lvl),y             ; which different column
        asl a
        tay
        lda mp_ofs + 1          ; its offset (column 128 on: a page further)
        adc #0
        sta lvl + 1
        lda mp_ofs
        sta lvl
        lda (lvl),y
        clc
        adc mapdata
        tax
        iny
        lda (lvl),y
        adc mapdata + 1
        sta lvl + 1
        stx lvl
@place: lda sm_c                ; its place, and the mirror place
        and #RING_COLS - 1
        sta sm_pl
        ldx #$ff
        cmp #RING_STRIDE - RING_COLS
        bcs :+
        adc #RING_COLS
        tax
:       stx sm_mir
        ldx #0                  ; X: the row
@run:   ldy #0
        lda (lvl),y
        sta sm_lit              ; bit 7: that many tiles follow, all different
        and #$7f
        sta sm_rows             ; count
        inc lvl
        bne @next
        inc lvl + 1
@next:  ldy #0
        lda (lvl),y
        tay                     ; tile
        lda (p0),y
        sta tmp
        lda (p1),y
        sta tmp2
        lda (q0),y
        sta trow
        lda (q1),y
        sta tcol
        inc lvl
        bne @tile
        inc lvl + 1
@tile:  lda tmp                 ; the tile's two rows
        sta SM_CBUF,x
        lda tmp2
        sta SM_CBUF + 1,x
        lda trow
        sta SM_OBUF,x
        lda tcol
        sta SM_OBUF + 1,x
        inx
        inx
        cpx map_ch
        bcs @coins              ; the column is full
        dec sm_rows
        beq @run
        bit sm_lit
        bmi @next
        bpl @tile

        ; coins taken in this column: the cells left behind instead
@coins: ldx taken_n
        beq @done
        lda sm_c
        and #$fe
        sta tmp
@ck:    dex
        lda TAKEN_LO,x
        cmp tmp
        bne @cn
        lda TAKEN_HI,x
        and #TK_COL
        cmp sm_c + 1
        bne @cn
        lda TAKEN_ROW,x
        cmp #TK_USED
        bcs @used
        tay
        lda lv_coin_char
        sta SM_CBUF,y
        sta SM_CBUF + 1,y
        lda lv_coin_col
        sta SM_OBUF,y
        sta SM_OBUF + 1,y
        jmp @cn
@used:  jsr bk_restore          ; a used block (blocks.inc): the tile, its item
@cn:    txa
        bne @ck
@done:  rts

; Remember a taken coin: column sc_colh:sc_col, row sc_row (its top-left cell),
; A: its character's behaviour (hearts and ammunition come back with a life: taken_back)
TK_BACK     = $80               ; TAKEN_HI: it comes back
TK_COL      = $7f
.pushseg
.segment "EXCODE"
stream_take:
        ldy #0
        and #$c0
        cmp #GIVE_HEART & GIVE_AMMO
        bne :+
        ldy #TK_BACK
:       ldx taken_n
        cpx #TAKEN_MAX
        bcs :+                  ; the list is full: it may come back
        lda sc_col
        sta TAKEN_LO,x
        tya
        ora sc_colh
        sta TAKEN_HI,x
        lda sc_row
        sta TAKEN_ROW,x
        inc taken_n
:       rts

; A life was lost (respawn): the hearts and the ammunition taken since the last
; checkpoint are there again, also in their boxes (the map strips are filled
; again as the camera goes back: camera_reset)
taken_back:
        ldx tk_keep
        ldy tk_keep
@each:  cpx taken_n
        beq @done
        lda TAKEN_HI,x
        bmi @next
        sta TAKEN_HI,y
        lda TAKEN_LO,x
        sta TAKEN_LO,y
        lda TAKEN_ROW,x
        sta TAKEN_ROW,y
        iny
@next:  inx
        bne @each               ; (always)
@done:  sty taken_n
        rts
.popseg
.assert GIVE_HEART = $80 .and GIVE_AMMO = $a0, error, "stream_take: hearts and ammunition are $80-$BF"
