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
; block sound and the status bar says how many are left for a second. Enemies come
; back with a life lost.
;
; In LOWCODE (copied to $0400 at the start: c64.cfg).
; ---------------------------------------------------------------------------

.pushseg
.segment "BSS3"
gl_d:       .res 2              ; an enemy's start x - the goal's
gl_n:       .res 1              ; enemies left to beat
gl_msg:     .res 1              ; frames the locked goal's message stays (0: none)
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
        bne :+
        jmp @check
:       cmp #GOAL_LOCKED
        bne @no                 ; (other bits: nothing, for now)
        lda gl_msg              ; just told: count again when it is about to go
        cmp #GL_AGAIN
        bcs @no
        lda #0
        sta gl_n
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
        bcc @left
        bne @next
        cpy #<(2 * GOAL_NEAR)
        bcs @next
@left:  inc gl_n
@next:  dex
        bne @each
        lda gl_n
        bne :+
        jmp @goal
:       lda gl_msg              ; the block sound, when the message is new
        bne :+
        lda #SFX_BLOCK
        jsr sfx_play
:       lda #GL_SHOW
        sta gl_msg
        lda #<msg_locked
        ldy #>msg_locked
        ldx #7                  ; yellow
        jsr hud_message
        lda gl_n                ; how many, in two digits
        ldx #0
:       cmp #10
        bcc :+
        sbc #10                 ; (carry set)
        inx
        bne :-                  ; (always)
:       pha
        txa
        beq :+                  ; (no leading 0)
        ldx #GL_SLOT
        jsr draw_glyph
:       pla
        ldx #GL_SLOT + 1
        jmp draw_glyph

@check: lda cidx                ; its tile's x: (column & $fe) x 8
        and #$fe
        jsr gl_x8
        lda lv_start_x          ; further right than the start now?
        cmp t16
        lda lv_start_x + 1
        sbc t16 + 1
        bcc :+
        rts
:       lda t16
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

; Every frame while playing (game_logic): the message goes after a while
goal_tick:
        lda gl_msg
        beq :+
        dec gl_msg
        bne :+
        jmp hud_init            ; the status bar again
:       rts

msg_locked: MSG "LOCKED -    TO BEAT"
GL_SLOT     = 9                 ; where its number goes
GL_SHOW     = 64                ; frames it stays after the last touch
GL_AGAIN    = 16                ; still touched with fewer left: counted and shown again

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
