; ---------------------------------------------------------------------------
; macros.inc - shared assembler macros
;
; These use an anonymous label (:), so don't branch to :+ / :- across them.
; ---------------------------------------------------------------------------

; Branch to label if 16-bit signed var < 16-bit signed variable var2
.macro BLT16SM var, var2, label
        lda var
        cmp var2
        lda var+1
        sbc var2+1
        bvc :+
        eor #$80
:       bmi label
.endmacro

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

; Branch to label if 16-bit signed var >= 16-bit signed variable v
.macro BGE16V var, v, label
        lda var
        cmp v
        lda var+1
        sbc v+1
        bvc :+
        eor #$80
:       bpl label
.endmacro

; Branch to label if 16-bit signed var <= 16-bit signed variable v
.macro BLE16V var, v, label
        lda v
        cmp var
        lda v+1
        sbc var+1
        bvc :+
        eor #$80
:       bpl label
.endmacro

; dst = address of a section of the level block: level_data + the 16-bit
; offset stored at header byte ofs (see level_format.inc). Uses A, Y.
.macro LV_PTR ofs, dst
        ldy #ofs
        lda level_data,y
        clc
        adc #<level_data
        sta dst
        lda level_data + 1,y
        adc #>level_data
        sta dst + 1
.endmacro
