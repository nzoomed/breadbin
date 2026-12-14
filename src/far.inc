; ---------------------------------------------------------------------------
; far.inc - scenery that is further away (format 10, LF_FAR and LF_MOON_*)
;
; A far ridge moves at half the camera's speed. It is one tile high and repeats
; every 6 tiles: characters 1-24 of the level (1-12 its upper half, 13-24 the
; lower), in single pixels. The map shows them like any others; as the camera
; moves, their pixels are rotated the same way by half as much, so that on the
; screen the ridge stays behind. Only lines 4-12 of the 16 are rotated (the
; level keeps the others empty or full), about 14 raster lines of time for each
; pixel. far_frame runs straight after the flip, when the beam is in the border, and
; moves the ridge to where it belongs on the screen being shown.
;
; A moon (or a sun) that doesn't move at all from side to side is a sprite, the last of the
; frames after the tune (XS_MOON), drawn in the level's first room only.
; ---------------------------------------------------------------------------

FAR_CHARS   = 12                ; characters in a row of the ridge
FAR_BASE    = CHARSET + 8       ; character 1
FAR_JUMP    = 5                 ; further than this in a frame: the camera jumped, so any place will do

.pushseg
.segment "BSS3"
far_at:     .res 1              ; half the camera's column (low byte) the ridge is drawn for
far_n:      .res 1

.segment "FARCODE"
far_frame:
        lda level_data + LF_FAR
        beq @done
        lda camx + 1
        lsr a
        lda camx
        ror a
        tax
        sec
        sbc far_at
        beq @done
        stx far_at
        sta far_n
        bmi @left
        cmp #FAR_JUMP
        bcs @done
@r:     ldx #FAR_CHARS * 8 + 4  ; one pixel to the right: the lower half's lines 4-0 ...
        jsr far_right
        ldx #7                  ; ... and the upper half's 7-4
        jsr far_right
        dec far_n
        bne @r
@done:  rts
@left:  cmp #256 - FAR_JUMP + 1
        bcc @done
@l:     ldx #FAR_CHARS * 8 + 4
        jsr far_left
        ldx #7
        jsr far_left
        inc far_n
        bne @l
        rts

; Lines of a row of the ridge, from line X up to line 0 or 4, round by a pixel
far_right:
@line:  lda FAR_BASE + (FAR_CHARS - 1) * 8,x
        lsr a
.repeat FAR_CHARS, i
        ror FAR_BASE + i * 8,x
.endrepeat
        dex
        cpx #FAR_CHARS * 8 - 1
        beq :+
        cpx #3
        bne @line
:        rts
far_left:
@line:  lda FAR_BASE,x
        asl a
.repeat FAR_CHARS, i
        rol FAR_BASE + (FAR_CHARS - 1 - i) * 8,x
.endrepeat
        dex
        cpx #FAR_CHARS * 8 - 1
        beq :+
        cpx #3
        bne @line
:        rts

.segment "EXCODE"
; After the other sprites (the one to leave out, if there are too many)
draw_moon:
        ldx level_data + LF_MOON_X
        beq @no
        lda cx_min              ; not in a room inside
        ora cx_min + 1
        ora camy + 1
        bne @no
        lda level_data + LF_MOON_Y
        sec
        sbc camy
        bcc @no
        sta mv_y
        stx mv_xl
        lda #0
        sta mv_xh
        lda level_data + LF_XSPR
        beq @no
        clc
        adc #XS_MOON
        sta mv_ptr
        lda #1                  ; white
        sta mv_col
        jmp mux_add
@no:    rts
.popseg
