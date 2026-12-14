; ---------------------------------------------------------------------------
; doors.inc - doors and rooms (format 10)
;
; A level's map can be divided into rooms, side by side: the doors section
; (DR_*, level_format.inc) lists the first column of each room after the
; first. The player and the camera stay in the room the player is in
; (room_set: cx_min, cx_max, camx_min, camx_max, px_max), so what is stored
; after the end of the street can't be walked to or seen from it.
;
; A door joins two tiles: a press of up while the player stands in one of
; them puts the player in the other, the same way round. The camera jumps
; there (camera_reset, as after losing a life), and the enemies around it are
; placed, those beaten before left out. What was taken and beaten stays so,
; as anywhere else in the level. A level without the section is one room.
;
; The key (a pickup, GIVE_KEY) opens the goals that need it (goals.inc). It is
; kept until the end of the level, also when a life is lost.
; ---------------------------------------------------------------------------

.pushseg
.segment "BSS3"
key_on:     .res 1              ; the player has the key (stream_init clears it)
dr_up:      .res 1              ; up at the last look: 0 pressed
dr_col:     .res 2              ; where the player stands: its tile's left column, in characters
dr_row:     .res 1              ; ... and row, in tiles
dr_i:       .res 1
dr_y:       .res 1
.popseg

.segment "CODE"
; Once a frame, before the player moves: carry set if the player went through
; a door (nothing more to do this frame: the map around it comes later).
door_try:
        lda joy
        and #$01
        cmp dr_up
        sta dr_up
        beq @no
        cmp #0                  ; a new press, standing on something
        bne @no
        lda on_ground
        beq @no
        lda level_data + LF_OFS_DOORS
        ora level_data + LF_OFS_DOORS + 1
        bne @look
@no:    clc
        rts
@look:  LV_PTR LF_OFS_DOORS, gptr
        lda px                  ; the tile under the player's middle
        clc
        adc #PL_W / 2
        sta t16
        lda px + 1
        adc #0
        sta t16 + 1
        jsr shr3
        and #$fe
        sta dr_col
        lda t16 + 1
        lsr a
        lsr a
        lsr a
        sta dr_col + 1
        lda py                  ; ... and its feet
        clc
        adc #PL_H - 1
        sta t16
        lda py + 1
        adc #0
        sta t16 + 1
        jsr shr3
        lsr a
        sta dr_row
        ldy #DR_NROOMS          ; past the rooms: the doors
        lda (gptr),y
        asl a
        adc #DR_NROOMS + 1
        tay
        lda (gptr),y            ; twice their number: the tiles to look at
        beq @no
        sta dr_i
        iny
@end:   sty dr_y
        lda (gptr),y
        cmp dr_col
        bne @next
        iny
        lda (gptr),y
        cmp dr_col + 1
        bne @next
        iny
        lda (gptr),y
        cmp dr_row
        beq @go
@next:  lda dr_y
        clc
        adc #DR_END
        tay
        dec dr_i
        bne @end
        clc
        rts

@go:    lda dr_i                ; the door's other tile: after this one, or before it
        lsr a
        lda dr_y
        bcs :+
        adc #2 * DR_END + 1     ; (and 4 less, with the carry clear: 3 more)
:       sbc #DR_END             ; (carry set: 3 less)
        tay
        lda (gptr),y
        sta t16
        iny
        lda (gptr),y
        sta cidxh
        iny
        lda (gptr),y
        pha
        lda t16
        jsr gl_x8               ; t16 = its x
        lda t16
        ora #(16 - PL_W) / 2
        sta px
        lda t16 + 1
        sta px + 1
        pla
        jsr tile_px             ; its y: the player stands on the bottom of it
        sec
        sbc #PL_H - 16
        sta py
        lda et
        sbc #0
        sta py + 1
        jsr player_still
        lda #1
        sta jump_prev           ; (up is held: not a jump)
        sta cam_reset
        jsr enemies_room
        lda #SFX_BLOCK
        jsr sfx_play
        sec
        rts

; The limits of the room the player is in, from px
.pushseg
.segment "HICODE"
room_set:
        lda #0
        sta cx_min
        sta cx_min + 1
        lda map_cw
        sta cx_max
        lda map_cw + 1
        sta cx_max + 1
        lda level_data + LF_OFS_DOORS
        ora level_data + LF_OFS_DOORS + 1
        beq @lim
        LV_PTR LF_OFS_DOORS, gptr
        ldy #DR_NROOMS
        lda (gptr),y
        sta tmp
        beq @lim
        lda px                  ; the player's column
        sta t16
        lda px + 1
        sta t16 + 1
        jsr shr3
        sta t16
        lsr t16 + 1
        lsr t16 + 1
        lsr t16 + 1
@room:  iny                     ; right of where the next room starts?
        lda t16
        cmp (gptr),y
        iny
        lda t16 + 1
        sbc (gptr),y
        bcc @right
        lda (gptr),y
        sta cx_min + 1
        dey
        lda (gptr),y
        sta cx_min
        iny
        dec tmp
        bne @room
        beq @lim
@right: lda (gptr),y
        sta cx_max + 1
        dey
        lda (gptr),y
        sta cx_max
@lim:   lda level_data + LF_COIN_CHAR    ; what a taken coin leaves: the level's character,
        ldx level_data + LF_COIN_COLOUR
        ldy cx_min
        bne :+
        ldy cx_min + 1
        beq @coin
:       ldy #DR_COLOUR          ; or the other rooms'
        lda (gptr),y
        tax
        dey
        lda (gptr),y
@coin:  sta lv_coin_char
        stx lv_coin_col
        lda cx_max              ; px_max = the room's right end - PL_W
        ldy cx_max + 1
        ldx #px_max - camx_max
        jsr lim_x8
        lda px_max
        sec
        sbc #PL_W
        sta px_max
        bcs :+
        dec px_max + 1
:       lda cx_max              ; the last camera position: a screen before it
        sec
        sbc #SCR_COLS
        sta cx_max
        bcs :+
        dec cx_max + 1
:       ldy cx_max + 1
        ldx #camx_max - camx_max
        jsr lim_x8
        lda cx_min
        ldy cx_min + 1
        ldx #camx_min - camx_max
        jmp lim_x8

.segment "LOWCODE"                      ; (HICODE is full)
; (Y:A) x 8 to camx_max + X (2 bytes)
lim_x8: sta camx_max,x
        tya
        sta camx_max + 1,x
        asl camx_max,x
        rol camx_max + 1,x
        asl camx_max,x
        rol camx_max + 1,x
        asl camx_max,x
        rol camx_max + 1,x
        rts
.popseg
