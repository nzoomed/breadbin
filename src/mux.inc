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

MAXM            = MAXV + 1 ; entries in a finished list: the player's outline too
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
m_mode:  .res 2         ; how each half's m_hw/m_hw2 are filled: 0 not yet, 7 or 8 (mb_first)
m_x:     .res MAXM * 2  ; finished lists, two halves of MAXM entries
m_y:     .res MAXM * 2
m_ptr:   .res MAXM * 2
m_col:   .res MAXM * 2
m_hw:    .res MAXM * 2  ; hardware sprite 0-7
m_hw2:   .res MAXM * 2  ; hardware sprite * 2 (register offset)
m_d010:  .res MAXM * 2  ; $D010 after writing this entry
m_irq:   .res MAXM * 2  ; raster line to write this entry (entries 8+)
m_count: .res 2
.segment "BSS3"
pl_ov:   .res 1         ; the player is virtual sprite 0 and has an outline
ov_off:  .res 1         ; frames to go without it: a sprite was dropped
mb_share: .res 1        ; hardware sprites shared out: 8, or 7 when the outline has sprite 0 to itself
d01c_next: .res 1       ; $D01C for the list being built, and for the one shown
d01c_show: .res 1
.popseg

; The player's outline: a hires sprite over the player's, always hardware sprite 0, which
; is in front of the others, and the first entry of the list; the multiplexer then
; shares out 1-7. That is one sprite fewer, so when one had to be dropped the outline stays
; away until there are few sprites again, or for a while. (mux_finish, after clearing mb_*)
OV_WAIT         = 100
.pushseg
.segment "EXCODE"
mux_outline:
        lda #8
        sta mb_share
        ldy #$ff                ; all multicolour
        lda pl_ov
        beq @set
        lda ov_off
        beq @on
        dec ov_off
        lda v_count
        cmp #8
        bcs @set
        lda #0
        sta ov_off
@on:    ldx mb_out
        lda v_xh                ; (virtual sprite 0: the player)
        sta m_d010,x
        sta mb_d010
        lda v_xl
        sta m_x,x
        lda v_y
        sta m_y,x
        lda #0
        sta m_col,x             ; black
        lda v_ptr
        sec
        sbc #PTR_PLAYER - XS_OUTLINE
        clc
        adc level_data + LF_XSPR
        sta m_ptr,x
        inc mb_out
        dec mb_share
        dey                     ; sprite 0 hires
@set:   sty d01c_next
        rts
.popseg

; Write list entry X to its hardware sprite (first: one of the first 8, $D010 comes after them).
; Keeps X, uses A and Y.
.macro MUX_WRITE first
        ldy m_hw,x
        lda m_ptr,x
        sta SCREEN_A + $3f8,y
        sta SCREEN_B + $3f8,y
        lda m_col,x
        sta $d027,y
.ifblank first
        lda m_d010,x
        sta $d010
.endif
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
        sta pl_ov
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
        cmp mo_count            ; order, which is nearly right
        beq @sort
        ldx mo_count
        sta mo_count
        bcc @less
@more:  txa                     ; more: the new ones go last
        sta v_order,x
        inx
        cpx v_count
        bne @more
        beq @sort
@less:  stx ms_i                ; fewer: without those that are gone
        ldx #0
        ldy #0
@keepo: lda v_order,x
        cmp v_count
        bcs :+
        sta v_order,y
        iny
:       inx
        cpx ms_i
        bne @keepo

@sort:  ldx #0                  ; insertion sort (the list is short, and nearly in order)
        stx ms_ky               ; ms_ky: the largest Y so far
@outer: cpx v_count
        bcs @build
        ldy v_order,x
        lda v_y,y
        cmp ms_ky
        bcc @move
        sta ms_ky
        inx
        bne @outer              ; (always)
@move:  stx ms_i                ; out of order: up past those with a larger Y
        sty ms_key
        sta mb_irq
@inner: lda v_order - 1,x
        sta v_order,x
        dex
        beq @place
        ldy v_order - 1,x
        lda mb_irq
        cmp v_y,y
        bcc @inner
@place: lda ms_key
        sta v_order,x
        ldx ms_i
        inx
        bne @outer              ; (always)

; X: the entry in the list, Y: the virtual sprite. The hardware sprites go round in turn,
; so an entry's is the one of the entry mb_share before it (free once that one is
; drawn), and m_hw/m_hw2 only depend on mb_share: filled when that changes.
@build: lda #0
        ldx build_half
        beq :+
        lda #MAXM
:       sta mb_out
        sta mb_n                ; (the first entry)
        clc
        adc #8
        sta mb_h                ; the first 8 are written at the flip
        lda #0
        sta mb_k
        sta mb_d010
        sta mb_est
        jsr mux_outline
        ldx build_half
        lda mb_share
        cmp m_mode,x
        beq :+
        sta m_mode,x
        jsr mux_hw
:       ldx mb_out
        ldy mb_k
        cpy v_count
        bcs @done
@each:  lda v_order,y
        tay
        cpx mb_h
        bcc @keep
        ; reuse: start when the hardware sprite is free (or after the
        ; previous write), and finish before this sprite's first line
        sty ms_i
        txa
        sec
        sbc mb_share
        tay
        lda m_y,y
        clc
        adc #22
        cmp mb_est
        bcs :+
        lda mb_est
:       sta m_irq,x
        clc
        adc #MUX_COST
        ldy ms_i
        cmp v_y,y
        bcs @drop
        sta mb_est

@keep:  lda v_y,y
        sta m_y,x
        lda v_xl,y
        sta m_x,x
        lda v_ptr,y
        sta m_ptr,x
        lda v_col,y
        sta m_col,x
        lda v_xh,y              ; $D010 with this hardware sprite's bit
        beq @lo
        ldy m_hw,x
        lda bitmask,y
        ora mb_d010
        bne @hi                 ; (always)
@lo:    ldy m_hw,x
        lda notbit,y
        and mb_d010
@hi:    sta mb_d010
        sta m_d010,x
        inx
@next:  inc mb_k
        ldy mb_k
        cpy v_count
        bcc @each

@done:  txa
        ldx build_half
        sec
        sbc mb_n
        sta m_count,x
        rts

@drop:  lda mb_share            ; the outline gives its sprite up for a while
        cmp #8
        beq :+
        lda #OV_WAIT
        sta ov_off
:
.ifdef DEBUG
        inc dbg_drops
        bne @next
        inc dbg_drops+1
.endif
        jmp @next

; m_hw/m_hw2 of the half from entry mb_n on: 0-7, 0-7 ... or, with the outline
; (mb_share 7), 0-7, 1-7, 1-7 ...
mux_hw: ldx mb_n
        ldy #MAXM
        lda #0
@e:     sta m_hw,x
        asl a
        sta m_hw2,x
        lsr a
        clc
        adc #1
        cmp #8
        bcc :+
        sbc mb_share
:       inx
        dey
        bne @e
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
        sta sky_fine
        lda next_d011
        sta $d011
        lda next_d018
        sta $d018
        lda next_sky            ; the background colours (sky.inc)
        sta sky_t
        lda next_sky + 1
        sta sky_t + 1
        lda next_sky + 2
        sta sky_go
        lda next_sky + 3
        sta sky_top
        lda next_sky + 4
        sta sky_d016
        lda #8                  ; (the rest after the timer runs: below)
        sta sky_k
        lda build_half
        sta show_half
        eor #1
        sta build_half
        lda d01c_next
        sta d01c_show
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
        sta $d021               ; changes it further down (sky_nmi); the scroll likewise
        lda sky_d016
        sta $d016
        lda sky_t               ; (sky_nmi changed it for the next change: again,
        sta $dd04               ; on a frame shown again too)
        lda sky_t + 1
        sta $dd05
        lda sky_go
        sta $dd0e
        ldx sky_k               ; a new frame: the colours further down too
        cpx #8
        bne :++
        dex
:       lda next_sky + 5,x
        sta sky_cols,x
        dex
        bpl :-
:       lda #0
        sta sky_k
        lda d01c_show           ; game sprites are multicolour, but the player's outline
        sta $d01c
        lda #0
        sta $d010
        ldx show_half
        beq :+
        lda #MAXM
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
        tya
        clc
        adc mux_pos
        sta mux_n8              ; (the end of the first 8)
        ldx mux_pos
        cpx mux_n8
        beq @last
@w:     MUX_WRITE first
        inx
        cpx mux_n8
        bne @w
        lda m_d010 - 1,x
        sta $d010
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
