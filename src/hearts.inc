; ---------------------------------------------------------------------------
; hearts.inc - hearts and ammunition (format 9)
;
; A level with a hearts section (LF_OFS_HEALTH) gives the player hl_hearts
; hearts in each life: a hit by an enemy or a cell with ATTR_HURT takes one (the player bounces up and
; blinks for a moment, as after losing a life), the last one takes a life.
; Falling out of the map still takes a life at once. A heart pickup gives one
; back, up to hl_hearts.
;
; With hl_amax (the most shots carried) not 0, shots are counted: each one
; takes one, and with none left fire does nothing; an ammunition pickup gives
; hl_apick, up to hl_amax. The player starts each life and level with hl_ammo.
; The numbers of shots are BCD, as the status bar shows them (hud.inc). A level
; without the section: a hit takes a life, shots are unlimited.
; ---------------------------------------------------------------------------

.pushseg
.segment "BSS3"
hl_on:      .res 1              ; the level has hearts and ammunition
hl_hearts:  .res 1              ; HL_HEARTS ... (in that order: health_init)
hl_ammo:    .res 1              ; HL_AMMO
hl_amax:    .res 1              ; HL_AMMO_MAX (0: unlimited)
hl_apick:   .res 1              ; HL_AMMO_PICK
hearts:     .res 1              ; hearts left (0 without the section)
ammo:       .res 1              ; shots left (BCD)
hz_hit:     .res 1              ; the player touches a cell that hurts (coin_at, player.inc)
.pushseg
.segment "BSS3"                  ; (0 at the start of a level)
cp_ammo:    .res 1              ;   at the last checkpoint (enemies_keep)
.popseg
.popseg

.pushseg
.segment "HLCODE"             ; (copied to $C080 at the start: main.s, boot)

; A new life or level (player_init): every heart, and the shots to start with
hearts_fill:
        lda hl_hearts
        sta hearts
        lda hl_ammo             ; (or as many as at the last checkpoint)
        cmp cp_ammo
        bcs :+
        lda cp_ammo
:       sta ammo
        rts

; An enemy hit the player (enemies.inc): a heart, or with the last one a life
player_hit:
        lda hearts
        cmp #2
        bcs :+
        jmp respawn
:       dec hearts
        lda #SFX_HURT
        jsr sfx_play
        lda #INVUL_FRAMES
        sta invul
        lda ph_stomp            ; a bounce, away from it
        sta pvy
        lda ph_stomp + 1
        sta pvy + 1
        bne hl_dirty            ; (always: the bounce is upwards)

; A heart pickup (give_item, blocks.inc)
give_heart:
        lda hearts
        cmp hl_hearts
        bcs hl_done
        inc hearts
        bcc hl_dirty            ; (always)

; An ammunition pickup: hl_apick more shots, up to hl_amax
give_ammo:
        sed
        lda ammo
        clc
        adc hl_apick
        bcs :+                  ; past 99
        cmp hl_amax
        bcc :++
:       lda hl_amax
:       sta ammo
        cld
hl_dirty:
        lda #1
        sta hud_dirty
hl_done:
        rts

; A shot is about to be fired (sh_new, shots.inc): carry clear if it may be,
; and then one shot fewer
ammo_take:
        lda hl_amax
        beq @ok                 ; (carry clear: unlimited)
        lda ammo
        cmp #1                  ; none left: carry clear ... set it to say no
        bcc @no
        sed
        sbc #1                  ; (carry set)
        sta ammo
        cld
        jsr hl_dirty
@ok:    clc
        rts
@no:    sec
        rts

.popseg

.pushseg
.segment "EXCODE"
; After the cells the player touches (player_update): one with ATTR_HURT is like an enemy's touch
hz_check:
        lda hz_hit
        beq @no
        lda #0
        sta hz_hit
.ifndef AUTOPILOT                       ; (test runs walk through)
        lda invul
        bne @no
        jmp player_hit
.endif
@no:    rts

; The player touches a coin or pickup, cattr its behaviour (collect_coin): carry
; set if it is a heart and none is missing, or ammunition and there is the most already
no_need:
        lda cattr
        and #ATTR_GIVES
        cmp #GIVE_HEART
        beq @heart
        cmp #GIVE_AMMO
        bne @no
        lda ammo
        cmp hl_amax
        rts
@heart: lda hearts
        cmp hl_hearts
        rts
@no:    clc
        rts
.popseg

.pushseg
.segment "HICODE"
; At the start of a level (setup): the section, or none (BSS3 is cleared: all zero)
health_init:
        lda level_data + LF_OFS_HEALTH
        ora level_data + LF_OFS_HEALTH + 1
        beq @none
        LV_PTR LF_OFS_HEALTH, lv_src
        ldy #HL_SIZE - 1
:       lda (lv_src),y
        sta hl_hearts,y
        dey
        bpl :-
        inc hl_on
@none:  rts
.popseg
.assert HL_HEARTS = 0 .and HL_AMMO = 1 .and HL_AMMO_MAX = 2 .and HL_AMMO_PICK = 3, error, "health_init copies HL_* in this order"
