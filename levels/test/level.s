; ---------------------------------------------------------------------------
; levels/test/level.s - the hand-made test level as a level block (format 10)
;
; Until the editor exists this file is how a level is written by hand.
; Build: assembled and linked on its own (levels/level.cfg) into
; build/level.bin, which build.ps1 appends to the engine.
; ---------------------------------------------------------------------------

.include "engine.inc"

.segment "LEVEL"
start:
; --- header ---------------------------------------------------------------
        .byte "LVL", LF_VERSION
        .byte 0                 ; border: black
        .byte 14                ; background: light blue (sky)
        .byte 9                 ; shared multicolour 1: brown
        .byte 11                ; shared multicolour 2: dark grey
        .byte 0                 ; sprite colour 1: black (outlines)
        .byte 10                ; sprite colour 2: light red (skin)
        .byte 2                 ; player colour: red
        .byte <80, 25           ; map: 80 x 25 tiles (the width's high byte is below)
        .byte 1, 19             ; player start: tile column 1, standing in tile row 19
        .byte 0, 9              ; a taken coin leaves sky (char 0, colour 8 + 1)
        .byte <((charset_end - charset_data) / 8)
        .byte tile_tr - tile_tl
        .byte et_flags - et_beh
        .word charset_data - start
        .word char_attr - start
        .word tile_tl - start
        .word level_map - start
        .word level_objects - start
        .word et_beh - start
        .word player_frames - start
        .word enemy_frames - start
        .word squash_frame - start
        .word physics - start
        .word anims - start
        .byte 1, 1              ; level 1 of a game of 1
        .byte 0                 ; flags: the title screen first
        GTEXT "  ENGINE TEST LEVEL  "
        .word sounds - start
        .word music - start
        .byte 1, 2              ; songs: 1 in the level, 2 on the title screen
        .byte >80, 0            ; the high bytes of the map width and of the player start column
        .word 0                 ; no title picture
.ifdef SHOOT
        .word shots - start     ; shooting (build.ps1 -Shoot)
.else
        .word 0                 ; no shooting
.endif
        .word blocks - start    ; blocks and pickups
.ifdef HEALTH
        .word health - start    ; hearts and ammunition (build.ps1 -Health)
.else
        .word 0                 ; no hearts: a hit costs a life; shots are unlimited
.endif
        .byte 0, 14             ; one background colour from top to bottom
        .word 0                 ; one room, no doors
        .byte 0                 ; no more sprite frames
        .byte 0                 ; no far scenery
        .byte 0, 0, 0, 0        ; no band of another background colour
        .assert * - start = LF_HEADER_SIZE, error, "header size does not match the format"

; --- player physics (velocities in 1/256 pixel per frame) -----------------
physics:
        .word 28                ; acceleration
        .word 40                ; friction
        .word 400               ; top running speed
        .word 38                ; gravity
        .word $10000 - 1088     ; jump speed (negative = up)
        .word $10000 - 320      ; jump cut: releasing jump slows the rise to this
        .word 1024              ; top falling speed
        .word $10000 - 800      ; bounce after a stomp
        .byte 6                 ; coyote time (frames)
        .byte 6                 ; jump buffer (frames)
        .assert * - physics = PH_SIZE, error, "physics block size does not match the format"

; --- enemy types ----------------------------------------------------------
;                walk                        hop                   fly       chase
et_beh:   .byte EB_WALK,                     EB_HOP,               EB_FLY,   EB_CHASE
et_flags: .byte ET_GRAV|ET_LEDGE|ET_STOMP,   ET_GRAV|ET_STOMP,     ET_STOMP, ET_GRAV|ET_LEDGE
et_speed: .byte 16,                          12,                   20,       22
et_col:   .byte 5,                           7,                    4,        8
et_score: .byte $50,                         $50,                  $50,      $00

; 4 pixels (one character row) from position o of an 8-pixel string
.macro CROW8 s, o
        .assert .strlen(s) = 8, error, "row must be 8 pixels"
        .local v0, v1, v2, v3
        v0 = .strat(s, o)
        v1 = .strat(s, o + 1)
        v2 = .strat(s, o + 2)
        v3 = .strat(s, o + 3)
        .byte ((v0 = 'b') + (v0 = 'g') * 2 + (v0 = 'Y') * 3) << 6 | ((v1 = 'b') + (v1 = 'g') * 2 + (v1 = 'Y') * 3) << 4 | ((v2 = 'b') + (v2 = 'g') * 2 + (v2 = 'Y') * 3) << 2 | ((v3 = 'b') + (v3 = 'g') * 2 + (v3 = 'Y') * 3)
.endmacro

; One frame of a 2x2-character tile drawn as 16 rows of 8 pixels:
; emits top-left, top-right, bottom-left, bottom-right (8 bytes each)
.macro TILE16 r0, r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14, r15
        CROW8 r0, 0
        CROW8 r1, 0
        CROW8 r2, 0
        CROW8 r3, 0
        CROW8 r4, 0
        CROW8 r5, 0
        CROW8 r6, 0
        CROW8 r7, 0
        CROW8 r0, 4
        CROW8 r1, 4
        CROW8 r2, 4
        CROW8 r3, 4
        CROW8 r4, 4
        CROW8 r5, 4
        CROW8 r6, 4
        CROW8 r7, 4
        CROW8 r8, 0
        CROW8 r9, 0
        CROW8 r10, 0
        CROW8 r11, 0
        CROW8 r12, 0
        CROW8 r13, 0
        CROW8 r14, 0
        CROW8 r15, 0
        CROW8 r8, 4
        CROW8 r9, 4
        CROW8 r10, 4
        CROW8 r11, 4
        CROW8 r12, 4
        CROW8 r13, 4
        CROW8 r14, 4
        CROW8 r15, 4
.endmacro

.segment "LEVHIGH"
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
; 15-18 goal flag (top-left, top-right, bottom-left, bottom-right): a grey
; pole with a flag in the cell's colour; touching it finishes the level
        CROW ".b.."
        CROW ".gYY"
        CROW ".gYY"
        CROW ".gYY"
        CROW ".gYY"
        CROW ".g.."
        CROW ".g.."
        CROW ".g.."

        CROW "...."
        CROW "YY.."
        CROW "YYYY"
        CROW "YYYY"
        CROW "YY.."
        CROW "...."
        CROW "...."
        CROW "...."

        CROW ".g.."
        CROW ".g.."
        CROW ".g.."
        CROW ".g.."
        CROW ".g.."
        CROW ".g.."
        CROW "bbb."
        CROW "bbb."

        .res 8, 0               ; (18: the flag's bottom-right, empty)
; 19-22 extra life: a heart (a pickup: a coin that gives a life)
        TILE16 "........", "........", "..bb.bb.", ".bYYbYYb", ".bYgYYYb", ".bYYYYYb", ".bYYYYYb", "..bYYYb.", "..bYYYb.", "...bYb..", "...bYb..", "....b...", "........", "........", "........", "........"
; 23-26 power-up: a star
        TILE16 "........", "....b...", "...bYb..", "...bYb..", "bbbbYbbb", "bYYYgYYb", ".bYYYYb.", "..bYYb..", "..bYYb..", ".bYbbYb.", ".bb..bb.", "b......b", "........", "........", "........", "........"
; 27-30 bonus: a diamond
        TILE16 "........", "........", "...bb...", "..bYYb..", ".bYgYYb.", "bYgYYYYb", "bYYYYYYb", ".bYYYYb.", "..bYYb..", "...bb...", "........", "........", "........", "........", "........", "........"
; 31-33 blocks that give an item (they look like 5)
        .byte %10101010,%10111110,%10111110,%10110110
        .byte %10111110,%10111110,%10111110,%10101010
        .byte %10101010,%10111110,%10111110,%10110110
        .byte %10111110,%10111110,%10111110,%10101010
        .byte %10101010,%10111110,%10111110,%10110110
        .byte %10111110,%10111110,%10111110,%10101010
charset_end:

; --- animated characters ------------------------------------------------------

.segment "LEVEL"
anims:
        .byte 1                 ; one animation
        ; spinning coin: characters 11-14, 4 frames, a new frame every 6 game frames
        .byte 11, 4, 4, 6
        ; frame 0: face on (the same as characters 11-14 above)
        TILE16 "........", "........", "...bb...", "..bYYb..", ".bYYYYb.", ".bYgYYb.", ".bYgYYb.", ".bYgYYb.", ".bYgYYb.", ".bYgYYb.", ".bYYYYb.", "..bYYb..", "...bb...", "........", "........", "........"
        ; frame 1: turning
        TILE16 "........", "........", "...bb...", "..bYYb..", "..bYYb..", "..bgYb..", "..bgYb..", "..bgYb..", "..bgYb..", "..bgYb..", "..bYYb..", "..bYYb..", "...bb...", "........", "........", "........"
        ; frame 2: edge on
        TILE16 "........", "........", "...bb...", "...bg...", "...bg...", "...bg...", "...bg...", "...bg...", "...bg...", "...bg...", "...bg...", "...bg...", "...bb...", "........", "........", "........"
        ; frame 3: turning back
        TILE16 "........", "........", "...bb...", "..bYYb..", "..bYYb..", "..bgYb..", "..bgYb..", "..bgYb..", "..bgYb..", "..bgYb..", "..bYYb..", "..bYYb..", "...bb...", "........", "........", "........"

; What each character does (ATTR_* in level_format.inc); characters not listed are empty
.segment "LEVHIGH"
char_attr:
        .byte 0, 0                                      ; 0-1   sky
        .byte ATTR_SOLID, ATTR_SOLID                    ; 2-3   grass, dirt
        .byte ATTR_SOLID, ATTR_SOLID | ATTR_BLOCK | GIVE_COIN ; 4-5 brick, ? block (bumped: a coin)
        .byte 0, 0, 0, 0                                ; 6-9   cloud
        .byte ATTR_ONEWAY                               ; 10    platform
        .byte ATTR_COIN, ATTR_COIN, ATTR_COIN, ATTR_COIN ; 11-14 coin
        .byte ATTR_GOAL, ATTR_GOAL, ATTR_GOAL, ATTR_GOAL ; 15-18 goal flag
        .byte ATTR_COIN | GIVE_LIFE, ATTR_COIN | GIVE_LIFE, ATTR_COIN | GIVE_LIFE, ATTR_COIN | GIVE_LIFE ; 19-22 heart: a life
        .byte ATTR_COIN | GIVE_POWER, ATTR_COIN | GIVE_POWER, ATTR_COIN | GIVE_POWER, ATTR_COIN | GIVE_POWER ; 23-26 star: the power-up
        .byte ATTR_COIN | GIVE_BONUS, ATTR_COIN | GIVE_BONUS, ATTR_COIN | GIVE_BONUS, ATTR_COIN | GIVE_BONUS ; 27-30 diamond: 1000 points
        .byte ATTR_SOLID | ATTR_BLOCK | GIVE_LIFE       ; 31    block: a life
        .byte ATTR_SOLID | ATTR_BLOCK | GIVE_POWER      ; 32    block: the power-up
        .byte ATTR_SOLID | ATTR_BLOCK | GIVE_BONUS      ; 33    block: 1000 points
        .res 256 - 34, 0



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

.segment "LEVHIGH"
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

; Meta-tiles: 2x2 characters each.   sky speck grass dirt brick block cloud platf coin flag used bLife bPow bBon heart star diam
; (after the map, the characters and the sprites: the engine copies them on together)
tile_tl:  .byte                         0,   1,    2,   3,    4,    5,    6,   10,  11,  15,  4, 31,  32,  33,  19,  23,  27
tile_tr:  .byte                         0,   0,    2,   3,    4,    5,    7,   10,  12,  16,  4, 31,  32,  33,  20,  24,  28
tile_bl:  .byte                         0,   0,    3,   3,    4,    5,    8,    0,  13,  17,  4, 31,  32,  33,  21,  25,  29
tile_br:  .byte                         0,   0,    3,   3,    4,    5,    9,    0,  14,  18,  4, 31,  32,  33,  22,  26,  30
; Colour RAM per character of each tile (8 + colour 0-7)
tile_ctl: .byte                         9,   9,   13,  13,   10,   15,    9,   11,  15,  10, 14, 15,  15,  15,  10,  15,  11
tile_ctr: .byte                         9,   9,   13,  13,   10,   15,    9,   11,  15,  10, 14, 15,  15,  15,  10,  15,  11
tile_cbl: .byte                         9,   9,   13,  13,   10,   15,    9,    9,  15,   9, 14, 15,  15,  15,  10,  15,  11
tile_cbr: .byte                         9,   9,   13,  13,   10,   15,    9,    9,  15,   9, 14, 15,  15,  15,  10,  15,  11


; Objects: enemy type, tile X (2 bytes), tile Y (the tile the enemy stands in).
;   0 walker   1 hopper   2 flyer   3 chaser (can't be stomped)
.segment "LEVEL"
level_objects:
        .byte 0, 12, 0, 19      ; walker on the first stretch of ground
        .byte 1, 16, 0, 16      ; hopper on the first platform
        .byte 0, 23, 0, 13      ; walker on the brick ledge
        .byte 1, 24, 0, 18
        .byte 2, 34, 0, 15      ; flyer over the coin dip
        .byte 0, 41, 0, 19      ; walker that turns at the pit
        .byte 3, 55, 0, 17      ; chaser on the raised ground
        .byte 0, 66, 0, 19
        .byte 2, 73, 0, 16
        .byte $ff

; Sound effects (src/sfx.inc), one per event in SFX_* order. Pitch values are
; SID frequencies (PAL: Hz x 17.03); a slide is added every frame.
;              wave  AD   SR   pitch   slide   pulse len step at, by
.macro SFX w, ad, sr, f, sl, pw, ln, sa, st
        .byte w, ad, sr
        .word f, (sl) & $ffff
        .byte pw, ln, sa
        .word (st) & $ffff
.endmacro
sounds:
        .byte SFX_EVENTS
        SFX $40, $09, $00, $1a90,  $00c0, $80,  8,  0, 0         ; jump: a quick rising blip
        SFX $40, $08, $00, $41be,  0,      $20, 12,  4, $1606     ; coin: two bright notes (B, then E)
        SFX $40, $06, $00, $2000,  -$180, $80,  6,  0, 0         ; stomp: a short falling thump
        SFX $20, $0a, $00, $1800,  -$60,  $80, 20,  8, $0800    ; hurt: a falling buzz
        SFX $10, $08, $a8, $22cf,  0,      $80, 30, 10, $1158     ; goal: C, then G
        SFX $10, $0a, $a9, $1800,  -$20,  $80, 60,  0, 0         ; game over: a long slow fall
        SFX $40, $05, $00, $3400,  -$400, $40,  4,  0, 0         ; shoot: a short falling zap
        SFX $80, $05, $00, $0c00,  -$80,  $80,  4,  0, 0         ; block: a dull knock
        SFX $10, $08, $00, $1800,  $180,  $80, 16,  0, 0         ; power-up: a rising whoop

.ifdef SHOOT
; --- shooting (build.ps1 -Shoot): 4 pixels a frame for 40 frames, 2 at once,
; yellow; one hit for each enemy type but the hopper, which takes 3
shots:
        .byte 4 * 16, 40, 2, 7
        .byte %00101000, %10101010, %10101010, %00101000   ; a ball
        .byte 1, 3, 1, 1
        .byte 40                ; an enemy that shoots: every 40 steps (1.6 s)
        .assert * - shots = SHT_SIZE, error, "shooting section size"
.endif

; --- blocks and pickups: a bumped block turns into tile 10 (used); its item: tile 14 (heart: a life), 15 (star: the power-up) or 16 (diamond: 1000 points)
blocks:
        .byte 10                ; the used-block tile
        .byte 14, 15, 16, 14, 16   ; item tiles: extra life, power-up, bonus, heart, ammunition
        .byte 0                 ; flags
        .assert * - blocks = BK_SIZE, error, "blocks section size"

.ifdef HEALTH
; --- hearts and ammunition (build.ps1 -Health): 3 hearts, 5 shots to start
; with, at most 12, 4 from a pickup (BCD)
health:
        .byte 3, $05, $12, $04
        .assert * - health = HL_SIZE, error, "hearts section size"
.endif

; --- the map, packed by columns (build.ps1 makes it from map.s)
.segment "LEVMAP"
level_map:
        .incbin "test-map.bin"

; --- music: the test tune (music/test-tune.s, built into build/test-tune.sid)
; Only the game file's level holds the tune; the engine copies it to $5900.
.segment "LEVMUSIC"
music:
        .byte 2                 ; songs
        .word MUSIC_ADDR        ; made for
        .word MUSIC_ADDR        ; init (A = song - 1)
        .word MUSIC_ADDR + 3    ; play, once a frame
        .word music_end - music_data
music_data:
        .incbin "test-tune.sid", $7c + 2   ; (after the .sid header and the load address)
music_end:
