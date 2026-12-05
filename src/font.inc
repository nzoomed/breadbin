; ---------------------------------------------------------------------------
; font.inc - status-bar font (8x8 hires glyphs)
; ---------------------------------------------------------------------------

; Status-bar font: 8x8 hires glyphs.  X = pixel set.
.macro GROW s
        .assert .strlen(s) = 8, error, "glyph row must be 8 pixels"
        .byte ((.strat(s,0) = 'X') << 7) | ((.strat(s,1) = 'X') << 6) | ((.strat(s,2) = 'X') << 5) | ((.strat(s,3) = 'X') << 4) | ((.strat(s,4) = 'X') << 3) | ((.strat(s,5) = 'X') << 2) | ((.strat(s,6) = 'X') << 1) | (.strat(s,7) = 'X')
.endmacro

GLYPH_HEART     = 10
GLYPH_COIN      = 11

font:
; 0
        GROW "..XXXX.."
        GROW ".XX..XX."
        GROW ".XX.XXX."
        GROW ".XXX.XX."
        GROW ".XX..XX."
        GROW ".XX..XX."
        GROW "..XXXX.."
        GROW "........"
; 1
        GROW "...XX..."
        GROW "..XXX..."
        GROW "...XX..."
        GROW "...XX..."
        GROW "...XX..."
        GROW "...XX..."
        GROW ".XXXXXX."
        GROW "........"
; 2
        GROW "..XXXX.."
        GROW ".XX..XX."
        GROW ".....XX."
        GROW "....XX.."
        GROW "..XX...."
        GROW ".XX....."
        GROW ".XXXXXX."
        GROW "........"
; 3
        GROW "..XXXX.."
        GROW ".XX..XX."
        GROW ".....XX."
        GROW "...XXX.."
        GROW ".....XX."
        GROW ".XX..XX."
        GROW "..XXXX.."
        GROW "........"
; 4
        GROW ".....XX."
        GROW "....XXX."
        GROW "...XXXX."
        GROW "..XX.XX."
        GROW ".XXXXXXX"
        GROW ".....XX."
        GROW ".....XX."
        GROW "........"
; 5
        GROW ".XXXXXX."
        GROW ".XX....."
        GROW ".XXXXX.."
        GROW ".....XX."
        GROW ".....XX."
        GROW ".XX..XX."
        GROW "..XXXX.."
        GROW "........"
; 6
        GROW "..XXXX.."
        GROW ".XX..XX."
        GROW ".XX....."
        GROW ".XXXXX.."
        GROW ".XX..XX."
        GROW ".XX..XX."
        GROW "..XXXX.."
        GROW "........"
; 7
        GROW ".XXXXXX."
        GROW ".XX..XX."
        GROW "....XX.."
        GROW "...XX..."
        GROW "...XX..."
        GROW "...XX..."
        GROW "...XX..."
        GROW "........"
; 8
        GROW "..XXXX.."
        GROW ".XX..XX."
        GROW ".XX..XX."
        GROW "..XXXX.."
        GROW ".XX..XX."
        GROW ".XX..XX."
        GROW "..XXXX.."
        GROW "........"
; 9
        GROW "..XXXX.."
        GROW ".XX..XX."
        GROW ".XX..XX."
        GROW "..XXXXX."
        GROW ".....XX."
        GROW ".XX..XX."
        GROW "..XXXX.."
        GROW "........"
; 10 heart
        GROW ".XX..XX."
        GROW "XXXXXXXX"
        GROW "XXXXXXXX"
        GROW "XXXXXXXX"
        GROW ".XXXXXX."
        GROW "..XXXX.."
        GROW "...XX..."
        GROW "........"
; 11 coin
        GROW "..XXXX.."
        GROW ".XXXXXX."
        GROW "XXX..XXX"
        GROW "XXX..XXX"
        GROW "XXX..XXX"
        GROW ".XXXXXX."
        GROW "..XXXX.."
        GROW "........"
