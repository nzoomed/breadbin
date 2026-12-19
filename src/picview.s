; picview.s - the title picture's viewer. The editor puts it straight after the
; picture (a Koala picture, PIC_* in level_format.inc) in the game file's level
; block. When the game has loaded, the engine copies it to PIC_VIEWER and calls
; it before the first level is set up (show_picture in game.inc), so it may use
; memory the game fills only later. It calls no engine code and reads only the
; game variables at GAME_VARS (wait only), so it keeps working when the engine changes, and
; the engine itself carries none of this. Built by build.ps1 into
; editor/generated/picview.js.
;
;   PIC_VIEWER + 0  "PV" (the engine checks for it)
;   PIC_VIEWER + 2  show: X/Y = the picture. Copies it into VIC bank 2 (bitmap
;                   at PV_BITMAP, where the map goes later; screen at PV_SCREEN,
;                   in the map strips' memory; colour RAM), background and border its background colour, and
;                   shows it. Uses zero page $F0-$F3 (the tune's, not started yet).
;   PIC_VIEWER + 5  wait: A = the song to play (0: none). Starts it (if the
;                   game has a tune, GV_PLAY) and notes that in GV_PIC; then
;                   waits until fire (or space) is pressed, a new press, with
;                   the tune playing once a frame (on NTSC every sixth frame
;                   is left out, as in music.inc). Then the screen goes off.
;   PIC_VIEWER + 8  load: as show, but the picture's bitmap is a file of its own
;                   (LFF_PICFILE): X/Y = where the picture would start, with the
;                   rest of it from PIC_SCREEN on. With the screen off, loads the
;                   file TITLE from the game's drive ($BA) to PIC_FILE_AT, where it
;                   is shown, or on a cartridge ($BA = CART_DEV) copies its entry
;                   EF_TITLE, which the editor puts at the start of a bank. Then
;                   shows it, as show does. A = 1 if it did, 0 if there was none.

.include "engine.inc"

PV_BITMAP       = PIC_FILE_AT ; ($A000, not $E000: the engine's HICODE is there)
PV_SCREEN       = $8C00      ; (below the character ROM the VIC sees at $9000; only the picture's colours may reach it: show)
PV_D018         = ((PV_SCREEN & $3FFF) / $0400) << 4 | ((PV_BITMAP & $3FFF) / $0400)

SRC             = $f0
DST             = $f2

; the cartridge (as in game.inc, efboot.s and editor/js/crt.js)
CART_DEV        = $ff
EF_BANK         = $de00
EF_CTRL         = $de02
EF_KILL         = $04
EF_16K          = $07
EF_DIR          = $8000         ; bank 0: the directory, 5 tables of EF_FILES entries
EF_FILES        = 101
EF_TITLE        = 100

.segment "CODE"
        .byte "PV"
        jmp show
        jmp wait
        jmp load

load:   stx px
        sty py
        lda #0
        sta $d011               ; the screen off while it loads
        sta $d015
        lda $ba                 ; the game's drive
        cmp #CART_DEV
        beq cart
        cmp #8
        bcs :+
        lda #8                  ; (none noted: 8)
:       tax
        lda #$36                ; KERNAL and I/O in, BASIC out
        sta $01
        lda #0
        sta $90                 ; status
        sta $9d                 ; no messages
        lda #$ff
        sta $91                 ; STOP key not pressed
        lda #1
        ldy #1                  ; secondary address 1: to the file's own address
        jsr $ffba               ; SETLFS
        lda #tname_end - tname
        ldx #<tname
        ldy #>tname
        jsr $ffbd               ; SETNAM
        lda #0
        jsr $ffd5               ; LOAD
        sei                     ; (the KERNAL's serial code may have let interrupts in)
        lda #$35
        sta $01
        bcs none
        lda $90
        and #$bf                ; (bit 6 is end of file: fine)
        beq got
none:   lda #0
        rts
cart:   lda #$37                ; the cartridge's ROM shows only with $01 = $37
        sta $01
        lda #0
        sta EF_BANK
        lda #EF_16K
        sta EF_CTRL
        lda EF_DIR + EF_FILES + EF_TITLE
        sta SRC                 ; where it starts (the directory is in bank 0) ...
        lda EF_DIR + EF_FILES * 2 + EF_TITLE
        sta SRC + 1
        lda EF_DIR + EF_TITLE   ; ... and its bank (0: none)
        sta EF_BANK
        sta count
        beq :+
        lda #>PV_BITMAP
        ldx #>(PIC_SCREEN - PIC_BITMAP)
        ldy #<(PIC_SCREEN - PIC_BITMAP)
        jsr copy                ; (all in its bank)
:       lda #EF_KILL            ; the cartridge out of sight again
        sta EF_CTRL
        lda #$35
        sta $01
        lda count
        beq none
got:    ldx px
        ldy py
shown:  lda #0                  ; the bitmap is in place already
        .byte $2c              ; (bit: skips the lda #1)
show:   lda #1
        sta whole
        stx SRC
        sty SRC + 1
        lda #<nmi               ; RESTORE does nothing
        sta $fffa
        lda #>nmi
        sta $fffb
        lda #$35                ; RAM everywhere except I/O
        sta $01
        cld
        lda #0
        sta $d011               ; screen off while it is copied
        sta $d015
        sta $d01a
        lda whole
        beq :+
        lda #>PV_BITMAP
        ldx #>(PIC_SCREEN - PIC_BITMAP)
        ldy #<(PIC_SCREEN - PIC_BITMAP)
        jsr copy
        jmp :++
:       lda SRC                 ; (only past it)
        clc
        adc #<(PIC_SCREEN - PIC_BITMAP)
        sta SRC
        lda SRC + 1
        adc #>(PIC_SCREEN - PIC_BITMAP)
        sta SRC + 1
:
        lda SRC                 ; the screen last: the picture's colours may lie where it goes
        pha
        clc
        adc #<(PIC_COLOUR - PIC_SCREEN)
        sta SRC
        lda SRC + 1
        pha
        adc #>(PIC_COLOUR - PIC_SCREEN)
        sta SRC + 1
        lda #$d8               ; colour RAM: two cells a byte, the first in the low nibble
        sta DST + 1
        ldy #0
        sty DST
        lda #2
        sta count
        .assert PIC_BG - PIC_COLOUR = 500, error, "the colours are unpacked as 2 x 250 bytes"
unpack: ldx #250
:       ldy #0
        lda (SRC),y
        sta (DST),y             ; (colour RAM keeps the low nibble)
        lsr a
        lsr a
        lsr a
        lsr a
        iny
        sta (DST),y
        inc SRC
        bne :+
        inc SRC + 1
:       lda DST
        clc
        adc #2
        sta DST
        bcc :+
        inc DST + 1
:       dex
        bne :---
        dec count
        bne unpack
        ldy #0
        lda (SRC),y             ; the background, and the border the same
        sta $d020
        sta $d021
        pla
        sta SRC + 1
        pla
        sta SRC
        lda #>PV_SCREEN
        ldx #>(PIC_COLOUR - PIC_SCREEN)
        ldy #<(PIC_COLOUR - PIC_SCREEN)
        jsr copy
        .assert PIC_END - (PIC_SIZE - PIC_COLOUR) <= PV_SCREEN, error, "the screen would go over itself while it is copied"
        lda $dd02               ; VIC bank 2 ($8000-$BFFF)
        ora #$03
        sta $dd02
        lda $dd00
        and #$fc
        ora #$01
        sta $dd00
        lda #PV_D018
        sta $d018
        lda #$18                ; multicolour, 40 columns
        sta $d016
        lda #$3b                ; bitmap, screen on, 25 rows
        sta $d011
        lda #1                  ; (shown)
        rts

; Copy X pages and Y bytes from SRC to page A; SRC moves on past them.
copy:   sta DST + 1
        sty count
        ldy #0
        sty DST
cp_page:
        txa
        beq cp_rest
:       lda (SRC),y
        sta (DST),y
        iny
        bne :-
        inc SRC + 1
        inc DST + 1
        dex
        jmp cp_page
cp_rest:
        cpy count
        beq :+
        lda (SRC),y
        sta (DST),y
        iny
        bne cp_rest
:       tya
        clc
        adc SRC
        sta SRC
        bcc :+
        inc SRC + 1
:       rts

wait:   pha
        lda #0                  ; the sound chip quiet, full volume (as music_stop)
        ldx #$18
:       sta $d400,x
        dex
        bpl :-
        lda #$0f
        sta $d418
        pla                     ; the song: 0 none
        tax
        beq :+
        ldx GV_PLAY + 1         ; (0: the game has no tune)
        beq :+
        sec
        sbc #1                  ; a .sid's init takes the song from 0
        jsr init
        lda #1
        sta GV_PIC              ; playing: it goes on in the title (game.inc)
:       lda #0                  ; PAL or NTSC: the last raster line before the
        sta ntsc                ; count starts again is $137 on PAL, $106/$105 on NTSC
:       lda $d012
:       cmp $d012
        beq :-
        bmi :--
        cmp #$20
        bcs :+
        inc ntsc
:       lda #0
        sta up
        sta skip
frame:  lda #250                ; once a frame (line 250: PAL and NTSC)
:       cmp $d012
        bne :-
:       cmp $d012
        beq :-
        lda ntsc
        beq :+
        dec skip
        bpl :+
        lda #5
        sta skip
        bne input
:       lda GV_PIC
        beq input
        jsr tune
input:  lda #$ff                ; joystick 2 ...
        sta $dc00
        lda $dc00
        sta in
        lda #$7f                ; ... and space (row 7, column 4): fire is bit 4, 0 = pressed
        sta $dc00
        lda $dc01
        and in
        sta in
        lda #$ff
        sta $dc00
pv_fire:                        ; (tests stop here and set in)
        lda in
        and #$10
        beq down
        lda #1                  ; let go: a press from now on counts
        sta up
        bne frame
down:   lda up
        beq frame
        lda #0
        sta $d011               ; screen off: the engine sets up the title
        rts
tune:   jmp (GV_PLAY)
init:   jmp (GV_INIT)
nmi:    rti

ntsc:   .byte 0
skip:   .byte 0
up:     .byte 0
in:     .byte 0
count:  .byte 0
whole:  .byte 0
px:     .byte 0
py:     .byte 0
tname:  .byte "TITLE"
tname_end:
        .assert * - PIC_VIEWER <= PIC_VIEWER_MAX, error, "the viewer is too long"
