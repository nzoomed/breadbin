; ---------------------------------------------------------------------------
; rides.inc - what the player rides on: an ore cart, a timber lift
;
; An enemy type with behaviour EB_RIDE goes to and fro: from its start to the right, or with ET_GRAV down and up again, as far as the
; bits of its object say that tell how often an enemy comes back (x 32 pixels). It asks nothing of the map, so
; it goes on also when it is far from the screen, and never keeps the player waiting for good. The
; player can stand on it (its top is E_H above its feet, as an enemy's) and is carried along. It
; can be jumped onto from below or walked onto from ground at its height. It never hurts, and
; nothing hits it: enemy_think gives it the state ST_RIDE, which the shots, the player's
; touch and the drawing of those alive (vis_e) leave out.
;
; It moves a pixel every frame, whatever its type's speed, not every other one like the enemies. The player is
; moved by the same pixel, so the two never shake against each other. In the air after a jump he keeps the ride's movement
; until he lands (so he comes down on it again); a wall stops him. On a lift he does so only while he falls. Nothing
; looks for a ceiling: a lift's way needs 2 free tiles above it.
; ---------------------------------------------------------------------------

ST_RIDE     = 3                 ; e_state
RD_SIDE     = 3                 ; pixels the player may stand past its hitbox (the picture is wider)
RD_DEEP     = 8                 ; the feet may be this far below its top and still land

; (rd_on, rider and rd_was: in the zero page, main.s)

.pushseg
.segment "LOWCODE"                      ; (FARCODE is full)
; Every frame, after the player has moved and met the ground (player_update)
rides:  lda rider
        sta rd_was
        ldx #$ff
        stx rider
        jmp rd_all

.segment "FARCODE"
rd_all: lda rd_on
        beq rd_rts
        ldx #MAXE - 1
@each:  lda e_state,x
        cmp #ST_RIDE
        bne @next
        jsr ride
        ldx ei
@next:  dex
        bpl @each
rd_rts: rts

; Ride X: its step, then the player on it. A lift is the same thing in the tables RD_UP further on (y for x).
RD_UP       = e_yl - e_xl
.assert e_yh - e_xh = RD_UP .and e_hyl - e_hxl = RD_UP .and py - px = 3, error, "rides.inc: the tables for x and y"
ride:   stx ei
        lda #1                  ; (it keeps its slot: e_spawn takes those not active)
        sta e_act,x
        ldy e_type,x
        lda et_flags,y
        lsr a                   ; (ET_GRAV)
        txa
        bcc :+
        adc #RD_UP - 1
:       tax
        ldy ei
        lda e_xl,x              ; how far from its start?
        sec
        sbc e_hxl,x
        beq @dir                ; there: away again
        sta tmp
        lda e_obj,y
        tay
        lda ob_t,y
        ldy ei
        and #$e0
        cmp tmp                 ; all the way: back
        bne @go
        lda #$ff
@dir:   sta e_dir,y             ; (0 or $FF here)
@go:    lda e_dir,y             ; the step: 1 or -1
        sta t16 + 1
        ora #1
        sta t16
        clc
        adc e_xl,x
        sta e_xl,x
        lda e_xh,x
        adc t16 + 1
        sta e_xh,x
        lda on_ground           ; the player stands on the ground
        bne rd_rts
        cpy rd_was
        bne @on
        ldy #0                  ; was on it, or jumped from it: carried along
        cpx ei
        beq :+
        lda pvy + 1             ; (a lift: not while he goes up)
        bmi @on
        ldy #py - px
:       clc
        lda px,y
        adc t16
        sta px,y
        lda px + 1,y
        adc t16 + 1
        sta px + 1,y
        tya
        bne @on
        lda pvx                 ; as far as a wall (collide_x goes by the player's speed)
        pha
        lda pvx + 1
        pha
        lda t16 + 1
        sta pvx + 1
        lda #1
        sta pvx
        jsr collide_x
        pla
        sta pvx + 1
        pla
        sta pvx
@on:    ldx ei
        lda pvy + 1             ; going up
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
