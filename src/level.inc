; ---------------------------------------------------------------------------
; level.inc - read the level block that follows the engine (level_data)
;
; level_init checks the header, then copies what the engine needs into its
; working places: colours, physics, enemy types and character behaviour into
; BSS; characters and sprite frames into VIC memory. The map is expanded
; later by expand_level, and the object list is read by enemies_init.
; ---------------------------------------------------------------------------

.pushseg
.segment "BSS"
char_attr:  .res 256            ; ATTR_* bits for each character
et_beh:     .res MAX_ETYPES     ; enemy types (see level_format.inc)
et_flags:   .res MAX_ETYPES
et_speed:   .res MAX_ETYPES
et_col:     .res MAX_ETYPES
et_score:   .res MAX_ETYPES
phys:       .res PH_SIZE        ; player physics, PH_* offsets
ph_negmax:  .res 2              ; -top running speed
lv_border:  .res 1
lv_player_col: .res 1
lv_coin_char:  .res 1
lv_coin_col:   .res 1
lv_start_x: .res 2              ; player start, pixels (top-left of the hitbox)
lv_start_y: .res 2
.popseg

ph_accel    = phys + PH_ACCEL
ph_friction = phys + PH_FRICTION
ph_max_run  = phys + PH_MAX_RUN
ph_gravity  = phys + PH_GRAVITY
ph_jump_vel = phys + PH_JUMP_VEL
ph_jump_cut = phys + PH_JUMP_CUT
ph_max_fall = phys + PH_MAX_FALL
ph_stomp    = phys + PH_STOMP_BOUNCE
ph_coyote   = phys + PH_COYOTE
ph_jumpbuf  = phys + PH_JUMPBUF

level_init:
        ; --- the block must start with "LVL" and our format version
        ldx #3
@magic: lda level_data,x
        cmp lv_magic,x
        beq :+
        jmp @bad
:       dex
        bpl @magic

        jsr music_load          ; first: the tune may lie above $4000 (music.inc)

        ; --- colours
        lda level_data + LF_BORDER
        sta lv_border
        sta $d020
        lda level_data + LF_BG
        sta $d021
        lda level_data + LF_MC1
        sta $d022
        lda level_data + LF_MC2
        sta $d023
        lda level_data + LF_SPR_MC1
        sta $d025
        lda level_data + LF_SPR_MC2
        sta $d026
        lda level_data + LF_PLAYER_COL
        sta lv_player_col
        lda level_data + LF_COIN_CHAR
        sta lv_coin_char
        lda level_data + LF_COIN_COLOUR
        sta lv_coin_col

        ; --- player start: x = column * 16, y = (row + 1) * 16 - PL_H
        lda #0
        sta lv_start_x + 1
        lda level_data + LF_START_X
        ldx #4
:       asl a
        rol lv_start_x + 1
        dex
        bne :-
        sta lv_start_x
        lda #0
        sta lv_start_y + 1
        lda level_data + LF_START_Y
        clc
        adc #1
        ldx #4
:       asl a
        rol lv_start_y + 1
        dex
        bne :-
        sec
        sbc #PL_H
        sta lv_start_y
        bcs :+
        dec lv_start_y + 1
:
        ; --- physics
        LV_PTR LF_OFS_PHYSICS, lv_src
        ldy #PH_SIZE - 1
:       lda (lv_src),y
        sta phys,y
        dey
        bpl :-
        lda #0
        sec
        sbc ph_max_run
        sta ph_negmax
        lda #0
        sbc ph_max_run + 1
        sta ph_negmax + 1

        ; --- character behaviour (256 bytes)
        LV_PTR LF_OFS_ATTR, lv_src
        ldy #0
:       lda (lv_src),y
        sta char_attr,y
        iny
        bne :-

        ; --- enemy types: 5 tables of NUM_ETYPES bytes
        LV_PTR LF_OFS_ETYPES, lv_src
        lda #<et_beh
        sta lv_dst
        lda #>et_beh
        sta lv_dst + 1
        lda #5
        sta lv_t
@etab:  ldy #0
@etyp:  cpy level_data + LF_NUM_ETYPES
        bcs @enext
        lda (lv_src),y
        sta (lv_dst),y
        iny
        bne @etyp
@enext: lda lv_src              ; next source table: NUM_ETYPES further
        clc
        adc level_data + LF_NUM_ETYPES
        sta lv_src
        bcc :+
        inc lv_src + 1
:       lda lv_dst              ; next destination table: MAX_ETYPES further
        clc
        adc #MAX_ETYPES
        sta lv_dst
        bcc :+
        inc lv_dst + 1
:       dec lv_t
        bne @etab

        ; --- pointers kept for later: tiles, map, objects
        LV_PTR LF_OFS_TILES, lv_tiles
        LV_PTR LF_OFS_MAP, lv_map
        LV_PTR LF_OFS_OBJECTS, lv_obj
        jsr sfx_init            ; sound effects (sfx.inc)
        rts

@bad:   lda #2                  ; not a level block (or a newer format): red border, stop
        sta $d020
        jmp @bad

lv_magic: .byte "LVL", LF_VERSION
