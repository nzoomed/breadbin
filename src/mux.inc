; ---------------------------------------------------------------------------
; mux.inc - sprite multiplexer: up to MAXV game sprites on 8 hardware sprites
;
; Each frame the game adds "virtual" sprites (mux_add), then mux_finish sorts
; them top to bottom and gives them hardware sprites in turn (0-7, 0-7 ...).
; A hardware sprite is reused lower down once its previous sprite has been
; drawn; if there is no time to do that before the new one starts, the sprite
; is dropped for that frame (counted in dbg_drops).
;
; The finished list is double-buffered: the main loop builds one half while
; the raster IRQs show the other. The IRQ chain per frame:
;   flip_irq (line FLIP_LINE)  scroll registers, swap list halves, first 8 sprites
;   mux_irq  (as needed)       reuse hardware sprites further down the screen
;   hud_irq  (HUD_IRQ_LINE)    black strip from STRIP_LINE, sprites 0-6 become
;                              the status bar
; ---------------------------------------------------------------------------

MUX_COST        = 2     ; raster lines allowed for writing one reused sprite

.pushseg
.segment "BSS"
v_xl:    .res MAXV      ; virtual sprites, in the order they were added
v_xh:    .res MAXV
v_y:     .res MAXV
v_ptr:   .res MAXV
v_col:   .res MAXV
v_order: .res MAXV      ; indices sorted by Y
mo_count: .res 1       ; how many there were last frame (v_order is their order)
hwfree:  .res 8         ; raster line where each hardware sprite is free again
m_x:     .res MAXV * 2  ; finished lists, two halves of MAXV entries
m_y:     .res MAXV * 2
m_ptr:   .res MAXV * 2
m_col:   .res MAXV * 2
m_hw:    .res MAXV * 2  ; hardware sprite 0-7
m_hw2:   .res MAXV * 2  ; hardware sprite * 2 (register offset)
m_d010:  .res MAXV * 2  ; $D010 after writing this entry
m_irq:   .res MAXV * 2  ; raster line to write this entry (entries 8+)
m_count: .res 2
.popseg

; Write list entry X to its hardware sprite. Keeps X, uses A and Y.
.macro MUX_WRITE
        ldy m_hw,x
        lda m_ptr,x
        sta SCREEN_A + $3f8,y
        sta SCREEN_B + $3f8,y
        lda m_col,x
        sta $d027,y
        lda m_d010,x
        sta $d010
        ldy m_hw2,x
        lda m_x,x
        sta $d000,y
        lda m_y,x
        sta $d001,y
.endmacro

; ---------------------------------------------------------------------------
mux_begin:
        lda #0
        sta v_count
        rts

; Add a sprite: mv_xl/mv_xh (sprite X, 9 bits), mv_y, mv_ptr, mv_col
mux_add:
        ldx v_count
        cpx #MAXV
        bcs @full
        lda mv_xl
        sta v_xl,x
        lda mv_xh
        sta v_xh,x
        lda mv_y
        sta v_y,x
        lda mv_ptr
        sta v_ptr,x
        lda mv_col
        sta v_col,x
        inc v_count
@full:  rts

; Sort by Y and build the list half the IRQs will show from the next flip.
mux_finish:
        lda v_count             ; as many as last frame: sort from last frame's
        cmp mo_count            ; order, which is nearly right (any order of
        beq @sort               ; 0 .. v_count - 1 sorts correctly)
        sta mo_count
        ldx #0
@init:  cpx v_count
        beq @sort
        txa
        sta v_order,x
        inx
        bne @init

@sort:  ldx #1                  ; insertion sort (the list is short)
@outer: cpx v_count
        bcs @build
        stx ms_i
        lda v_order,x
        sta ms_key
        tay
        lda v_y,y
        sta ms_ky
@inner: cpx #0
        beq @place
        ldy v_order - 1,x
        lda v_y,y
        cmp ms_ky
        bcc @place
        beq @place
        tya
        sta v_order,x
        dex
        jmp @inner
@place: lda ms_key
        sta v_order,x
        ldx ms_i
        inx
        jmp @outer

@build: lda #0
        ldx build_half
        beq :+
        lda #MAXV
:       sta mb_out
        lda #0
        sta mb_n
        sta mb_k
        sta mb_d010
        sta mb_est
        sta mb_irq

@each:  ldx mb_k
        cpx v_count
        bcc :+
        jmp @done
:       ldy v_order,x           ; Y = virtual sprite
        lda mb_n
        and #7
        tax                     ; X = hardware sprite
        lda mb_n
        cmp #8
        bcc @keep               ; the first 8 are written at the flip
        ; reuse: start when the hardware sprite is free (or after the
        ; previous write), and finish before this sprite's first line
        lda hwfree,x
        cmp mb_est
        bcs :+
        lda mb_est
:       sta mb_irq
        clc
        adc #MUX_COST
        cmp v_y,y
        bcs @drop
        sta mb_est

@keep:  lda v_y,y
        clc
        adc #22
        sta hwfree,x
        stx mb_h
        lda mb_d010             ; $D010 bit for this hardware sprite
        and notbit,x
        sta mb_d010
        lda v_xh,y
        beq :+
        lda bitmask,x
        ora mb_d010
        sta mb_d010
:       ldx mb_out
        lda mb_d010
        sta m_d010,x
        lda mb_irq
        sta m_irq,x
        lda mb_h
        sta m_hw,x
        asl a
        sta m_hw2,x
        lda v_xl,y
        sta m_x,x
        lda v_y,y
        sta m_y,x
        lda v_ptr,y
        sta m_ptr,x
        lda v_col,y
        sta m_col,x
        inc mb_out
        inc mb_n
        jmp @next

@drop:
.ifdef DEBUG
        inc dbg_drops
        bne @next
        inc dbg_drops+1
.endif
@next:  inc mb_k
        jmp @each

@done:  lda mb_n
        ldx build_half
        sta m_count,x
        rts

; ---------------------------------------------------------------------------
; Raster IRQ at FLIP_LINE (bottom border): apply the registers the main loop
; prepared, swap the sprite lists and write the first 8 sprites.
flip_irq:
        sta irq_a
        stx irq_x
        sty irq_y
        cld                     ; (it may land inside a decimal sum: the score)
        lda frame_ready
        beq @skip
        lda next_d016
        sta $d016
        lda next_d011
        sta $d011
        lda next_d018
        sta $d018
        lda next_sky            ; the background colours (sky.inc)
        sta $dd04
        lda next_sky + 1
        sta $dd05
        lda next_sky + 2
        sta sky_go
        lda next_sky + 3
        sta sky_top
        lda build_half
        sta show_half
        eor #1
        sta build_half
        lda #0
        sta frame_ready
        lda #1
        sta tick
.ifdef DEBUG
        inc dbg_frames
        bne @spr
        inc dbg_frames+1
.endif
        jmp @spr
@skip:  inc m_miss              ; (music_miss plays the music for it)
        lda $d011               ; same scroll, but end the blank status strip
        and #$3f
        sta $d011
.ifdef DEBUG
        lda dbg_inreset         ; respawn redraw: counted separately
        beq :+
        inc dbg_resetmiss
        jmp @spr
:       inc dbg_missed
        bne @spr
        inc dbg_missed+1
.endif
@spr:   lda sky_top             ; the background from the top, and the timer that
        sta $d021               ; changes it further down (sky_nmi)
        lda sky_go
        sta $dd0e
        lda #$ff                ; game sprites are multicolour
        sta $d01c
        lda #0
        sta $d010
        ldx show_half
        beq :+
        lda #MAXV
:       sta mux_pos
        clc
        adc m_count,x
        sta mux_end
        lda m_count,x
        cmp #8
        bcc :+
        lda #8
:       tay
        lda sprmask,y
        sta $d015
        lda #8
        sta mux_n8
        ldx mux_pos
@w:     cpx mux_end
        beq @last
        MUX_WRITE
        inx
        dec mux_n8
        bne @w
@last:  stx mux_pos
        cpx mux_end
        beq @hud
        lda m_irq,x
        sta $d012
        lda #<mux_irq
        sta $fffe
        lda #>mux_irq
        sta $ffff
        bne @end                ; (always)
@hud:   lda #HUD_IRQ_LINE
        sta $d012
        lda #<hud_irq
        sta $fffe
        lda #>hud_irq
        sta $ffff
@end:   lda m_miss
        beq irq_ack
        jmp music_miss
irq_ack:
        lda #$ff
        sta $d019
irq_exit:
        ldy irq_y
        ldx irq_x
        lda irq_a
        rti

; ---------------------------------------------------------------------------
; Reuse hardware sprites further down. Writes every entry whose line has come.
mux_irq:
        sta irq_a
        stx irq_x
        sty irq_y
        ldx mux_pos
@w:     MUX_WRITE
        inx
        cpx mux_end
        beq @hud
        lda m_irq,x
        sta $d012
        lda #$ff                ; ack after setting the line, then check that
        sta $d019               ; the line is still ahead of the beam
        lda $d012
        cmp m_irq,x
        bcs @w                  ; already there: write it now
        stx mux_pos
        jmp irq_exit
@hud:   stx mux_pos
        lda #HUD_IRQ_LINE
        sta $d012
        lda #<hud_irq
        sta $fffe
        lda #>hud_irq
        sta $ffff
        lda #$ff
        sta $d019
        lda $d012
        cmp #HUD_IRQ_LINE
        bcs hud_body
        jmp irq_exit

; ---------------------------------------------------------------------------
; Status bar: sprites 0-6 become hires HUD sprites for the bottom lines.
hud_irq:
        sta irq_a
        stx irq_x
        sty irq_y
hud_body:
        ; Blank the strip: ECM + multicolour text is an invalid mode, which
        ; the VIC shows as black (sprites still show over it). The write must
        ; land in the right border of line STRIP_LINE - 1, after its last
        ; pixel and before the first pixel of STRIP_LINE.
        lda $d011
        and #7
        cmp #(STRIP_LINE - 1) & 7
        beq @bad
        lda $d011
        ora #$40
        and #$7f
        ldx #STRIP_LINE - 2
@w1:    cpx $d012               ; wait for line STRIP_LINE - 1 ...
        bcs @w1
        ldy #10                 ; ... then about 50 cycles to its right border
@dly:   dey
        bne @dly
        sta $d011
        jmp @regs
@bad:   lda $d011               ; that line is a bad line: the VIC stops the
        ora #$40                ; CPU from cycle 12 to 54, so run into the stop
        and #$7f                ; and write straight after it
        ldx #STRIP_LINE - 2
@w2:    cpx $d012
        bcs @w2
        nop
        nop
        nop
        nop
        nop
        sta $d011
@regs:
        lda #0
        sta $d01c
        sta $d010
        lda #$7f
        sta $d015
        lda #HUD_Y
.repeat 7, h
        sta $d001 + h * 2
.endrepeat
.repeat 7, h
        lda hud_x + h
        sta $d000 + h * 2
        lda hud_cols + h
        sta $d027 + h
        lda #PTR_HUD + h
        sta SCREEN_A + $3f8 + h
        sta SCREEN_B + $3f8 + h
.endrepeat
        lda #FLIP_LINE
        sta $d012
        lda #<flip_irq
        sta $fffe
        lda #>flip_irq
        sta $ffff
        jmp irq_ack

sprmask: .byte $00, $01, $03, $07, $0f, $1f, $3f, $7f, $ff
bitmask: .byte $01, $02, $04, $08, $10, $20, $40, $80
notbit:  .byte $fe, $fd, $fb, $f7, $ef, $df, $bf, $7f
