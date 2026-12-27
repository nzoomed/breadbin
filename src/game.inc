; ---------------------------------------------------------------------------
; game.inc - the game around the levels: title, level complete, game over,
; and loading the next level from disk.
;
; States (gstate):
;   GS_PLAY   playing
;   GS_TITLE  level 1 runs without the player; the status bar shows the game's
;             name and PRESS FIRE in turn; fire starts the game
;   GS_DONE   level complete: everything stops for a moment, then the next level
;   GS_OVER   game over: the same, then the title
;   GS_END    the last level is complete: the same, then the title
;   GS_CONT   after GAME OVER in level 2 or later, if the game gives continues
;             (LFF_CONT) and some are left: the status bar counts down from 9;
;             fire starts the level again with new lives and no score, or at 0
;             it goes to the title
;
; Every level starts at setup (main.s), which sets the whole machine up again
; from the level block in memory. What has to survive that (lives, score,
; which level) is kept at GAME_VARS, which setup doesn't clear. Level n of a
; game of several is loaded from the disk the game came from, as "LEVEL nn",
; with the KERNAL's LOAD; a game of one level never needs the disk. A game on
; an EasyFlash cartridge (src/efboot.s starts it with $BA = CART_DEV) copies
; its levels from the cartridge instead.
; ---------------------------------------------------------------------------

GS_PLAY         = 0
GS_TITLE        = 1
GS_DONE         = 2
GS_OVER         = 3
GS_END          = 4
GS_CONT         = 5

WAIT_FRAMES     = 150           ; 3 seconds of a message before moving on
CONT_FRAMES     = 50            ; one step of the continue countdown

; EasyFlash cartridge (src/efboot.s, editor/js/crt.js)
CART_DEV        = $ff           ; g_dev: the game came from the cartridge
EF_BANK         = $de00         ; bank register (write only)
EF_CTRL         = $de02         ; control register
EF_KILL         = $04           ; cartridge off: RAM everywhere
EF_16K          = $07           ; 16K mode: ROML at $8000, ROMH at $A000
EF_DIR          = $8000         ; bank 0: the directory (cart_load)
EF_FILES        = 101           ; its entries: 0 the game, n level n, 100 the title picture's bitmap (picview.s)

; kept from level to level
g_dev           = GAME_VARS     ; the drive the game was loaded from
g_state         = GAME_VARS + 1 ; the state a level starts in
g_level         = GAME_VARS + 2 ; the level being played (1-99)
g_loaded        = GAME_VARS + 3 ; the level in memory ($FF: none)
g_lives         = GAME_VARS + 4
g_coins         = GAME_VARS + 5
g_score         = GAME_VARS + 6 ; 3 bytes
g_cont          = GAME_VARS + 9 ; continues used in this game
g_pic           = GV_PIC        ; the title picture started the song (m_on): it goes on

; From BASIC (SYS): note the drive, which level this is, and how to start.
game_start:
        sei
.ifndef AUTOPILOT
        jsr show_picture        ; first: the variables' place may hold part of it
        pha                     ; (1: the title picture is on the screen)
.endif
        lda $ba                 ; the drive the game was loaded from (8 if unknown)
        cmp #8
        bcs :+
        lda #8
:       sta g_dev
        lda level_data + LF_LEVEL_NUM
        sta g_level
        sta g_loaded
        lda #0
        sta g_cont
        sta g_mplay + 1         ; no tune yet (level_init copies the game's: music.inc)
        jsr new_game_vars
.ifdef AUTOPILOT
        lda #GS_PLAY
.else
        lda level_data + LF_FLAGS
        and #LFF_PLAY
        beq :+
        lda #GS_PLAY
        .byte $2c               ; (skip the next instruction)
:       lda #GS_TITLE
.endif
        sta g_state
        ldx #0
        stx g_pic
        stx GV_ASIDE            ; (music.inc: nothing set aside yet)
.ifndef AUTOPILOT
        pla
        beq :+
        jsr music_load          ; the tune into place, and the title song until fire
        lda level_data + LF_TITLE_SONG
        jsr PIC_VIEWER + 5
:
.endif
        ldx #0                  ; (the picture is gone: sky.inc's code to its place; below it
:       lda SKY_STAGE - (256 - SKY_ROOM),x ; nothing is made yet)
        sta GAME_VARS - 256,x
        lda COL_STAGE,x         ; and the colour runs' code (main.s, boot)
        sta __COLCODE_RUN__,x
        lda COL_STAGE + $100,x
        sta __COLCODE_RUN__ + $100,x
        lda COL_STAGE + $200,x
        sta __COLCODE_RUN__ + $200,x
        lda COL_STAGE + __COLCODE_SIZE__ - $100,x
        sta __COLCODE_RUN__ + __COLCODE_SIZE__ - $100,x
        inx
        bne :-
        jmp setup

new_game_vars:
        lda #3
        sta g_lives
        lda #0
        sta g_coins
        sta g_score
        sta g_score + 1
        sta g_score + 2
        rts

; Setup has finished (from setup, before the IRQs start)
game_resume:
        lda g_lives
        sta lives
        lda g_coins
        sta coins
        lda g_score
        sta score
        lda g_score + 1
        sta score + 1
        lda g_score + 2
        sta score + 2
        lda g_state
        sta gstate
        jsr hud_init
        lda gstate
        cmp #GS_TITLE
        bne :+
        lda g_pic               ; the title picture started the song: it goes on
        beq @song
        sta m_on
        lda #0
        sta g_pic
        jmp show_title
@song:  lda level_data + LF_TITLE_SONG
        jsr music_start
        jmp show_title
:       lda level_data + LF_SONG
        jmp music_start

; ---------------------------------------------------------------------------
; Each frame, by state: player and enemies, and what comes next.
game_logic:
        lda gstate
        bne @other
        jsr player_update
        jsr shots_update        ; (shots.inc)
        jsr enemies_update
        jsr goal_tick           ; (goals.inc)
.ifndef AUTOPILOT                       ; (the test run never finishes)
        lda goal_hit
        beq :+
        jmp level_done
:
.endif
        rts

@other: cmp #GS_TITLE
        bne @wait
        jsr enemies_update
        lda pal_tick            ; (game time: anim_tick did not move otherwise)
        beq @fire
        lda anim_tick           ; every 128 frames: the name, then PRESS FIRE
        and #$7f
        bne @fire
        lda anim_tick
        bmi :+
        jsr show_title
        jmp @fire
:       lda #<msg_press
        ldy #>msg_press
        ldx #1                  ; white
        jsr hud_message
@fire:  lda joy                 ; fire (or space): a new press starts the game
        and #$10
        beq @down
        lda #1
        sta fire_up
        rts
@down:  lda fire_up
        beq :+
        jmp game_begin
:       rts

@wait:  cmp #GS_CONT
        bne :+
        jmp cont_tick
:       lda pal_tick            ; game time: NTSC waits as long as PAL
        beq :+
        dec st_timer
        bne :+
        lda gstate
        cmp #GS_DONE
        bne @title
        ldx g_level             ; level complete: the next one
        inx
        txa
        ldx #GS_PLAY
        jmp goto_level
@title: jsr cont_ask            ; game over: a continue (then it doesn't return) ...
to_title:                       ; ... or, as after the end, back to the title
        lda #1
        ldx #GS_TITLE
        jmp goto_level
:       rts

show_title:
        lda #<(level_data + LF_TITLE)
        ldy #>(level_data + LF_TITLE)
        ldx #7                  ; yellow
        jmp hud_message

; ---------------------------------------------------------------------------
; The title picture (LF_OFS_PICTURE: a Koala picture, then its viewer,
; src/picview.s), shown when the game has loaded and before the first level is
; set up. The viewer is copied to PIC_VIEWER and shows the picture; then the
; tune is moved into place (music_load, as setup would: it may lie where the
; picture did, which the viewer has copied away by then; the map stays, as the
; picture is shown where it goes) and the title song starts, and the viewer
; waits for fire with the song playing. The editor makes sure the game file
; ends below PIC_END. Returns A = 1 if it shows one (Z clear), else 0.
; The picture is not kept: later the title is level 1 running, as without one.
show_picture:
        lda level_data + LF_FLAGS
        and #LFF_PLAY           ; (playing at once: none)
        bne @no
        lda level_data + LF_OFS_PICTURE
        ora level_data + LF_OFS_PICTURE + 1
        beq @no
        LV_PTR LF_OFS_PICTURE, lv_src
        ldx #<(PIC_VIEWER + 2)  ; show
        lda level_data + LF_FLAGS
        and #LFF_PICFILE
        beq :+
        lda lv_src              ; its bitmap a file of its own: the block holds the rest,
        sec                     ; so the picture as if it were all there
        sbc #<PIC_SCREEN
        sta lv_src
        lda lv_src + 1
        sbc #>PIC_SCREEN
        sta lv_src + 1
        ldx #<(PIC_VIEWER + 8)  ; load the bitmap, then show
:       stx @call + 1
        lda lv_src              ; the viewer, after the picture
        clc
        adc #<PIC_SIZE
        sta lv_dst
        lda lv_src + 1
        adc #>PIC_SIZE
        sta lv_dst + 1
        ldy #0
        lda (lv_dst),y
        cmp #'P'
        bne @no
        iny
        lda (lv_dst),y
        cmp #'V'
        bne @no
        lda #<PIC_VIEWER
        sta p0
        lda #>PIC_VIEWER
        sta p0 + 1
        ldx #>PIC_VIEWER_MAX
        ldy #0
:       lda (lv_dst),y
        sta (p0),y
        iny
        bne :-
        inc lv_dst + 1
        inc p0 + 1
        dex
        bne :-
        ldx lv_src
        ldy lv_src + 1
@call:  jmp PIC_VIEWER + 2      ; show it (or + 8, above): A = 1 if it did, else 0
@no:    lda #0
        rts

; Fire on the title: a new game on the level shown.
game_begin:
        jsr fresh_vars
        sta g_cont              ; (A = 0)
        sta invul
        jsr player_init
        jsr enemies_init
        lda #GS_PLAY
        sta gstate
        lda level_data + LF_SONG
        jsr music_start
        jmp hud_init

; Lives, coins and score of a new game (or a continue). Returns A = 0.
fresh_vars:
        lda #3
        sta lives
        lda #0
        sta coins
        sta score
        sta score + 1
        sta score + 2
        rts

level_done:
        jsr music_stop
        lda #0
        sta goal_hit
        lda g_level
        cmp level_data + LF_LEVEL_COUNT
        bcs @last
        lda #GS_DONE
        sta gstate
        lda #<msg_done
        ldy #>msg_done
        ldx #5                  ; green
        bne @show
@last:  lda #GS_END
        sta gstate
        lda #<msg_end
        ldy #>msg_end
        ldx #7                  ; yellow
        pha
        lda #SFX_GOAL           ; (both: the end too)
        jsr sfx_play
        pla
@show:  jsr hud_message
        lda #WAIT_FRAMES
        sta st_timer
        rts

; The last life is lost (from respawn)
game_over:
        jsr music_stop
        lda #GS_OVER
        sta gstate
        lda #SFX_OVER
        jsr sfx_play
        lda #<msg_over
        ldy #>msg_over
        ldx #10                 ; light red
        jsr hud_message
        lda #WAIT_FRAMES
        sta st_timer
        rts

; ---------------------------------------------------------------------------
; Continues. In HICODE and LOWCODE, where they cost a level no room.
.pushseg
.segment "HICODE"
; The message of a game over or the end has been up long enough (A = gstate). If a
; continue can be had, GS_CONT starts and this returns to game_logic's caller.
cont_ask:
        cmp #GS_OVER
        bne @no
        lda g_level             ; (level 1: the title does as well)
        cmp #2
        bcc @no
        lda level_data + LF_FLAGS
        and #LFF_CONT
        lsr a
        lsr a
        sec
        sbc g_cont              ; how many are left
        beq @no
        bcc @no
        pha
        lda #GS_CONT
        sta gstate
        lda #<msg_cont
        ldy #>msg_cont
        ldx #1                  ; white
        jsr hud_message
        pla
        ldx #CONT_LEFT
        jsr draw_glyph
        lda #CONT_FRAMES
        sta st_timer
        pla                     ; not back to game_logic
        pla
        lda #0
        sta fire_up             ; (a press that began before doesn't count)
@no:    rts

.segment "LOWCODE"
; Each frame of GS_CONT
cont_tick:
        lda joy
        and #$10
        beq @down
        sta fire_up
@time:  lda pal_tick            ; game time, as the other messages
        beq @r
        dec st_timer
        bne @r
        lda #CONT_FRAMES
        sta st_timer
        ldx #TITLE_LEN - 1
        ldy hud_g + TITLE_LEN - 1       ; the digit shown (glyphs 0-9)
        dey
        bmi @title
        tya
        jmp draw_glyph
@title: jmp to_title
@down:  lda fire_up
        beq @time
        inc g_cont
        jsr fresh_vars
        lda g_level             ; the same level: it is in memory
        ldx #GS_PLAY
        jmp goto_level
@r:     rts
.popseg

; ---------------------------------------------------------------------------
; Start level A in state X: keep what must survive, load the level if it
; isn't in memory, and set everything up again. Doesn't return.
goto_level:
        sta g_level
        stx g_state
        lda lives
        sta g_lives
        lda coins
        sta g_coins
        lda score
        sta g_score
        lda score + 1
        sta g_score + 1
        lda score + 2
        sta g_score + 2
        sei
        lda #0
        sta $d01a               ; no raster IRQs
        lda #$7f                ; and no timer NMIs
        sta $dd0d
        lda #0
        sta $d015               ; no sprites
        sta $d011               ; screen off: only the border shows while loading
        sta $d412               ; and voice 3 (sound effects) quiet
        jsr music_stop          ; and the music
        lda #$ff
        sta $d019
        lda g_level
        cmp g_loaded
        beq :+
        jsr load_level
:       jmp setup

; Load "LEVEL nn" (nn = g_level) from the game's drive to level_data with the
; KERNAL. Nothing can interrupt it: the raster and CIA interrupts are off. It
; tries 3 times; then the border turns red, and fire tries again.
load_level:
        lda g_level             ; the number as two digits
        ldx #'0'
@tens:  cmp #10
        bcc :+
        sbc #10
        inx
        bne @tens
:       stx lname + 6
        ora #'0'
        sta lname + 7
        jsr tune_keep           ; (the file may reach over the tune: music.inc)
@again: lda #3
        sta g_tries
@try:   lda #$ff
        sta g_loaded            ; until it has loaded, memory holds no good level
        lda g_dev
        cmp #CART_DEV
        bne @disk
        jsr cart_load
        jmp @check
@disk:  lda #$36                ; KERNAL and I/O in, BASIC out
        sta $01
        lda #0
        sta $90                 ; status
        sta $9d                 ; no messages (they would go to the screen)
        lda #$ff
        sta $91                 ; STOP key not pressed (no IRQ updates it now)
        lda #lname_end - lname
        ldx #<lname
        ldy #>lname
        jsr $ffbd               ; SETNAM
        lda #1
        ldx g_dev
        ldy #0                  ; secondary address 0: load to X/Y
        jsr $ffba               ; SETLFS
        lda #0
        ldx #<level_data
        ldy #>level_data
        jsr $ffd5               ; LOAD
        php
        lda #$35
        sta $01
        plp
        bcs @err
        lda $90
        and #$bf                ; (bit 6 is end of file: fine)
        bne @err
@check: lda level_data + LF_LEVEL_NUM
        cmp g_level
        bne @err
        sta g_loaded
        rts
@err:   dec g_tries
        bne @try
        lda #2                  ; red border: fire to try again
        sta $d020
:       jsr read_input          ; wait for fire to be let go ...
        lda joy
        and #$10
        beq :-
:       jsr read_input          ; ... and pressed
        lda joy
        and #$10
        bne :-
        lda #0
        sta $d020
        jmp @again

lname:  .byte "LEVEL 00"
lname_end:

; ---------------------------------------------------------------------------
; EasyFlash: copy level g_level from the cartridge to level_data. Bank 0 holds
; a directory at $8000 (EF_DIR: one table each of bank, address low, address
; high, length low and length high, EF_FILES entries, indexed by file: 0 the
; game, n level n, 100 the title picture's bitmap);
; the files follow from bank 1, 16 KB a bank ($8000-$BFFF in 16K mode), each
; running on into the next bank. A missing level has length 0 (load_level
; finds no level of the right number). Interrupts are off.
cart_load:
        lda #$37                ; the cartridge's ROM shows only with $01 = $37
        sta $01
        lda #0
        sta EF_BANK
        lda #EF_16K
        sta EF_CTRL
        ldx g_level
        lda EF_DIR,x
        sta ef_bank
        lda EF_DIR + EF_FILES,x
        sta lv_src
        lda EF_DIR + EF_FILES * 2,x
        sta lv_src + 1
        lda EF_DIR + EF_FILES * 3,x
        sta ef_len
        lda EF_DIR + EF_FILES * 4,x
        sta ef_len + 1
        lda ef_bank
        sta EF_BANK
        lda #<level_data
        sta lv_dst
        lda #>level_data
        sta lv_dst + 1
        ldy #0
@copy:  lda ef_len
        ora ef_len + 1
        beq @done
        lda (lv_src),y
        sta (lv_dst),y
        inc lv_dst
        bne :+
        inc lv_dst + 1
:       inc lv_src
        bne @count
        inc lv_src + 1
        lda lv_src + 1
        cmp #$c0                ; the end of the bank: on in the next
        bne @count
        lda #$80
        sta lv_src + 1
        inc ef_bank
        lda ef_bank
        sta EF_BANK
@count: lda ef_len
        bne :+
        dec ef_len + 1
:       dec ef_len
        jmp @copy
@done:  lda #EF_KILL            ; the cartridge out of sight again
        sta EF_CTRL
        lda #$35
        sta $01
        rts

.pushseg
.segment "BSS"
g_tries:    .res 1                      ; load_level: tries left before the red border
ef_bank:    .res 1
ef_len:     .res 2
.popseg
