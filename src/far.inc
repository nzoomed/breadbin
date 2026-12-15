; ---------------------------------------------------------------------------
; far.inc - scenery that is further away (format 10, LF_FAR)
;
; FAR_RIDGE: two layers that repeat every 6 tiles, in single pixels:
;   characters 1-24   a ridge one tile high (1-12 its upper half, 13-24 the lower)
; that moves at half the camera's speed on the screen
;   characters 25-36  mountains one character high, behind it, at a quarter (their
;                     pixels go along with the camera by three quarters)
; The map shows them like any others; as the camera moves, their pixels are
; rotated the same way by less, so that on the screen they stay behind. Of the
; ridge's 16 lines only 2-12 are rotated (the level keeps the others empty or
; full): about 17 raster lines of time for each pixel, the mountains 12.
; far_frame runs straight after the flip, when the beam is in the border, and
; moves them to where they belong on the screen being shown.
;
; FAR_SKY: the rows of characters above LF_SKY_ROW stand still from side to side.
; They always show the map strips' places 0-39 (so the level repeats its sky
; every 64 columns), and a step sideways leaves them alone in the back buffer
; and in colour RAM, which saves time. The scroll register changes
; with the background colour (sky_nmi), in LF_SKY_ROW. Not in rooms.
; ---------------------------------------------------------------------------

FAR_CHARS   = 12                ; characters in a row of a layer
FAR_BASE    = CHARSET + 8       ; character 1
FAR_JUMP    = 6                 ; further than this in a frame: the camera jumped, so any place will do
SKY_D016    = $17               ; the still sky's scroll register (multicolour, 38 columns)

far_stop    = tmp
far_n       = tmp2

.pushseg
.segment "BSS3"
far_at:     .res 2              ; where each layer is drawn (low byte of the camera's column / 2, x 3 / 4)
far_l:      .res 1              ; the layer: 0 the ridge, 1 the mountains
sky_lim:    .res 1              ; the map's rows above this one stand still (0: none)
sky_cy:     .res 2              ; the top row each screen's sky is drawn for ($FF: draw it), by
                                ; the value of `front` while that screen is the back buffer

.segment "EXCODE"
far_frame:
        lda level_data + LF_FAR
        lsr a
        bcc far_rts
        lda camx + 1
        lsr a
        sta tmp
        lda camx
        ror a
        pha
        lsr tmp
        ror a
        eor #$ff                ; camx - camx / 4
        sec
        adc camx
        ldx #1
        jsr far_layer
        pla
        ldx #0
; Move layer X to place A
far_layer:
        stx far_l
        tay
        sec
        sbc far_at,x
        sta far_n
        tya
        sta far_at,x
        lda far_n
        beq far_rts
        clc
        adc #FAR_JUMP
        cmp #FAR_JUMP * 2 + 1
        bcs far_rts
        jmp far_move
far_rts:
        rts

.segment "CODE"
; At a new place (the start, a respawn, a door): does the sky stand still here, is there a band?
sky_still:
        lda level_data + LF_BAND_ROW
        ldx cx_min
        bne :+
        ldx cx_min + 1
        beq :++
:       lda #0
:       sta sky_band
        ldx #0
        lda level_data + LF_FAR
        and #FAR_SKY
        beq @set
        lda cx_min
        ora cx_min + 1
        bne @set
        ldx level_data + LF_SKY_ROW
@set:   stx sky_lim
        lda #$ff
        sta sky_camy + 1        ; (sky.inc: the colours worked out again)
        sta sky_cy
        sta sky_cy + 1
        rts

.segment "EXCODE"
; The first row to draw in the back buffer for prep_cy: the still ones may be there already
sky_first:
        ldx front
        lda sky_lim
        sec
        sbc prep_cy
        bcc @draw
        tay
        lda prep_cy
        cmp sky_cy,x
        bne @draw
        tya
        rts
@draw:  lda #$ff                ; (until it is shown: commit)
        sta sky_cy,x
        lda #0
        rts

.segment "FARCODE"
; Move layer far_l by far_n pixels (right if positive)
far_move:
@one:   ldx #FAR_CHARS * 16 + 7
        ldy #FAR_CHARS * 16 - 1
        lda far_l
        bne @last
        ldx #FAR_CHARS * 8 + 4  ; the ridge: the lower half's lines 4-0 ...
        ldy #FAR_CHARS * 8 - 1
        jsr @lines
        ldx #7                  ; ... and the upper half's 7-2
        ldy #1
@last:  jsr @lines
        lda far_n
        bmi @inc
        dec far_n
        bne @one
        rts
@inc:   inc far_n
        bne @one
        rts

; Lines X to Y + 1 of a row of characters, round by a pixel
@lines: sty far_stop
        lda far_n
        bmi @left
@r:     lda FAR_BASE + (FAR_CHARS - 1) * 8,x
        lsr a
.repeat FAR_CHARS, i
        ror FAR_BASE + i * 8,x
.endrepeat
        dex
        cpx far_stop
        bne @r
        rts
@left:  lda FAR_BASE,x
        asl a
.repeat FAR_CHARS, i
        rol FAR_BASE + (FAR_CHARS - 1 - i) * 8,x
.endrepeat
        dex
        cpx far_stop
        bne @left
        rts
.popseg
