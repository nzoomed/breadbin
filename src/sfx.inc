; ---------------------------------------------------------------------------
; sfx.inc - sound effects on SID voice 3
;
; The level block holds one effect for each game event (SFX_* in
; level_format.inc), 12 bytes each (SF_*): a waveform, an envelope, a starting
; pitch that slides each frame, a pitch step at one frame (two-note sounds),
; and how long the note is held. The editor makes them from presets and
; sliders.
;
; sfx_play (game logic) asks for an effect; sfx_update (the main loop, once a
; frame, straight after the music: music.inc) plays it, writing all of voice
; 3 each frame, so it wins over a tune that uses voice 3 too. One effect plays at a time: a new one replaces the
; one playing unless that one is more important (sfx_pri: a higher SFX_*
; number, but the shot is the least important) and still held. Starting takes one frame of silence first, with the envelope
; at zero (a "hard restart"), so every effect starts with its full attack.
; ---------------------------------------------------------------------------

SFX_V           = $d400 + 14    ; voice 3

.pushseg
.segment "BSS3"
sfx_data:   .res 1 + SFX_MAX * SF_SIZE   ; the level's count byte and effects (BSS3: BSS is full)
.segment "BSS"
sfx_req:    .res 1              ; asked for: its importance, sfx_pri (0 = nothing) (main loop)
sfx_busy:   .res 1              ; held: its importance (0 = may be replaced) (IRQ)
sfx_act:    .res 1              ; an effect is sounding (its pitch still moves)
sfx_ofs:    .res 1              ; its offset in sfx_data
sfx_t:      .res 1              ; frames since it started ($ff: starts next frame)
sfx_end:    .res 1              ; the frame it stops moving
sfx_f:      .res 2              ; its pitch now
sfx_x:      .res 1
.popseg

sfx_count = sfx_data

; From level_init: take the effects, quiet the SID.
.segment "HICODE"
sfx_init:
        lda #0
        sta sfx_req
        sta sfx_busy
        sta sfx_act
        sta sfx_count
        ldx #$18
:       sta $d400,x
        dex
        bpl :-
        lda #$0f                ; full volume
        sta $d418
        lda level_data + LF_OFS_SOUNDS
        ora level_data + LF_OFS_SOUNDS + 1
        beq @none
        LV_PTR LF_OFS_SOUNDS, lv_src
        ldy #0
:       lda (lv_src),y
        sta sfx_data,y
        iny
        cpy #1 + SFX_MAX * SF_SIZE
        bne :-
        lda sfx_count
        cmp #SFX_MAX + 1
        bcc @none
        lda #SFX_MAX
        sta sfx_count
@none:  rts

.segment "CODE"

; Ask for the effect of event A (SFX_*). Keeps X and Y.
sfx_play:
        stx sfx_x
        cmp sfx_count
        bcs @no                 ; the level has no effect for it
        tax
        lda sfx_pri,x           ; its importance, 1-SFX_MAX
        tax
        cpx sfx_busy
        bcc @no                 ; something more important is held
        cpx sfx_req
        bcc @no                 ; something more important was asked for this frame
        stx sfx_req
@no:    ldx sfx_x
        rts

; Once a frame, from music_frame (uses A, X; not Y).
sfx_update:
        ldx sfx_req
        beq @run
        lda #0
        sta sfx_req
        stx sfx_busy
        lda sfx_ofstab - 1,x    ; the event's offset
        tax
        lda sfx_data + 1 + SF_WAVE,x
        beq @off                ; this event is silent in this game
        stx sfx_ofs
        lda #0                  ; hard restart: gate off, envelope to zero
        sta SFX_V + 4
        sta SFX_V + 5
        sta SFX_V + 6
        lda #$ff
        sta sfx_t
        sta sfx_act
        rts
@off:   lda #0
        sta sfx_busy
        rts

@run:   lda sfx_act
        bne :+
        rts
:       ldx sfx_ofs
        lda sfx_t
        cmp #$ff
        bne @going
        ; --- start: envelope, pitch, pulse width, gate on
        lda sfx_data + 1 + SF_AD,x
        sta SFX_V + 5
        lda sfx_data + 1 + SF_SR,x
        sta SFX_V + 6
        lda sfx_data + 1 + SF_FREQ,x
        sta sfx_f
        sta SFX_V + 0
        lda sfx_data + 1 + SF_FREQ + 1,x
        sta sfx_f + 1
        sta SFX_V + 1
        lda sfx_data + 1 + SF_PULSE,x   ; pulse width = value x 16
        asl a
        asl a
        asl a
        asl a
        sta SFX_V + 2
        lda sfx_data + 1 + SF_PULSE,x
        lsr a
        lsr a
        lsr a
        lsr a
        sta SFX_V + 3
        lda sfx_data + 1 + SF_WAVE,x
        ora #1
        sta SFX_V + 4
        lda sfx_data + 1 + SF_LEN,x     ; it moves on for 50 frames after the note ends
        clc
        adc #50
        bcc :+
        lda #$ff
:       sta sfx_end
        lda #0
        sta sfx_t
        rts

@going: inc sfx_t
        lda sfx_t
        cmp sfx_end
        bcc :+
        lda #0                  ; done
        sta sfx_act
        sta sfx_busy
        rts
:       cmp sfx_data + 1 + SF_LEN,x
        bne :+
        lda sfx_data + 1 + SF_WAVE,x    ; gate off: the release begins
        sta SFX_V + 4
        lda #0
        sta sfx_busy            ; anything may replace it now
        lda sfx_t
:       cmp sfx_data + 1 + SF_STEP_AT,x
        bne @slide
        lda sfx_f               ; the pitch step
        clc
        adc sfx_data + 1 + SF_STEP,x
        sta sfx_f
        lda sfx_f + 1
        adc sfx_data + 1 + SF_STEP + 1,x
        sta sfx_f + 1
@slide: lda sfx_data + 1 + SF_SLIDE + 1,x
        bmi @down
        lda sfx_f               ; up: stop at the top
        clc
        adc sfx_data + 1 + SF_SLIDE,x
        sta sfx_f
        lda sfx_f + 1
        adc sfx_data + 1 + SF_SLIDE + 1,x
        bcc @set
        lda #$ff
        sta sfx_f
        bne @set
@down:  lda sfx_f               ; down: stop at the bottom
        clc
        adc sfx_data + 1 + SF_SLIDE,x
        sta sfx_f
        lda sfx_f + 1
        adc sfx_data + 1 + SF_SLIDE + 1,x
        bcs @set
        lda #0
        sta sfx_f
@set:   sta sfx_f + 1
        sta SFX_V + 1
        lda sfx_f
        sta SFX_V + 0
        ; the rest of voice 3 again, in case the music wrote to it this frame
        lda sfx_data + 1 + SF_AD,x
        sta SFX_V + 5
        lda sfx_data + 1 + SF_SR,x
        sta SFX_V + 6
        lda sfx_data + 1 + SF_PULSE,x
        asl a
        asl a
        asl a
        asl a
        sta SFX_V + 2
        lda sfx_data + 1 + SF_PULSE,x
        lsr a
        lsr a
        lsr a
        lsr a
        sta SFX_V + 3
        lda sfx_t               ; gate on while the note is held
        cmp sfx_data + 1 + SF_LEN,x
        lda sfx_data + 1 + SF_WAVE,x
        bcs :+
        ora #1
:       sta SFX_V + 4
        rts

; each event's importance (sfx_req, sfx_busy), least first: shoot (frequent:
; it never holds off the stomp of the enemy it hits), jump, block, coin (a
; block's coin follows its bump), stomp, power-up, hurt, goal, game over.
; By event (SFX_*): its importance, 1-SFX_MAX
;                jump coin stomp hurt goal over shoot block power
sfx_pri:    .byte 2,   4,   5,    7,   8,   9,   1,    3,    6
; and, by importance - 1, where that event's effect is
sfx_ofstab: .byte SFX_SHOOT * SF_SIZE, SFX_JUMP * SF_SIZE, SFX_BLOCK * SF_SIZE
            .byte SFX_COIN * SF_SIZE, SFX_STOMP * SF_SIZE, SFX_POWER * SF_SIZE
            .byte SFX_HURT * SF_SIZE, SFX_GOAL * SF_SIZE, SFX_OVER * SF_SIZE
.assert SFX_MAX = 9 .and SFX_SHOOT = 6 .and SFX_BLOCK = 7 .and SFX_POWER = 8, error, "sfx_pri and sfx_ofstab need updating"
