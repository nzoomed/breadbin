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
;
; Every level starts at setup (main.s), which sets the whole machine up again
; from the level block in memory. What has to survive that (lives, score,
; which level) is kept at GAME_VARS, which setup doesn't clear. Level n of a
; game of several is loaded from the disk the game came from, as "LEVEL nn",
; with the KERNAL's LOAD; a game of one level never needs the disk.
; ---------------------------------------------------------------------------

GS_PLAY         = 0
GS_TITLE        = 1
GS_DONE         = 2
GS_OVER         = 3
GS_END          = 4

WAIT_FRAMES     = 150           ; 3 seconds of a message before moving on

; kept from level to level
g_dev           = GAME_VARS     ; the drive the game was loaded from
g_state         = GAME_VARS + 1 ; the state a level starts in
g_level         = GAME_VARS + 2 ; the level being played (1-99)
g_loaded        = GAME_VARS + 3 ; the level in memory ($FF: none)
g_lives         = GAME_VARS + 4
g_coins         = GAME_VARS + 5
g_score         = GAME_VARS + 6 ; 3 bytes
g_tries         = GAME_VARS + 9 ; load_level: tries left before the red border

; From BASIC (SYS): note the drive, which level this is, and how to start.
game_start:
        sei
        lda $ba                 ; the drive the game was loaded from (8 if unknown)
        cmp #8
        bcs :+
        lda #8
:       sta g_dev
        lda level_data + LF_LEVEL_NUM
        sta g_level
        sta g_loaded
        lda #0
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
        lda level_data + LF_TITLE_SONG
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
        jsr enemies_update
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

@wait:  dec st_timer
        bne :+
        lda gstate
        cmp #GS_DONE
        bne @title
        ldx g_level             ; level complete: the next one
        inx
        txa
        ldx #GS_PLAY
        jmp goto_level
@title: jsr new_game_vars       ; game over or the end: back to the title
        lda #1
        ldx #GS_TITLE
        jmp goto_level
:       rts

show_title:
        lda #<(level_data + LF_TITLE)
        ldy #>(level_data + LF_TITLE)
        ldx #7                  ; yellow
        jmp hud_message

; Fire on the title: a new game on the level shown.
game_begin:
        lda #3
        sta lives
        lda #0
        sta coins
        sta score
        sta score + 1
        sta score + 2
        sta invul
        jsr player_init
        jsr enemies_init
        lda #GS_PLAY
        sta gstate
        lda level_data + LF_SONG
        jsr music_start
        jmp hud_init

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
@again: lda #3
        sta g_tries
@try:   lda #$ff
        sta g_loaded            ; until it has loaded, memory holds no good level
        lda #$36                ; KERNAL and I/O in, BASIC out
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
        lda level_data + LF_LEVEL_NUM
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
