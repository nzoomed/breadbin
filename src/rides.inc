; ---------------------------------------------------------------------------
; rides.inc - what the player rides on: an ore cart, a raft, a hanging plank
;
; An enemy type with behaviour EB_RIDE goes to and fro: from its start to the right, as far as the
; bits of its object say that tell how often an enemy comes back (x 32 pixels). It asks nothing of the map, so
; it goes on also when it is far from the screen, and never keeps the player waiting for good. The
; player can stand on it (its top is E_H above its feet, as an enemy's) and is carried along. It
; can be jumped onto from below or walked onto from ground at its height. It never hurts, and
; nothing hits it: enemy_think gives it the state ST_RIDE, which the shots, the player's
; touch and the drawing of those alive (vis_e) leave out.
;
; It moves every frame, not every other one like the enemies, so its speed counts
; double: 16 is a pixel a frame. The player is moved by the same whole pixels,
; so the two never shake against each other. In the air after a jump he keeps the ride's movement
; until he lands (so he comes down on it again); a wall stops him.
; ---------------------------------------------------------------------------

ST_RIDE     = 3                 ; e_state
RD_SIDE     = 3                 ; pixels the player may stand past its hitbox (the picture is wider)
RD_DEEP     = 8                 ; the feet may be this far below its top and still land

.pushseg
.segment "BSS"
rd_on:      .res 1              ; not 0: there has been a ride near the screen in this level
rider:      .res 1              ; the slot of the one the player stands on, or jumped from ($FF: none)
rd_was:     .res 1              ; ... in the last frame
.popseg

.pushseg
.segment "FARCODE"
; Every frame, after the player has moved and met the ground (player_update)
rides:  lda rd_on
        beq rd_rts
        lda rider
        sta rd_was
        ldx #$ff
        stx rider
        ldx #MAXE - 1
@each:  lda e_state,x
        cmp #ST_RIDE
        bne @next
        jsr ride
@next:  dex
        bpl @each
rd_rts: rts

; Ride X: its step, then the player on it. Keeps X.
ride:   stx ei
        lda #1                  ; (it keeps its slot: e_spawn takes those not active)
        sta e_act,x
        lda e_xl,x
        sta tmp
        ldy e_type,x
        lda et_speed,y
        jsr e_set_vx
        jsr e_move_x
        lda e_xl,x              ; how far from its start?
        sec
        sbc e_hxl,x
        sta tmp2
        lda e_xh,x
        sbc e_hxh,x
        asl a                   ; left of it: to the right again
        lda #0
        bcs @dir
        ldy e_obj,x
        lda ob_t,y
        and #$e0
        cmp tmp2                ; all the way: to the left
        beq :+
        bcs @go
:       lda #1
@dir:   sta e_dir,x
@go:
        lda on_ground           ; the player stands on the ground
        bne rd_rts
        cpx rd_was
        bne @on
        lda e_xl,x              ; was on it, or jumped from it: carried along
        sec
        sbc tmp
        ldy #0
        cmp #$80
        bcc :+
        dey
:       clc
        adc px
        sta px
        tya
        adc px + 1
        sta px + 1
        lda pvx                 ; as far as a wall (collide_x goes by the player's speed)
        pha
        lda pvx + 1
        pha
        sty pvx + 1
        lda #1
        sta pvx
        jsr collide_x
        pla
        sta pvx + 1
        pla
        sta pvx
        ldx ei
@on:    lda pvy + 1             ; going up
        bmi @air
        lda e_yl,x              ; its top - the feet: 0 or up to RD_DEEP - 1 less?
        sec
        sbc #PL_H
        sta t16
        lda e_yh,x
        sbc #0
        sta t16 + 1
        lda py
        sec
        sbc t16
        tay
        lda py + 1
        sbc t16 + 1
        bne @air
        cpy #RD_DEEP
        bcs @air
        lda px                  ; and side by side: px - ex + PL_W - 1 + RD_SIDE in
        clc                     ; 0 .. PL_W + E_W - 2 + 2 x RD_SIDE
        adc #PL_W - 1 + RD_SIDE
        tay
        lda px + 1
        adc #0
        sta tmp
        tya
        sec
        sbc e_xl,x
        tay
        lda tmp
        sbc e_xh,x
        bne @air
        cpy #PL_W + E_W - 1 + 2 * RD_SIDE
        bcs @air
        stx rider               ; he stands on it
        lda t16
        sta py
        lda t16 + 1
        sta py + 1
        jmp stand               ; (player.inc)
@air:   cpx rd_was
        bne @no
        stx rider
@no:    rts
.popseg
