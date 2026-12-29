; ---------------------------------------------------------------------------
; anim.inc - animated characters (waterfalls, water, spinning coins ...)
;
; An animation is a run of consecutive characters with a few frames. Every
; copy of those characters on screen changes at once, so the cost doesn't
; depend on how much of the screen uses them.
;
; anims_tick runs every frame and counts down each animation's timer. The
; copy itself (anims_copy) runs straight after the flip, in the bottom border,
; and only on frames without colour RAM work: those frames are the busiest.
; A due animation waits at most a frame or so. As the beam is off screen,
; there is no tearing.
; ---------------------------------------------------------------------------

.pushseg
.segment "BSS"
logic_t0:   .res 1          ; since_flip at the start of the logic
logic_est:  .res 1          ; how long the logic takes lately, half lines (logic_time)
prep_limit: .res 1          ; prep_early: stop at this since_flip
col_step:   .res 1          ; the colour RAM change queued is for a step of the camera (col_skip, main.s)
col_a:      .res 1          ; the first column it touches (its low byte)
an_count:   .res 1
an_size:    .res MAX_ANIMS      ; bytes per frame (characters x 8)
an_frames:  .res MAX_ANIMS
an_delay:   .res MAX_ANIMS
an_timer:   .res MAX_ANIMS
an_frame:   .res MAX_ANIMS      ; frame now in the character set
an_due:     .res MAX_ANIMS      ; 1 = the next frame should be copied
an_base_lo: .res MAX_ANIMS      ; frame 0 in the level block
an_base_hi: .res MAX_ANIMS
an_cur_lo:  .res MAX_ANIMS      ; the frame now shown
an_cur_hi:  .res MAX_ANIMS
an_dst_lo:  .res MAX_ANIMS      ; where the characters live in the character set
an_dst_hi:  .res MAX_ANIMS
.popseg

; Read the animation list from the level block (after level_init).
.segment "HICODE"
anims_init:
        lda #0
        sta an_count
        lda level_data + LF_OFS_ANIMS
        ora level_data + LF_OFS_ANIMS + 1
        bne :+
        rts                     ; offset 0: no animations
:       LV_PTR LF_OFS_ANIMS, lv_src
        ldy #0
        lda (lv_src),y
        cmp #MAX_ANIMS + 1
        bcc :+
        lda #MAX_ANIMS
:       sta an_count
        inc lv_src              ; -> first entry
        bne :+
        inc lv_src + 1
:       ldx #0
@each:  cpx an_count
        bcs @done
        ldy #AN_NUM_CHARS       ; size = characters x 8
        lda (lv_src),y
        asl a
        asl a
        asl a
        sta an_size,x
        ldy #AN_NUM_FRAMES
        lda (lv_src),y
        sta an_frames,x
        ldy #AN_DELAY
        lda (lv_src),y
        sta an_delay,x
        sta an_timer,x
        lda #0
        sta an_frame,x
        sta an_due,x
        sta an_dst_hi,x         ; dst = CHARSET + first character x 8
        ldy #AN_FIRST_CHAR
        lda (lv_src),y
        asl a
        rol an_dst_hi,x
        asl a
        rol an_dst_hi,x
        asl a
        rol an_dst_hi,x
        sta an_dst_lo,x
        lda an_dst_hi,x
        clc
        adc #>CHARSET
        sta an_dst_hi,x
        lda lv_src              ; frames start after the 4-byte entry
        clc
        adc #AN_ENTRY
        sta lv_src
        sta an_base_lo,x
        sta an_cur_lo,x
        bcc :+
        inc lv_src + 1
:       lda lv_src + 1
        sta an_base_hi,x
        sta an_cur_hi,x
        ldy an_frames,x         ; skip the frames: frames x size bytes
@skip:  lda lv_src
        clc
        adc an_size,x
        sta lv_src
        bcc :+
        inc lv_src + 1
:       dey
        bne @skip
        inx
        bne @each
@done:  rts

.segment "CODE"

; Every frame: count down, mark animations whose next frame is due.
anims_tick:
        ldx an_count
        beq @done
        dex
@each:  dec an_timer,x
        bne @next
        lda an_delay,x
        sta an_timer,x
        lda #1
        sta an_due,x
@next:  dex
        bpl @each
@done:  rts

; Frames without colour RAM work, straight after the flip: copy the due frames.
anims_copy:
        ldx an_count
        beq @done
        dex
@each:  lda an_due,x
        beq @next
        lda #0
        sta an_due,x
        ldy an_frames,x
        dey
        bne @many
        lda an_base_lo,x
        sta src
        lda an_base_hi,x
        sta src + 1
        jsr an_drop             ; one frame: a falling drop
        jmp @next
@many:  inc an_frame,x          ; next frame (wrapping to frame 0)
        lda an_frame,x
        cmp an_frames,x
        bcc @adv
        lda #0
        sta an_frame,x
        lda an_base_lo,x
        sta an_cur_lo,x
        lda an_base_hi,x
        sta an_cur_hi,x
        jmp @copy
@adv:   lda an_cur_lo,x
        clc
        adc an_size,x
        sta an_cur_lo,x
        bcc @copy
        inc an_cur_hi,x
@copy:  lda an_cur_lo,x
        sta src
        lda an_cur_hi,x
        sta src + 1
        lda an_dst_lo,x
        sta dst
        lda an_dst_hi,x
        sta dst + 1
        ldy an_size,x
        dey
:       lda (src),y
        sta (dst),y
        dey
        bpl :-
@next:  dex
        bpl @each
@done:  rts

; A falling drop: an animation with one frame, whose 2 characters (AN_NUM_CHARS) are what it needs, not what it
; shows: AD_DROP 6 rows of the drop, then AD_LEN and AD_WAIT; AD_SPLASH 6 rows of its splash, then the same two again.
; The drop goes down the characters after AN_FIRST_CHAR, one each AN_DELAY; in the last (AD_LEN) it splashes; then
; nothing for AD_WAIT game frames. The rows are put over what the characters show (eor), and taken away again.
; an_frame: how far down it is, 0 none. Keeps X.
.segment "TOPCODE"
an_drop:                        ; (src: its bytes)
        jsr @put                ; the last place: away
        ldy #AD_LEN
        lda an_frame,x
        cmp (src),y
        bcc :+
        iny                     ; (AD_WAIT)
        lda (src),y
        sta an_timer,x
        lda #$ff
        sta an_frame,x
:       inc an_frame,x
@put:   lda an_frame,x
        beq @r
        ldy #AD_LEN
        cmp (src),y
        bne :+
        pha                     ; the last: the splash (the carry is set)
        lda src
        adc #AD_SPLASH - 1
        sta src
        bcc @s
        inc src + 1
@s:     lda #AD_SHOWN           ; (which stays a little)
        sta an_timer,x
        pla
:       asl a
        asl a
        asl a
        adc an_dst_lo,x
        ora #2                  ; (the character's lower 6 rows)
        sta dst
        lda an_dst_hi,x
        adc #0
        sta dst + 1
        ldy #AD_LEN - 1
:       lda (src),y
        eor (dst),y
        sta (dst),y
        dey
        bpl :-
@r:     rts

.segment "CODE"
