; ---------------------------------------------------------------------------
; player.inc - player physics, tile collision, coins, respawn
;
; Position: px/py = top-left of the hitbox in pixels, pxf/pyf = 1/256 pixel.
; Velocity: pvx/pvy in 1/256 pixel per frame (signed 16-bit).
; Moves X then Y, resolving collisions against the character map each time.
; ---------------------------------------------------------------------------

player_init:
        lda #<PL_START_X
        sta px
        lda #>PL_START_X
        sta px+1
        lda #<PL_START_Y
        sta py
        lda #>PL_START_Y
        sta py+1
        lda #0
        sta pxf
        sta pyf
        sta pvx
        sta pvx+1
        sta pvy
        sta pvy+1
        sta jump_buf
        sta coyote
        sta facing
        rts

; ---------------------------------------------------------------------------
player_update:
        lda invul               ; blinking after losing a life
        beq :+
        dec invul
:
        ; --- jump button: up or fire (a new press is remembered for a few frames)
        lda joy
        and #$11
        cmp #$11
        lda #0
        bcs :+
        lda #1
:       sta jump_now
        beq @nojp
        lda jump_prev
        bne @nojp
        lda #JUMPBUF_FRAMES
        sta jump_buf
@nojp:  lda jump_now
        sta jump_prev

        ; --- run left / right, friction when neither
        lda joy
        and #$04
        bne @notleft
        lda #1
        sta facing
        lda pvx
        sec
        sbc #<ACCEL
        sta pvx
        lda pvx+1
        sbc #>ACCEL
        sta pvx+1
        BGE16S pvx, -MAX_RUN, @hdone
        lda #<(-MAX_RUN)
        sta pvx
        lda #>(-MAX_RUN)
        sta pvx+1
        jmp @hdone
@notleft:
        lda joy
        and #$08
        bne @fric
        lda #0
        sta facing
        lda pvx
        clc
        adc #<ACCEL
        sta pvx
        lda pvx+1
        adc #>ACCEL
        sta pvx+1
        BLT16S pvx, MAX_RUN + 1, @hdone
        lda #<MAX_RUN
        sta pvx
        lda #>MAX_RUN
        sta pvx+1
        jmp @hdone
@fric:  lda pvx+1
        bmi @fneg
        ora pvx
        beq @hdone
        lda pvx
        sec
        sbc #<FRICTION
        sta pvx
        lda pvx+1
        sbc #>FRICTION
        sta pvx+1
        bpl @hdone
        lda #0
        sta pvx
        sta pvx+1
        beq @hdone
@fneg:  lda pvx
        clc
        adc #<FRICTION
        sta pvx
        lda pvx+1
        adc #>FRICTION
        sta pvx+1
        bmi @hdone
        lda #0
        sta pvx
        sta pvx+1
@hdone:
        ; --- jump (buffered press + coyote time)
        lda jump_buf
        beq @nojump
        dec jump_buf
        lda on_ground
        ora coyote
        beq @nojump
        lda #<JUMP_VEL
        sta pvy
        lda #>JUMP_VEL
        sta pvy+1
        lda #0
        sta jump_buf
        sta coyote
        sta on_ground
@nojump:
        ; --- releasing jump early makes a shorter jump
        lda jump_now
        bne @nocut
        BGE16S pvy, JUMP_CUT, @nocut
        lda #<JUMP_CUT
        sta pvy
        lda #>JUMP_CUT
        sta pvy+1
@nocut:
        ; --- gravity
        lda pvy
        clc
        adc #<GRAVITY
        sta pvy
        lda pvy+1
        adc #>GRAVITY
        sta pvy+1
        BLT16S pvy, MAX_FALL + 1, @gok
        lda #<MAX_FALL
        sta pvy
        lda #>MAX_FALL
        sta pvy+1
@gok:
        ; --- move X
        lda pxf
        clc
        adc pvx
        sta pxf
        ldx #0
        lda pvx+1
        bpl :+
        dex
:       adc px
        sta px
        txa
        adc px+1
        sta px+1
        bpl @xnn
        lda #0
        sta px
        sta px+1
        sta pxf
        sta pvx
        sta pvx+1
        jmp @xcol
@xnn:   BLT16S px, MAP_W * 8 - PL_W + 1, @xcol
        lda #<(MAP_W * 8 - PL_W)
        sta px
        lda #>(MAP_W * 8 - PL_W)
        sta px+1
        lda #0
        sta pxf
        sta pvx
        sta pvx+1
@xcol:  jsr collide_x

        ; --- move Y
        lda py
        clc
        adc #PL_H - 1
        sta t16
        lda py+1
        adc #0
        sta t16+1
        jsr shr3
        sta oldbot              ; row of the feet before moving
        lda pyf
        clc
        adc pvy
        sta pyf
        ldx #0
        lda pvy+1
        bpl :+
        dex
:       adc py
        sta py
        txa
        adc py+1
        sta py+1
        bpl :+
        lda #0                  ; top of the map is a ceiling
        sta py
        sta py+1
        sta pyf
        sta pvy
        sta pvy+1
:       lda #0
        sta on_ground
        jsr collide_y

        ; --- coyote time counts down once off the ground
        lda on_ground
        beq :+
        lda #COYOTE_FRAMES
        sta coyote
        bne @cdone
:       lda coyote
        beq @cdone
        dec coyote
@cdone:
        ; --- fell out of the bottom of the map?
        BLT16S py, MAP_H * 8, @alive
        jsr respawn
        rts
@alive: jsr check_coins

        ; --- animation frame -> sprite pointer
        lda on_ground
        bne :+
        lda #3                  ; in the air
        bne @frame
:       lda pvx
        ora pvx+1
        bne :+
        sta anim                ; standing: idle frame 0
        beq @frame
:       inc anim
        lda anim
        lsr a
        lsr a
        lsr a
        and #1
        clc
        adc #1                  ; running: frames 1/2, 8 frames each
@frame: ldx facing
        beq :+
        clc
        adc #4                  ; left-facing frames follow the right ones
:       clc
        adc #PTR_PLAYER
        sta next_spr_ptr
        rts

; ---------------------------------------------------------------------------
respawn:
        jsr player_init
        sed
        lda lives
        sec
        sbc #1
        sta lives
        cld
        bne :+
        lda #3                  ; no game over yet: back to 3 lives
        sta lives
:       lda #1
        sta hud_dirty
        sta cam_reset
        lda #INVUL_FRAMES
        sta invul
        jmp enemies_init

; Add A (BCD) to the score
add_score:
        sed
        clc
        adc score
        sta score
        lda score+1
        adc #0
        sta score+1
        lda score+2
        adc #0
        sta score+2
        cld
        lda #1
        sta hud_dirty
        rts

; ---------------------------------------------------------------------------
; Collision helpers
;   t16 -> A = t16 >> 3 (pixel to character)
shr3:   lda t16+1
        lsr a
        ror t16
        lsr a
        ror t16
        lsr a
        ror t16
        lda t16
        rts

; A -> t16 = A * 8 (character to pixel)
mul8:   sta t16
        lda #0
        sta t16+1
        asl t16
        rol t16+1
        asl t16
        rol t16+1
        asl t16
        rol t16+1
        rts

; crow0..crow1 = character rows the hitbox covers
rows_span:
        lda py
        sta t16
        lda py+1
        sta t16+1
        jsr shr3
        sta crow0
        lda py
        clc
        adc #PL_H - 1
        sta t16
        lda py+1
        adc #0
        sta t16+1
        jsr shr3
        sta crow1
        rts

; ccol0..ccol1 = character columns the hitbox covers
cols_span:
        lda px
        sta t16
        lda px+1
        sta t16+1
        jsr shr3
        sta ccol0
        lda px
        clc
        adc #PL_W - 1
        sta t16
        lda px+1
        adc #0
        sta t16+1
        jsr shr3
        sta ccol1
        rts

; A = attribute of the character at column X, row Y.
; Below the map is empty (so you can fall out); beyond the sides is solid.
get_attr:
        cpy #MAP_H
        bcs @empty
        cpx #MAP_W
        bcs @solid
        lda maprow_lo,y
        sta gptr
        lda maprow_hi,y
        clc
        adc #>CHARMAP
        sta gptr+1
        txa
        tay
        lda (gptr),y
        tax
        lda char_attr,x
        rts
@solid: lda #ATTR_SOLID
        rts
@empty: lda #0
        rts

; Carry set if any cell in row crow, columns ccol0..ccol1, has a cmask bit
scan_row:
        lda ccol0
        sta cidx
@l:     ldx cidx
        ldy crow
        jsr get_attr
        and cmask
        bne @hit
        inc cidx
        lda ccol1
        cmp cidx
        bcs @l
        clc
        rts
@hit:   sec
        rts

; Carry set if any cell in column ccol, rows crow0..crow1, is solid
scan_col:
        lda crow0
        sta ridx
@l:     ldx ccol
        ldy ridx
        jsr get_attr
        and #ATTR_SOLID
        bne @hit
        inc ridx
        lda crow1
        cmp ridx
        bcs @l
        clc
        rts
@hit:   sec
        rts

; ---------------------------------------------------------------------------
collide_x:
        lda pvx+1
        bmi @left
        ora pvx
        bne @right
        rts
@right: lda px
        clc
        adc #PL_W - 1
        sta t16
        lda px+1
        adc #0
        sta t16+1
        jsr shr3
        sta ccol
        jsr rows_span
        jsr scan_col
        bcc @done
        lda ccol                ; stop against the left side of the wall
        jsr mul8
        lda t16
        sec
        sbc #PL_W
        sta px
        lda t16+1
        sbc #0
        sta px+1
        jmp @stop
@left:  lda px
        sta t16
        lda px+1
        sta t16+1
        jsr shr3
        sta ccol
        jsr rows_span
        jsr scan_col
        bcc @done
        lda ccol                ; stop against the right side of the wall
        clc
        adc #1
        jsr mul8
        lda t16
        sta px
        lda t16+1
        sta px+1
@stop:  lda #0
        sta pxf
        sta pvx
        sta pvx+1
@done:  rts

; ---------------------------------------------------------------------------
collide_y:
        jsr cols_span
        lda pvy+1
        bpl @down
        ; moving up: head against solid (platforms let you through)
        lda py
        sta t16
        lda py+1
        sta t16+1
        jsr shr3
        sta crow
        lda #ATTR_SOLID
        sta cmask
        jsr scan_row
        bcc @done
        lda crow
        clc
        adc #1
        jsr mul8
        lda t16
        sta py
        lda t16+1
        sta py+1
        lda #0
        sta pyf
        sta pvy
        sta pvy+1
@done:  rts

@down:  ; moving down: feet against solid, or a platform we were above
        lda py
        clc
        adc #PL_H - 1
        sta t16
        lda py+1
        adc #0
        sta t16+1
        jsr shr3
        sta crow
        lda #ATTR_SOLID
        ldx oldbot
        cpx crow
        bcs :+
        ora #ATTR_ONEWAY
:       sta cmask
        jsr scan_row
        bcc @probe
        lda crow
        jsr mul8
        lda t16
        sec
        sbc #PL_H
        sta py
        lda t16+1
        sbc #0
        sta py+1
        lda #0
        sta pyf
        sta pvy
        sta pvy+1
@probe: ; standing on something? (the pixel row just below the feet)
        lda py
        clc
        adc #PL_H
        sta t16
        lda py+1
        adc #0
        sta t16+1
        jsr shr3
        sta crow
        lda #ATTR_SOLID | ATTR_ONEWAY
        sta cmask
        jsr scan_row
        bcc @air
        lda #1
        sta on_ground
        lda #0
        sta pyf
        sta pvy
        sta pvy+1
@air:   rts

; ---------------------------------------------------------------------------
; Collect a coin at two points on the player's centre line (upper and lower
; body). Coins are 16x16, so this catches them without scanning every cell.
check_coins:
        lda px
        clc
        adc #PL_W / 2
        sta t16
        lda px+1
        adc #0
        sta t16+1
        jsr shr3
        sta cidx
        lda #4
        jsr coin_at
        lda #PL_H - 5
        ; fall through

; A = pixel offset below py; collect a coin at (cidx, that row)
coin_at:
        clc
        adc py
        sta t16
        lda py+1
        adc #0
        sta t16+1
        jsr shr3
        sta ridx
        tay
        ldx cidx
        jsr get_attr
        and #ATTR_COIN
        beq :+
        jmp collect_coin
:       rts

collect_coin:
        lda cidx                ; coins are 2x2 tiles on even cells
        and #$fe
        sta sc_col
        lda ridx
        and #$fe
        sta sc_row
        lda #CHAR_SKY
        sta sc_char
        lda #COLOUR_SKY
        sta sc_colour
        jsr set_cell
        inc sc_col
        jsr set_cell
        inc sc_row
        jsr set_cell
        dec sc_col
        jsr set_cell
        sed
        lda coins
        clc
        adc #1
        sta coins
        cld
        lda #$10
        jmp add_score

; ---------------------------------------------------------------------------
; Change one cell of the level: maps, the shown screen + colour RAM, and the
; back buffer if that row has already been prepared.
; In: sc_col, sc_row, sc_char, sc_colour
set_cell:
        ldy sc_row
        lda maprow_lo,y
        sta gptr
        lda maprow_hi,y
        clc
        adc #>CHARMAP
        sta gptr+1
        ldy sc_col
        lda sc_char
        sta (gptr),y
        lda gptr+1
        clc
        adc #>(COLMAP - CHARMAP)
        sta gptr+1
        lda sc_colour
        sta (gptr),y

        ; shown screen
        lda sc_row
        sec
        sbc cy
        cmp #SCR_ROWS
        bcs @back
        tax
        lda sc_col
        sec
        sbc cx
        cmp #SCR_COLS
        bcs @back
        tay
        lda scrrow_lo,x
        sta gptr
        lda back_hi
        eor #>(SCREEN_A .bitxor SCREEN_B) ; shown screen = the other one
        clc
        adc scrrow_hi,x
        sta gptr+1
        lda sc_char
        sta (gptr),y
        lda scrrow_hi,x
        clc
        adc #>$d800
        sta gptr+1
        lda sc_colour
        sta (gptr),y

@back:  lda prep_active
        beq @done
        lda sc_row
        sec
        sbc prep_cy
        cmp prep_row
        bcs @done               ; not prepared yet: it will read the new map
        tax
        lda sc_col
        sec
        sbc prep_cx
        cmp #SCR_COLS
        bcs @done
        tay
        lda scrrow_lo,x
        sta gptr
        lda back_hi
        clc
        adc scrrow_hi,x
        sta gptr+1
        lda sc_char
        sta (gptr),y
@done:  rts
