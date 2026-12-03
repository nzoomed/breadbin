; ---------------------------------------------------------------------------
; sprites.inc - player sprite frames and status-bar font (placeholder art)
; ---------------------------------------------------------------------------

; Multicolour sprite rows: 12 double-wide pixels per row.
;   .  transparent   K  black ($D025)   S  skin ($D026)   R  sprite colour ($D027)
; one byte = 4 pixels of string s, starting at index i
.macro SPRBYTE s, i
        .local v0, v1, v2, v3, p0, p1, p2, p3
        v0 = .strat(s, i)
        v1 = .strat(s, i + 1)
        v2 = .strat(s, i + 2)
        v3 = .strat(s, i + 3)
        p0 = (v0 = 'K') + (v0 = 'S') * 2 + (v0 = 'R') * 3
        p1 = (v1 = 'K') + (v1 = 'S') * 2 + (v1 = 'R') * 3
        p2 = (v2 = 'K') + (v2 = 'S') * 2 + (v2 = 'R') * 3
        p3 = (v3 = 'K') + (v3 = 'S') * 2 + (v3 = 'R') * 3
        .byte p0 << 6 | p1 << 4 | p2 << 2 | p3
.endmacro

.macro SROW s
        .assert .strlen(s) = 12, error, "sprite row must be 12 pixels"
        SPRBYTE s, 0
        SPRBYTE s, 4
        SPRBYTE s, 8
.endmacro

.macro PLAYER_TOP
        SROW "....KKKK...."
        SROW "...KRRRRK..."
        SROW "..KRRRRRRK.."
        SROW "..KKKKKKKKK."
        SROW "..KSSSSSSK.."
        SROW "..KSKSSKSK.."
        SROW "..KSSSSSSK.."
        SROW "...KSSSSK..."
        SROW "....KKKK...."
        SROW "...KRRRRK..."
        SROW "..KRRRRRRK.."
.endmacro

.macro PLAYER_ARMS_DOWN
        SROW ".KSKRRRRKSK."
        SROW ".KSKRRRRKSK."
        SROW "..KKRRRRKK.."
        SROW "...KRRRRK..."
        SROW "...KKKKKK..."
.endmacro

player_frames:
; 0 idle
        PLAYER_TOP
        PLAYER_ARMS_DOWN
        SROW "...KK..KK..."
        SROW "...KK..KK..."
        SROW "...KK..KK..."
        SROW "..KKK..KKK.."
        SROW "............"
        .byte 0
; 1 run A
        PLAYER_TOP
        PLAYER_ARMS_DOWN
        SROW "...KK...KK.."
        SROW "..KK.....KK."
        SROW ".KK.......K."
        SROW ".KK........."
        SROW "............"
        .byte 0
; 2 run B
        PLAYER_TOP
        PLAYER_ARMS_DOWN
        SROW "....KK.KK..."
        SROW "....KKKK...."
        SROW "....KKK....."
        SROW "...KKKK....."
        SROW "............"
        .byte 0
; 3 jump
        PLAYER_TOP
        SROW "KSK.RRRR.KSK"
        SROW ".KKKRRRRKKK."
        SROW "...KRRRRK..."
        SROW "...KRRRRK..."
        SROW "...KKKKKK..."
        SROW "...KK..KK..."
        SROW "..KK....KK.."
        SROW "..K......K.."
        SROW "............"
        SROW "............"
        .byte 0
player_frames_end:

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
