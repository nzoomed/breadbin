; ===========================================================================
; Breadbin: a C64 side-scroller engine
;   phase 1: 8-way smooth scrolling core
;   phase 2: player physics + tile collision, camera follow, coins, sprite HUD
;   phase 3: sprite multiplexer, enemies from a type table, stomp/damage,
;            screen preparation budgeted by raster time
;
; How it works
;   * The level (2x2 meta-tiles) is expanded at start-up into a flat
;     character map and a flat colour map, one byte per 8x8 cell.
;   * Two screens (A/B) are double-buffered. While one is shown, the other is
;     prepared a few rows per frame for the coarse step the camera is about to
;     take (predicted from its speed and direction).
;   * Fine scrolling uses the VIC-II XSCROLL/YSCROLL bits (38x24 window).
;   * When the camera crosses a character boundary the screens are flipped in
;     the bottom border (raster IRQ), and colour RAM - which cannot be double-
;     buffered - is rewritten row by row: before the flip behind the beam, the
;     rest after it ahead of the beam (colour_pre, colour_apply).
;   * If the prepared buffer is not ready, the camera waits on that axis for a
;     frame instead of tearing.
;
; Controls: joystick in port 2, or A / D to run, W or SPACE to jump.
; ===========================================================================

.include "engine.inc"
.include "macros.inc"

.import __BSS_RUN__, __BSS_SIZE__
.import __HICODE_LOAD__, __HICODE_RUN__, __HICODE_SIZE__, __HIRAM_START__
.import __HUDCODE_LOAD__, __HUDCODE_RUN__, __HUDCODE_SIZE__, __HLCODE_LOAD__, __HLCODE_RUN__, __HLCODE_SIZE__
.import __FARCODE_LOAD__, __FARCODE_RUN__, __FARCODE_SIZE__
.import __SKYCODE_LOAD__, __SKYCODE_RUN__, __SKYCODE_SIZE__
.import __COLCODE_LOAD__, __COLCODE_RUN__, __COLCODE_SIZE__
.import __TOPCODE_LOAD__, __TOPCODE_RUN__, __TOPCODE_SIZE__
.import __EXCODE_LOAD__, __EXCODE_RUN__, __EXCODE_SIZE__
.import __LOWCODE_LOAD__, __LOWCODE_RUN__, __LOWCODE_SIZE__

; ---------------------------------------------------------------------------
.segment "LOADADDR"
        .word $0801

.segment "EXEHDR"                       ; 10 SYS2061
basic:  .word basic_end
        .word 10
        .byte $9e, "2061", 0
basic_end:
        .word 0

; ---------------------------------------------------------------------------
.segment "ZEROPAGE"
zp_start:
src:            .res 2
dst:            .res 2
lvl:            .res 2
lv_src:         .res 2      ; level block pointers (level.inc)
lv_dst:         .res 2
lv_tiles:       .res 2
lv_obj:         .res 2
lv_t:           .res 1
tl_ptr:         .res 16     ; stream.inc: the 8 tile tables
p0:             .res 2
p1:             .res 2
q0:             .res 2
q1:             .res 2
tmp:            .res 1
tmp2:           .res 1
trow:           .res 1
tcol:           .res 1
sm_pl:          .res 1      ; stream.inc: the column's place in the strips
sm_mir:         .res 1      ;   and its mirror place ($FF: none)
sm_rows:        .res 1      ;   tiles left in the run

camx:           .res 2      ; camera position in pixels
camy:           .res 2
newx:           .res 2
newy:           .res 2
cx:             .res 1      ; coarse position of the shown screen (chars): column, low byte
cxh:            .res 1      ;   (its high byte)
cxs:            .res 1      ;   (its place in the map strips: cx & 63)
cy:             .res 1
cvx:            .res 1      ; signed camera speed this frame
cvy:            .res 1
dx:             .res 1      ; coarse step needed (-1/0/1)
dy:             .res 1
tdx:            .res 1      ; target step for set_prep
tdy:            .res 1
cdx:            .res 1      ; step taken by the last commit
cdy:            .res 1
cmy:            .res 1      ; the camera's last move up or down (store_cam: camera_follow)
x_end:          .res 1      ; not 0 while the camera is asked to go past the map's left or right end (cam_y)
y_held:         .res 1      ; in step: -1 or 1 if the next sideways step goes that way too, 2 if not; else 0 (predict)
tx:             .res 1      ; frames until next coarse step (prediction)
ty:             .res 1
joy:            .res 1      ; active-low: 0 up 1 down 2 left 3 right 4 fire

front:          .res 1      ; 0 = screen A shown, 1 = screen B shown
back_hi:        .res 1      ; high byte of the back buffer

prep_active:    .res 1
prep_dx:        .res 1
prep_dy:        .res 1
prep_cx:        .res 1      ; (a place in the map strips)
prep_cy:        .res 1
prep_row:       .res 1

colour_pending: .res 1      ; 0 none, 1 full rewrite, 2 shift by colour_off
colour_off:     .res 1
col_next:       .res 1      ; next colour RAM row to rewrite for the queued change
colvec:         .res 2      ; colour_next_row: entry of the generated row copy
gen:            .res 2      ; code generator output pointer
frame_ready:    .res 1      ; main loop -> IRQ: next_* registers are valid
tick:           .res 1      ; IRQ -> main loop: registers applied, new frame
next_d011:      .res 1
next_d016:      .res 1
next_d018:      .res 1
; debug counters (16-bit): frames, frames the main loop missed, camera waits
dbg_frames:     .res 2
dbg_missed:     .res 2
dbg_waits:      .res 2
dbg_resets:     .res 2
dbg_wtype:      .res 6      ; waits: diagonal remainder / prep unfinished / wrong prep
dbg_tmax:       .res 2      ; most raster lines from the flip to the end of the logic
dbg_drops:      .res 2      ; sprites the multiplexer had to leave out
dbg_late:       .res 2      ; coarse steps whose last colour RAM row came after the beam read it
rd_on:          .res 1      ; rides.inc: not 0: there has been a ride near the screen in this level
rider:          .res 1      ; the slot of the one the player stands on, or jumped from ($FF: none)
rd_was:         .res 1      ; ... in the last frame

next_spr_ptr:   .res 1      ; player animation frame
cam_reset:      .res 1      ; jump the camera to the player (after respawn)
no_prep:        .res 1      ; flipped this frame: the back buffer is still shown
anim_tick:      .res 1
invul:          .res 1      ; frames of blinking left after losing a life

; multiplexer (mux.inc)
irq_a:          .res 1
irq_x:          .res 1
irq_y:          .res 1
build_half:     .res 1
show_half:      .res 1
mux_pos:        .res 1
mux_end:        .res 1
mux_n8:         .res 1      ; (flip_irq: the end of the first 8 sprites in the list)
v_count:        .res 1
mv_xl:          .res 1
mv_xh:          .res 1
mv_y:           .res 1
mv_ptr:         .res 1
mv_col:         .res 1
ms_i:           .res 1
ms_key:         .res 1
ms_ky:          .res 1
mb_out:         .res 1
mb_n:           .res 1
mb_k:           .res 1
mb_d010:        .res 1
mb_est:         .res 1
mb_irq:         .res 1
mb_h:           .res 1

; enemies (enemies.inc)
ei:             .res 1
eflags:         .res 1
espeed:         .res 1
et:             .res 1
eo:             .res 1
eyo:            .res 1
ecol:           .res 1
eext:           .res 1
eox:            .res 3      ; the last step e_stride took (1/256 px, 3 bytes)
etx:            .res 2      ; enemies_update: px + PL_W - 1
ekx:            .res 2      ; e_cell_key: the x in front of the enemy
eside:          .res 1      ; e_side: 1 if that x is off the map (solid)
ekcol:          .res 1
ekrow:          .res 1
enew:           .res 1
e_owed:         .res 1
e_half:         .res 1
had_colour:     .res 1
ntsc:           .res 1      ; 1 on an NTSC machine (263 lines, 60 frames a second)
pal_tick:       .res 1      ; this frame counts as game time (NTSC: 5 frames in 6)
pal_cnt:        .res 1      ; NTSC: frames until one is not counted
dcx:            .res 2
dcy:            .res 2

; player
px:             .res 2
pxf:            .res 1
py:             .res 2
pyf:            .res 1
pvx:            .res 2
pvy:            .res 2
on_ground:      .res 1
coyote:         .res 1
jump_buf:       .res 1
jump_now:       .res 1
jump_prev:      .res 1
facing:         .res 1      ; 0 right, 1 left
anim:           .res 1
oldbot:         .res 1
lives:          .res 1      ; BCD
coins:          .res 1      ; BCD
score:          .res 3      ; BCD, low byte first
hud_dirty:      .res 1

; collision / helper scratch
t16:            .res 2
gptr:           .res 2
gptr2:          .res 2
gidx:           .res 1
hslot:          .res 1
ccol:           .res 1
ccol0:          .res 1
ccol1:          .res 1
crow:           .res 1
crow0:          .res 1
crow1:          .res 1
cidx:           .res 1
cidxh:          .res 1
ridx:           .res 1
cmask:          .res 1
sc_col:         .res 1
sc_colh:        .res 1
sc_row:         .res 1
sc_char:        .res 1
sc_colour:      .res 1
mtmp:           .res 1
mout:           .res 1
mrows:          .res 1
mframes:        .res 1
dbg_hadcol:     .res 1
dbg_inreset:    .res 1      ; frames after a respawn whose misses don't count
dbg_resetmiss:  .res 1
mpos:           .res 1

; game flow (game.inc)
gstate:         .res 1      ; GS_*
st_timer:       .res 1      ; frames until the next state
goal_hit:       .res 1      ; the player touched a goal this frame
fire_up:        .res 1      ; fire was seen let go (on the title)
cattr:          .res 1
msg_ptr:        .res 2      ; hud_message
msg_i:          .res 1
fptr:           .res 2      ; draw_glyph
zp_end:

; ---------------------------------------------------------------------------
.segment "CODE"

start:  jmp boot                ; (SYS 2061 lands here)
        .word level_data        ; $0810: where the level blocks go (the editor reads it)

; boot: copy segment seg from its image to where it runs
.macro BOOT_COPY seg
        lda #<.ident(.concat("__", .string(seg), "_LOAD__"))
        ldx #>.ident(.concat("__", .string(seg), "_LOAD__"))
        sta src
        stx src + 1
        lda #<.ident(.concat("__", .string(seg), "_RUN__"))
        ldx #>.ident(.concat("__", .string(seg), "_RUN__"))
        sta dst
        stx dst + 1
        ldx #>.ident(.concat("__", .string(seg), "_SIZE__"))
        lda #<.ident(.concat("__", .string(seg), "_SIZE__"))
        jsr boot_copy
.endmacro

; Once, when the game file has loaded: copy the code that only sets a level up
; to HICODE (under the KERNAL ROM: the writes go to the RAM there), and the
; status bar's and the hearts' code to theirs (c64.cfg), then move
; the level block that follows the engine file down over that code's image,
; to level_data, where the later levels are loaded too. Then game.inc.
boot:   sei
        lda #<__HICODE_LOAD__
        ldx #>__HICODE_LOAD__
        sta src
        stx src + 1
        lda #<__HICODE_RUN__
        ldx #>__HICODE_RUN__
        sta dst
        stx dst + 1
        ldx #>__HICODE_SIZE__
        lda #<__HICODE_SIZE__
        jsr boot_copy
        BOOT_COPY HUDCODE
        BOOT_COPY HLCODE
        BOOT_COPY EXCODE
        BOOT_COPY FARCODE
        ldx #<__TOPCODE_SIZE__
:       lda __TOPCODE_LOAD__ - 1,x
        sta __TOPCODE_RUN__ - 1,x
        dex
        bne :-
        ldx #0                  ; SKYCODE to SKY_STAGE and COLCODE to COL_STAGE (and on to their places in game.inc):
:       lda __SKYCODE_LOAD__ - (256 - SKY_ROOM),x ; the page that ends with SKYCODE's room
        sta SKY_STAGE - (256 - SKY_ROOM),x
        lda __COLCODE_LOAD__,x  ; COLCODE's first 3 pages and its last 256 bytes
        sta COL_STAGE,x
        lda __COLCODE_LOAD__ + $100,x
        sta COL_STAGE + $100,x
        lda __COLCODE_LOAD__ + $200,x
        sta COL_STAGE + $200,x
        lda __COLCODE_LOAD__ + __COLCODE_SIZE__ - $100,x
        sta COL_STAGE + __COLCODE_SIZE__ - $100,x
        inx
        bne :-
        .assert __COLCODE_RUN__ = COL_CODE && COL_CODE + __COLCODE_SIZE__ <= __HUDCODE_RUN__, lderror, "COLCODE goes between the packed map and HUDCODE"
        .assert __COLCODE_SIZE__ > $300 && __COLCODE_SIZE__ <= $400, lderror, "COLCODE is copied as its first 3 pages and its last 256 bytes"
        .assert __SKYCODE_SIZE__ <= SKY_ROOM && SKY_STAGE - (256 - SKY_ROOM) >= __BSS_RUN__ && __SKYCODE_RUN__ + SKY_ROOM = GAME_VARS, lderror, "SKYCODE is staged in one go, in BSS"
        .assert COL_STAGE >= SKY_STAGE + SKY_ROOM && COL_STAGE + __COLCODE_SIZE__ <= __FARCODE_RUN__, lderror, "COLCODE is staged in BSS, after SKYCODE"
        BOOT_COPY LOWCODE
        ; how far the block goes (or a little further): to the end of its title
        ; picture, else of its tune, else of its map
        ldx #LF_OFS_PICTURE
        ldy #>(PIC_SIZE + PIC_VIEWER_MAX) + 2
        jsr boot_pages
        bne @move
        ldx #LF_OFS_MUSIC
        ldy #>(MUSIC_MAX + $100) + 2
        jsr boot_pages
        bne @move
        ldx #LF_OFS_MAP
        ldy #>MAP_DATA_MOST + 2
        jsr boot_pages
@move:  lda #<level_file
        ldy #>level_file
        sta src
        sty src + 1
        lda #<level_data
        ldy #>level_data
        sta dst
        sty dst + 1
        lda #0
        jsr boot_copy
        jmp game_start          ; game.inc
        .assert PIC_END + level_file - level_data <= $A000, lderror, "a title picture may reach too high before the block is moved"
        .assert __HUDCODE_RUN__ + __HUDCODE_SIZE__ <= $C000, lderror, "HUDCODE goes after the packed map"

; X: a header offset in the block; Y: pages that may follow there. Returns
; X = the pages from the block's start to there (Z clear), or Z set if the
; offset is 0 (no such section).
boot_pages:
        lda level_file,x
        ora level_file + 1,x
        beq :+
        tya
        clc
        adc level_file + 1,x
        tax
:       rts

; Copy X pages and then A bytes from (src) to (dst), upwards (so a block can
; be moved down over itself).
boot_copy:
        sta tmp
        ldy #0
        txa
        beq @rest
@page:  lda (src),y
        sta (dst),y
        iny
        bne @page
        inc src + 1
        inc dst + 1
        dex
        bne @page
@rest:  cpy tmp
        beq :+
        lda (src),y
        sta (dst),y
        iny
        bne @rest
:       rts

; Every level starts here: the whole machine is set up again from the level
; block at level_data. What must survive is kept at GAME_VARS (game.inc).
setup:
        sei
        ldx #$ff
        txs
        lda #$35                ; RAM everywhere except I/O
        sta $01
        cld

        lda #$7f                ; silence CIA interrupts
        sta $dc0d
        sta $dd0d
        lda $dc0d
        lda $dd0d

        lda #<flip_irq
        sta $fffe
        lda #>flip_irq
        sta $ffff
        lda #<sky_nmi
        sta $fffa
        lda #>sky_nmi
        sta $fffb

        lda #0
        sta $d01a               ; no VIC IRQs yet
        sta $d015               ; sprites off
        sta $d011               ; screen off while we set up

        ldx #zp_end - zp_start
@clr:   sta zp_start - 1,x
        dex
        bne @clr
        .assert zp_end - zp_start < 256, error, "zero page variables overflow"
        .assert zp_end <= MUSIC_ZP, error, "zero page variables run into the music's ($F0-$FF)"

.ifdef AUTOPILOT
        sta auto_pos            ; (A = 0; in BSS4)
        sta auto_left
.endif
        ldx #0                  ; clear BSS (level tables, multiplexer, enemies)
@bss:
.repeat 4, i
        sta __BSS_RUN__ + i * $100,x
.endrepeat
        sta __BSS_RUN__ + __BSS_SIZE__ - $100,x ; (the last 256: FARCODE follows)
        inx
        bne @bss
        .assert __BSS_SIZE__ > $400 && __BSS_SIZE__ <= $500, lderror, "BSS is cleared as 4 pages and its last 256 bytes"
        ldx #0                  ; and BSS3 ($7E10-$7FFE: shots, enemy hits)
@bss3:  sta $7e10,x
        sta $7eff,x
        inx
        bne @bss3
.ifdef DEBUG
        ldx #160
@hst:   sta DBG_HIST - 1,x
        dex
        bne @hst
.endif

        ; PAL or NTSC: the last raster line before the count starts again is
        ; $137 on PAL (312 lines) and $106 or $105 on NTSC (263 or 262)
@ln:    lda $d012
@same:  cmp $d012
        beq @same
        bmi @ln                 ; still counting up
        cmp #$20
        bcs :+
        inc ntsc
:
        lda $dd02               ; VIC bank 1 ($4000-$7FFF)
        ora #$03
        sta $dd02
        lda $dd00
        and #$fc
        ora #$02
        sta $dd00

        jsr level_init          ; colours, physics, enemy types from the level
        jsr anims_init
        jsr init_charset
        jsr stream_init         ; the packed map (stream.inc)
        jsr init_sprites
        jsr gen_colour_shifts
        jsr shots_init          ; (shots.inc)
        jsr blocks_init         ; (blocks.inc)
        jsr health_init         ; (hearts.inc)

        jsr player_init
        jsr enemies_load        ; the level's enemies, placed as the camera nears them
        lda #1
        sta build_half          ; IRQs show half 0 (empty) until the first frame

        ; camera starts centred on the player
        jsr cam_target
        jsr store_cam
        jsr coarse_from_cam
        jsr stream_reset        ; the map strips around it (stream.inc)
        jsr stream_active       ; and the enemies around it
        jsr enemies_spawn

        jsr sky_still           ; (far.inc)

        ; draw the first screen straight into A
        lda #>SCREEN_A
        sta back_hi
        lda cxs
        sta prep_cx
        lda cy
        sta prep_cy
        lda #1
        sta prep_active
        jsr prep_all
        lda #0
        sta prep_active
        lda #>SCREEN_B
        sta back_hi

        jsr colour_update

        jsr calc_fine
        lda #D018_A
        sta next_d018
        sta $d018
        lda next_d016
        sta $d016
        sta sky_d016
        sta sky_fine
        lda next_d011
        sta $d011
        jsr game_resume         ; lives, score, state; the status bar

        lda #FLIP_LINE          ; raster IRQ in the bottom border
        sta $d012
        lda #$01
        sta $d01a
        lda #$81                ; and the timer of the sky's colours (sky.inc)
        sta $dd0d
        lda #$ff
        sta $d019
        lda #1
        sta frame_ready
        cli

; ---------------------------------------------------------------------------
main_loop:
@wait:  lda tick
        beq @wait
        lda #0
        sta tick
        sta no_prep
        jsr far_frame           ; the far scenery, for the screen now shown (far.inc)

        ; --- just after the flip: fix colour RAM if the screen moved -------
        lda colour_pending
        sta had_colour
.ifdef DEBUG
        sta dbg_hadcol
.endif
        lda colour_pending
        beq @early
.ifdef DEBUG
        ldx #2
        stx $d020
.endif
        jsr colour_apply        ; the rows the beam had not passed at the flip
        jmp @logic

        ; --- no colour work: prepare first, so a screen that gets finished
        ; can be taken (committed) by this frame's logic
@early:
.ifdef DEBUG
        lda #5
        sta $d020
.endif
        jsr anims_copy          ; animated characters (the beam is in the border)
        jsr prep_early

        ; --- game logic ----------------------------------------------------
@logic:
.ifdef DEBUG
        lda #6
        sta $d020
.endif
        jsr since_flip          ; (how long the logic takes: prep_early)
        sta logic_t0
        jsr pal_time            ; NTSC: is this frame game time? (pal_tick)
        lda pal_tick
        beq :+
        inc anim_tick
        jsr anims_tick
:
.ifdef DEBUG
        lda cam_reset
        bne :+
        sta dbg_inreset
:
.endif
        jsr read_input
        jsr game_logic          ; player and enemies, by state (game.inc)
        lda cam_reset
        beq @follow
        jsr camera_reset
        jmp @cam_done
@follow:
        jsr camera_follow
        jsr move_camera
@cam_done:
        jsr mux_begin
        lda gstate              ; no player on the title, or after the last life
        cmp #GS_TITLE
        beq :+
        cmp #GS_OVER
        beq :+
        jsr draw_player
:       jsr draw_enemies
        jsr draw_shots          ; (shots.inc: after the enemies, so those keep their numbers: mux_finish)
        jsr mux_finish
        ; --- whatever time is left: prepare the hidden screen ---------------
        ; The registers for the next flip are ready. Prep only writes to the
        ; hidden screen, which stays hidden at the flip unless this frame
        ; committed (no_prep), so it can run on across the flip until the IRQ
        ; starts the next frame.
.ifdef DEBUG
        jsr measure_logic
        lda #5
        sta $d020
.endif
        jsr logic_time
        lda #1
        sta frame_ready
        ; music and sound effects (music.inc): after the logic, so the time
        ; comes out of screen preparation, not the logic (which must end
        ; before the next flip)
.ifdef DEBUG
        lda #4
        sta $d020
.endif
        jsr music_main
.ifdef DEBUG
        lda #5
        sta $d020
.endif
        lda no_prep
        bne @colpre
        lda hud_dirty           ; the status bar can wait for a frame without a step
        beq :+
        jsr hud_update
:       jsr stream_frame        ; the map strips follow the camera (stream.inc)
        jsr prep_timed
        jmp @next
        ; this frame took a step: the back buffer is shown from the flip on,
        ; so there is nothing to prepare. Instead, rewrite colour RAM rows as
        ; the beam passes them in the old frame (colour_pre).
@colpre:
.ifdef DEBUG
        lda #2
        sta $d020
.endif
        jsr colour_pre
        jsr stream_frame
@next:
.ifdef DEBUG
        lda lv_border
        sta $d020
.endif
        jmp main_loop

; pal_tick = 1 if this frame counts as game time: always on PAL, five frames
; in six on NTSC (60 frames a second), so timers and animations that count
; frames keep their PAL speed.
pal_time:
        lda #1
        ldx ntsc
        beq @set
        dec pal_cnt
        bpl @set
        ldx #5
        stx pal_cnt
        lda #0
@set:   sta pal_tick
        rts

.pushseg
.segment "COLCODE"                      ; (moved into place after the title picture: game.inc)
; Prepare back-buffer rows before the logic, while that leaves the logic the
; time it took lately (logic_est) and a margin before the next flip, and
; until line PREP_EARLY_LINE at the most.
prep_early:
        ldx ntsc
        lda half_frame,x
        sec
        sbc logic_est
        bcc @done
.if PREP_MARGIN
        sbc #PREP_MARGIN / 2
        bcc @done
.endif
        cmp early_most,x
        bcc :+
        lda early_most,x
:       sta prep_limit
@row:   lda prep_active
        beq @done
        lda prep_row
        cmp #SCR_ROWS
        bcs @done
        jsr since_flip
        cmp prep_limit
        bcs @done
        jsr prep_next
        jmp @row
@done:  rts

; A = raster lines since the flip / 2. Uses X and Y.
since_flip:
@again: ldy $d012
        lda $d011
        cpy $d012
        bne @again              ; (the line changed between the two reads)
        asl a                   ; C = the line's bit 8
        tya
        ror a                   ; the line / 2
        sec
        sbc #FLIP_LINE / 2
        bcs :+
        ldx ntsc
        adc half_frame,x
:       rts
half_frame:  .byte 312 / 2, 263 / 2
early_most:  .byte (PREP_EARLY_LINE + 312 - FLIP_LINE) / 2, (PREP_EARLY_LINE + 263 - FLIP_LINE) / 2

; At the end of the logic: logic_est follows how long it took (half lines):
; up at once, down by EST_FALL a frame at the most.
logic_time:
        jsr since_flip
        sec
        sbc logic_t0
        ldx tick
        beq :+
        ldx ntsc                ; ran past the flip: since_flip started again
        clc
        adc half_frame,x        ; (mod 256: the right length)
:       cmp logic_est
        bcs @put                ; longer: at once
        sta logic_t0            ; (free now)
        lda logic_est
        sbc #EST_FALL - 1       ; (C clear: EST_FALL less)
        bcc @new
        cmp logic_t0
        bcs @put
@new:   lda logic_t0
@put:   sta logic_est
        rts

.popseg

; Prepare back-buffer rows until the flip IRQ starts the next frame (tick).
prep_timed:
        lda prep_active
        beq @done
@row:   ldx prep_row
        cpx #SCR_ROWS
        bcs @done
        lda tick
        bne @done
        jsr prep_x
        jmp @row
@done:  rts

.ifdef DEBUG
; dbg_tmax = most raster lines from the flip to the end of the logic
measure_logic:
        lda tick
        beq :+
        lda #39 * 2             ; overran the frame: last histogram bucket
        jmp hist_add
:
        lda #0
        sta t16+1
        lda $d011
        bmi @hi
        lda $d012
        cmp #FLIP_LINE
        bcc @wrap
        sbc #FLIP_LINE
        sta t16
        jmp @cmp
@wrap:  ldx ntsc
        clc
        adc wrap_add,x
        sta t16
        bcc @cmp
        inc t16+1
        bne @cmp
@hi:    lda $d012
        clc
        adc #256 - FLIP_LINE
        sta t16
@cmp:   lda dbg_tmax
        cmp t16
        lda dbg_tmax+1
        sbc t16+1
        bcs @hist
        lda t16
        sta dbg_tmax
        lda t16+1
        sta dbg_tmax+1
@hist:  lda t16+1               ; bucket = lines / 8, 2 bytes each
        lsr a
        lda t16
        ror a
        lsr a
        lsr a
        asl a
        jmp hist_add
wrap_add: .byte 312 - FLIP_LINE, 263 - FLIP_LINE   ; lines from the flip to line 0: PAL, NTSC
; Count a frame in histogram bucket A (byte offset). Frames that started
; with colour RAM work go in the second table.
hist_add:
        ldx dbg_hadcol
        beq :+
        clc
        adc #80
:       tax
        inc DBG_HIST,x
        bne :+
        inc DBG_HIST + 1,x
:       rts
.endif

; ---------------------------------------------------------------------------
; Copy 40 bytes (src),y -> (dst),y. Keeps X. 13 cycles per byte.
copy40:
        ldy #SCR_COLS - 1
.repeat SCR_COLS
        lda (src),y
        sta (dst),y
        dey
.endrepeat
        rts

; ---------------------------------------------------------------------------
; Rewrite colour RAM for the shown position (cx, cy). Called right after the
; flip in the bottom border; it stays ahead of the beam (~560 cycles per row
; against ~460 for the beam, with a ~6800-cycle head start).
colour_update:
        ldx #0
@row:   jsr colour_row
        inx
        cpx #SCR_ROWS
        bne @row
        rts

; Rewrite colour RAM row X from the colour map. Keeps X.
colour_row:
        txa
        clc
        adc cy
        tay
        lda cxs
        cpy sky_lim             ; (likewise)
        bcs :+
        lda #0
:       clc
        adc maprow_lo,y
        sta src
        lda maprow_hi,y
        adc colmap_hi
        sta src+1
        lda scrrow_lo,x
        sta dst
        lda scrrow_hi,x
        clc
        adc #>$d800
        sta dst+1
        jmp copy40
; ---------------------------------------------------------------------------
; Colour RAM after a coarse step. It can't be double-buffered, so it is
; rewritten row by row, top to bottom, split around the flip:
;   * before the flip (colour_pre, the time after the logic on a frame that
;     took a step, when there is nothing to prepare): each row as soon as the
;     beam has read it in the old frame;
;   * just after the flip (colour_apply): the rows that are left, ahead of the
;     beam in the new frame (usually the last one or two).
; Moves up and full rewrites take each row from the colour map (colour_pending
; 1); the other moves shift colour RAM by colour_off (colour_pending 2): row r
; reads row r or r+1, which are still the old ones in top-down order.

; Before the flip: rewrite the rows the beam has passed, until the flip IRQ
; starts the next frame (tick) or all are done.
colour_pre:
@row:   jsr col_skip
        lda col_next
        cmp #SCR_ROWS
        bcs @done
        asl a
        asl a
        asl a
        adc #$30                ; the row's first line: $30 + YSCROLL + 8 x row
        sta tmp
@wait:  lda tick
        bne @done
        lda $d011
        bmi @wait               ; lines 256+: the old frame has not started
        and #7
        clc
        adc tmp
        sta tmp2
        lda $d012
        cmp #FLIP_LINE
        bcs @wait               ; lines 250-255: likewise
        cmp tmp2
        beq @wait
        bcc @wait               ; the beam has not read the row yet
        jsr colour_next_row
        jmp @row
@done:  rts

; Just after the flip: the rest of the rows.
colour_apply:
@row:   jsr col_skip
        lda col_next
        cmp #SCR_ROWS
        bcs @fin
        jsr colour_next_row
        lda col_next
        cmp #SCR_ROWS
        bcc @row
.ifdef DEBUG
        ldx #SCR_ROWS - 1       ; the last row is the closest to the beam
        jsr check_late
.endif
@fin:   lda #0                  ; cleared only when done (tests rely on this)
        sta colour_pending
        rts

.pushseg
.segment "COLCODE"
; ---------------------------------------------------------------------------
; Slow the camera down before the edge of a character whose step is not
; ready yet: the pixels left to the edge are shared over the frames until it
; is, so the camera does not run to the edge and stand there waiting (the
; screen moving on one axis, then the other, in steps). newx/newy, from
; camx/camy and cvx/cvy.
.pushseg
.segment "BSS"
lim_ax: .res 1                  ; the axis (0 x, 1 y)
.popseg
lim_v  := tx                    ; the speed, then the limit (tx and ty are predict's, after this)
y_edge := ty                    ; cam_y: pixels to the edge up or down, less 1

cam_limit:
        ldx #1
@axis:  stx lim_ax
        txa
        asl a
        tay                     ; Y: camx/camy, newx/newy
        lda newx,y              ; the move it would make (the map clamped)
        sec
        sbc camx,y
        beq @next
        bpl @fwd
        eor #$ff
        clc
        adc #1
        sta lim_v
        lda camx,y              ; back: pos & 7 pixels to the edge
        and #7
        bpl @edge               ; (always)
@fwd:   sta lim_v
        lda camx,y              ; forward: 7 - (pos & 7)
        and #7
        eor #7
@edge:  beq @next               ; at the edge: the step itself (move_camera)
        pha
        lda #3                  ; frames until this axis's step is ready
        sta tmp
        lda prep_active
        beq @k
        lda prep_dx,x
        beq @k
        eor cvx,x
        bmi @k
        lda prep_row
        cmp #SCR_ROWS / 2
        bcs @skip               ; ready now or by the next frame: as before
        dec tmp
@k:     pla
        jsr ceil_div            ; the most this frame
        ldx lim_ax
        cmp lim_v
        bcs @next
        sta lim_v
        lda newx,y
        sec
        sbc camx,y
        bmi @neg
        lda camx,y              ; (in the same character: the low byte only)
        clc
        adc lim_v
        bcc @set                ; (always)
@neg:   lda camx,y
        sec
        sbc lim_v
@set:   sta newx,y
        lda camx + 1,y
        sta newx + 1,y
@next:  ldx lim_ax
        dex
        bpl @axis
        rts
@skip:  pla
        bcs @next               ; (always)

; The speed up or down (cvy) from A, the one that takes the player back into the dead zone (t16: the
; player's centre on the screen). While the view moves sideways too, it is steered so that it gets to the edge
; of a character in the same frame as sideways: one new screen does for both. (There is no time to
; prepare one for each: the axes stood still in turns, and the view shook.) So it moves up or down as fast as
; sideways, a little faster or slower to get in step, and waits at an edge for the
; sideways step. Only for a player far off (MATCH_PX) does it go as fast as it can.
cam_y:  sta cvy
        jsr y_soon              ; about to leave, or leaving, fast?
        sta tmp2
        ldx #0
        stx y_held
        ldx cvy
        bne :+
        sta cvy                 ; still: start early
:       lda cvy
        beq @far
        lda cvx
        beq @far
        lda x_end               ; (at the map's end it doesn't)
        bne @far
        lda t16 + 1
        bne @far
        lda t16
        cmp #DZ_TOP - MATCH_PX
        bcc @far
        cmp #DZ_BOTTOM + MATCH_PX + 1
        bcs @far
        lda cvy
        asl a                   ; (carry: back)
        lda camy
        bcs :+
        eor #7
:       and #7
        sta y_edge
        ldx #1
        lda cvy
        bpl :+
        ldx #$ff
:       stx y_held
        lda cvx                 ; the sideways speed, and pixels to that edge, less 1
        bpl :+
        eor #$ff
        clc
        adc #1
:       sta lim_v
        lda cvx
        asl a
        lda camx
        bcs :+
        eor #7
:       and #7
        cmp lim_v
        bcs @wait
        lda y_edge              ; sideways steps now: over the edge too, if it is near
        cmp #CAM_MAX_Y
        bcs @slow               ; (too far: 1 or none)
        adc #1
        cmp lim_v
        bcs @got
        lda lim_v
        bcc @got
@far:   jmp @ramp
@wait:  sbc y_edge              ; not yet: ahead by so many (carry set)
        beq @same
        bcs @slow
        cmp #<(-3)
        bcs @fast
        adc #8                  ; too far behind for the next step: ahead for the one after
        ldx #2
        stx y_held
@slow:  sta tmp
        lda lim_v
        sec
        sbc tmp
        beq :+
        bcs @clip
:       lda cmy                 ; (at least 1, once it moves)
        beq @got
        lda #1
        bne @clip
@fast:  inc lim_v
@same:  lda lim_v
@clip:  cmp y_edge              ; and not over its edge alone
        bcc @got
        lda y_edge
@got:   cmp #CAM_MAX_Y + 1
        bcc :+
        lda #CAM_MAX_Y
:       ldx tmp2
        bne @sign
        sta tmp                 ; a player nearly back, and slow: no more than it takes
        lda cvy
        bpl :+
        eor #$ff
        adc #1                  ; (carry clear)
:       cmp tmp
        bcs :+
        cmp y_edge
        beq @two
        bcs :+                  ; (over the edge with the sideways step)
@two:   ldx #2
        stx y_held
        rts
:       lda tmp
@sign:  ldx cvy
        bpl :+
        eor #$ff
        clc
        adc #1
:       sta cvy
        rts
@ramp:  lda cvy                 ; at most 1 faster or slower than the last move
        sec
        sbc cmy
        beq @yok
        bmi @yless
        cmp #2
        bcc @yok
        ldx cmy
        inx
        stx cvy
        rts
@yless: cmp #$ff
        beq @yok
        ldx cmy
        dex
        stx cvy
@yok:   rts

; The camera is not moving up or down: should it start, slowly? A = -1 (up) or
; 1 (down) for a player rising or falling faster than a pixel a frame within
; SOON_PX of the dead zone's edge, else 0. The step it needs is prepared in
; time, and its speed then grows from 1 instead of jumping to 3.
y_soon:
        lda py
        clc
        adc #PL_H / 2
        tax
        lda py+1
        adc #0
        sta tmp
        txa
        sec
        sbc camy
        tax                     ; X: the player's centre on the screen
        lda tmp
        sbc camy+1
        bne @none
        lda pvy+1
        bmi @up
        cmp #1
        bcc @none
        cpx #DZ_BOTTOM - SOON_PX + 1
        bcc @none
        lda #1
        rts
@up:    cmp #$ff
        bcs @none
        cpx #DZ_TOP + SOON_PX
        bcs @none
        lda #$ff
        rts
@none:  lda #0
        rts

; ---------------------------------------------------------------------------
; Diagonal steps (in COLCODE: no room left below). The screen takes about
; three frames to prepare, so a camera moving both ways can't have a step for
; each axis on its own: they took turns, and the view went up, then across, then
; up (a stair-step that looks like a shake). (x and y variables are side by side.)

; predict's choice of step (tdx/tdy, tx/ty its frames to each edge, $ff for
; none): the axis that gets there first, or both when the other gets there at
; most DIAG_NEAR frames later (cam_y keeps them in step).
diag_pick:
        lda tdx
        beq @set
        lda tdy
        beq @set
        ldx #0                  ; x the later one?
        lda tx
        sec
        sbc ty
        bcs :+
        eor #$ff                ; no, y: |tx - ty|
        adc #1
        inx
:       cmp #DIAG_NEAR + 1
        bcc @set
        lda #0                  ; too far apart: the sooner one alone
        sta tdx,x
@set:   jmp set_prep

; predict: A = -1 or 1, a camera held until the next sideways step: tdy/ty, if the map goes on there
y_with: cmp #2
        beq @no
        tax
        bmi @up
        ldx cy
        cpx cy_max
        bcc @set
        rts
@up:    ldx cy
        beq @no
@set:   sta tdy
        lda tx
        sta ty
@no:    rts

; A step: pass over the rows (col_next on) whose colour RAM stays the same in the columns it
; touches (col_a on). Sideways that is a row of one colour, up or down a row with the colours
; of the one that was there before, and for a step both ways both (RUN_R, DIF_R: stream.inc). Uses A and X.
col_skip:
        lda col_step            ; (0: all are rewritten: commit, flip_buffers)
        beq @done
@row:   lda col_next
        cmp #SCR_ROWS
        bcs @done
        adc cy                  ; (the carry is clear)
        tax                     ; the map row
        lda cdy
        beq @run
        bmi :+
        dex                     ; down: the row above was there
:       inx                     ; (the lower of the two rows)
        cpx sky_lim
        bcc @sky
        beq @done               ; one in the still sky, one below it
        dex
        lda col_a
        sec
        sbc DIF_R,x
        bmi @done
        lda cdx
        beq @skip
@run:   lda col_a
        sec
        sbc RUN_R,x
        bmi @done               ; one colour from col_a or before to the right end?
@skip:  inc col_next
        bne @row
@sky:   lda sm_rs               ; it shows any of the strips' columns: all must be the same
        sec
        sbc DIF_R - 1,x
        bpl @skip
@done:  rts

.popseg

; Rewrite colour RAM row col_next for the queued change, then the next one.
colour_next_row:
        ldx col_next
        inc col_next
        lda colour_pending
        cmp #2
        bne @map                ; up / full rewrite: from the map
        txa                     ; a still sky too
        clc
        adc cy
        cmp sky_lim
        bcs :+
@map:   jmp colour_row
:       lda colour_off
        cmp #$ff
        beq @left
        cpx #SCR_ROWS - 1       ; moved down: the new bottom row from the map
        bne :+
        cmp #39
        bcc :+
        jmp colour_row
:       lda colrow_asc_lo,x     ; right / down: ascending copy from +colour_off
        sta colvec
        lda colrow_asc_hi,x
        sta colvec+1
        lda #SCR_COLS - 1       ; (the cell at the right end from the map)
        jsr @edge
        ldx colour_off
        cpx #39
        beq @dl
        jmp (colvec)
@left:  lda colrow_left_lo,x    ; left: shift right within the row
        sta colvec
        lda colrow_left_hi,x
        sta colvec+1
        lda #0                  ; (the one at the left end from the map)
        jsr @edge
        jmp (colvec)
@dl:    jsr @go                 ; down and left: the left end too
        ldx col_next
        dex
        lda #0
        jsr @edge
        lda scrrow_lo,x
        sta dst
        lda scrrow_hi,x
        ora #>$d800
        sta dst+1
        tya
        ldy #0
        sta (dst),y
        rts
@go:    jmp (colvec)

; Y = the colour of column A of the screen's row X, from the colour map. Keeps X.
@edge:  sta tmp
        txa
        clc
        adc cy
        tay
        lda maprow_lo,y
        clc
        adc cxs
        sta src
        lda maprow_hi,y
        adc colmap_hi
        sta src+1
        ldy tmp
        lda (src),y
        tay
        rts

.ifdef DEBUG
; After writing colour RAM row X: count it in dbg_late if the beam has
; already reached the row's first line (where the VIC reads colour RAM).
check_late:
        lda $d011
        bmi @ok                 ; lines 256+: still in the border
        and #7
        sta t16
        txa
        asl a
        asl a
        asl a
        clc
        adc #$30                ; the row's first line: $30 + YSCROLL + 8 x row
        adc t16
        sta t16
        lda $d012
        cmp #FLIP_LINE
        bcs @ok                 ; lines 250-255: the border, before the wrap
        cmp t16
        bcc @ok
        inc dbg_late
        bne @ok
        inc dbg_late + 1
@ok:    rts
.endif

; ---------------------------------------------------------------------------
; Generate the two unrolled colour RAM shift routines (run once at start-up),
; one subroutine per row so the rows can be split around the flip
; (colour_next_row); their entry points go in colrow_asc_* / colrow_left_*.
;
;   COLSHIFT_ASC  row r, each column c:  lda $d800+i,x / sta $d800+i
;                 (i = r*40+c, X = offset) - then Y in the row's right end, rts
;   COLSHIFT_LEFT row r, columns 39..1:   lda $d800+i-1 / sta $d800+i
;                 - then Y in the row's left end, rts
; ~8.5 cycles/cell.
.segment "HICODE"                       ; (setup only: under the KERNAL ROM)
gen_colour_shifts:
        lda #<COLSHIFT_ASC
        sta gen
        lda #>COLSHIFT_ASC
        sta gen+1
        lda #0
        sta trow
@arow:  ldx trow
        lda gen
        sta colrow_asc_lo,x
        lda gen+1
        sta colrow_asc_hi,x
        lda #0
        sta tcol
@acol:  jsr gen_cell_addr       ; src = $d800 + r*40 + c
        lda #$bd                ; lda abs,x
        jsr gen_op_src
        lda #$8d                ; sta abs
        jsr gen_op_src
        inc tcol
        lda tcol
        cmp #SCR_COLS
        bne @acol
        dec tcol
        jsr gen_edge
        inc trow
        lda trow
        cmp #SCR_ROWS
        bne @arow
        .assert COLSHIFT_ASC + SCR_ROWS * 244 <= __HIRAM_START__, error, "COLSHIFT_ASC runs into HICODE"

        lda #<COLSHIFT_LEFT
        sta gen
        lda #>COLSHIFT_LEFT
        sta gen+1
        lda #0
        sta trow
@lrow:  ldx trow
        lda gen
        sta colrow_left_lo,x
        lda gen+1
        sta colrow_left_hi,x
        lda #SCR_COLS - 1
        sta tcol
@lcol:  dec tcol                ; source: column c-1
        jsr gen_cell_addr
        lda #$ad                ; lda abs
        jsr gen_op_src
        inc tcol                ; destination: column c
        jsr gen_cell_addr
        lda #$8d                ; sta abs
        jsr gen_op_src
        dec tcol
        lda tcol
        bne @lcol
        jsr gen_edge
        inc trow
        lda trow
        cmp #SCR_ROWS
        bne @lrow
        rts
        .assert COLSHIFT_LEFT + SCR_ROWS * 238 <= GAME_VARS, error, "COLSHIFT_LEFT runs into GAME_VARS"

; src = $d800 + trow*40 + tcol
gen_cell_addr:
        ldx trow
        lda scrrow_lo,x
        clc
        adc tcol
        sta src
        lda scrrow_hi,x
        adc #>$d800
        sta src+1
        rts

; emit opcode A with operand src
gen_op_src:
        jsr gen_byte
        lda src
        jsr gen_byte
        lda src+1
        ; fall through
gen_byte:
        ldy #0
        sta (gen),y
        inc gen
        bne :+
        inc gen+1
:       rts

; emit: sty $d800+trow*40+tcol / rts
gen_edge:
        jsr gen_cell_addr
        lda #$8c                ; sty abs
        jsr gen_op_src
        lda #$60                ; rts
        jmp gen_byte

.segment "CODE"

; ---------------------------------------------------------------------------
; The rest of the back buffer for (prep_cx, prep_cy), all at once.
prep_all:
        jsr prep_next
        cpx #SCR_ROWS - 1       ; (copy40 keeps X)
        bcc prep_all
        rts

; Its next row (prep_row; prep_x: X = prep_row).
prep_next:
        ldx prep_row
prep_x: txa
        clc
        adc prep_cy
        tay
        lda prep_cx
        cpy sky_lim             ; (a sky that stands still: always the same columns)
        bcs :+
        lda #0
:       clc
        adc maprow_lo,y
        sta src
        lda maprow_hi,y
        adc #>CHARMAP
        sta src+1
        lda scrrow_lo,x
        sta dst
        lda scrrow_hi,x
        ora back_hi             ; (a screen starts on a 1 KB border)
        sta dst+1
        inc prep_row
        jmp copy40

; ---------------------------------------------------------------------------
; Start preparing the back buffer for a step of (tdx, tdy) from (cx, cy).
; Keeps going if that step is already being prepared.
set_prep:
        lda prep_active
        beq @new
        lda tdx
        cmp prep_dx
        bne @new
        lda tdy
        cmp prep_dy
        bne @new
        rts
@new:   lda tdx
        ora tdy
        bne @go
        sta prep_active
        rts
@go:    lda tdx
        sta prep_dx
        clc
        adc cxs
        and #RING_COLS - 1
        sta prep_cx             ; (its place in the strips)
        lda tdy
        sta prep_dy
        clc
        adc cy
        sta prep_cy
        jsr sky_first           ; (the top row, or below a still sky)
        sta prep_row
        lda #1
        sta prep_active
        rts

; ---------------------------------------------------------------------------
; Read joystick port 2 and W/A/S/D/SPACE into joy (active low, joystick bits).
read_input:
.ifdef AUTOPILOT
.pushseg
.segment "BSS4"
auto_pos:       .res 1
auto_left:      .res 1
auto_joy:       .res 1
.popseg
        ; scripted input for testing: (frames, joystick bits) pairs
        lda auto_left
        bne @run
        ldx auto_pos
        lda auto_script,x
        bne :+
        ldx #0                  ; end of script: loop
        stx auto_pos
        lda auto_script
:       sta auto_left
        lda auto_script+1,x
        sta auto_joy
        inx
        inx
        stx auto_pos
@run:   lda pal_tick            ; the script counts game time (NTSC: as on PAL)
        beq :+
        dec auto_left
:       lda auto_joy
        ldx sh_on               ; shooting on: the script's jumps use up, and
        beq @st                 ; fire is pressed 8 frames of game time in 16
        tax
        and #$10
        bne :+
        txa
        and #$fe
        tax
:       txa
        ora #$10
        tax
        lda anim_tick
        and #$08
        bne :+
        txa
        and #$ef
        tax
:       txa
@st:    sta joy
        rts
.endif
        lda #$ff
        sta $dc00
        lda $dc00
        ora #$e0
        sta joy
        ldx #4
@key:   lda key_col,x
        sta $dc00
        lda $dc01
        and key_row,x
        bne @up
        lda joy
        and key_clr,x
        sta joy
@up:    dex
        bpl @key
        lda #$ff
        sta $dc00
        rts

.ifdef AUTOPILOT
; joystick bits are active low: $f7 right, $fb left, $e7 right+jump, $eb left+jump
auto_script:
        .byte 40,  $f7          ; run right
        .byte 25,  $e7          ; jump
        .byte 30,  $f7
        .byte 30,  $e7
        .byte 60,  $f7
        .byte 20,  $e7
        .byte 80,  $f7
        .byte 40,  $e7
        .byte 100, $f7          ; may fall into the pit -> respawn
        .byte 30,  $ff          ; stand still
        .byte 30,  $eb          ; jump left
        .byte 100, $fb          ; run left
        .byte 25,  $ef          ; jump on the spot
        .byte 0
.endif

key_col:  .byte $fd, $fd, $fd, $fb, $7f     ; W  S  A  D  SPACE
key_row:  .byte $02, $20, $04, $04, $10
key_clr:  .byte $fe, $fd, $fb, $f7, $ef

; ---------------------------------------------------------------------------
; Camera speed (cvx, cvy) to keep the player inside the dead zone.
camera_follow:
        ; x: player centre relative to the camera
        lda px
        clc
        adc #PL_W / 2
        sta t16
        lda px+1
        adc #0
        sta t16+1
        lda t16
        sec
        sbc camx
        sta t16
        lda t16+1
        sbc camx+1
        bmi @xfar_left
        bne @xfar_right
        lda t16
        cmp #DZ_LEFT
        bcc @xleft
        cmp #DZ_RIGHT + 1
        bcs @xright
        lda #0
        beq @xset
@xleft: sec
        sbc #DZ_LEFT
        cmp #<(-CAM_MAX)
        bcs @xset
@xfar_left:
        lda #<(-CAM_MAX)
        bne @xset
@xright:
        sec
        sbc #DZ_RIGHT
        cmp #CAM_MAX + 1
        bcc @xset
@xfar_right:
        lda #CAM_MAX
@xset:  sta cvx

        ; y: player centre relative to the camera
        lda py
        clc
        adc #PL_H / 2
        sta t16
        lda py+1
        adc #0
        sta t16+1
        lda t16
        sec
        sbc camy
        sta t16
        lda t16+1
        sbc camy+1
        bmi @yfar_up
        bne @yfar_down
        lda t16
        cmp #DZ_TOP
        bcc @yup
        cmp #DZ_BOTTOM + 1
        bcs @ydown
        lda #0
        beq @yset
@yup:   sec
        sbc #DZ_TOP
        cmp #<(-CAM_MAX_Y)
        bcs @yset
@yfar_up:
        lda #<(-CAM_MAX_Y)
        bne @yset
@ydown: sec
        sbc #DZ_BOTTOM
        cmp #CAM_MAX_Y + 1
        bcc @yset
@yfar_down:
        lda #CAM_MAX_Y
@yset:  jmp cam_y               ; (in COLCODE)

; newx/newy = camera position that centres the player, clamped to the map
cam_target:
        lda px
        sec
        sbc #<(152 - PL_W / 2)
        sta newx
        lda px+1
        sbc #>(152 - PL_W / 2)
        sta newx+1
        lda py
        sec
        sbc #<(VIEW_H / 2 - PL_H / 2)
        sta newy
        lda py+1
        sbc #>(VIEW_H / 2 - PL_H / 2)
        sta newy+1
        jmp clamp_new

; cx/cy from camx/camy
coarse_from_cam:
        lda camx+1
        sta tmp
        lda camx
        lsr tmp
        ror a
        lsr tmp
        ror a
        lsr tmp
        ror a
        sta cx
        and #RING_COLS - 1
        sta cxs
        lda tmp
        sta cxh
        lda camy+1
        sta tmp
        lda camy
        lsr tmp
        ror a
        lsr tmp
        ror a
        lsr tmp
        ror a
        sta cy
        rts

; Jump the camera straight to the player: redraw the hidden screen in full
; and flip to it. Takes more than a frame, so only used after a respawn.
camera_reset:
.ifdef DEBUG
        inc dbg_resets
        bne :+
        inc dbg_resets+1
:       lda #1
        sta dbg_inreset
.endif
        lda #0
        sta cam_reset
        jsr cam_target
        jsr store_cam
        jsr coarse_from_cam
        jsr stream_reset        ; the map strips around the new position
        jsr stream_active       ; and the enemies around it (here, where the
        jsr enemies_spawn       ; frame is lost anyway)
        jsr sky_still           ; (far.inc)
        lda cxs
        sta prep_cx
        lda cy
        sta prep_cy
        lda #0
        sta prep_row
        lda #1
        sta prep_active
        jsr prep_all
        jsr flip_buffers
        jmp calc_fine

; Queue the player sprite for the multiplexer
draw_player:
        lda invul               ; blink after losing a life
        and #4
        bne @hide
        ; x = px - 6 - camx + 31   (24 = left screen edge, +7 for XSCROLL,
        ;                           sprite is 24 wide, hitbox 12 in the middle)
        lda px
        sec
        sbc camx
        sta t16
        lda px+1
        sbc camx+1
        sta t16+1
        lda t16
        clc
        adc #31 - (24 - PL_W) / 2
        sta t16
        lda t16+1
        adc #0
        bmi @hide
        cmp #2
        bcs @hide
        sta mv_xh
        lda t16
        sta mv_xl
        ; y = py - camy + 54   (55 = first visible line, -1 for the hitbox offset)
        lda py
        sec
        sbc camy
        sta t16
        lda py+1
        sbc camy+1
        sta t16+1
        lda t16
        clc
        adc #54
        sta t16
        lda t16+1
        adc #0
        bne @hide
        lda t16
        cmp #SPR_Y_MIN
        bcc @hide
        cmp #SPR_Y_MAX + 1
        bcs @hide
        sta mv_y
        lda next_spr_ptr
        sta mv_ptr
        lda lv_player_col
        ldx pw_on               ; with the power-up: its colour (blocks.inc)
        beq :+
        lda a:bk_t + BT_POWER + 4
        and #7
:       sta mv_col
        lda level_data + LF_XSPR ; with an outline over it? (mux_outline)
        sta pl_ov
        jmp mux_add
@hide:  rts

; ---------------------------------------------------------------------------
; Copy the player frames into sprite memory and make left-facing copies.
.segment "HICODE"
init_sprites:
        lda #0
        tax
@clr:   sta SPR_PLAYER,x
        sta SPR_PLAYER + $100,x
        sta SPR_PLAYER + $200,x
        sta SPR_PLAYER + $300,x
        inx
        bne @clr
        ; player: 4 frames = 256 bytes
        ldy #LF_OFS_PLAYER
        jsr high_ptr
        ldy #0
@cp:    lda (lv_src),y
        sta SPR_PLAYER,y
        iny
        bne @cp
        ; enemies: 2 frames (128 bytes) per type
        ldy #LF_OFS_ENEMY
        jsr high_ptr
        lda #<SPR_ENEMY
        sta lv_dst
        lda #>SPR_ENEMY
        sta lv_dst + 1
        ldx level_data + LF_NUM_ETYPES
@et:    ldy #127
:       lda (lv_src),y
        sta (lv_dst),y
        dey
        bpl :-
        lda lv_src
        clc
        adc #128
        sta lv_src
        bcc :+
        inc lv_src + 1
:       lda lv_dst
        clc
        adc #128
        sta lv_dst
        bcc :+
        inc lv_dst + 1
:       dex
        bne @et
        ; squashed enemy: 64 bytes
        ldy #LF_OFS_SQUASH
        jsr high_ptr
        ldy #63
@sq:    lda (lv_src),y
        sta SPR_SQUASH,y
        dey
        bpl @sq

        ; left-facing copies of the player (4 frames) and the enemies (8)
        lda #<SPR_PLAYER
        ldx #>SPR_PLAYER
        ldy #4
        jsr mirror_frames
        lda #<SPR_ENEMY
        ldx #>SPR_ENEMY
        ldy #8
        jsr mirror_frames

        lda #0
        sta $d01b               ; sprites in front of the background
        sta $d017
        sta $d01d
        lda #PTR_PLAYER
        sta next_spr_ptr
        rts

; Mirror Y frames starting at A/X (low/high) into the frames that follow
; them (frame k -> frame k + Y): reverse the 3 bytes of each row and the
; pixel pairs in each byte.
mirror_frames:
        sta gptr
        stx gptr+1
        sty mframes
        tya                     ; destination = source + Y * 64
        lsr a
        lsr a
        clc
        adc gptr+1
        sta gptr2+1
        lda gptr
        sta gptr2
@frame: lda #0
        sta mpos
@row:   ldy mpos
        lda (gptr),y
        jsr mirror_byte
        iny
        iny
        sta (gptr2),y
        dey
        lda (gptr),y
        jsr mirror_byte
        sta (gptr2),y
        iny
        lda (gptr),y
        jsr mirror_byte
        dey
        dey
        sta (gptr2),y
        lda mpos
        clc
        adc #3
        sta mpos
        cmp #63
        bne @row
        lda gptr
        clc
        adc #64
        sta gptr
        sta gptr2
        bcc :+
        inc gptr+1
        inc gptr2+1
:       dec mframes
        bne @frame
        rts

; A = A with its four 2-bit pixels in reverse order. Keeps Y.
mirror_byte:
        sta mtmp
        lda #0
        sta mout
        ldx #4
@l:     asl mout
        asl mout
        lda mtmp
        and #3
        ora mout
        sta mout
        lsr mtmp
        lsr mtmp
        dex
        bne @l
        lda mout
        rts
.segment "CODE"

; ---------------------------------------------------------------------------
; Move the camera by (cvx, cvy), flip screens when a prepared step is ready,
; otherwise hold the camera at the edge of the current character for now.
move_camera:
        ; --- newx = clamp(camx + cvx, camx_min, camx_max)
        lda cvx
        bpl @xpos
        clc
        adc camx
        sta newx
        lda camx+1
        adc #$ff
        sta newx+1
        bmi @xlo
        lda newx
        cmp camx_min
        lda newx+1
        sbc camx_min+1
        bcs @xok
@xlo:   lda camx_min
        sta newx
        lda camx_min+1
        sta newx+1
        jmp @xok
@xpos:  clc
        adc camx
        sta newx
        lda camx+1
        adc #0
        sta newx+1
        lda camx_max            ; (newx is positive here)
        cmp newx
        lda camx_max+1
        sbc newx+1
        bcs @xok
        lda camx_max
        sta newx
        lda camx_max+1
        sta newx+1
@xok:   ldx #0
        lda newx
        cmp camx
        bne :+
        ldx cvx
:       stx x_end
        ; --- newy = clamp(camy + cvy, 0, camy_max)
        lda cvy
        bpl @ypos
        clc
        adc camy
        sta newy
        lda camy+1
        adc #$ff
        sta newy+1
        bpl @yok
        lda #0
        sta newy
        sta newy+1
        beq @yok
@ypos:  clc
        adc camy
        sta newy
        lda camy+1
        adc #0
        sta newy+1
        lda camy_max
        cmp newy
        lda camy_max+1
        sbc newy+1
        bcs @yok
        lda camy_max
        sta newy
        lda camy_max+1
        sta newy+1
@yok:
        jsr cam_limit           ; (slow down before a step that is not ready)
        ; --- coarse step needed: dx = (newx >> 3) - cx, dy likewise
        lda newx+1
        sta tmp
        lda newx
        lsr tmp
        ror a
        lsr tmp
        ror a
        lsr tmp
        ror a
        sec
        sbc cx
        sta dx

        lda newy+1
        sta tmp
        lda newy
        lsr tmp
        ror a
        lsr tmp
        ror a
        lsr tmp
        ror a
        sec
        sbc cy
        sta dy

        ora dx
        bne @need
        jmp @apply_predict

@need:
        ; is the prepared step part of what we need?
        lda prep_active
        beq @retarget
        lda prep_dx
        beq :+
        cmp dx
        bne @retarget
:       lda prep_dy
        beq :+
        cmp dy
        bne @retarget
:       lda prep_row
        cmp #SCR_ROWS
        bne @wait_prep

        jsr commit
        lda dx                  ; whatever the commit did not cover
        sec
        sbc cdx
        sta dx
        lda dy
        sec
        sbc cdy
        sta dy
        ora dx
        beq @apply_predict
        ldx #0
        jsr count_wait
        jsr clamp_axes
        jsr prep_needed
        jmp @apply

@wait_prep:
        ldx #2
        jsr count_wait
        jsr clamp_axes
        jmp @apply

@retarget:
        ldx #4
        jsr count_wait
        jsr clamp_axes
        jsr prep_needed
        jmp @apply

@apply_predict:
        jsr store_cam
        jsr predict
        jmp calc_fine

@apply: jsr store_cam
        ; fall through

; next_d016/next_d011 from the fine part of the camera position
calc_fine:
        lda camx
        and #7
        eor #7
        ora #$10                ; multicolour, 38 columns
        sta next_d016
        lda camy
        and #7
        eor #7
        ora #$10                ; screen on, 24 rows, raster bit 8 = 0
        sta next_d011
        jmp sky_calc            ; where the background changes colour (sky.inc)

count_wait:
.ifdef DEBUG
        inc dbg_waits
        bne :+
        inc dbg_waits+1
:       inc dbg_wtype,x
        bne :+
        inc dbg_wtype+1,x
:
.endif
        rts

store_cam:
        lda newy                ; the move up or down, for camera_follow (cmy):
        sec                     ; 0 for a jump (a reset, setup)
        sbc camy
        clc
        adc #CAM_MAX_Y
        cmp #CAM_MAX_Y * 2 + 1
        bcc :+
        lda #CAM_MAX_Y
:       sec
        sbc #CAM_MAX_Y
        sta cmy
        lda newx
        sta camx
        lda newx+1
        sta camx+1
        lda newy
        sta camy
        lda newy+1
        sta camy+1
        rts

prep_needed:
        lda dx
        sta tdx
        lda dy
        sta tdy
        jmp set_prep

; Hold newx/newy at the edge of the current character on axes that still
; need a coarse step (dx/dy non-zero).
clamp_axes:
        lda dx
        beq @y
        lda cx
        sta newx
        lda cxh
        sta newx+1
        asl newx
        rol newx+1
        asl newx
        rol newx+1
        asl newx
        rol newx+1
        lda dx
        bmi @y
        lda newx
        ora #7
        sta newx
@y:     lda dy
        beq @done
        lda cy
        sta newy
        lda #0
        sta newy+1
        asl newy
        rol newy+1
        asl newy
        rol newy+1
        asl newy
        rol newy+1
        lda dy
        bmi @done
        lda newy
        ora #7
        sta newy
@done:  rts

; Take the prepared step: flip buffers (at the next IRQ) and queue colour RAM.
commit:
        lda prep_dx
        sta cdx
        clc
        adc cx
        sta cx
        lda prep_dx             ; (-1, 0 or 1: the high byte too)
        bpl :+
        lda #$ff
        .byte $2c              ; (bit abs: skips the lda #0)
:       lda #0
        adc cxh
        sta cxh
        lda prep_cx
        sta cxs
        lda prep_dy
        sta cdy
        clc
        adc cy
        sta cy
        ldx front               ; this screen's sky is drawn for that row
        sta sky_cy,x
        jsr flip_buffers
        ldx cdx                 ; the columns the step touches: from col_a on (col_skip):
        cpx #$80                ; cx, or cx - 1 if it didn't move left
        lda cx
        sbc #0
        sta col_a
        inc col_step
        lda cdy
        bmi @up
        beq @side
        lda #40
        bne :+
@side:  lda sky_lim             ; a still sky keeps its colours
        sec
        sbc cy
        bcc @all
        sta col_next
@all:   lda #0
:       clc
        adc cdx
        sta colour_off          ; +1, -1, +39, +40 or +41
        lda #2
        sta colour_pending
@up:    rts                     ; moving up: every row from the map (colour_pending 1)

; Show the back buffer from the next IRQ on, and queue the colour RAM rewrite
flip_buffers:
        lda front
        eor #1
        sta front
        beq @showa
        lda #D018_B
        sta next_d018
        lda #>SCREEN_A
        sta back_hi
        bne @done
@showa: lda #D018_A
        sta next_d018
        lda #>SCREEN_B
        sta back_hi
@done:  lda #1
        sta colour_pending
        sta no_prep             ; the new back buffer is shown until the flip
        lda #0
        sta prep_active
        sta col_next            ; colour RAM: from the top row (colour_pre)
        sta col_step            ; (commit says if it is a step)
        rts

; Clamp newx/newy (signed) to camx_min..camx_max / 0..camy_max
clamp_new:
        lda newx+1
        bmi @xlo
        lda newx
        cmp camx_min
        lda newx+1
        sbc camx_min+1
        bcs :+
@xlo:   lda camx_min
        sta newx
        lda camx_min+1
        sta newx+1
        jmp @y
:       lda camx_max
        cmp newx
        lda camx_max+1
        sbc newx+1
        bcs @y
        lda camx_max
        sta newx
        lda camx_max+1
        sta newx+1
@y:     lda newy+1
        bpl :+
        lda #0
        sta newy
        sta newy+1
        rts
:       lda camy_max
        cmp newy
        lda camy_max+1
        sbc newy+1
        bcs @done
        lda camy_max
        sta newy
        lda camy_max+1
        sta newy+1
@done:  rts

; Guess the next coarse step from the speed, so the back buffer is ready in
; time. Picks whichever axis reaches a character edge first (both if equal).
predict:
        lda #0
        sta tdx
        sta tdy
        lda #$ff
        sta tx
        sta ty

        lda cvx
        bne @xgo
        lda pvx+1               ; camera still: guess from the player's direction
        bmi @xm1
        ora pvx
        beq @y
        lda #1
        bne @xgo
@xm1:   lda #$ff
@xgo:   bmi @xneg
        sta tmp                 ; speed
        lda cx                  ; at the right end already?
        cmp cx_max
        lda cxh
        sbc cx_max + 1
        bcs @y
        lda camx
        and #7
        eor #7
        clc
        adc #1                  ; pixels to the right edge: 8 - fx
        jsr ceil_div
        sta tx
        lda #1
        sta tdx
        bne @y
@xneg:  eor #$ff
        clc
        adc #1
        sta tmp
        lda cx                  ; at the left end already?
        eor cx_min
        bne :+
        lda cxh
        eor cx_min + 1
        beq @y
:
        lda camx
        and #7
        clc
        adc #1                  ; pixels to the left edge: fx + 1
        jsr ceil_div
        sta tx
        lda #$ff
        sta tdx

@y:     lda y_held              ; in step with the sideways one (cam_y)?
        beq :+
        jsr y_with
        jmp @pick
:       lda cvy
        beq @pick
        bmi @yneg
        sta tmp
        lda cy
        cmp cy_max
        bcs @pick
        lda camy
        and #7
        eor #7
        clc
        adc #1
        jsr ceil_div
        sta ty
        lda #1
        sta tdy
        bne @pick
@yneg:  eor #$ff
        clc
        adc #1
        sta tmp
        lda cy
        beq @pick
        lda camy
        and #7
        clc
        adc #1
        jsr ceil_div
        sta ty
        lda #$ff
        sta tdy

@pick:  lda tdx
        ora tdy
        beq @none               ; standing still: keep what is prepared
        lda y_held              ; (in step: the one step for both)
        bne @go
        lda prep_active         ; a finished step the camera will take: keep it
        beq @go
        lda prep_row
        cmp #SCR_ROWS
        bne @go
        lda prep_dx
        beq :+
        cmp tdx
        bne @go
        lda cvx                 ; (moving that way, not only a guess)
        beq @go
:       lda prep_dy
        beq @none
        cmp tdy
        beq @none
@go:    jmp diag_pick           ; (one axis, or both)
@none:  rts

; A = ceil(A / tmp), for A and tmp from 1 to 8
ceil_div:
        ldx #0
@l:     inx
        sec
        sbc tmp
        beq @d
        bcs @l
@d:     txa
        rts

; ---------------------------------------------------------------------------
.segment "HICODE"
init_charset:
        lda #0
        tax
@clr:
.repeat 8, i
        sta CHARSET + i * $100,x
.endrepeat
        inx
        bne @clr
        ; copy NUM_CHARS x 8 bytes (0 = all 256)
        ldy #LF_OFS_CHARS
        jsr high_ptr
        lda #<CHARSET
        sta lv_dst
        lda #>CHARSET
        sta lv_dst + 1
        ldx level_data + LF_NUM_CHARS
@ch:    ldy #7
:       lda (lv_src),y
        sta (lv_dst),y
        dey
        bpl :-
        lda lv_src
        clc
        adc #8
        sta lv_src
        bcc :+
        inc lv_src + 1
:       lda lv_dst
        clc
        adc #8
        sta lv_dst
        bcc :+
        inc lv_dst + 1
:       dex
        bne @ch
        rts
.segment "CODE"

; Status-bar messages: TITLE_LEN glyphs each
.macro MSG s
        GTEXT s
        .res TITLE_LEN - .strlen(s), GLYPH_SPACE
.endmacro

.include "stream.inc"
.include "player.inc"
.include "enemies.inc"
.include "rides.inc"
.include "shots.inc"
.include "mux.inc"
.include "sky.inc"
.include "hud.inc"
.include "level.inc"
.include "anim.inc"
.include "game.inc"
.include "sfx.inc"
.include "music.inc"
.include "blocks.inc"
.include "hearts.inc"
.include "goals.inc"
.include "doors.inc"
.include "far.inc"

; ---------------------------------------------------------------------------
.segment "RODATA"

.include "font.inc"

msg_press:      MSG "     PRESS FIRE"
msg_done:       GTEXT "   LEVEL COMPLETE!"   ; (its last 3 spaces are the next message's)
msg_rapid:      GTEXT "      RAPID FIRE"     ; (its last 5 the next one's)
msg_over:       MSG "      GAME OVER"
        .assert msg_over - msg_done = TITLE_LEN + 13, error, "msg_done and msg_rapid end in the next message"
msg_end:        MSG "WELL DONE - THE END!"
.pushseg
.segment "HICODE"                       ; (game.inc, cont_ask: draws how many over the 0)
msg_cont:       GTEXT "CONTINUE - "
CONT_LEFT       = * - msg_cont
                .byte 0
                GTEXT " LEFT   "
                .byte 9
        .assert * - msg_cont = TITLE_LEN, error, "msg_cont"
.popseg

scrrow_lo:
.repeat SCR_ROWS, i
        .byte <(i * SCR_COLS)
.endrepeat
scrrow_hi:
.repeat SCR_ROWS, i
        .byte >(i * SCR_COLS)
.endrepeat

maprow_lo:
.repeat MAP_H, i
        .byte <(i * MAP_W)
.endrepeat
maprow_hi:
.repeat MAP_H, i
        .byte >(i * MAP_W)
.endrepeat


; The level block is appended to the engine file: it starts right here, and
; boot moves it down to level_data, the start of the HICODE image (c64.cfg).
.segment "TAIL"
level_file:
level_data := __HICODE_LOAD__
