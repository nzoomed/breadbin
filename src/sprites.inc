; ---------------------------------------------------------------------------
; sprites.inc - player sprite frames and status-bar font (placeholder art)
; ---------------------------------------------------------------------------

; Multicolour sprite rows: 12 double-wide pixels per row (bit pairs:
; 01 = $D025, 10 = the sprite's own colour $D027+n, 11 = $D026).
;   .  transparent   K  black ($D025)   S  skin ($D026)   R  sprite colour ($D027)
; one byte = 4 pixels of string s, starting at index i
.macro SPRBYTE s, i
        .local v0, v1, v2, v3, p0, p1, p2, p3
        v0 = .strat(s, i)
        v1 = .strat(s, i + 1)
        v2 = .strat(s, i + 2)
        v3 = .strat(s, i + 3)
        p0 = (v0 = 'K') + (v0 = 'R') * 2 + (v0 = 'S') * 3
        p1 = (v1 = 'K') + (v1 = 'R') * 2 + (v1 = 'S') * 3
        p2 = (v2 = 'K') + (v2 = 'R') * 2 + (v2 = 'S') * 3
        p3 = (v3 = 'K') + (v3 = 'R') * 2 + (v3 = 'S') * 3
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

; Enemies: 16x16 hitbox at the bottom middle of the sprite, so 5 empty rows
; on top and 16 rows of art. All face right; left-facing copies are made at
; start-up. Order: type 0 frames A/B, type 1 A/B, type 2 A/B, type 3 A/B.
.macro ETOP
        SROW "............"
        SROW "............"
        SROW "............"
        SROW "............"
        SROW "............"
.endmacro

.macro BEETLE_BODY
        SROW "............"
        SROW "............"
        SROW "............"
        SROW "............"
        SROW "....KKKK...."
        SROW "...KRRRRK..."
        SROW "..KRRSRRRK.."
        SROW ".KRRRRSRKSSK"
        SROW ".KRRRRRSKSKK"
        SROW ".KRRRRRRKSSK"
        SROW ".KRRRRRRRKK."
        SROW "..KRRRRRRK.."
        SROW "..KKKKKKKK.."
.endmacro

.macro HOPPER_HEAD
        SROW "............"
        SROW "............"
        SROW "...KK..KK..."
        SROW "..KSSKKSSK.."
        SROW "..KSKKKSKK.."
        SROW ".KRRRRRRRRK."
        SROW ".KRRRRRRRRK."
        SROW ".KRKKKKKKRK."
        SROW ".KRRRRRRRRK."
.endmacro

.macro CHASER_BODY
        SROW "............"
        SROW "............"
        SROW "....K..K...."
        SROW "...KRK.KRK.."
        SROW ".K.KRRKRRK.."
        SROW ".KRKRRRRRRK."
        SROW "..KRRRRRRRK."
        SROW ".KRRRRRSSSK."
        SROW "KRRRRRRSKSK."
        SROW ".KRRRRRSSSK."
        SROW "KRRRRRRRRRK."
        SROW ".KRRRRKKKK.."
        SROW "..KRRRRRRK.."
        SROW "...KKKKKK..."
.endmacro

enemy_frames:
; 0 walker (beetle) A
        ETOP
        SROW "............"
        BEETLE_BODY
        SROW "..K.K..K.K.."
        SROW ".K..K..K..K."
        .byte 0
; 0 walker B
        ETOP
        SROW "............"
        BEETLE_BODY
        SROW "...K.KK.K..."
        SROW "...K.KK.K..."
        .byte 0
; 1 hopper (frog) A: sitting
        ETOP
        SROW "............"
        SROW "............"
        SROW "............"
        HOPPER_HEAD
        SROW "..KRRRRRRK.."
        SROW "..KRRKKRRK.."
        SROW ".KRRK..KRRK."
        SROW ".KKKK..KKKK."
        .byte 0
; 1 hopper B: legs out
        ETOP
        SROW "............"
        SROW "............"
        SROW "............"
        HOPPER_HEAD
        SROW "..KRRRRRRK.."
        SROW "..KRK..KRK.."
        SROW ".KRK....KRK."
        SROW ".KK......KK."
        .byte 0
; 2 flyer (winged eye) A: wings up
        ETOP
        SROW "............"
        SROW "............"
        SROW "K..........K"
        SROW "RK........KR"
        SROW "RRK.KKKK.KRR"
        SROW ".RRKSSSSKRR."
        SROW "..KSSSSKSK.."
        SROW "..KSSSKKKK.."
        SROW "..KSSSKKKK.."
        SROW "..KSSSSKSK.."
        SROW "...KSSSSK..."
        SROW "....KKKK...."
        SROW "............"
        SROW "............"
        SROW "............"
        SROW "............"
        .byte 0
; 2 flyer B: wings down
        ETOP
        SROW "............"
        SROW "............"
        SROW "............"
        SROW "............"
        SROW "....KKKK...."
        SROW "...KSSSSK..."
        SROW "..KSSSSKSK.."
        SROW "RRKSSSKKKKRR"
        SROW "RKKSSSKKKKKR"
        SROW "K.KSSSSKSK.K"
        SROW "...KSSSSK..."
        SROW "....KKKK...."
        SROW "............"
        SROW "............"
        SROW "............"
        SROW "............"
        .byte 0
; 3 chaser (spiky) A
        ETOP
        CHASER_BODY
        SROW "...KK..KK..."
        SROW "..KKK..KKK.."
        .byte 0
; 3 chaser B
        ETOP
        CHASER_BODY
        SROW "..KK....KK.."
        SROW ".KKK...KKK.."
        .byte 0
enemy_frames_end:

squash_frame:
        ETOP
.repeat 13
        SROW "............"
.endrepeat
        SROW "..KKKKKKKK.."
        SROW ".KRRRRRRRRK."
        SROW "KKKKKKKKKKKK"
        .byte 0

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
