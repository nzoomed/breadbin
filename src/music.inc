; ---------------------------------------------------------------------------
; music.inc - music: a tune made with a tracker (a .sid's C64 data)
;
; One tune for the whole game, with any number of songs; each level names the
; song played in it, and level 1 the song of the title screen (0 = none). The
; game file's level holds the tune (MS_* in level_format.inc): level_init
; copies it to MUSIC_ADDR before anything else is written above $4000 (the
; tune may lie there in the loaded file), and clears the offset, so the tune
; is copied once. The level files loaded later hold no tune.
;
; The tune's play routine runs once a frame from the main loop, after the
; game logic (so a slow frame of the tune delays only the next frame's
; preparation, which has time to spare), then the sound effects (sfx.inc).
; When the game misses a frame (the logic was not done at the flip), the flip
; interrupt plays them for it (music_miss), so the music keeps its speed when
; the game slows down. The next raster interrupt is a good 60 lines away then;
; the tune takes far less. The effects come after the music, so an effect wins
; voice 3 if the tune uses it too. A tune should leave voice 3 to the effects, keep to MUSIC_ADDR-MUSIC_END and zero page $F0-$FF, and be
; played once a frame (not by a timer).
; ---------------------------------------------------------------------------

g_minit         = GV_INIT       ; the tune's init and play routines;
g_mplay         = GV_PLAY       ; high byte of play 0: no tune

.pushseg
.segment "BSS"
m_on:       .res 1              ; a song is playing
m_skip:     .res 1              ; NTSC: frames until one is left out
m_miss:     .res 1              ; flip_irq: the game missed this frame
m_busy:     .res 1              ; the main loop is in music_frame
.popseg

; From level_init: if the level holds a tune, copy it into place.
music_load:
        lda level_data + LF_OFS_MUSIC
        ora level_data + LF_OFS_MUSIC + 1
        bne :+
        rts                     ; none: keep the one in memory
:       LV_PTR LF_OFS_MUSIC, lv_src
        lda #0
        sta level_data + LF_OFS_MUSIC   ; only once: the copy's source gets overwritten
        sta level_data + LF_OFS_MUSIC + 1
        sta g_mplay + 1         ; no tune until it is in place
        ldy #MS_LOAD            ; it must be made for MUSIC_ADDR ...
        lda (lv_src),y
        cmp #<MUSIC_ADDR
        bne @bad
        iny
        lda (lv_src),y
        cmp #>MUSIC_ADDR
        bne @bad
        ldy #MS_LEN + 1         ; ... and fit below MUSIC_END
        lda (lv_src),y
        tax                     ; whole pages
        cmp #>MUSIC_MAX
        bcc :+
        bne @bad
        dey
        lda (lv_src),y
        bne @bad
:       ldy #MS_LEN
        lda (lv_src),y
        sta lv_t                ; and the bytes after them
        ldy #MS_INIT + 3        ; init and play, for later
:       lda (lv_src),y
        pha
        dey
        cpy #MS_INIT - 1
        bne :-
        lda lv_src
        clc
        adc #MS_DATA
        sta lv_src
        bcc :+
        inc lv_src + 1
:       lda #<MUSIC_ADDR      ; copied from the end down: the map may come
        sta lv_dst              ; just before the tune, so the tune may
        txa                     ; overlap its own place (the editor
                                ; makes sure it starts below it: fit, levelio.js)
        clc
        adc #>MUSIC_ADDR
        sta lv_dst + 1
        txa
        clc
        adc lv_src + 1
        sta lv_src + 1
        ldy lv_t                ; the last part page
        beq @pages
@rest:  dey
        lda (lv_src),y
        sta (lv_dst),y
        tya
        bne @rest
@pages: txa
        beq @done
@page:  dec lv_src + 1
        dec lv_dst + 1
        ldy #0
@pb:    dey
        lda (lv_src),y
        sta (lv_dst),y
        tya
        bne @pb
        dex
        bne @page
@done:  ldx #0                  ; in place: init and play
:       pla
        sta g_minit,x
        inx
        cpx #4
        bne :-
@bad:   rts

; Start song A (1-255; 0: none, quiet).
music_start:
        pha
        jsr music_stop
        pla
        beq @no
        ldx g_mplay + 1
        beq @no                 ; the game has no tune
        sec
        sbc #1                  ; a .sid's init takes the song from 0
        jsr @init
        lda #1
        sta m_on
@no:    rts
@init:  jmp (g_minit)

; Stop the music: voices 1 and 2 and the filter quiet (voice 3 is left to the
; sound effects).
music_stop:
        lda #0
        sta m_on
        ldx #13
:       sta $d400,x
        dex
        bpl :-
        sta $d415
        sta $d416
        sta $d417
        lda #$0f                ; full volume, no filter
        sta $d418
        rts

.pushseg
.segment "LOWCODE"

; Once a frame, from the main loop: the music, then the sound effects. On
; NTSC (60 frames a second) every sixth frame is left out, so tunes and
; effects keep the speed they have on PAL.
music_main:
        inc m_busy
        jsr music_frame
        dec m_busy
        rts

; The end of flip_irq in a frame the game missed: the same, from the interrupt
; (unless it came while the main loop was playing: the tune can't be entered twice)
music_miss:
        lda #$ff                ; (acknowledged first: the next one may come meanwhile)
        sta $d019
        lda #0
        sta m_miss
        lda m_busy
        bne :+
        jsr music_frame
:       jmp irq_exit

music_frame:
        lda ntsc
        beq @on
        dec m_skip
        bpl @on
        lda #5
        sta m_skip
        rts
@on:    lda m_on
        beq :+
        jsr @play
:       jmp sfx_update
@play:  jmp (g_mplay)

.popseg
