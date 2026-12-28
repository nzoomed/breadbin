; ---------------------------------------------------------------------------
; player.inc - player physics, tile collision, coins, respawn
;
; Position: px/py = top-left of the hitbox in pixels, pxf/pyf = 1/256 pixel.
; Velocity: pvx/pvy in 1/256 pixel per frame (signed 16-bit).
; Moves X then Y, resolving collisions against the character map each time.
; ---------------------------------------------------------------------------

player_init:
        lda lv_start_x
        sta px
        lda lv_start_x+1
        sta px+1
        lda lv_start_y
        sta py
        lda lv_start_y+1
        sta py+1
        jsr player_still
        lda #0
        sta facing
        sta pw_on               ; the power-up is lost with a life (blocks.inc)
        jmp hearts_fill         ; every heart, the shots to start with (hearts.inc)

; Put somewhere else (here, or through a door: doors.inc): standing still, and
; the limits of the room it is in
player_still:
        lda #0
        sta pxf
        sta pyf
        sta pvx
        sta pvx+1
        sta pvy
        sta pvy+1
        sta jump_buf
        sta coyote
        jmp room_set

; ---------------------------------------------------------------------------
player_update:
        lda invul               ; blinking after losing a life
        beq :+
        lda pal_tick            ; (game time: NTSC as fast as PAL)
        beq :+
        dec invul
:       jsr door_try            ; through a door (doors.inc): that is all for now
        bcc :+
        rts
:
        ; --- jump button: up or fire (a new press is remembered for a few frames);
        ; with shooting on, up only (sh_jmask: shots.inc)
        lda joy
        and sh_jmask
        cmp sh_jmask
        lda #0
        bcs :+
        lda #1
:       sta jump_now
        beq @nojp
        lda jump_prev
        bne @nojp
        lda ph_jumpbuf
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
        sbc ph_accel
        sta pvx
        lda pvx+1
        sbc ph_accel+1
        sta pvx+1
        BGE16V pvx, ph_negmax, @hdone
        lda ph_negmax
        sta pvx
        lda ph_negmax+1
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
        adc ph_accel
        sta pvx
        lda pvx+1
        adc ph_accel+1
        sta pvx+1
        BLE16V pvx, ph_max_run, @hdone
        lda ph_max_run
        sta pvx
        lda ph_max_run+1
        sta pvx+1
        jmp @hdone
@fric:  lda pvx+1
        bmi @fneg
        ora pvx
        beq @hdone
        lda pvx
        sec
        sbc ph_friction
        sta pvx
        lda pvx+1
        sbc ph_friction+1
        sta pvx+1
        bpl @hdone
        lda #0
        sta pvx
        sta pvx+1
        beq @hdone
@fneg:  lda pvx
        clc
        adc ph_friction
        sta pvx
        lda pvx+1
        adc ph_friction+1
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
        lda ph_jump_vel
        sta pvy
        lda ph_jump_vel+1
        sta pvy+1
        lda #0
        sta jump_buf
        sta coyote
        sta on_ground
        lda #SFX_JUMP
        jsr sfx_play
@nojump:
        ; --- releasing jump early makes a shorter jump
        lda jump_now
        bne @nocut
        BGE16V pvy, ph_jump_cut, @nocut
        lda ph_jump_cut
        sta pvy
        lda ph_jump_cut+1
        sta pvy+1
@nocut:
        ; --- gravity
        lda pvy
        clc
        adc ph_gravity
        sta pvy
        lda pvy+1
        adc ph_gravity+1
        sta pvy+1
        BLE16V pvy, ph_max_fall, @gok
        lda ph_max_fall
        sta pvy
        lda ph_max_fall+1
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
        bmi @xlo
        lda px                  ; the room's left end
        cmp camx_min
        lda px+1
        sbc camx_min+1
        bcs @xnn
@xlo:   lda camx_min
        sta px
        lda camx_min+1
        sta px+1
        lda #0
        sta pxf
        sta pvx
        sta pvx+1
        jmp @xcol
@xnn:   lda px_max              ; (px is positive here)
        cmp px
        lda px_max+1
        sbc px+1
        bcs @xcol
        lda px_max
        sta px
        lda px_max+1
        sta px+1
        lda #0
        sta pxf
        sta pvx
        sta pvx+1
@xcol:  jsr collide_x

        ; --- move Y
        lda #PL_H - 1
        jsr py_row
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
        jsr rides               ; what he can ride on (rides.inc)

        ; --- coyote time counts down once off the ground
        lda on_ground
        beq :+
        lda ph_coyote
        sta coyote
        bne @cdone
:       lda coyote
        beq @cdone
        dec coyote
@cdone:
        ; --- fell out of the bottom of the map?
        BLT16SM py, py_out, @alive
        jsr respawn
        rts
@alive: jsr check_coins
        jsr hz_check            ; something that hurts (hearts.inc)?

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
:       lda pal_tick            ; (game time)
        beq :+
        inc anim
:       lda anim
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
        lda #SFX_HURT
        jsr sfx_play
        sed
        lda lives
        sec
        sbc #1
        sta lives
        cld
        bne :+
.ifdef AUTOPILOT
        lda #3                  ; the test run never ends: back to 3 lives
        sta lives
.else
        jmp game_over           ; the last life: the player stays where it was lost
.endif
:       jsr taken_back          ; what comes back (stream.inc)
        jsr player_init
        lda #1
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
.pushseg
.segment "HICODE"                       ; (copied to $F6BB at the start: main.s, boot)
shr3:   lda t16+1
        lsr a
        ror t16
        lsr a
        ror t16
        lsr a
        ror t16
        lda t16
        rts
.popseg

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

; A = the character row of the pixel A below py
py_row: clc
        adc py
        sta t16
        lda py+1
        jmp px_sh
; A = the character column (its low byte) of the pixel A right of px
px_col: clc
        adc px
        sta t16
        lda px+1
px_sh:  adc #0
        lsr a
        ror t16
        lsr a
        ror t16
        lsr a
        ror t16
        lda t16
        rts

; crow0..crow1 = character rows the hitbox covers
rows_span:
        lda #0
        jsr py_row
        sta crow0
        lda #PL_H - 1
        jsr py_row
        sta crow1
        rts

; ccol0..ccol1 = character columns the hitbox covers
cols_span:
        lda #0
        jsr px_col
        sta ccol0
        lda #PL_W - 1
        jsr px_col
        sta ccol1
        rts

; A = attribute of the character at column X (its low byte), row Y. The column
; must be in the map strips (stream.inc): its place there is X & 63. Below the
; map is empty (so you can fall out).
get_attr:
        cpy map_ch
        bcs @empty
        lda maprow_lo,y
        sta gptr
        lda maprow_hi,y
        clc
        adc #>CHARMAP
        sta gptr+1
        txa
        and #RING_COLS - 1
        tay
        lda (gptr),y
        tax
        lda char_attr,x
        rts
@empty: lda #0
        rts

; Carry set if any cell in row crow, columns ccol0..ccol1, has a cmask bit.
; (The columns are low bytes, and lie in one piece in the strips from any place.)
scan_row:
        ldy crow
        cpy map_ch
        bcs @no                 ; below the map: empty
        lda maprow_lo,y
        sta gptr
        lda maprow_hi,y
        ora #>CHARMAP           ; (CHARMAP is $8000)
        sta gptr+1
        lda ccol1
        sec
        sbc ccol0
        sta cidx                ; columns after this one
        lda ccol0
        and #RING_COLS - 1
        tay
@l:     lda (gptr),y
        tax
        lda char_attr,x
        and cmask
        bne @hit
        iny
        dec cidx
        bpl @l
@no:    clc
        rts
@hit:   sec
        rts

; Carry set if any cell in column ccol, rows crow0..crow1, is solid
scan_col:
        ldy crow0
        cpy map_ch
        bcs @no                 ; below the map: empty
        lda maprow_lo,y
        sta gptr
        lda maprow_hi,y
        ora #>CHARMAP
        sta gptr+1
        lda ccol
        and #RING_COLS - 1
        tay
        ldx crow0
        stx ridx
@l:     lda (gptr),y
        tax
        lda char_attr,x
        and #ATTR_SOLID
        bne @hit
        ldx ridx
        cpx crow1
        bcs @no
        inx
        cpx map_ch
        bcs @no
        stx ridx
        lda gptr
        adc #MAP_W              ; (carry clear)
        sta gptr
        bcc @l
        inc gptr+1
        bne @l                  ; (always)
@no:    clc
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
@right: lda #PL_W - 1
        jsr px_col
        sta ccol
        jsr rows_span
        jsr scan_col
        bcc @done
        lda px                  ; stop against the left side of the wall:
        clc                     ; px = ((px + PL_W - 1) & $FFF8) - PL_W
        adc #PL_W - 1
        and #$f8
        tax
        lda px+1
        adc #0
        sta px+1
        txa
        sec
        sbc #PL_W
        sta px
        bcs @stop
        dec px+1
        jmp @stop
@left:  lda #0
        jsr px_col
        sta ccol
        jsr rows_span
        jsr scan_col
        bcc @done
        lda px                  ; stop against the right side of the wall:
        and #$f8                ; px = (px & $FFF8) + 8
        clc
        adc #8
        sta px
        bcc @stop
        inc px+1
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
        lda #0
        jsr py_row
        sta crow
        lda #ATTR_SOLID
        sta cmask
        jsr scan_row
        bcc @done
        jsr block_bump          ; a block there? (blocks.inc)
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
        lda #PL_H - 1
        jsr py_row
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
        lda #PL_H
        jsr py_row
        sta crow
        lda #ATTR_SOLID | ATTR_ONEWAY
        sta cmask
        jsr scan_row
        bcc air
stand:  lda #1                  ; (also rides.inc)
        sta on_ground
        lda #0
        sta pyf
        sta pvy
        sta pvy+1
air:    rts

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
        lda t16+1               ; (and its high byte)
        lsr a
        lsr a
        lsr a
        sta cidxh
        lda on_ground           ; in the air: a checkpoint below (goals.inc)?
        bne :+
        jsr cp_under
:       lda #4
        jsr coin_at
        lda #PL_H - 5
        ; fall through

; A = pixel offset below py; collect a coin at (cidx, that row)
coin_at:
        jsr py_row
        sta ridx
        tay
        ldx cidx
        jsr get_attr
        sta cattr
        and #ATTR_GOAL          ; a goal, a checkpoint, a locked goal (goals.inc)
        beq :+
        jsr goal_touch
:       lda cattr
        cmp #ATTR_HURT
        bne :+
        sta hz_hit              ; (hz_check, when both points have been looked at)
:       and #ATTR_COIN
        beq :+
        jmp collect_coin
:       rts

collect_coin:
        jsr no_need             ; a heart or ammunition the player has no use for stays
        bcs no_use
        lda cidx                ; coins are 2x2 tiles on even cells
        and #$fe
        sta sc_col
        lda cidxh
        sta sc_colh
        lda ridx
        and #$fe
        sta sc_row
        jsr box_item            ; an item on top of a block (blocks.inc)?
        bcs @got
        lda cattr
        jsr stream_take         ; remembered when its column is filled again
        lda lv_coin_char
        sta sc_char
        lda lv_coin_col
        sta sc_colour
        jsr set_cell
        inc sc_col
        jsr set_cell
        inc sc_row
        jsr set_cell
        dec sc_col
        jsr set_cell
@got:   lda cattr               ; a pickup (blocks.inc)?
        and #ATTR_GIVES
        beq add_coin
        cmp #GIVE_KEY           ; the key (goals.inc)
        bne :+
        jmp take_key
:
        lda bk_on
        beq add_coin            ; (a level without blocks: only a coin)
        jmp take_item
no_use: rts
; one more coin, its sound and score (also a block's coin: blocks.inc)
add_coin:
        sed
        lda coins
        clc
        adc #1
        sta coins
        cld
        lda #SFX_COIN
        jsr sfx_play
        lda #$10
        jmp add_score

; ---------------------------------------------------------------------------
; Change one cell of the level: maps, the shown screen + colour RAM, and the
; back buffer if that row has already been prepared.
; In: sc_col (a column in the map strips: its low byte), sc_row, sc_char,
; sc_colour
set_cell:
        ldy sc_row
        lda sm_rs               ; its colour run: from the strips' right end only
        clc                     ; (run_track; a narrow map's: past it, so none)
        adc #RING_COLS
        sta RUN_R,y
        sta DIF_R,y             ; and what it shares with the rows below and above
        sta DIF_R - 1,y
        lda maprow_lo,y
        sta gptr
        sta gptr2
        lda maprow_hi,y
        clc
        adc colmap_hi
        sta gptr2+1
        lda maprow_hi,y
        ora #>CHARMAP           ; (CHARMAP is $8000)
        sta gptr+1
        lda sc_col
        and #RING_COLS - 1
        tay
        jsr @put
        cpy #RING_STRIDE - RING_COLS
        bcs :+
        tya                     ; and its mirror place
        adc #RING_COLS
        tay
        jsr @put
:
        ; shown screen (the place, counted from the screen's left place)
        lda sc_row
        sec
        sbc cy
        cmp #SCR_ROWS
        bcs @back
        tax
        lda sc_col
        sec
        sbc cxs
        and #RING_COLS - 1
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
        and #RING_COLS - 1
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

@put:   lda sc_char             ; the map strips, place Y
        sta (gptr),y
        lda sc_colour
        sta (gptr2),y
        rts
