; ---------------------------------------------------------------------------
; gfx.inc - test charset and meta-tiles (placeholder art; the editor will
; generate this file in phase 4).
;
; Multicolour characters: each byte is 4 double-wide pixels, 2 bits each:
;   00 = sky ($D021)   01 = brown ($D022)   10 = dark grey ($D023)
;   11 = this cell's colour RAM value (0-7)
; Colour RAM values below have bit 3 set (+8) to switch the cell to multicolour.
; ---------------------------------------------------------------------------

charset_data:
; 0  sky
        .byte 0,0,0,0,0,0,0,0
; 1  sky with a speck (so you can see the sky scroll)
        .byte 0,0,0,%00001100,0,0,0,0
; 2  grass top
        .byte %11111111,%11111111,%11011111,%01110111
        .byte %01010101,%01011001,%01010101,%10010101
; 3  dirt
        .byte %01010101,%01100101,%01010101,%01010110
        .byte %01010101,%10010101,%01010101,%01011001
; 4  brick
        .byte %11111110,%11111110,%11111110,%10101010
        .byte %11101111,%11101111,%11101111,%10101010
; 5  block
        .byte %10101010,%10111110,%10111110,%10110110
        .byte %10111110,%10111110,%10111110,%10101010
; 6  cloud top-left
        .byte %00000000,%00000011,%00001111,%00111111
        .byte %00111111,%11111111,%11111111,%11111111
; 7  cloud top-right
        .byte %00000000,%11000000,%11110000,%11111100
        .byte %11111100,%11111111,%11111111,%11111111
; 8  cloud bottom-left
        .byte %11111111,%11111111,%11111111,%10111111
        .byte %00101111,%00001010,%00000000,%00000000
; 9  cloud bottom-right
        .byte %11111111,%11111111,%11111111,%11111110
        .byte %11111000,%10100000,%00000000,%00000000
; 10 platform
        .byte %11111111,%11101110,%10101010,0,0,0,0,0
charset_end:

; Meta-tiles: 2x2 characters each.   sky speck grass dirt brick block cloud platf
tile_tl:  .byte                         0,   1,    2,   3,    4,    5,    6,   10
tile_tr:  .byte                         0,   0,    2,   3,    4,    5,    7,   10
tile_bl:  .byte                         0,   0,    3,   3,    4,    5,    8,    0
tile_br:  .byte                         0,   0,    3,   3,    4,    5,    9,    0
; Colour RAM per character of each tile (8 + colour 0-7)
tile_ctl: .byte                         9,   9,   13,  13,   10,   15,    9,   11
tile_ctr: .byte                         9,   9,   13,  13,   10,   15,    9,   11
tile_cbl: .byte                         9,   9,   13,  13,   10,   15,    9,    9
tile_cbr: .byte                         9,   9,   13,  13,   10,   15,    9,    9
