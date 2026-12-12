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
; The settings come from the level block (LF_OFS_SHOTS: shots_init); a level
; without them has no shooting.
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
sh_every: .res 1        ; enemy steps between an enemy's shots (SHT_EVERY)
sh_sp:    .res 2        ; this shot's speed (sh_speed)
sh_ei:    .res 1        ; e_gun: the enemy, Y kept
sh_ey:    .res 1
eg_t:     .res MAXE     ; each enemy's steps until it may shoot again
sh_rep:   .res 1        ; frames until fire held shoots again (rapid fire: sh_held)
.popseg

; At the start of a level (setup, after level_init): the settings from the
; level block (LF_OFS_SHOTS, SHT_* in level_format.inc). Setup only, but in the
; low code: HICODE is full (it calls muldiv there, as $01 = $35 in setup).
shots_init:
        lda #$11                ; without shooting, fire jumps too
        sta sh_jmask
        lda #0
        sta sh_on
        lda level_data + LF_OFS_SHOTS
        ora level_data + LF_OFS_SHOTS + 1
        bne :+
        rts
:       LV_PTR LF_OFS_SHOTS, lv_src
        ldy #SHT_COUNT          ; 1 - SH_PL at once
        lda (lv_src),y
        beq @n
        cmp #SH_PL + 1
        bcc :+
@n:     lda #SH_PL
:       sta sh_n
        ldy #SHT_RANGE
        lda (lv_src),y
        sta sh_range
        ldy #SHT_EVERY
        lda (lv_src),y
        sta sh_every
        ldy #SHT_COLOUR
        lda (lv_src),y
        sta sh_col
        ldx #MAX_ETYPES - 1
        ldy #SHT_HITS + MAX_ETYPES - 1
:       lda (lv_src),y
        sta et_hits,x
        dey
        dex
        bpl :-
        ldx #63                 ; the sprite: its 4 rows top-left, the rest clear
        lda #0
:       sta SPR_SHOT,x
        dex
        bpl :-
        ldy #SHT_ART
        ldx #0
:       lda (lv_src),y
        sta SPR_SHOT,x
        iny
        inx
        inx
        inx
        cpx #12
        bne :-
        ldy #SHT_SPEED          ; speed x 16 (at most SHT_MAX_SPEED) -> 8.8
        lda (lv_src),y
        bne :+
        lda #16
:       cmp #SHT_MAX_SPEED + 1
        bcc :+
        lda #SHT_MAX_SPEED
:       tax                     ; x 16: high byte speed / 16, low (speed x 16) & $ff
        lsr a
        lsr a
        lsr a
        lsr a
        sta z:md_v + 1
        txa
        asl a
        asl a
        asl a
        asl a
        sta z:md_v
        lda ntsc
        beq @pal
        lda #5                  ; NTSC (60 frames a second): x 5/6
        ldy #6
        jsr md_set
        jsr muldiv
        lda z:md_p
        sta z:md_v
        lda z:md_p + 1
        sta z:md_v + 1
@pal:   lda z:md_v
        sta sh_vl
        lda z:md_v + 1
        sta sh_vh
        lda #1
        sta sh_on
        sta sh_jmask            ; jump with up only ($01)
        rts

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
        beq @press
        jsr sh_held             ; still held from before: rapid fire?
        bcc @move
        bcs @shoot
@press: lda #1
        sta sh_fire
        lda #RAPID_GAP
        sta sh_rep
@shoot:
        lda bk_flags            ; shooting only with the power-up (blocks.inc)?
        and #BKF_POWER_SHOOT
        beq :+
        lda pw_on
        beq @move
:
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
@slot:  jsr ammo_take         ; a shot to spare (hearts.inc)?
        bcs @none
        lda py
        clc
        adc #(PL_H - SH_H) / 2
        ldy py + 1
        bcc :+
        iny
:       jsr sh_start
        lda facing
        sta sh_dir,x
        lda #PL_W
        sta sh_t
        lda px
        ldy px + 1
        jsr sh_aim
        lda #SFX_SHOOT
        jmp sfx_play            ; (if the level has a sound for it)

; Shot X (= sh_i): move it; gone after its range, off the screen, at a solid
; cell; then the enemies (sh_hit).
sh_fly:
        jsr sh_speed            ; (an enemy's at half speed)
        lda sh_dir,x
        bne @left
        lda sh_xf,x
        clc
        adc sh_sp
        sta sh_xf,x
        lda sh_xl,x
        adc sh_sp + 1
        sta sh_xl,x
        bcc @moved
        inc sh_xh,x
        bcs @moved              ; (always)
@left:  lda sh_xf,x
        sec
        sbc sh_sp
        sta sh_xf,x
        lda sh_xl,x
        sbc sh_sp + 1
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
        jmp sh_after            ; the player, or the enemies (LOWCODE)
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

; ---------------------------------------------------------------------------
; Enemies that shoot back (format 9: ET_SHOOT, SHT_EVERY), and what the shots
; of both share. In LOWCODE: copied to $0400 at the start (c64.cfg).
;
; An enemy of a type with ET_SHOOT, on the screen, shoots when the player is
; in front of it at its height (a shot from it would hit the player standing
; there), then not again for sh_every of its steps (2 frames each); one that
; has just come onto the screen waits EG_WAIT steps. Its shots take the free
; slots after the player's (sh_n to SH_MAX - 1), fly as the player's do at
; half their speed, and hit the player instead of enemies: a heart, or a life
; (player_hit). Jumping over one dodges it.
; ---------------------------------------------------------------------------
.pushseg
.segment "LOWCODE"

; Fire held since an earlier frame: with the power-up in a level whose power-up
; gives rapid fire (BKF_POWER_RAPID), C set every RAPID_GAP frames (shoot again)
sh_held:
        lda bk_flags
        and #BKF_POWER_RAPID
        beq @no
        lda pw_on
        beq @no
        dec sh_rep
        bne @no
        lda #RAPID_GAP
        sta sh_rep
        sec
        rts
@no:    clc
        rts

; Start shot X at y A/Y (top of its hitbox): flying, its map row, its range
sh_start:
        sta sh_yl,x
        clc
        adc #SH_H / 2
        sta sh_t
        tya
        sta sh_yh,x
        adc #0
        lsr a
        ror sh_t
        lsr a
        ror sh_t
        lsr a
        ror sh_t
        lda sh_t
        sta sh_row,x
        lda #1
        sta sh_st,x
        lda #0
        sta sh_xf,x
        lda sh_range
        sta sh_life,x
        rts

; Shot X (its sh_dir set) from the front of a shooter at x A/Y, sh_t wide:
; half of it past the shooter's edge
sh_aim:
        sta t16
        sty t16 + 1
        ldy #0
        lda sh_dir,x
        beq :+
        lda #<-(SH_W / 2)       ; to the left: x - 4
        dey
        bne @add                ; (always)
:       lda sh_t                ; to the right: x + width - 4
        sec
        sbc #SH_W / 2
@add:   clc
        adc t16
        sta sh_xl,x
        tya
        adc t16 + 1
        sta sh_xh,x
        rts

; Shot X's speed in sh_sp: an enemy's half the player's, and its range counts
; every other frame, so it goes as far
sh_speed:
        lda sh_vl
        sta sh_sp
        lda sh_vh
        cpx sh_n
        bcc @pl
        lsr a
        ror sh_sp
        ldy sh_par
        beq @pl
        inc sh_life,x           ; (sh_fly takes it again)
@pl:    sta sh_sp + 1
        rts

; Shot X (= sh_i) has moved: an enemy's looks for the player every frame; the
; player's look for enemies every other frame (the shots take turns): at most
; 8 pixels a frame, and an enemy coming at 2, one can't pass an enemy in 2
; frames (SH_W + E_W - 1 = 23 pixels)
sh_after:
        cpx sh_n
        bcs sh_player
        txa
        eor sh_par
        lsr a
        bcs :+
        jmp sh_hit
:       rts

; An enemy's shot X: touching the player (not while it blinks)? Then it is
; spent and the player hurt.
sh_player:
        lda invul
        bne @no
        lda sh_xl,x             ; x overlap: its right edge - px in 0 .. SH_W + PL_W - 2
        clc
        adc #SH_W - 1
        tay
        lda sh_xh,x
        adc #0
        sta sh_t
        tya
        sec
        sbc px
        tay
        lda sh_t
        sbc px + 1
        bne @no
        cpy #SH_W + PL_W - 1
        bcs @no
        lda sh_yl,x             ; y overlap likewise
        clc
        adc #SH_H - 1
        tay
        lda sh_yh,x
        adc #0
        sta sh_t
        tya
        sec
        sbc py
        tay
        lda sh_t
        sbc py + 1
        bne @no
        cpy #SH_H + PL_H - 1
        bcs @no
        lda #0
        sta sh_st,x
        jmp player_hit          ; (hearts.inc)
@no:    rts

; Enemy X (of a type with ET_SHOOT, alive, near the screen: enemy_think)
; shoots, if it can. Keeps X and Y.
e_gun:
        sty sh_ey
        lda sh_on               ; (a level without shooting: no shots at all)
        beq @out
        lda e_xl,x              ; on the screen: 0 <= ex - camx < 320 - E_W
        sec
        sbc camx
        tay
        lda e_xh,x
        sbc camx + 1
        bmi @away
        beq :+
        lsr a
        bne @away
        cpy #<(320 - E_W)
        bcs @away
:       lda eg_t,x
        beq @ready
        dec eg_t,x
        bpl @out                ; (always)
@away:  lda #EG_WAIT
        sta eg_t,x
@out:   ldy sh_ey
        rts
@ready: lda e_yl,x              ; the player at its height: a shot from it
        clc                     ; would hit the player (as sh_player)
        adc #EG_Y + SH_H - 1
        tay
        lda e_yh,x
        adc #0
        sta sh_t
        tya
        sec
        sbc py
        tay
        lda sh_t
        sbc py + 1
        bne @out
        cpy #SH_H + PL_H - 1
        bcs @out
        lda px                  ; in front of it: carry set if the player is
        cmp e_xl,x              ; to the right (e_dir 0)
        lda px + 1
        sbc e_xh,x
        lda #0
        rol a
        eor e_dir,x
        beq @out
        ldy #SH_MAX - 1         ; a free slot after the player's
@find:  lda sh_st,y
        beq @slot
        dey
        cpy sh_n
        bcs @find
        bcc @out                ; (always)
@slot:  stx sh_ei
        lda sh_every
        sta eg_t,x
        lda e_dir,x
        sta sh_dir,y
        lda e_yl,x
        clc
        adc #EG_Y
        pha
        lda e_yh,x
        adc #0
        sta sh_t
        tya
        tax                     ; X: the shot
        ldy sh_t
        pla
        jsr sh_start
        lda #E_W
        sta sh_t
        ldy sh_ei
        lda e_xl,y
        pha
        lda e_xh,y
        tay
        pla
        jsr sh_aim
        ldx sh_ei
        lda #SFX_SHOOT
        jsr sfx_play
        jmp @out

.popseg
