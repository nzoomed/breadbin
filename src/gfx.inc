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

; Characters drawn as text: 4 double-wide pixels per row.
;   .  sky   b  brown ($D022)   g  grey ($D023)   Y  colour RAM
.macro CROW s
        .assert .strlen(s) = 4, error, "char row must be 4 pixels"
        .local v0, v1, v2, v3, p0, p1, p2, p3
        v0 = .strat(s, 0)
        v1 = .strat(s, 1)
        v2 = .strat(s, 2)
        v3 = .strat(s, 3)
        p0 = (v0 = 'b') + (v0 = 'g') * 2 + (v0 = 'Y') * 3
        p1 = (v1 = 'b') + (v1 = 'g') * 2 + (v1 = 'Y') * 3
        p2 = (v2 = 'b') + (v2 = 'g') * 2 + (v2 = 'Y') * 3
        p3 = (v3 = 'b') + (v3 = 'g') * 2 + (v3 = 'Y') * 3
        .byte p0 << 6 | p1 << 4 | p2 << 2 | p3
.endmacro
; 11-14 coin (top-left, top-right, bottom-left, bottom-right)
        CROW "...."
        CROW "...."
        CROW "...b"
        CROW "..bY"
        CROW ".bYY"
        CROW ".bYg"
        CROW ".bYg"
        CROW ".bYg"

        CROW "...."
        CROW "...."
        CROW "b..."
        CROW "Yb.."
        CROW "YYb."
        CROW "YYb."
        CROW "YYb."
        CROW "YYb."

        CROW ".bYg"
        CROW ".bYg"
        CROW ".bYY"
        CROW "..bY"
        CROW "...b"
        CROW "...."
        CROW "...."
        CROW "...."

        CROW "YYb."
        CROW "YYb."
        CROW "YYb."
        CROW "Yb.."
        CROW "b..."
        CROW "...."
        CROW "...."
        CROW "...."
charset_end:

; What each character does (ATTR_* in engine.inc); characters not listed are empty
char_attr:
        .byte 0, 0                                      ; 0-1   sky
        .byte ATTR_SOLID, ATTR_SOLID                    ; 2-3   grass, dirt
        .byte ATTR_SOLID, ATTR_SOLID                    ; 4-5   brick, block
        .byte 0, 0, 0, 0                                ; 6-9   cloud
        .byte ATTR_ONEWAY                               ; 10    platform
        .byte ATTR_COIN, ATTR_COIN, ATTR_COIN, ATTR_COIN ; 11-14 coin
        .res 256 - 15, 0

CHAR_SKY        = 0
COLOUR_SKY      = 9

; Meta-tiles: 2x2 characters each.   sky speck grass dirt brick block cloud platf coin
tile_tl:  .byte                         0,   1,    2,   3,    4,    5,    6,   10,  11
tile_tr:  .byte                         0,   0,    2,   3,    4,    5,    7,   10,  12
tile_bl:  .byte                         0,   0,    3,   3,    4,    5,    8,    0,  13
tile_br:  .byte                         0,   0,    3,   3,    4,    5,    9,    0,  14
; Colour RAM per character of each tile (8 + colour 0-7)
tile_ctl: .byte                         9,   9,   13,  13,   10,   15,    9,   11,  15
tile_ctr: .byte                         9,   9,   13,  13,   10,   15,    9,   11,  15
tile_cbl: .byte                         9,   9,   13,  13,   10,   15,    9,    9,  15
tile_cbr: .byte                         9,   9,   13,  13,   10,   15,    9,    9,  15
