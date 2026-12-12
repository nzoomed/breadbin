; ---------------------------------------------------------------------------
; goals.inc - checkpoints, and goals locked until the enemies near them are
; beaten (format 9: a goal cell's ATTR_GIVES bits)
;
; A cell with ATTR_GOAL and no other item bits finishes the level when the
; player touches it, as always. With GOAL_CHECK it is a checkpoint: touched,
; its tile becomes where the player starts again after losing a life (standing
; on the bottom of the tile), if it is further right than where it would start
; now, with the pickup sound. With GOAL_LOCKED it finishes the level only once
; every enemy that starts within GOAL_NEAR pixels of it (left or right) is
; beaten: squashed, shot, or fallen out (ob_st 2); until then a touch plays the
; block sound, twice a second at most. Enemies come back with a life lost.
;
; In LOWCODE (copied to $0400 at the start: c64.cfg).
; ---------------------------------------------------------------------------

.pushseg
.segment "BSS3"
gl_d:       .res 2              ; an enemy's start x - the goal's
.popseg

.pushseg
.segment "LOWCODE"

; The player touches a goal cell (coin_at, player.inc): cattr its behaviour,
; cidx/cidxh its column, ridx its row
goal_touch:
        lda cattr
        and #ATTR_GIVES
        bne :+
@goal:  lda #ATTR_GOAL          ; the level is complete (game.inc)
        sta goal_hit
@no:    rts
:       cmp #GOAL_CHECK
        beq @check
        cmp #GOAL_LOCKED
        bne @no                 ; (other bits: nothing, for now)
        lda cidx                ; the cell's x in pixels: column x 8
        jsr gl_x8
        ldx ob_n
        beq @goal
@each:  lda ob_st - 1,x         ; beaten (gone until a life is lost)?
        cmp #2
        beq @next
        lda ob_xl - 1,x         ; near: start x - goal x + GOAL_NEAR in 0 .. 2 x GOAL_NEAR - 1
        sec
        sbc t16
        sta gl_d
        lda ob_xh - 1,x
        sbc t16 + 1
        sta gl_d + 1
        lda gl_d
        clc
        adc #<GOAL_NEAR
        tay
        lda gl_d + 1
        adc #>GOAL_NEAR
        cmp #>(2 * GOAL_NEAR)
        bcc @locked
        bne @next
        cpy #<(2 * GOAL_NEAR)
        bcc @locked
@next:  dex
        bne @each
        beq @goal               ; (always)
@locked:
        lda anim_tick           ; the block sound, twice a second at most
        and #31
        bne @no
        lda #SFX_BLOCK
        jmp sfx_play

@check: lda cidx                ; its tile's x: (column & $fe) x 8
        and #$fe
        jsr gl_x8
        lda lv_start_x          ; further right than the start now?
        cmp t16
        lda lv_start_x + 1
        sbc t16 + 1
        bcs @no
        lda t16
        sta lv_start_x
        lda t16 + 1
        sta lv_start_x + 1
        lda ridx                ; y: the bottom of its tile - PL_H
        ora #1
        clc
        adc #1
        sta t16
        lda #0
        asl t16
        rol a
        asl t16
        rol a
        asl t16
        rol a
        sta t16 + 1
        lda t16
        sec
        sbc #PL_H
        sta lv_start_y
        lda t16 + 1
        sbc #0
        sta lv_start_y + 1
        lda #SFX_POWER
        jmp sfx_play

; t16 = (A + 256 x cidxh) x 8
gl_x8:  sta t16
        lda cidxh
        asl t16
        rol a
        asl t16
        rol a
        asl t16
        rol a
        sta t16 + 1
        rts

.popseg
