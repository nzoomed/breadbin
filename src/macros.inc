; ---------------------------------------------------------------------------
; macros.inc - shared assembler macros
;
; These use an anonymous label (:), so don't branch to :+ / :- across them.
; ---------------------------------------------------------------------------

; Branch to label if 16-bit signed var < imm
.macro BLT16S var, imm, label
        lda var
        cmp #<(imm)
        lda var+1
        sbc #>(imm)
        bvc :+
        eor #$80
:       bmi label
.endmacro

; Branch to label if 16-bit signed var >= imm
.macro BGE16S var, imm, label
        lda var
        cmp #<(imm)
        lda var+1
        sbc #>(imm)
        bvc :+
        eor #$80
:       bpl label
.endmacro
