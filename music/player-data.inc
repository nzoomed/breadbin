; music/player-data.inc - the music player's pitches and variables (see player.inc)

; --- note pitches (PAL), C-0 to B-7 ----------------------------------------
flo:    .byte $16,$27,$39,$4b,$5f,$74,$8a,$a1,$ba,$d4,$f0,$0e
        .byte $2d,$4e,$71,$96,$be,$e7,$14,$42,$74,$a9,$e0,$1b
        .byte $5a,$9c,$e2,$2d,$7b,$cf,$27,$85,$e8,$51,$c1,$37
        .byte $b4,$38,$c4,$59,$f7,$9d,$4e,$0a,$d0,$a2,$81,$6d
        .byte $67,$70,$89,$b2,$ed,$3b,$9c,$13,$a0,$45,$02,$da
        .byte $ce,$e0,$11,$64,$da,$76,$39,$26,$40,$89,$04,$b4
        .byte $9c,$c0,$23,$c8,$b4,$eb,$72,$4c,$80,$12,$08,$68
        .byte $39,$80,$45,$90,$68,$d6,$e3,$99,$00,$24,$10,$ff
fhi:    .byte $01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$02
        .byte $02,$02,$02,$02,$02,$02,$03,$03,$03,$03,$03,$04
        .byte $04,$04,$04,$05,$05,$05,$06,$06,$06,$07,$07,$08
        .byte $08,$09,$09,$0a,$0a,$0b,$0c,$0d,$0d,$0e,$0f,$10
        .byte $11,$12,$13,$14,$15,$17,$18,$1a,$1b,$1d,$1f,$20
        .byte $22,$24,$27,$29,$2b,$2e,$31,$34,$37,$3a,$3e,$41
        .byte $45,$49,$4e,$52,$57,$5c,$62,$68,$6e,$75,$7c,$83
        .byte $8b,$93,$9c,$a5,$af,$b9,$c4,$d0,$dd,$ea,$f8,$ff

; --- the player's variables -------------------------------------------------
speed:  .res 1
tick:   .res 1                  ; frames left in this row
vreg:   .res 1                  ; the voice's SID register offset
tmp:    .res 1
unit:   .res 1
frq:    .res 2
v_on:     .res NV
v_ord_lo: .res NV
v_ord_hi: .res NV
v_opos:   .res NV
v_pat_lo: .res NV
v_pat_hi: .res NV
v_ppos:   .res NV
v_rows:   .res NV
v_dur:    .res NV
v_insn:   .res NV              ; the instrument (INS n), $FF: none yet
v_ad:     .res NV              ; the instrument's settings (INS n)
v_sr:     .res NV
v_pws:    .res NV
v_note:   .res NV
v_gate:   .res NV
v_t:      .res NV
v_wave:   .res NV
v_fwave:  .res NV
v_pspd:   .res NV
v_vib:    .res NV
v_arps:   .res NV
v_arp:    .res NV
v_pw_lo:  .res NV
v_pw_hi:  .res NV
v_pdir:   .res NV
