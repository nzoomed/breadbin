; unpack.s - the start of a packed game (see editor/js/pack.js for the format:
; bits and bytes in one stream, lengths and distances in Elias gamma code).
; The editor puts the packed bytes after this and fills in the parameters at the end.
;   10 SYS2061: copy the unpacker to $0334 (by the cassette buffer), move the packed
;   bytes to the top of memory (ending at $FFFF), unpack them to $0801 and start the
;   game with $01 = $37 and interrupts on, as if it had been loaded unpacked.
; Built by build.ps1 into editor/generated/unpack.js.

SRC     = $fb               ; next packed byte
DST     = $fd               ; next byte to unpack
CP      = $f9               ; where a copy comes from
BITS    = $02               ; the bits not read yet, and a 1 after them
VAL     = $22               ; a number read (gamma): a count or a length (2 bytes)
OFS     = $24               ; the distance of the last copy - 1 (2 bytes)
DEP     = $0334             ; the unpacker runs here ($0334-$03FF: 204 bytes the KERNAL leaves free)

.segment "LOADADDR"
        .word $0801

.segment "CODE"
basic:  .word @end
        .word 10
        .byte $9e, "2061", 0
@end:   .word 0

boot:   sei
        ldx #dep_end - dep_start
@dep:   lda dep_copy - 1,x          ; the unpacker to $0334
        sta DEP - 1,x
        dex
        bne @dep

        lda #$34                    ; RAM everywhere: the packed bytes may lie under the ROMs
        sta $01                     ; and the I/O (no interrupts until the game starts)
        lda p_src                   ; the packed bytes to the top of memory, last page first
        sta @from + 1
        lda p_src + 1
        sta @from + 2
        lda p_dst
        sta @to + 2
        ldx p_pages
@page:  ldy #0
@from:  lda $ffff,y
@to:    sta $ff00,y
        iny
        bne @from
        dec @from + 2
        dec @to + 2
        dex
        bne @page

        lda #0
        sta SRC
        lda p_first
        sta SRC + 1
        lda #<$0801
        sta DST
        lda #>$0801
        sta DST + 1
        lda p_entry
        sta entry + 1
        lda p_entry + 1
        sta entry + 2
        lda #$80                    ; no bits yet
        sta BITS
        lda #0                      ; the last distance: 1
        sta OFS
        sta OFS + 1
        ldy #0
        jmp DEP

; ---------------------------------------------------------------------------
; The unpacker, assembled to run at $0334. Y stays 0.
dep_copy:
.org DEP
dep_start:
next:   jsr getbit                  ; at the start and after a copy: 0 literals, 1 a new distance
        bcs new
        jsr gamma                   ; literals: the count, then the bytes
        lda SRC
        sta CP
        lda SRC + 1
        sta CP + 1
        jsr xfer
        lda CP
        sta SRC
        lda CP + 1
        sta SRC + 1
        jsr getbit                  ; after literals: 0 the last distance, 1 a new one
        bcs new
        jsr gamma                   ; the length
        bcc copy                    ; (always: gamma returns with carry clear)

done:   lda #$37
        sta $01
        cli
entry:  jmp $ffff                   ; the game's own start (filled in by the boot code)

new:    jsr gamma                   ; the distance's high byte + 1 (1-255); 256 is the end
        lda VAL + 1
        bne done
        ldx VAL
        dex
        stx OFS + 1
        jsr getbyte
        sta OFS
        jsr gamma                   ; the length - 1
        inc VAL
        bne copy
        inc VAL + 1

copy:   lda OFS                     ; CP = DST - (OFS + 1), the carry clear
        eor #$ff
        adc DST
        sta CP
        lda OFS + 1
        eor #$ff
        adc DST + 1
        sta CP + 1
        jsr xfer
        beq next                    ; (always: xfer returns with Z set)

; VAL bytes (1-65535) from CP to DST, in order, byte by byte (so a copy may
; overlap itself); both move on past them
xfer:   ldx VAL + 1                 ; whole pages
        beq @part
@page:  lda (CP),y
        sta (DST),y
        iny
        bne @page
        inc CP + 1
        inc DST + 1
        dex
        bne @page
@part:  ldx VAL                     ; then the rest
        beq @r
@b:     lda (CP),y
        sta (DST),y
        iny
        dex
        bne @b
        tya
        clc
        adc CP
        sta CP
        bcc @c
        inc CP + 1
@c:     tya
        clc
        adc DST
        sta DST
        bcc @d
        inc DST + 1
@d:     ldy #0
@r:     rts

; A number in interleaved Elias gamma code, to VAL; returns with the carry clear
; (the bits are read in place: this is where most of the time goes)
gamma:  lda #1
        sta VAL
        sty VAL + 1
@g:     asl BITS
        bne @1
        jsr refill
@1:     bcs @end                    ; 1: the end of the number
        asl BITS
        bne @2
        jsr refill
@2:     rol VAL                     ; else the next bit of it
        rol VAL + 1
        bcc @g                      ; (always)
@end:   clc
        rts

; The next bit, to the carry
getbit: asl BITS
        beq refill
        rts
refill: jsr getbyte                 ; (the 8 bits are used up: the next 8)
        sec                         ; a 1 behind the 8 bits marks their end
        rol a
        sta BITS
        rts

getbyte:
        lda (SRC),y
        inc SRC
        bne @r
        inc SRC + 1
@r:     rts
dep_end:
.assert dep_end - dep_start <= 204, error, "the unpacker must fit in $0334-$03FF"
.reloc

; The parameters, filled in by the editor (the last 7 bytes of this file).
p_pages: .byte 0                    ; pages of packed bytes
p_src:   .word 0                    ; the last of those pages, in this file
p_dst:   .byte 0                    ; the last page in high memory ($CF)
p_first: .byte 0                    ; the first page in high memory
p_entry: .word 0                    ; the game's start address
