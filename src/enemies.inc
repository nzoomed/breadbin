; ---------------------------------------------------------------------------
; enemies.inc - enemies driven by a type table + a list of start positions
;
; Each enemy type is one row in the tables below: behaviour, flags, speed,
; colour and stomp score. The editor (phase 4) will write these tables and the
; level's object list; the behaviours themselves are engine code.
;
; Behaviours
;   0 walk   walks, turns at walls (and at ledges with ET_LEDGE)
;   1 hop    hops every E_HOP_FRAMES, moving sideways while in the air
;   2 fly    flies back and forth around its start, bobbing up and down
;   3 chase  walks towards the player when close, stops at walls and ledges
;
; Each enemy is updated every 2nd frame (even ones on even frames), moving
; twice as far; touching the player is checked every frame.
; Positions: e_xh:e_xl:e_xf and e_yh:e_yl:e_yf (pixels + 1/256), top-left of a
; 16x16 hitbox. Speeds e_vx/e_vy are signed, in 1/32 pixel per frame.
; ---------------------------------------------------------------------------

ET_GRAV         = 1     ; falls, lands on solid ground and platforms
ET_LEDGE        = 2     ; turns (or stops) at the edge of a ledge
ET_STOMP        = 4     ; can be killed by jumping on it

.pushseg
.segment "BSS"
e_type:  .res MAXE
e_state: .res MAXE      ; 0 gone, 1 alive, 2 squashed (e_timer counts down)
e_act:   .res MAXE      ; near the screen this frame (updated + drawn)
e_xl:    .res MAXE
e_xh:    .res MAXE
e_xf:    .res MAXE
e_yl:    .res MAXE
e_yh:    .res MAXE
e_yf:    .res MAXE
e_vx:    .res MAXE
e_vy:    .res MAXE
e_dir:   .res MAXE      ; 0 right, 1 left
e_ground: .res MAXE
e_timer: .res MAXE
e_phase: .res MAXE
e_hxl:   .res MAXE      ; start position (flyers turn / bob around it)
e_hxh:   .res MAXE
e_hyl:   .res MAXE
e_hyh:   .res MAXE
e_ccol:  .res MAXE      ; last front cell that passed the wall/ledge checks
e_crow:  .res MAXE
e_vis:   .res MAXE      ; drawn last frame (only a visible enemy can touch the player)
.popseg

; ---------------------------------------------------------------------------
; Place the level's enemies (at start and after losing a life).
enemies_init:
        ldx #MAXE - 1
        lda #0
@clr:   sta e_state,x
        sta e_act,x
        dex
        bpl @clr
        ldx #0
        ldy #0
@obj:   lda level_objects,y
        cmp #$ff
        beq @done
        cpx #MAXE
        bcs @done
        sta e_type,x
        lda level_objects + 1,y ; tile X * 16
        jsr tile_px
        sta e_xl,x
        sta e_hxl,x
        lda et
        sta e_xh,x
        sta e_hxh,x
        lda level_objects + 2,y ; tile Y * 16
        jsr tile_px
        sta e_yl,x
        sta e_hyl,x
        lda et
        sta e_yh,x
        sta e_hyh,x
        lda #0
        sta e_xf,x
        sta e_yf,x
        sta e_vx,x
        sta e_vy,x
        sta e_ground,x
        sta e_phase,x
        lda #1
        sta e_state,x
        sta e_dir,x             ; start facing left
        lda #$ff
        sta e_ccol,x
        lda #E_HOP_FRAMES / 2
        sta e_timer,x
        iny
        iny
        iny
        inx
        bne @obj
@done:  rts

; A = tile coordinate -> A = low byte of A * 16, et = high byte. Keeps X, Y.
tile_px:
        sta et
        asl a
        asl a
        asl a
        asl a
        pha
        lda et
        lsr a
        lsr a
        lsr a
        lsr a
        sta et
        pla
        rts

; ---------------------------------------------------------------------------
enemies_update:
        ; enemies move every 2nd frame, half of them each time. A frame that
        ; shifts colour RAM has little time left, so it skips the move and
        ; the next frame does both halves (e_owed counts the halves due).
        inc e_owed
        lda had_colour
        beq @free
        lda e_owed
        cmp #2
        bcc @touch
        jsr enemies_half
        jmp @touch
@free:  jsr enemies_half
        lda e_owed
        beq @touch
        jsr enemies_half

@touch: ldx #0                  ; touching the player: every frame
@tl:    lda e_act,x
        beq @tn
        lda e_state,x
        cmp #1
        bne @tn
        stx ei
        ldy e_type,x
        lda et_flags,y
        sta eflags
        jsr enemy_touch
        lda cam_reset           ; player lost a life: enemies were reset
        bne @out
        ldx ei
@tn:    inx
        cpx #MAXE
        bne @tl
@out:   rts

; Move every other enemy (odd or even, alternating)
enemies_half:
        dec e_owed
        lda e_half
        eor #1
        sta e_half
        tax
@loop:  stx ei
        lda e_state,x
        beq @next
        ; active if ex - camx + ACTIVE_LEFT is in 0..ACTIVE_WIDTH-1
        lda e_xl,x
        sec
        sbc camx
        sta t16
        lda e_xh,x
        sbc camx+1
        sta t16+1
        lda t16
        clc
        adc #<ACTIVE_LEFT
        sta t16
        lda t16+1
        adc #>ACTIVE_LEFT
        sta t16+1
        lda #0
        sta e_act,x
        lda t16+1
        bmi @next
        cmp #>ACTIVE_WIDTH
        bcc @on
        bne @next
        lda t16
        cmp #<ACTIVE_WIDTH
        bcs @next
@on:    lda #1
        sta e_act,x
        lda e_state,x
        cmp #2
        bne @alive
        dec e_timer,x           ; squashed: disappear after a moment
        bne @next
        lda #0
        sta e_state,x
        beq @next
@alive: jsr enemy_think
@next:  ldx ei
        inx
        inx
        cpx #MAXE
        bcc @loop
        rts
; Run the enemy's behaviour. X = ei.
enemy_think:
        ldy e_type,x
        lda et_flags,y
        sta eflags
        lda et_speed,y
        sta espeed
        lda et_beh,y
        beq beh_walk
        cmp #1
        beq beh_hop
        cmp #2
        bne :+
        jmp beh_fly
:       jmp beh_chase

beh_walk:
        jsr e_walk_step
        bcc @fall               ; turned at a wall
        lda enew
        beq @fall
        lda eflags
        and #ET_LEDGE
        beq @ok
        lda e_ground,x
        beq @ok
        jsr e_ledge
        bcc @ok
        jsr e_restore_x
        jsr e_turn
        jmp @fall
@ok:    jsr e_cell_ok
@fall:  jmp e_fall

beh_hop:
        lda e_ground,x
        beq @air
        lda #0                  ; standing: wait for the next hop
        sta e_vx,x
        dec e_timer,x
        bne @fall
        lda #E_HOP_FRAMES / 2
        sta e_timer,x
        lda #<E_HOP_VEL
        sta e_vy,x
        lda #0
        sta e_ground,x
@air:   jsr e_walk_step
        bcc @fall
        lda enew
        beq @fall
        jsr e_cell_ok
@fall:  jmp e_fall

beh_fly:
        jsr e_walk_step
        bcc @bob                ; hit a wall: already turned
        lda enew
        beq :+
        jsr e_cell_ok
:
        ; turn when too far from the start
        lda e_xl,x
        sec
        sbc e_hxl,x
        sta t16
        lda e_xh,x
        sbc e_hxh,x
        sta t16+1
        lda e_dir,x
        bne @left
        BGE16S t16, E_FLY_RANGE, @turn
        jmp @bob
@left:  BLT16S t16, -E_FLY_RANGE + 1, @turn
        jmp @bob
@turn:  jsr e_turn
@bob:   inc e_phase,x
        lda e_phase,x
        and #31
        tay
        lda fly_sine,y
        sta et
        ldy #0
        cmp #$80
        bcc :+
        dey
:       lda e_hyl,x
        clc
        adc et
        sta e_yl,x
        tya
        adc e_hyh,x
        sta e_yh,x
        rts

beh_chase:
        lda #0
        sta e_vx,x
        ; t16 = player x - enemy x (both left edges; centres differ by 2)
        lda px
        sec
        sbc e_xl,x
        sta t16
        lda px+1
        sbc e_xh,x
        sta t16+1
        bmi @left
        bne @fall               ; 256+ pixels away
        lda t16
        cmp #E_CHASE_RANGE
        bcs @fall
        cmp #4
        bcc @fall               ; right underneath: stay put
        lda #0
        beq @go
@left:  cmp #$ff
        bne @fall
        lda t16
        cmp #<(-E_CHASE_RANGE)
        bcc @fall
        lda #1
@go:    sta e_dir,x
        lda espeed
        jsr e_set_vx
        jsr e_save_x
        jsr e_move_x
        jsr e_cell_key
        beq @fall               ; same cell as last checked
        jsr e_wall
        bcs @stop
        lda e_ground,x
        beq @ok
        jsr e_ledge
        bcs @stop
@ok:    jsr e_cell_ok
        jmp @fall
@stop:  jsr e_restore_x
        lda #0
        sta e_vx,x
@fall:  jmp e_fall

; ---------------------------------------------------------------------------
; Move sideways at espeed in e_dir; at a wall, step back and turn.
; Carry set if it moved (no wall).
; The wall/ledge checks only run when the front edge enters a new cell (enew).
e_walk_step:
        lda espeed
        jsr e_set_vx
        jsr e_save_x
        jsr e_move_x
        jsr e_cell_key
        beq @ok                 ; same cell as last checked: still clear
        jsr e_wall
        bcc @ok
        jsr e_restore_x
        jsr e_turn
        clc
        rts
@ok:    sec
        rts

; Front cell (column in front, row of the top) -> ekcol/ekrow, and enew = 1
; if it differs from the last cell that passed the checks. Z set if the same.
e_cell_key:
        jsr e_front
        sta eo
        clc
        adc e_xl,x
        sta ekcol
        lda eo
        and #$80
        beq :+
        lda #$ff
:       adc e_xh,x
        lsr a
        ror ekcol
        lsr a
        ror ekcol
        lsr a
        ror ekcol
        lda e_yl,x
        and #$f8
        sta ekrow
        lda #0
        sta enew
        lda ekcol
        cmp e_ccol,x
        bne @new
        lda ekrow
        cmp e_crow,x
        bne @new
        rts
@new:   inc enew                ; Z clear
        rts

; The checks passed for the cell e_cell_key found: remember it
e_cell_ok:
        lda ekcol
        sta e_ccol,x
        lda ekrow
        sta e_crow,x
        rts

e_turn:
        lda e_dir,x
        eor #1
        sta e_dir,x
        rts

; e_vx = A (speed) in the facing direction
e_set_vx:
        ldy e_dir,x
        beq :+
        eor #$ff
        clc
        adc #1
:       sta e_vx,x
        rts

e_save_x:
        lda e_xl,x
        sta eox
        lda e_xh,x
        sta eox+1
        lda e_xf,x
        sta eox+2
        rts

e_restore_x:
        lda eox
        sta e_xl,x
        lda eox+1
        sta e_xh,x
        lda eox+2
        sta e_xf,x
        rts

; t16 = A (signed 1/32 px) * 8 = 1/256 px, eext = sign byte. Keeps X.
vel_to_t16:
        sta t16
        ldy #0
        cmp #$80
        bcc :+
        dey
:       sty t16+1
        sty eext
        asl t16                 ; x16 = x8 (1/32 -> 1/256 px) x2 (every 2nd frame)
        rol t16+1
        asl t16
        rol t16+1
        asl t16
        rol t16+1
        asl t16
        rol t16+1
        rts

e_move_x:
        lda e_vx,x
        jsr vel_to_t16
        lda e_xf,x
        clc
        adc t16
        sta e_xf,x
        lda e_xl,x
        adc t16+1
        sta e_xl,x
        lda e_xh,x
        adc eext
        sta e_xh,x
        rts

; A = signed X offset from the enemy's position for the probe in front of it
e_front:
        lda e_dir,x
        bne :+
        lda #E_W
        rts
:       lda #$ff
        rts

; Carry set if a wall is in front (probed at two heights)
e_wall:
        jsr e_front
        ldy #4
        jsr eprobe
        and #ATTR_SOLID
        bne @hit
        jsr e_front
        ldy #E_H - 4
        jsr eprobe
        and #ATTR_SOLID
        bne @hit
        clc
        rts
@hit:   sec
        rts

; Carry set if there is no floor just in front of its feet
e_ledge:
        jsr e_front
        ldy #E_H
        jsr eprobe
        and #ATTR_SOLID | ATTR_ONEWAY
        beq @none
        clc
        rts
@none:  sec
        rts

; A = attribute at (enemy x + A signed, enemy y + Y). Returns with X = ei.
eprobe:
        sty eyo
        ldx ei
        sta eo
        clc
        adc e_xl,x
        sta t16
        lda eo
        and #$80
        beq :+
        lda #$ff
:       adc e_xh,x
        sta t16+1
        jsr shr3
        sta ecol
        lda eyo
        clc
        adc e_yl,x
        sta t16
        lda e_yh,x
        adc #0
        sta t16+1
        jsr shr3
        tay
        ldx ecol
        jsr get_attr
        ldx ei
        rts

; Gravity for types with ET_GRAV
; (an enemy standing on the ground stays there: walkers and chasers check the
; floor ahead before stepping, hoppers clear e_ground when they jump)
e_fall:
        lda eflags
        and #ET_GRAV
        beq :+
        lda e_ground,x
        beq e_gravity
:       rts

e_gravity:
        lda e_vy,x
        clc
        adc #E_GRAVITY * 2
        bmi @set
        cmp #E_MAX_FALL
        bcc @set
        lda #E_MAX_FALL
@set:   sta e_vy,x
        jsr vel_to_t16
        lda e_yf,x
        clc
        adc t16
        sta e_yf,x
        lda e_yl,x
        adc t16+1
        sta e_yl,x
        lda e_yh,x
        adc eext
        sta e_yh,x
        lda #0
        sta e_ground,x
        lda e_vy,x
        bmi @up
        ; falling: floor under either foot?
        lda #2
        ldy #E_H
        jsr eprobe
        and #ATTR_SOLID | ATTR_ONEWAY
        bne @land
        lda #E_W - 3
        ldy #E_H
        jsr eprobe
        and #ATTR_SOLID | ATTR_ONEWAY
        beq @out
@land:  lda e_yl,x              ; y = ((y + 16) & ~7) - 16
        clc
        adc #E_H
        and #$f8
        sta t16
        lda e_yh,x
        adc #0
        sta t16+1
        lda t16
        sec
        sbc #E_H
        sta e_yl,x
        lda t16+1
        sbc #0
        sta e_yh,x
        lda #0
        sta e_vy,x
        sta e_yf,x
        lda #1
        sta e_ground,x
        rts
@up:    lda #E_W / 2            ; head against a solid ceiling
        ldy #0
        jsr eprobe
        and #ATTR_SOLID
        beq @out
        lda e_yl,x
        and #$f8
        clc
        adc #8
        sta e_yl,x
        lda e_yh,x
        adc #0
        sta e_yh,x
        lda #0
        sta e_vy,x
        sta e_yf,x
@out:   ; fell out of the bottom of the map?
        lda e_yh,x
        cmp #>(MAP_H * 8)
        bcc @in
        bne @gone
        lda e_yl,x
        cmp #<(MAP_H * 8)
        bcc @in
@gone:  lda #0
        sta e_state,x
@in:    rts

; ---------------------------------------------------------------------------
; Player against enemy X: stomp it, or get hurt.
enemy_touch:
        lda e_vis,x             ; not on screen: can't be seen, so can't hurt
        bne :+
        rts
:       ; x overlap: px - ex + (PL_W - 1) in 0 .. PL_W + E_W - 2
        lda px
        sec
        sbc e_xl,x
        sta t16
        lda px+1
        sbc e_xh,x
        sta t16+1
        lda t16
        clc
        adc #PL_W - 1
        sta t16
        lda t16+1
        adc #0
        bne @no
        lda t16
        cmp #PL_W + E_W - 1
        bcs @no
        ; y overlap: py - ey + (PL_H - 1) in 0 .. PL_H + E_H - 2
        lda py
        sec
        sbc e_yl,x
        sta t16
        lda py+1
        sbc e_yh,x
        sta t16+1
        lda t16
        clc
        adc #PL_H - 1
        sta t16
        lda t16+1
        adc #0
        bne @no
        lda t16
        cmp #PL_H + E_H - 1
        bcs @no
        sta et                  ; how far the feet are below the enemy's top
        lda eflags
        and #ET_STOMP
        beq @hurt
        lda pvy+1               ; must be falling
        bmi @hurt
        ora pvy
        beq @hurt
        lda et
        cmp #STOMP_DEPTH
        bcs @hurt
        ; stomp
        lda #2
        sta e_state,x
        lda #SQUASH_FRAMES / 2
        sta e_timer,x
        lda jump_now            ; holding jump bounces higher
        beq :+
        lda #<JUMP_VEL
        sta pvy
        lda #>JUMP_VEL
        sta pvy+1
        jmp @score
:       lda #<STOMP_BOUNCE
        sta pvy
        lda #>STOMP_BOUNCE
        sta pvy+1
@score: ldy e_type,x
        lda et_score,y
        jmp add_score
@hurt:
.ifdef AUTOPILOT
        rts                     ; test runs walk through enemies to cover the level
.endif
        lda invul
        bne @no
        jmp respawn
@no:    rts

; ---------------------------------------------------------------------------
; Queue the enemies near the screen for the multiplexer (written straight
; into its table: sprite X = ex - camx + 27, Y = ey - camy + 49, the art being
; centred in the sprite with 16 rows at the bottom).
draw_enemies:
        lda camx
        sec
        sbc #27
        sta dcx
        lda camx+1
        sbc #0
        sta dcx+1
        lda camy
        sec
        sbc #49
        sta dcy
        lda camy+1
        sbc #0
        sta dcy+1
        ldx #MAXE - 1
@loop:  lda #0
        sta e_vis,x
        lda e_act,x
        beq @next
        lda e_state,x
        beq @next
        ldy v_count
        cpy #MAXV
        bcs @next
        lda e_xl,x
        sec
        sbc dcx
        sta v_xl,y
        lda e_xh,x
        sbc dcx+1
        bmi @next
        cmp #2
        bcs @next
        sta v_xh,y
        cmp #0                  ; (sta keeps the flags of the cmp #2 above)
        beq :+
        lda v_xl,y              ; X 344+ is off the right edge
        cmp #<344
        bcs @next
:       lda e_yl,x
        sec
        sbc dcy
        sta v_y,y
        lda e_yh,x
        sbc dcy+1
        bne @next
        lda v_y,y
        cmp #SPR_Y_MIN
        bcc @next
        cmp #SPR_Y_MAX + 1
        bcc @show
@next:  dex
        bpl @loop
@done:  rts

@show:  stx ei
        lda e_type,x
        tax
        lda et_col,x
        sta v_col,y
        txa
        asl a
        sta et
        ldx ei
        lda e_state,x
        cmp #2
        beq @sq
        lda anim_tick           ; 2 frames, 8 game frames each
        lsr a
        lsr a
        lsr a
        and #1
        ora et
        sta et
        lda e_dir,x
        beq :+
        lda #8                  ; mirrored frames follow the right-facing ones
:       ora et
        clc
        adc #PTR_ENEMY
        jmp @ptr
@sq:    lda #PTR_SQUASH
@ptr:   sta v_ptr,y
        inc v_count
        lda #1
        sta e_vis,x
        jmp @next
; ---------------------------------------------------------------------------
; Enemy types (the editor will generate these)
;                walk                        hop                   fly       chase
et_beh:   .byte 0,                           1,                    2,        3
et_flags: .byte ET_GRAV|ET_LEDGE|ET_STOMP,   ET_GRAV|ET_STOMP,     ET_STOMP, ET_GRAV|ET_LEDGE
et_speed: .byte 16,                          12,                   20,       22
et_col:   .byte 5,                           7,                    4,        8
et_score: .byte $50,                         $50,                  $50,      $00

; flyer bob: 10 * sin, 32 steps
fly_sine:
        .byte 0, 2, 4, 6, 7, 8, 9, 10, 10, 10, 9, 8, 7, 6, 4, 2
        .byte 0, <-2, <-4, <-6, <-7, <-8, <-9, <-10, <-10, <-10, <-9, <-8, <-7, <-6, <-4, <-2
