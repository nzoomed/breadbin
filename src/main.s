; ===========================================================================
; C64 side-scroller engine - phase 1: 8-way smooth scrolling core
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
;     buffered - is rewritten from the colour map, racing ahead of the beam.
;   * If the prepared buffer is not ready, the camera waits on that axis for a
;     frame instead of tearing.
;
; Controls: joystick in port 2, or W A S D. Fire / SPACE = double speed.
; ===========================================================================

.include "engine.inc"

.import level_tiles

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
p0:             .res 2
p1:             .res 2
q0:             .res 2
q1:             .res 2
tmp:            .res 1
tmp2:           .res 1
trow:           .res 1
tcol:           .res 1

camx:           .res 2      ; camera position in pixels
camy:           .res 2
newx:           .res 2
newy:           .res 2
cx:             .res 1      ; coarse position of the shown screen (chars)
cy:             .res 1
vx:             .res 1      ; signed speed this frame
vy:             .res 1
dx:             .res 1      ; coarse step needed (-1/0/1)
dy:             .res 1
tdx:            .res 1      ; target step for set_prep
tdy:            .res 1
cdx:            .res 1      ; step taken by the last commit
cdy:            .res 1
tx:             .res 1      ; frames until next coarse step (prediction)
ty:             .res 1
joy:            .res 1      ; active-low: 0 up 1 down 2 left 3 right 4 fire

front:          .res 1      ; 0 = screen A shown, 1 = screen B shown
back_hi:        .res 1      ; high byte of the back buffer

prep_active:    .res 1
prep_dx:        .res 1
prep_dy:        .res 1
prep_cx:        .res 1
prep_cy:        .res 1
prep_row:       .res 1
prep_budget:    .res 1

colour_pending: .res 1
frame_ready:    .res 1      ; main loop -> IRQ: next_* registers are valid
tick:           .res 1      ; IRQ -> main loop: registers applied, new frame
next_d011:      .res 1
next_d016:      .res 1
next_d018:      .res 1
; debug counters (16-bit): frames, frames the main loop missed, camera waits
dbg_frames:     .res 2
dbg_missed:     .res 2
dbg_waits:      .res 2
auto_pos:       .res 1
auto_left:      .res 1
auto_joy:       .res 1
zp_end:

; ---------------------------------------------------------------------------
.segment "CODE"

start:
        sei
        lda #$35                ; RAM everywhere except I/O
        sta $01
        cld

        lda #$7f                ; silence CIA interrupts
        sta $dc0d
        sta $dd0d
        lda $dc0d
        lda $dd0d

        lda #<irq
        sta $fffe
        lda #>irq
        sta $ffff
        lda #<nmi
        sta $fffa
        lda #>nmi
        sta $fffb

        lda #0
        sta $d01a               ; no VIC IRQs yet
        sta $d015               ; sprites off
        sta $d011               ; screen off while we set up

        ldx #zp_end - zp_start - 1
@clr:   sta zp_start,x
        dex
        bpl @clr

        lda $dd02               ; VIC bank 1 ($4000-$7FFF)
        ora #$03
        sta $dd02
        lda $dd00
        and #$fc
        ora #$02
        sta $dd00

        lda #COL_BORDER
        sta $d020
        lda #COL_SKY
        sta $d021
        lda #COL_MC1
        sta $d022
        lda #COL_MC2
        sta $d023

        jsr init_charset
        jsr expand_level

        ; camera starts bottom-left
        lda #<CAMY_MAX
        sta camy
        lda #>CAMY_MAX
        sta camy+1
        lda #CY_MAX
        sta cy                  ; cx, camx already 0

        ; draw the first screen straight into A
        lda #>SCREEN_A
        sta back_hi
        lda cx
        sta prep_cx
        lda cy
        sta prep_cy
        lda #1
        sta prep_active
        lda #SCR_ROWS
        jsr prep_step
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
        lda next_d011
        sta $d011

        lda #FLIP_LINE          ; raster IRQ in the bottom border
        sta $d012
        lda #$01
        sta $d01a
        lda #$ff
        sta $d019
        cli

; ---------------------------------------------------------------------------
main_loop:
        lda #1
        sta frame_ready
@wait:  lda tick
        beq @wait
        lda #0
        sta tick

        ; --- just after the flip: fix colour RAM if the screen moved -------
        lda colour_pending
        beq @nocol
        lda #0
        sta colour_pending
.ifdef DEBUG
        lda #2
        sta $d020
.endif
        jsr colour_update
        lda #PREP_ROWS_BUSY
        bne @prep
@nocol: lda #PREP_ROWS_FREE

@prep:
.ifdef DEBUG
        ldx #5
        stx $d020
.endif
        jsr prep_step

.ifdef DEBUG
        lda #6
        sta $d020
.endif
        jsr read_input
        jsr speed_from_input
        jsr move_camera

.ifdef DEBUG
        lda #COL_BORDER
        sta $d020
.endif
        jmp main_loop

; ---------------------------------------------------------------------------
; Raster IRQ at FLIP_LINE: apply the registers the main loop prepared.
irq:
        pha
        lda frame_ready
        beq @skip
        lda next_d016
        sta $d016
        lda next_d011
        sta $d011
        lda next_d018
        sta $d018
        lda #0
        sta frame_ready
        lda #1
        sta tick
.ifdef DEBUG
        inc dbg_frames
        bne :+
        inc dbg_frames+1
:       jmp @ack
@skip:  inc dbg_missed
        bne @ack
        inc dbg_missed+1
@ack:
.else
@skip:
.endif
        lda #$ff
        sta $d019
        pla
nmi:    rti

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
@row:   txa
        clc
        adc cy
        tay
        lda maprow_lo,y
        clc
        adc cx
        sta src
        lda maprow_hi,y
        adc #>COLMAP
        sta src+1
        lda scrrow_lo,x
        sta dst
        lda scrrow_hi,x
        clc
        adc #>$d800
        sta dst+1
        jsr copy40
        inx
        cpx #SCR_ROWS
        bne @row
        rts

; ---------------------------------------------------------------------------
; Prepare up to A rows of the back buffer for (prep_cx, prep_cy).
prep_step:
        sta prep_budget
        lda prep_active
        beq @done
@row:   ldx prep_row
        cpx #SCR_ROWS
        bcs @done
        txa
        clc
        adc prep_cy
        tay
        lda maprow_lo,y
        clc
        adc prep_cx
        sta src
        lda maprow_hi,y
        adc #>CHARMAP
        sta src+1
        lda scrrow_lo,x
        sta dst
        lda scrrow_hi,x
        clc
        adc back_hi
        sta dst+1
        jsr copy40
        inc prep_row
        dec prep_budget
        bne @row
@done:  rts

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
        adc cx
        sta prep_cx
        lda tdy
        sta prep_dy
        clc
        adc cy
        sta prep_cy
        lda #0
        sta prep_row
        lda #1
        sta prep_active
        rts

; ---------------------------------------------------------------------------
; Read joystick port 2 and W/A/S/D/SPACE into joy (active low, joystick bits).
read_input:
.ifdef AUTOPILOT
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
@run:   dec auto_left
        lda auto_joy
        sta joy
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
; joystick bits are active low: $f7 right, $fb left, $fe up, $fd down, $ef fire
auto_script:
        .byte 120, $f7          ; right
        .byte 60,  $f6          ; right + up (diagonal)
        .byte 100, $e7          ; right fast
        .byte 80,  $f5          ; right + down
        .byte 120, $eb          ; left fast
        .byte 40,  $fe          ; up
        .byte 60,  $fa          ; left + up
        .byte 60,  $ff          ; stop
        .byte 100, $f9          ; left + down
        .byte 0
.endif

key_col:  .byte $fd, $fd, $fd, $fb, $7f     ; W  S  A  D  SPACE
key_row:  .byte $02, $20, $04, $04, $10
key_clr:  .byte $fe, $fd, $fb, $f7, $ef

; ---------------------------------------------------------------------------
speed_from_input:
        ldx #1
        lda joy
        and #$10
        bne :+
        ldx #2
:       stx tmp2
        lda #0
        sta vx
        sta vy
        lda joy
        and #$01
        bne :+
        lda #0
        sec
        sbc tmp2
        sta vy
:       lda joy
        and #$02
        bne :+
        lda tmp2
        sta vy
:       lda joy
        and #$04
        bne :+
        lda #0
        sec
        sbc tmp2
        sta vx
:       lda joy
        and #$08
        bne :+
        lda tmp2
        sta vx
:       rts

; ---------------------------------------------------------------------------
; Move the camera by (vx, vy), flip screens when a prepared step is ready,
; otherwise hold the camera at the edge of the current character for now.
move_camera:
        ; --- newx = clamp(camx + vx, 0, CAMX_MAX)
        lda vx
        bpl @xpos
        clc
        adc camx
        sta newx
        lda camx+1
        adc #$ff
        sta newx+1
        bpl @xok
        lda #0
        sta newx
        sta newx+1
        beq @xok
@xpos:  clc
        adc camx
        sta newx
        lda camx+1
        adc #0
        sta newx+1
        cmp #>CAMX_MAX
        bcc @xok
        bne @xcl
        lda newx
        cmp #<CAMX_MAX
        bcc @xok
        beq @xok
@xcl:   lda #<CAMX_MAX
        sta newx
        lda #>CAMX_MAX
        sta newx+1
@xok:
        ; --- newy = clamp(camy + vy, 0, CAMY_MAX)
        lda vy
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
        cmp #>CAMY_MAX
        bcc @yok
        bne @ycl
        lda newy
        cmp #<CAMY_MAX
        bcc @yok
        beq @yok
@ycl:   lda #<CAMY_MAX
        sta newy
        lda #>CAMY_MAX
        sta newy+1
@yok:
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

@need:  ; is the prepared step part of what we need?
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
        jsr count_wait
        jsr clamp_axes
        jsr prep_needed
        jmp @apply

@wait_prep:
        jsr count_wait
        jsr clamp_axes
        jmp @apply

@retarget:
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
        rts

count_wait:
.ifdef DEBUG
        inc dbg_waits
        bne :+
        inc dbg_waits+1
:
.endif
        rts

store_cam:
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
        lda #0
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
        lda prep_dy
        sta cdy
        clc
        adc cy
        sta cy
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
        lda #0
        sta prep_active
        rts

; Guess the next coarse step from the speed, so the back buffer is ready in
; time. Picks whichever axis reaches a character edge first (both if equal).
predict:
        lda #0
        sta tdx
        sta tdy
        lda #$ff
        sta tx
        sta ty

        lda vx
        beq @y
        bmi @xneg
        lda cx
        cmp #CX_MAX
        bcs @y
        lda camx
        and #7
        eor #7
        clc
        adc #1                  ; pixels to the right edge: 8 - fx
        ldx vx
        cpx #1
        beq :+
        clc
        adc #1
        lsr a
:       sta tx
        lda #1
        sta tdx
        bne @y
@xneg:  lda cx
        beq @y
        lda camx
        and #7
        clc
        adc #1                  ; pixels to the left edge: fx + 1
        ldx vx
        cpx #$ff
        beq :+
        clc
        adc #1
        lsr a
:       sta tx
        lda #$ff
        sta tdx

@y:     lda vy
        beq @pick
        bmi @yneg
        lda cy
        cmp #CY_MAX
        bcs @pick
        lda camy
        and #7
        eor #7
        clc
        adc #1
        ldx vy
        cpx #1
        beq :+
        clc
        adc #1
        lsr a
:       sta ty
        lda #1
        sta tdy
        bne @pick
@yneg:  lda cy
        beq @pick
        lda camy
        and #7
        clc
        adc #1
        ldx vy
        cpx #$ff
        beq :+
        clc
        adc #1
        lsr a
:       sta ty
        lda #$ff
        sta tdy

@pick:  lda tdx
        ora tdy
        beq @none               ; standing still: keep what is prepared
        lda tx
        cmp ty
        beq @set
        bcc @xfirst
        lda #0
        sta tdx
        beq @set
@xfirst:
        lda #0
        sta tdy
@set:   jmp set_prep
@none:  rts

; ---------------------------------------------------------------------------
; Expand LEVEL_TW x LEVEL_TH meta-tiles into the char and colour maps.
expand_level:
        lda #<level_tiles
        sta lvl
        lda #>level_tiles
        sta lvl+1
        lda #0
        sta trow
@row:   lda trow
        asl a
        tay
        lda maprow_lo,y
        sta p0
        sta q0
        lda maprow_hi,y
        clc
        adc #>CHARMAP
        sta p0+1
        lda maprow_hi,y
        clc
        adc #>COLMAP
        sta q0+1
        iny
        lda maprow_lo,y
        sta p1
        sta q1
        lda maprow_hi,y
        clc
        adc #>CHARMAP
        sta p1+1
        lda maprow_hi,y
        clc
        adc #>COLMAP
        sta q1+1

        lda #0
        sta tcol
@col:   ldy tcol
        lda (lvl),y
        tax
        tya
        asl a
        tay
        lda tile_tl,x
        sta (p0),y
        lda tile_ctl,x
        sta (q0),y
        lda tile_bl,x
        sta (p1),y
        lda tile_cbl,x
        sta (q1),y
        iny
        lda tile_tr,x
        sta (p0),y
        lda tile_ctr,x
        sta (q0),y
        lda tile_br,x
        sta (p1),y
        lda tile_cbr,x
        sta (q1),y
        inc tcol
        lda tcol
        cmp #LEVEL_TW
        bne @col

        lda lvl
        clc
        adc #LEVEL_TW
        sta lvl
        bcc :+
        inc lvl+1
:       inc trow
        lda trow
        cmp #LEVEL_TH
        beq :+
        jmp @row
:       rts

; ---------------------------------------------------------------------------
init_charset:
        lda #0
        tax
@clr:
.repeat 8, i
        sta CHARSET + i * $100,x
.endrepeat
        inx
        bne @clr
        ldx #charset_end - charset_data - 1
@cp:    lda charset_data,x
        sta CHARSET,x
        dex
        bpl @cp
        rts

; ---------------------------------------------------------------------------
.segment "RODATA"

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

.include "gfx.inc"
