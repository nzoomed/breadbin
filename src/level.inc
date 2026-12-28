; ---------------------------------------------------------------------------
; level.inc - read the level block that follows the engine (level_data)
;
; level_init checks the header, then copies what the engine needs into its
; working places: colours, physics, enemy types and character behaviour into
; BSS; characters and sprite frames into VIC memory. The map is expanded
; later by stream.inc, and the object list is read by enemies_init.
; ---------------------------------------------------------------------------

.pushseg
.segment "BSS"
char_attr:  .res 256            ; ATTR_* bits for each character
.segment "BSS4"
et_beh:     .res MAX_ETYPES     ; enemy types (see level_format.inc)
et_flags:   .res MAX_ETYPES
et_speed:   .res MAX_ETYPES
et_col:     .res MAX_ETYPES
et_score:   .res MAX_ETYPES
et_srl:     .res MAX_ETYPES     ; a move's step (1/256 px, 3 bytes) facing right ...
et_srh:     .res MAX_ETYPES
et_sre:     .res MAX_ETYPES
et_sll:     .res MAX_ETYPES     ; ... and facing left (e_walk_step)
et_slh:     .res MAX_ETYPES
et_sle:     .res MAX_ETYPES
phys:       .res PH_SIZE        ; player physics, PH_* offsets
ph_negmax:  .res 2              ; -top running speed
lv_border:  .res 1
lv_player_col: .res 1
lv_coin_char:  .res 1
lv_coin_col:   .res 1
lv_start_x: .res 2              ; player start, pixels (top-left of the hitbox)
lv_start_y: .res 2
; the map size (from the header)
map_cw:     .res 2              ; width in characters
map_ch:     .res 1              ; height in characters
cx_max:     .res 2              ; the last coarse camera position (characters)
cy_max:     .res 1
camx_max:   .res 2              ; and in pixels
camy_max:   .res 2
camx_min:   .res 2              ; (a room's left end: doors.inc sets the x limits)
cx_min:     .res 2
px_max:     .res 2              ; the player's rightmost X (its hitbox ends at the edge)
py_out:     .res 2              ; below this Y the player or an enemy has fallen out
map_px:     .res 2              ; the map's width in pixels
; enemy movement (speed_init: PAL values, or scaled for NTSC)
e_grav2:    .res 1              ; gravity a move (enemies move every 2nd frame)
e_max_fall: .res 1
e_hop_vel:  .res 1
e_hop_t:    .res 1              ; moves between hops
e_squash_t: .res 1              ; moves a squashed enemy stays
e_bob_step: .res 1              ; flyer bob phase a move (32 steps of 8)
.segment "BSS"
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

.segment "HICODE"                       ; (setup only: under the KERNAL ROM)
level_init:
        ; --- the block must start with "LVL" and our format version
        ldx #3
@magic: lda level_data,x
        cmp lv_magic,x
        beq :+
        jmp @bad
:       dex
        bpl @magic

        ; --- first, before anything is written above $4000: the map and the tune
        jsr level_move
        jmp @size
@bad1:  jmp @bad
        ; --- the map size: MAP_MIN_W-MAP_MAX_W x MAP_MIN_H-MAP_MAX_H tiles
@size:
        lda level_data + LF_MAP_WH
        cmp #>MAP_MAX_W
        beq @wtop
        bcs @bad1
        cmp #0
        bne @wok
        lda level_data + LF_MAP_W
        cmp #MAP_MIN_W
        bcc @bad1
        bcs @wok
@wtop:  lda level_data + LF_MAP_W
        cmp #<MAP_MAX_W + 1
        bcs @bad1
@wok:   lda level_data + LF_MAP_W   ; map_cw = width x 2 (the x limits: room_set)
        asl a
        sta map_cw
        lda level_data + LF_MAP_WH
        rol a
        sta map_cw + 1
        lda level_data + LF_MAP_H
        cmp #MAP_MIN_H
        bcc @bad1
        cmp #MAP_MAX_H + 1
        bcs @bad1
        asl a
        sta map_ch
        sec
        sbc #SCR_ROWS
        sta cy_max
        lda cy_max              ; camy_max = cy_max * 8
        ldy #0
        ldx #camy_max - camx_max
        jsr lim_x8
        lda map_ch
        ldy #0
        ldx #py_out - camx_max
        jsr lim_x8
        lda map_cw
        ldy map_cw + 1
        ldx #map_px - camx_max
        jsr lim_x8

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

        ; --- player start: x = column * 16, y = (row + 1) * 16 - PL_H
        lda level_data + LF_START_XH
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
        jsr speed_init          ; NTSC: per-frame values for 60 frames a second
        lda #0
        sec
        sbc ph_max_run
        sta ph_negmax
        lda #0
        sbc ph_max_run + 1
        sta ph_negmax + 1

        ; --- character behaviour (256 bytes)
        ldy #LF_OFS_ATTR
        jsr high_ptr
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
        ldy #LF_OFS_TILES       ; (high)
        jsr high_ptr
        lda lv_src
        sta lv_tiles
        lda lv_src + 1
        sta lv_tiles + 1
        LV_PTR LF_OFS_OBJECTS, lv_obj
        jsr sfx_init            ; sound effects (sfx.inc)
        lda ntsc                ; NTSC: enemy speeds x 5/6 (after the copy above)
        beq @done
        lda #5
        ldy #6
        jsr md_set
        ldx #MAX_ETYPES - 1
:       lda et_speed,x
        jsr muldiv8
        sta et_speed,x
        dex
        bpl :-
@done:  ldx #MAX_ETYPES - 1     ; each type's step a move, facing right and left
@step:  lda et_speed,x
        jsr vel_to_t16          ; (keeps X)
        lda t16
        sta et_srl,x
        lda t16+1
        sta et_srh,x
        lda eext
        sta et_sre,x
        lda #0
        sec
        sbc et_speed,x
        jsr vel_to_t16
        lda t16
        sta et_sll,x
        lda t16+1
        sta et_slh,x
        lda eext
        sta et_sle,x
        dex
        bpl @step
        rts

@bad:   lda #2                  ; not a level block, a newer format or a map of a size it can't play: red border, stop
        sta $d020
        jmp @bad

lv_magic: .byte "LVL", LF_VERSION

; The packed map to MAPDATA (stream.inc reads it there), then the tune
; (music.inc): both may lie above $4000 in the loaded file, so they are moved
; before anything else is written there. Everything from the map to the tune
; goes to MAPDATA in one piece: after the map the characters, their behaviour
; and the sprites, which setup copies on from there (high_ptr), so they take
; no room below $4000. Only once for each load (LFF_MOVED; music_load clears
; the tune's offset): when a level starts again without loading (GAME OVER on
; level 1), the screens have overwritten what lay above $4000, but what is at
; MAPDATA is still good.
.pushseg
.segment "LOWCODE"                      ; (HICODE is full)
level_move:
        jsr strip_layout        ; (where it goes depends on the map's height)
        lda level_data + LF_FLAGS
        bmi @moved
        ora #LFF_MOVED
        sta level_data + LF_FLAGS
        LV_PTR LF_OFS_MAP, lv_src
        lda mapdata
        sta lv_dst
        lda mapdata + 1
        sta lv_dst + 1
        ldy #0                  ; map_max bytes: all that can be there
        ldx map_max + 1
@mpage: lda (lv_src),y
        sta (lv_dst),y
        iny
        bne @mpage
        inc lv_src + 1
        inc lv_dst + 1
        dex
        bne @mpage
@mrest: cpy map_max            ; (none when it is whole pages)
        beq @moved
        lda (lv_src),y
        sta (lv_dst),y
        iny
        bne @mrest
@moved: jmp tune_back           ; (music.inc: then music_load)

; lv_src = where a (high) section (header offset Y) is now: after the map in the
; block, at MAPDATA + its offset from the map; before it, still in place (the
; editor puts some there when the room at MAPDATA is full). Keeps X.
high_ptr:
        lda level_data,y
        sec
        sbc level_data + LF_OFS_MAP
        sta lv_src
        lda level_data + 1,y
        sbc level_data + LF_OFS_MAP + 1
        sta lv_src + 1
        bcs :+
        lda level_data,y        ; before the map
        adc #<level_data        ; (the carry is clear)
        sta lv_src
        lda level_data + 1,y
        adc #>level_data
        sta lv_src + 1
        rts
:       lda lv_src
        clc
        adc mapdata
        sta lv_src
        lda lv_src + 1
        adc mapdata + 1
        sta lv_src + 1
        rts
.popseg

.pushseg
.segment "BSS"
colmap_hi:  .res 1              ; the colour map strip's first page (strip_layout)
mapdata:    .res 2              ; where the packed map and the (high) sections are
map_max:    .res 2              ; how many bytes they may take there
mp_ofs:     .res 2              ; mapdata + MP_OFS: the offsets of the map's columns
.segment "CODE"

; The map strips, then the packed map, for the level's height (LF_MAP_H tiles): the
; character strip at CHARMAP, the colour strip from the next page, each RING_STRIDE x 2
; bytes for a row of tiles; the packed map straight after them, to MAP_TOP. A low level
; leaves its map, characters and sprites more room.
strip_layout:
        lda #0
        sta mapdata
        tay                     ; (Y: the strip's size, high byte)
        ldx level_data + LF_MAP_H
@m:     lda mapdata
        clc
        adc #RING_STRIDE * 2
        sta mapdata
        bcc :+
        iny
:       dex
        bne @m
        cmp #1                  ; (carry set: part of a page more)
        tya
        adc #>CHARMAP
        sta colmap_hi
        sty mapdata + 1
        adc mapdata + 1         ; (the carry is clear)
        sta mapdata + 1
        lda mapdata
        clc
        adc #MP_OFS
        sta mp_ofs
        lda mapdata + 1
        adc #0
        sta mp_ofs + 1
        lda #<MAP_TOP
        sec
        sbc mapdata
        sta map_max
        lda #>MAP_TOP
        sbc mapdata + 1
        sta map_max + 1
        rts

; lv_ids: the map's column numbers, after its NCOLS x 2 bytes of offsets (stream_init)
map_ids:
        lda mapdata
        sta lvl
        lda mapdata + 1
        sta lvl + 1
        ldy #MP_NCOLS
        lda (lvl),y
        asl a
        sta lv_ids
        lda #0
        rol a
        sta lv_ids + 1
        lda (lvl),y
        bne :+
        lda #2                  ; (0 = 256)
        sta lv_ids + 1
:       lda lv_ids
        clc
        adc mp_ofs
        sta lv_ids
        lda lv_ids + 1
        adc mp_ofs + 1
        sta lv_ids + 1
        rts
.popseg


; ---------------------------------------------------------------------------
; Speeds and timers count frames, and NTSC shows 60 frames a second, not 50.
; There: speeds x 5/6, accelerations x 25/36, frame counts x 6/5. Gravity is a
; small whole number, so rounding it changes jump heights: the jump, short-jump
; and stomp-bounce speeds are scaled by (25 g + 36 g') / 60 g instead (g the
; PAL gravity, g' the NTSC one), which keeps jumps within a few percent of
; their PAL height. Timers kept by the main loop (blinking, animations, the
; game-flow waits) count only game time instead (pal_tick, main.s).
md_v    = p0                    ; muldiv: value (16-bit)
md_mul  = p1                    ; multiplier (16-bit)
md_div  = q0                    ; divisor (16-bit, below 32768)
md_p    = src                   ; product, then quotient (24-bit: src, src+1, dst)
md_rem  = q1
md_gpal = gptr2                 ; the PAL gravity

speed_init:
        ldx #5
        lda ntsc
        beq :+
        ldx #11
:       ldy #5
:       lda e_speeds,x
        sta e_grav2,y
        dex
        dey
        bpl :-
        lda ntsc
        bne :+
        rts
:       lda ph_gravity
        sta md_gpal
        lda ph_gravity+1
        sta md_gpal+1
        lda #25                 ; accelerations x 25/36
        ldy #36
        jsr md_set
        ldx #PH_ACCEL
        jsr ph_muldiv
        ldx #PH_FRICTION
        jsr ph_muldiv
        ldx #PH_GRAVITY
        jsr ph_muldiv
        lda #5                  ; top speeds x 5/6
        ldy #6
        jsr md_set
        ldx #PH_MAX_RUN
        jsr ph_muldiv
        ldx #PH_MAX_FALL
        jsr ph_muldiv
        lda md_gpal+1           ; jumps: x (25 g + 36 g') / 60 g, for a gravity
        bne @jumps              ; of 1-255 (else x 5/6, still set)
        lda md_gpal
        beq @jumps
        lda #0
        sta t16
        sta t16+1
        lda md_gpal
        ldy #60
        jsr add_times
        lda t16
        sta md_div
        lda t16+1
        sta md_div+1
        lda #0
        sta t16
        sta t16+1
        lda md_gpal
        ldy #25
        jsr add_times
        lda ph_gravity          ; g' (below 256 too)
        ldy #36
        jsr add_times
        lda t16
        sta md_mul
        lda t16+1
        sta md_mul+1
@jumps: ldx #PH_JUMP_VEL
        jsr ph_muldiv
        ldx #PH_JUMP_CUT
        jsr ph_muldiv
        ldx #PH_STOMP_BOUNCE
        jsr ph_muldiv
        lda #6                  ; frame counts x 6/5
        ldy #5
        jsr md_set
        lda ph_coyote
        jsr muldiv8
        sta ph_coyote
        lda ph_jumpbuf
        jsr muldiv8
        sta ph_jumpbuf
        rts                     ; (level_init scales the enemy speeds later)

; enemy movement: gravity a move, top falling speed, hop speed, moves between
; hops, moves a squashed enemy stays, flyer bob step. PAL, then NTSC.
e_speeds:
        .byte E_GRAVITY * 2, E_MAX_FALL, <E_HOP_VEL, E_HOP_FRAMES / 2, SQUASH_FRAMES / 2, 8
        .byte (E_GRAVITY * 2 * 25 + 18) / 36, (E_MAX_FALL * 5 + 3) / 6
        .byte <(-((-E_HOP_VEL * 5 + 3) / 6)), (E_HOP_FRAMES * 6 / 5 + 1) / 2
        .byte (SQUASH_FRAMES * 6 + 5) / 10, 7

; md_mul = A, md_div = Y
md_set:
        sta md_mul
        sty md_div
        lda #0
        sta md_mul+1
        sta md_div+1
        rts

; t16 += A x Y (Y at least 1)
add_times:
        sta tmp
:       lda t16
        clc
        adc tmp
        sta t16
        bcc :+
        inc t16+1
:       dey
        bne :--
        rts

; phys+X (signed 16-bit) x md_mul / md_div, rounded. Keeps X.
ph_muldiv:
        lda phys,x
        sta md_v
        lda phys+1,x
        sta md_v+1
        php
        bpl :+
        lda #0
        sec
        sbc md_v
        sta md_v
        lda #0
        sbc md_v+1
        sta md_v+1
:       jsr muldiv
        plp
        bpl :+
        lda #0
        sec
        sbc md_p
        sta md_p
        lda #0
        sbc md_p+1
        sta md_p+1
:       lda md_p
        sta phys,x
        lda md_p+1
        sta phys+1,x
        rts

; A x md_mul / md_div, rounded, at most 255. Keeps X.
muldiv8:
        sta md_v
        lda #0
        sta md_v+1
        jsr muldiv
        lda md_p+1
        ora md_p+2
        beq :+
        lda #$ff
        rts
:       lda md_p
        rts

; md_p = (md_v x md_mul + md_div / 2) / md_div (unsigned; the product must fit
; in 24 bits). Keeps X.
muldiv:
        lda #0
        sta md_p
        sta md_p+1
        sta md_p+2
        lda md_mul              ; the multiplier, shifted out bit by bit
        sta md_rem
        lda md_mul+1
        sta md_rem+1
        lda #0
        sta tmp2                ; md_v's third byte as it is shifted up
        ldy #16
@mul:   lsr md_rem+1
        ror md_rem
        bcc :+
        lda md_p
        clc
        adc md_v
        sta md_p
        lda md_p+1
        adc md_v+1
        sta md_p+1
        lda md_p+2
        adc tmp2
        sta md_p+2
:       asl md_v
        rol md_v+1
        rol tmp2
        dey
        bne @mul
        lda md_div+1            ; + md_div / 2: rounded
        lsr a
        sta tmp2
        lda md_div
        ror a
        clc
        adc md_p
        sta md_p
        lda tmp2
        adc md_p+1
        sta md_p+1
        bcc :+
        inc md_p+2
:       lda #0                  ; divide: 24 steps of shift and subtract
        sta md_rem
        sta md_rem+1
        ldy #24
@div:   asl md_p
        rol md_p+1
        rol md_p+2
        rol md_rem
        rol md_rem+1
        lda md_rem
        sec
        sbc md_div
        sta tmp2
        lda md_rem+1
        sbc md_div+1
        bcc :+
        sta md_rem+1
        lda tmp2
        sta md_rem
        inc md_p
:       dey
        bne @div
        rts
.segment "CODE"
