; unpack.s - the start of a packed game (see editor/js/pack.js for the format).
; The editor puts the packed bytes after this and fills in the parameters at the end.
;   10 SYS2061: copy the unpacker to the cassette buffer ($033C), move the packed
;   bytes to the top of memory (ending at $CFFF), unpack them to $0801 and start the
;   game with $01 = $37 and interrupts on, as if it had been loaded unpacked.
; Built by build.ps1 into editor/generated/unpack.js.

SRC     = $fb               ; next packed byte
DST     = $fd               ; next byte to unpack
CP      = $f9               ; where a copy comes from
DEP     = $033c             ; the unpacker runs here (192 bytes are free)

.segment "LOADADDR"
        .word $0801

.segment "CODE"
basic:  .word @end
        .word 10
        .byte $9e, "2061", 0
@end:   .word 0

boot:   sei
        ldx #dep_end - dep_start
@dep:   lda dep_copy - 1,x          ; the unpacker to $033C
        sta DEP - 1,x
        dex
        bne @dep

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
        lda #$34                    ; RAM everywhere: the packed bytes may lie under BASIC
        sta $01
        ldy #0
        jmp DEP

; ---------------------------------------------------------------------------
; The unpacker, assembled to run at $033C. Y stays 0 between tokens.
dep_copy:
.org DEP
dep_start:
next:   jsr get
        bmi match
        tax                         ; $00-$7F: A + 1 bytes as they are
        inx
@lit:   jsr get
        sta (DST),y
        inc DST
        bne @l1
        inc DST + 1
@l1:    dex
        bne @lit
        beq next

match:  cmp #$ff
        beq done
        cmp #$c0
        bcs long
        and #$3f                    ; $80-$BF: (A & $3F) + 2 bytes from 1-256 back
        adc #2                      ; (carry is clear)
        tax
        jsr get                     ; distance - 1
        eor #$ff                    ; CP = DST - distance
        clc
        adc DST
        sta CP
        lda DST + 1
        adc #$ff
        sta CP + 1
        bcs copy                    ; (always: DST >= distance)
long:   and #$3f                    ; $C0-$FE: (A & $3F) + 3 bytes from further back
        adc #2                      ; (carry is set: + 3)
        tax
        jsr get
        sta CP
        jsr get
        sta CP + 1
        sec                         ; CP = DST - distance
        lda DST
        sbc CP
        sta CP
        lda DST + 1
        sbc CP + 1
        sta CP + 1
copy:   lda (CP),y                  ; byte by byte, so a copy may overlap itself
        sta (DST),y
        iny
        dex
        bne copy
        tya
        clc
        adc DST
        sta DST
        bcc @c1
        inc DST + 1
@c1:    ldy #0
        beq next

get:    lda (SRC),y
        inc SRC
        bne @g1
        inc SRC + 1
@g1:    cmp #0                      ; flags for the token
        rts

done:   lda #$37
        sta $01
        cli
entry:  jmp $ffff                   ; the game's own start (filled in by the boot code)
dep_end:
.reloc

; The parameters, filled in by the editor (the last 7 bytes of this file).
p_pages: .byte 0                    ; pages of packed bytes
p_src:   .word 0                    ; the last of those pages, in this file
p_dst:   .byte 0                    ; the last page in high memory ($CF)
p_first: .byte 0                    ; the first page in high memory
p_entry: .word 0                    ; the game's start address
