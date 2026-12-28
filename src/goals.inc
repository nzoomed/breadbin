; ---------------------------------------------------------------------------
; goals.inc - checkpoints, and goals locked until the enemies near them are
; beaten (format 9: a goal cell's ATTR_GIVES bits)
;
; A cell with ATTR_GOAL and no other item bits finishes the level when the
; player touches it, as always. With GOAL_CHECK it is a checkpoint: touched, or jumped over (cp_under),
; its tile becomes where the player starts again after losing a life (standing
; on the bottom of the tile), if it is further right than where it would start
; now, with the pickup sound and a message, and its colour turns yellow (cp_light). Checkpoint tiles
; one on top of another are one checkpoint: all light up, and the player starts at the lowest. With GOAL_LOCKED it finishes the level only once
; every enemy that starts within GOAL_NEAR pixels of it (left or right) is
; beaten for the last time: squashed, shot, or fallen out (ob_st 2); until then a touch plays the
; block sound and the status bar says how many are left for a second. Enemies come
; back with a life lost.
;
; In LOWCODE (copied to $0400 at the start: c64.cfg).
; ---------------------------------------------------------------------------

.pushseg
.segment "BSS3"
gl_d:       .res 2              ; an enemy's start x - the goal's
gl_n:       .res 1              ; enemies left to beat
gl_msg:     .res 1              ; frames the locked goal's message stays (0: none)
.popseg

.pushseg
.segment "LOWCODE"

; With GOAL_KEY (alone, or with GOAL_LOCKED) it also needs the key: without it
; the same sound, and the status bar says so. Only enemies of the goal's room
; count (doors.inc).
;
; The player touches a goal cell (coin_at, player.inc): cattr its behaviour,
; cidx/cidxh its column, ridx its row
goal_touch:
        lda cattr
        and #ATTR_GIVES
        bne :+
@goal:  lda #ATTR_GOAL          ; the level is complete (game.inc)
        sta goal_hit
@no:    rts
:       cmp #GOAL_CHECK
        bne :+
        jmp cp_touch
:       ldx gl_msg              ; just told: look again when it is about to go
        cpx #GL_AGAIN
        bcs @no
        asl a                   ; GOAL_KEY to the carry, GOAL_LOCKED to bit 7
        bcc @count
        tay
        lda key_on
        bne :+
        lda #<msg_key
        ldy #>msg_key
        ldx #SFX_BLOCK
        jmp gl_say
:       tya
        bpl @goal
@count:
        lda #0
        sta gl_n
        lda cidx                ; the cell's x in pixels: column x 8
        jsr gl_x8
        ldx ob_n
        beq @goal
@each:  lda ob_st - 1,x         ; beaten (gone until a life is lost)?
        cmp #2
        bcs @next
        lda ob_xl - 1,x         ; in another room?
        cmp camx_min
        lda ob_xh - 1,x
        sbc camx_min + 1
        bcc @next
        lda px_max
        cmp ob_xl - 1,x
        lda px_max + 1
        sbc ob_xh - 1,x
        bcc @next
        lda ob_xl - 1,x         ; near: start x - goal x + GOAL_NEAR in 0 .. 2 x GOAL_NEAR - 1
        sec
        sbc t16
        sta gl_d
        lda ob_xh - 1,x
        sbc t16 + 1
        sta gl_d + 1
        lda gl_d
        clc
        adc #<GOAL_NEAR
        tay
        lda gl_d + 1
        adc #>GOAL_NEAR
        cmp #>(2 * GOAL_NEAR)
        bcc @left
        bne @next
        cpy #<(2 * GOAL_NEAR)
        bcs @next
@left:  jsr gl_add
@next:  dex
        bne @each
        lda gl_n
        bne :+
        jmp @goal
:       lda #<msg_locked
        ldy #>msg_locked
        ldx #SFX_BLOCK
        jsr gl_say
        lda gl_n                ; how many, in two digits
        ldx #0
:       cmp #10
        bcc :+
        sbc #10                 ; (carry set)
        inx
        bne :-                  ; (always)
:       pha
        txa
        beq :+                  ; (no leading 0)
        ldx #GL_SLOT
        jsr draw_glyph
:       pla
        ldx #GL_SLOT + 1
        jmp draw_glyph

; The key (GIVE_KEY, collect_coin)
take_key:
        lda #1
        sta key_on
        lda #<msg_taken
        ldy #>msg_taken
        ldx #SFX_POWER
        ; fall through

; Message A/Y in the status bar for a second, in yellow, with sound X when it is new
gl_say: sta msg_ptr
        sty msg_ptr + 1
        lda gl_msg
        bne :+
        txa
        jsr sfx_play
:       lda #GL_SHOW
        sta gl_msg
        lda msg_ptr
        ldy msg_ptr + 1
        ldx #7
        jmp hud_message

; Every frame while playing (game_logic): the message goes after a while
goal_tick:
        lda gl_msg
        beq :+
        dec gl_msg
        bne :+
        jmp hud_init            ; the status bar again
:       rts

msg_locked: MSG "LOCKED -    TO BEAT"
msg_key:    MSG "LOCKED - FIND THE KEY"
msg_taken:  MSG "YOU HAVE THE KEY"
GL_SLOT     = 9                 ; where its number goes
GL_SHOW     = 64                ; frames it stays after the last touch
GL_AGAIN    = 16                ; still touched with fewer left: counted and shown again

; The player touches a checkpoint (cell cidx, cidxh, ridx)
.pushseg
.segment "CODE"
cp_touch:
        lda cidx                ; its tile's x: (column & $fe) x 8
        and #$fe
        jsr gl_x8
        lda lv_start_x          ; further right than the start now?
        cmp t16
        lda lv_start_x + 1
        sbc t16 + 1
        bcc :+
        rts
:       lda t16
        sta lv_start_x
        lda t16 + 1
        sta lv_start_x + 1
@down:  lda ridx                ; the lowest of its tiles
        ora #1
        sta ridx
        inc ridx
        jsr cp_at
        beq @down
        dec ridx
        lda ridx                ; y: the bottom of that tile - PL_H
        clc
        adc #1
        sta t16
        lda #0
        asl t16
        rol a
        asl t16
        rol a
        asl t16
        rol a
        sta t16 + 1
        lda t16
        sec
        sbc #PL_H
        sta lv_start_y
        lda t16 + 1
        sbc #0
        sta lv_start_y + 1
        jsr enemies_keep        ; whoever is beaten stays so (enemies.inc)
@light: jsr cp_light            ; that tile, and those on top of it
        lda ridx
        sec
        sbc #2
        bcc :+
        sta ridx
        jsr cp_at
        beq @light
:       lda #<msg_check
        ldy #>msg_check
        ldx #SFX_POWER
        jmp gl_say

; Z set if the cell (cidx, ridx) is a checkpoint's; cattr its behaviour
cp_at:  ldy ridx
        ldx cidx
        jsr get_attr
        sta cattr
        and #ATTR_GOAL | ATTR_GIVES
        cmp #ATTR_GOAL | GOAL_CHECK
        rts

; In the air (check_coins, player.inc): a checkpoint further down counts too, so that nobody jumps
; over one without noticing. Down to the first solid ground, through platforms; only on even columns (a tile has one).
cp_under:
        lda cidx
        lsr a
        bcs @done
        lda #PL_H - 5
        jsr py_row
        sta ridx
@each:  jsr cp_at
        beq @touch
        lda cattr
        and #ATTR_SOLID
        bne @done
        inc ridx
        lda ridx
        cmp map_ch
        bcc @each
@done:  rts
@touch: jmp cp_touch

msg_check:  MSG "CHECKPOINT"
.popseg

; A checkpoint's tile (cell cidx, cidxh, ridx) lights up: it takes the colour CP_LIT, now
; and whenever its columns are filled again (TK_LIT in the taken list: bk_restore, blocks.inc)
.pushseg
.segment "CODE"
cp_light:
        lda cidx
        and #$fe
        sta sc_col
        lda cidxh
        sta sc_colh
        lda ridx
        and #$fe
        ora #TK_LIT
        sta sc_row
        lda #0
        jsr stream_take
        lda sc_row
        and #TK_ROW
        sta sc_row
        jsr @col
        inc sc_col
@col:   jsr @cell
        inc sc_row
        jsr @cell
        dec sc_row
        rts
@cell:  ldy sc_row              ; the cell as it is, in the new colour
        lda maprow_lo,y
        sta gptr
        sta gptr2
        lda maprow_hi,y
        clc
        adc colmap_hi
        sta gptr2 + 1
        lda maprow_hi,y
        ora #>CHARMAP
        sta gptr + 1
        lda sc_col
        and #RING_COLS - 1
        tay
        lda (gptr),y
        sta sc_char
        lda (gptr2),y
        and #8                  ; (multicolour stays so)
        ora #CP_LIT
        sta sc_colour
        jmp set_cell
.popseg

; Enemy X - 1 of the list is to be beaten, as often as it still comes back: 99 at most
.pushseg
.segment "CODE"
gl_add: lda ob_t - 1,x          ; (what the player rides on doesn't count)
        and #OB_TYPE
        tay
        lda et_beh,y
        cmp #EB_RIDE
        beq gl_no
        lda ob_t - 1,x
        and #$1c
        lsr a
        lsr a
        sec
        adc gl_n
        cmp #100
        bcc :+
        lda #99
:       sta gl_n
gl_no:  rts
.popseg

; t16 = (A + 256 x cidxh) x 8
gl_x8:  sta t16
        lda cidxh
        asl t16
        rol a
        asl t16
        rol a
        asl t16
        rol a
        sta t16 + 1
        rts

.popseg
