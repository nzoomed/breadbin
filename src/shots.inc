; ---------------------------------------------------------------------------
; shots.inc - the player's shots
;
; With shooting on (sh_on), fire (or space) shoots in the direction the player
; faces, a new press each time, up to sh_n shots in the air; the player jumps
; with up (or W) only (sh_jmask in player_update). A shot flies straight at
; sh_v pixels a frame (8.8; 5/6 of it on NTSC, which has 60 frames a second)
; for sh_range frames of game time, and is gone at a solid cell, off the
; screen, or at the first enemy it touches: an enemy type with et_hits 0 can't
; be shot (the shot stops at it), others take et_hits hits, showing white for
; SH_FLASH frames after each, and are squashed by the last one, as by a stomp
; (its sound and score). The shot's art is the top-left SH_W x SH_H pixels of
; its sprite (SPR_SHOT).
;
; The settings come from shots_init. Until the level block holds them, the
; engine shoots only when built with SHOOT_TEST (.\build.ps1 -Shoot).
; ---------------------------------------------------------------------------

.pushseg
.segment "BSS3"
sh_st:    .res SH_MAX   ; 0 free, 1 flying
sh_xf:    .res SH_MAX   ; position: x in 1/256 pixels, pixels (2 bytes) ...
sh_xl:    .res SH_MAX
sh_xh:    .res SH_MAX
sh_yl:    .res SH_MAX   ; ... and y in pixels (the top-left of the hitbox)
sh_yh:    .res SH_MAX
sh_dir:   .res SH_MAX   ; 0 right, 1 left
sh_life:  .res SH_MAX   ; frames of game time left
sh_row:   .res SH_MAX   ; the map row (characters) of its middle: it flies level
sh_on:    .res 1        ; shooting on
sh_n:     .res 1        ; shots in the air at once (1 - SH_MAX)
sh_vl:    .res 1        ; speed, pixels a frame (8.8)
sh_vh:    .res 1
sh_range: .res 1        ; frames of game time a shot flies
sh_col:   .res 1        ; its sprite colour
sh_jmask: .res 1        ; joystick bits that jump: $11 up or fire, $01 up only
sh_fire:  .res 1        ; fire was held last frame (a shot needs a new press)
sh_par:   .res 1        ; 0/1, every frame: which shots look for enemies (sh_fly)
sh_i:     .res 1
sh_k:     .res 1
sh_t:     .res 1
sh_ax:    .res 2        ; the shot's right edge and bottom (sh_hit)
sh_ay:    .res 2
et_hits:  .res MAX_ETYPES ; hits an enemy type takes (0: it can't be shot)
.popseg

; At the start of a level (setup, after level_init): the settings.
shots_init:
        lda #$11                ; without shooting, fire jumps too
        sta sh_jmask
.ifdef SHOOT_TEST
        lda #1
        sta sh_on
        lda #2
        sta sh_n
        lda #40
        sta sh_range
        lda #7                  ; yellow
        sta sh_col
        ldx #MAX_ETYPES - 1
        lda #1
:       sta et_hits,x
        dex
        bpl :-
        lda #3                  ; the second type takes 3 hits
        sta et_hits + 1
        lda #4                  ; pixels a frame
.else
        rts
.endif
        sta sh_vh               ; A: the speed in pixels a frame
        lda #0
        sta sh_vl
        lda ntsc
        beq @art
        lda sh_vh               ; NTSC: 5/6 of it, speed * 5 * 256 / 6
        sta sh_t
        asl a
        asl a
        clc
        adc sh_t
        ldx #0
:       cmp #6
        bcc :+
        sbc #6
        inx
        bne :-
:       stx sh_vh
        tax
        lda @sixths,x
        sta sh_vl
@art:   lda #$01                ; jump with up only
        sta sh_jmask
        ldx #63                 ; the shot's sprite
:       lda sh_art,x
        sta SPR_SHOT,x
        dex
        bpl :-
        rts
@sixths: .byte 0, 43, 85, 128, 171, 213

; The default shot: a ball, 4 multicolour pixels (8 x 4), in the sprite colour
sh_art: .byte $28, 0, 0, $aa, 0, 0, $aa, 0, 0, $28, 0, 0
        .res 64 - 12, 0

; ---------------------------------------------------------------------------
; Every frame while playing (game_logic, after player_update): fire, then move
; the shots and see what they hit.
shots_update:
        lda sh_on
        bne :+
        rts
:       lda joy
        and #$10
        bne @up                 ; fire not pressed
        lda sh_fire
        bne @move               ; still held from before
        lda #1
        sta sh_fire
        jsr sh_new
        jmp @move
@up:    lda #0
        sta sh_fire
@move:  lda sh_par
        eor #1
        sta sh_par
        ldx #SH_MAX - 1
@each:  lda sh_st,x
        beq @next
        stx sh_i
        jsr sh_fly
        ldx sh_i
@next:  dex
        bpl @each
        rts

; A new shot, if one is free: from the player's front, at about its middle
sh_new:
        ldx #0
@find:  cpx sh_n
        bcs @none
        lda sh_st,x
        beq @slot
        inx
        bne @find
@none:  rts
@slot:  lda #1
        sta sh_st,x
        lda #0
        sta sh_xf,x
        lda py
        clc
        adc #(PL_H - SH_H) / 2
        sta sh_yl,x
        lda py + 1
        adc #0
        sta sh_yh,x
        lda sh_yl,x             ; its row: (y + SH_H / 2) / 8
        clc
        adc #SH_H / 2
        sta sh_t
        lda sh_yh,x
        adc #0
        lsr a
        ror sh_t
        lsr a
        ror sh_t
        lsr a
        ror sh_t
        lda sh_t
        sta sh_row,x
        lda facing
        sta sh_dir,x
        bne @left
        lda px                  ; facing right: half of it past the player
        clc
        adc #PL_W - SH_W / 2
        sta sh_xl,x
        lda px + 1
        adc #0
        jmp @set
@left:  lda px
        sec
        sbc #SH_W / 2
        sta sh_xl,x
        lda px + 1
        sbc #0
@set:   sta sh_xh,x
        lda sh_range
        sta sh_life,x
        lda #SFX_SHOOT
        jmp sfx_play            ; (if the level has a sound for it)

; Shot X (= sh_i): move it; gone after its range, off the screen, at a solid
; cell; then the enemies (sh_hit).
sh_fly:
        lda sh_dir,x
        bne @left
        lda sh_xf,x
        clc
        adc sh_vl
        sta sh_xf,x
        lda sh_xl,x
        adc sh_vh
        sta sh_xl,x
        bcc @moved
        inc sh_xh,x
        bcs @moved              ; (always)
@left:  lda sh_xf,x
        sec
        sbc sh_vl
        sta sh_xf,x
        lda sh_xl,x
        sbc sh_vh
        sta sh_xl,x
        bcs @moved
        dec sh_xh,x
@moved: lda pal_tick            ; its range is in game time
        beq :+
        dec sh_life,x
        beq @gone
:       lda sh_xl,x             ; on the screen: 0 <= x - camx <= 320 - SH_W
        sec
        sbc camx
        tay
        lda sh_xh,x
        sbc camx + 1
        bmi @gone
        beq :+
        cmp #2
        bcs @gone
        cpy #<(320 - SH_W + 1)
        bcs @gone
:       lda sh_yl,x             ; and 0 <= y - camy <= VIEW_H - SH_H
        sec
        sbc camy
        tay
        lda sh_yh,x
        sbc camy + 1
        bne @gone
        cpy #VIEW_H - SH_H + 1
        bcs @gone
        ; the cell under its middle: column (x + SH_W / 2) / 8, row sh_row
        lda sh_xl,x
        clc
        adc #SH_W / 2
        sta t16
        lda sh_xh,x
        adc #0
        lsr a
        ror t16
        lsr a
        ror t16
        lsr a
        ror t16
        ldy sh_row,x
        ldx t16
        jsr get_attr
        ldx sh_i
        and #ATTR_SOLID
        bne @gone
        txa                     ; every other frame it looks for enemies (the
        eor sh_par              ; shots take turns): at most 8 pixels a frame,
        lsr a                   ; and an enemy coming at 2, it can't pass one
        bcc sh_hit              ; in 2 frames (SH_W + E_W - 1 = 23 pixels)
        rts
@gone:  lda #0
        sta sh_st,x
        rts

; Shot X (= sh_i): the first enemy on the screen it touches takes a hit
sh_hit:
        lda sh_xl,x             ; its right edge and bottom
        clc
        adc #SH_W - 1
        sta sh_ax
        lda sh_xh,x
        adc #0
        sta sh_ax + 1
        lda sh_yl,x
        clc
        adc #SH_H - 1
        sta sh_ay
        lda sh_yh,x
        adc #0
        sta sh_ay + 1
        lda #0                  ; the enemies drawn alive last frame (vis_e)
        sta sh_k
@each:  ldx sh_k
        cpx vis_n
        bcs @none
        ldy vis_e,x
        lda e_state,y           ; (still alive)
        cmp #1
        bne @next
        lda sh_ax               ; x overlap: right edge - ex in 0 .. SH_W + E_W - 2
        sec
        sbc e_xl,y
        tax
        lda sh_ax + 1
        sbc e_xh,y
        bne @next
        cpx #SH_W + E_W - 1
        bcs @next
        lda sh_ay               ; y overlap likewise
        sec
        sbc e_yl,y
        tax
        lda sh_ay + 1
        sbc e_yh,y
        bne @next
        cpx #SH_H + E_H - 1
        bcc @hit
@next:  inc sh_k
        jmp @each
@none:  rts

@hit:   ldx sh_i                ; the shot is spent
        lda #0
        sta sh_st,x
        ldx e_type,y
        lda et_hits,x
        bne :+
        rts                     ; this type can't be shot: it stops the shot
:       sta sh_t
        tya
        tax                     ; X: the enemy
        inc e_hits,x
        lda e_hits,x
        cmp sh_t
        bcs @beaten
        lda #SH_FLASH
        sta e_flash,x
        rts
@beaten:
        lda #SFX_STOMP
        jsr sfx_play            ; (keeps X)
        lda #2                  ; squashed, as by a stomp
        sta e_state,x
        lda e_squash_t
        sta e_timer,x
        lda #0
        sta e_flash,x
        ldy e_type,x
        lda et_score,y
        jmp add_score

; ---------------------------------------------------------------------------
; Queue the shots for the multiplexer (after the player, before the enemies):
; sprite X = x - camx + 31, Y = y - camy + 54 (the art at the sprite's top left)
draw_shots:
        ldx #SH_MAX - 1
@each:  lda sh_st,x
        beq @next
        lda sh_xl,x
        sec
        sbc camx
        sta t16
        lda sh_xh,x
        sbc camx + 1
        sta t16 + 1
        lda t16
        clc
        adc #31
        sta mv_xl
        lda t16 + 1
        adc #0
        bmi @next               ; (the camera moved after the shot did)
        cmp #2
        bcs @next
        sta mv_xh
        lda sh_yl,x
        sec
        sbc camy
        sta t16
        lda sh_yh,x
        sbc camy + 1
        bne @next
        lda t16
        clc
        adc #54
        bcs @next
        cmp #SPR_Y_MIN
        bcc @next
        cmp #SPR_Y_MAX + 1
        bcs @next
        sta mv_y
        lda #PTR_SHOT
        sta mv_ptr
        lda sh_col
        sta mv_col
        stx sh_i
        jsr mux_add
        ldx sh_i
@next:  dex
        bpl @each
        rts
