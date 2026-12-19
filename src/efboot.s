; efboot.s - the start of a game on an EasyFlash cartridge (see editor/js/crt.js).
; Built by build.ps1 into editor/generated/efboot.js: 16 KB, bank 0's two
; chips, ROML ($8000) then ROMH ($E000 at reset). The editor writes the
; directory into the first 505 bytes (EF_DIR, src/game.inc) and the files from
; bank 1 on.
;
; At reset the EasyFlash is in Ultimax mode: ROMH at $E000 (its reset vector
; starts the game), ROML at $8000, and little RAM. The code goes on in ROML,
; switches to 16K mode (the KERNAL back at $E000) and sets the machine up as
; the KERNAL does at reset. Then it copies the game file to $0801 from the
; cartridge, with a loop in the cassette buffer (switching banks hides the
; cartridge's own code), switches the cartridge off, and starts the game as
; if it had been loaded and RUN: $01 = $37, interrupts on, $BA = $FF (the
; game then copies its levels from the cartridge).

EF_BANK = $de00
EF_CTRL = $de02
EF_KILL = $04
EF_16K  = $07
EF_DIR  = $8000
EF_FILES = 101              ; the directory's entries (as in src/game.inc)
CART_DEV = $ff

SRC     = $fb
DST     = $fd
LEN     = $f9
BANK    = $f8
COPY    = $0340             ; the copy loop runs here
ENTRY   = $080d             ; SYS 2061: the engine's start

.segment "ROML"
        .res 512, $00           ; the directory (filled in by the editor)

start:  lda #EF_16K
        sta EF_CTRL             ; ROML stays; the KERNAL replaces ROMH at $E000
        ldx #0
        stx $d016
        jsr $ff84               ; IOINIT
        jsr $ff87               ; RAMTAS
        jsr $ff8a               ; RESTOR
        jsr $ff81               ; CINT
        sei

        ldx #copy_end - copy_start
@dep:   lda copy_start - 1,x
        sta COPY - 1,x
        dex
        bne @dep

        lda EF_DIR              ; file 0, the game
        sta BANK
        lda EF_DIR + EF_FILES
        sta SRC
        lda EF_DIR + EF_FILES * 2
        sta SRC + 1
        lda EF_DIR + EF_FILES * 3
        sta LEN
        lda EF_DIR + EF_FILES * 4
        sta LEN + 1
        lda #<$0801
        sta DST
        lda #>$0801
        sta DST + 1
        jmp COPY

copy_start:
.org COPY
        lda BANK
        sta EF_BANK
        ldy #0
@copy:  lda LEN
        ora LEN + 1
        beq @done
        lda (SRC),y
        sta (DST),y
        inc DST
        bne :+
        inc DST + 1
:       inc SRC
        bne @count
        inc SRC + 1
        lda SRC + 1
        cmp #$c0                ; the end of the bank: on in the next
        bne @count
        lda #$80
        sta SRC + 1
        inc BANK
        lda BANK
        sta EF_BANK
@count: lda LEN
        bne :+
        dec LEN + 1
:       dec LEN
        jmp @copy
@done:  lda #EF_KILL
        sta EF_CTRL
        lda #CART_DEV
        sta $ba
        lda #$37
        sta $01
        cli
        jmp ENTRY
.reloc
copy_end:

.segment "ROMH"
reset:  sei
        ldx #$ff
        txs
        cld
        lda #8
        sta $d016
@wait:  sta $0100,x             ; RAM needs a moment after power-on
        dex
        bne @wait
        jmp start               ; ROML is visible in Ultimax mode too
nmi:    rti

.segment "VECTORS"
        .word nmi, reset, nmi
