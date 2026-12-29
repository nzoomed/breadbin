; ---------------------------------------------------------------------------
; level_format.inc - layout of a level block (format version 10)
;
; A level is one block of bytes. The game file is the engine followed directly
; by a level block, so a new level never needs the engine to be rebuilt:
;   game.prg = engine.prg + level.bin
; The block starts with this header. All offsets are counted from the start
; of the block; all 16-bit values are little-endian. See docs/level-format.md.
;
; The order (version 10): the map, then the sections marked (high), then the
; music and the title picture come last. What lies before the map must end
; below $4000; the map and the (high) sections are copied to MAPDATA together
; when a level starts (level_move), so they cost a level none of that room.
; They have MAP_DATA_MAX bytes there: when that is too little, any of the (high)
; sections may come before the map instead (high_ptr finds them in both places).
; ---------------------------------------------------------------------------

LF_VERSION      = 11

; header
LF_MAGIC        = 0     ; 3 bytes "LVL"
LF_VER          = 3     ; format version (LF_VERSION)
LF_BORDER       = 4     ; border colour
LF_BG           = 5     ; background colour            ($D021, bit pair 00)
LF_MC1          = 6     ; shared multicolour 1          ($D022, bit pair 01)
LF_MC2          = 7     ; shared multicolour 2          ($D023, bit pair 10)
LF_SPR_MC1      = 8     ; shared sprite colour 1        ($D025, bit pair 01)
LF_SPR_MC2      = 9     ; shared sprite colour 2        ($D026, bit pair 11)
LF_PLAYER_COL   = 10    ; player's own sprite colour    (bit pair 10)
LF_MAP_W        = 11    ; map width in tiles, low byte (high byte: LF_MAP_WH)
LF_MAP_H        = 12    ; map height in tiles, MAP_MIN_H-MAP_MAX_H
LF_START_X      = 13    ; player start: tile column, low byte (high byte: LF_START_XH)
LF_START_Y      = 14    ; player start: tile row the player stands in
LF_COIN_CHAR    = 15    ; character left behind when a coin is taken
LF_COIN_COLOUR  = 16    ; and its colour RAM value
LF_NUM_CHARS    = 17    ; characters in the set, 1-255 (0 = 256)
LF_NUM_TILES    = 18    ; tiles, 1-255 (0 = 256)
LF_NUM_ETYPES   = 19    ; enemy types, 1-MAX_ETYPES
LF_OFS_CHARS    = 20    ; -> character set: NUM_CHARS x 8 bytes (high)
LF_OFS_ATTR     = 22    ; -> character behaviour: 256 bytes of ATTR_* bits (high)
LF_OFS_TILES    = 24    ; -> tiles: 8 tables of NUM_TILES bytes each:
                        ;    chars top-left, top-right, bottom-left, bottom-right,
                        ;    then colour RAM values in the same order
LF_OFS_MAP      = 26    ; -> map, packed by columns (MP_* below)
LF_OFS_OBJECTS  = 28    ; -> objects: (enemy type + 32 x how often it comes back once beaten (0-7),
                        ;    tile column low, high, tile row) ..., $FF
LF_OFS_ETYPES   = 30    ; -> enemy types: 5 tables of NUM_ETYPES bytes each:
                        ;    behaviour, flags, speed, colour, score (BCD)
LF_OFS_PLAYER   = 32    ; -> player sprite frames: 4 x 64 bytes (high)
                        ;    (idle, run A, run B, jump; facing right)
LF_OFS_ENEMY    = 34    ; -> enemy sprite frames: NUM_ETYPES x 2 x 64 bytes (high)
                        ;    (2 animation frames per type, facing right)
LF_OFS_SQUASH   = 36    ; -> squashed enemy: 64 bytes (high)
LF_OFS_PHYSICS  = 38    ; -> player physics (PH_* below)
LF_OFS_ANIMS    = 40    ; -> animated characters (AN_* below); 0 = none
; version 2: games of several levels
LF_LEVEL_NUM    = 42    ; this level's number in the game, 1-99
LF_LEVEL_COUNT  = 43    ; levels in the game, 1-99 (level n is loaded from disk as "LEVEL nn")
LF_FLAGS        = 44    ; LFF_* bits below
LF_TITLE        = 45    ; the game's name for the title screen: TITLE_LEN glyph codes (font.inc)
; version 3: sound effects
LF_OFS_SOUNDS   = 66    ; -> sound effects (SF_* below); 0 = none
; version 4: music
LF_OFS_MUSIC    = 68    ; -> music (MS_* below); 0 = none: keep the music already in memory
LF_SONG         = 70    ; the song played in this level: 1-255, 0 = none
LF_TITLE_SONG   = 71    ; the song on the title screen (when this level is shown there), 0 = none
; version 5: maps of other sizes
LF_MAP_WH       = 72    ; map width in tiles, high byte
LF_START_XH     = 73    ; player start column, high byte
; version 6: a title picture
LF_OFS_PICTURE  = 74    ; -> the title picture (PIC_* below), 0 = none: shown when the game loads
; version 7: shooting
LF_OFS_SHOTS    = 76    ; -> the shooting settings (SHT_* below), 0 = no shooting
; version 8: blocks and pickups
LF_OFS_BLOCKS   = 78    ; -> blocks and pickups (BK_* below), 0 = none: blocks are only solid
; version 9: hearts and ammunition
LF_OFS_HEALTH   = 80    ; -> hearts and ammunition (HL_* below), 0 = none: a hit costs a life, shots are unlimited
; version 10 also: a second background colour, for the top of the map (sky.inc)
LF_SKY_ROW      = 82    ; the character row (8 pixels) where the background changes, 0 = one background
LF_SKY_COL      = 83    ; the background colour above it
; version 10 also: doors and rooms (doors.inc)
LF_OFS_DOORS    = 84    ; -> doors and rooms (DR_* below), 0 = none: the map is one room
LF_XSPR         = 86    ; the sprite number of 24 more frames kept after the tune (XS_* below), 0 = none
; version 10 also: far scenery (far.inc)
LF_FAR          = 87
FAR_RIDGE       = 1     ; characters 1-36 are a ridge and mountains that move more slowly
FAR_SKY         = 2     ; the rows above LF_SKY_ROW stand still
LF_BAND_ROW     = 88    ; a band of another background colour: from this character row (0: none) ...
LF_BAND_LINE    = 89    ; ... and its line (0-7) ...
LF_BAND_END     = 90    ; ... to line 3 of this row (sky.inc)
LF_BAND_COL     = 91    ; its colour
LF_HEADER_SIZE  = 92
; the frames at LF_XSPR (the game file's music section holds them after the tune, on a 64 byte
; border, also when there is no tune): enemy frames 3 and 4 of 4 types, the same facing left;
; then the player's outline, a hires sprite shown black over each of its 4 frames, and facing left
XS_OUTLINE      = 16
XS_COUNT        = 24

; doors and rooms: the character and colour a taken coin leaves in the rooms after the first (in the
; first: LF_COIN_CHAR), the number of those rooms, then the first column of each, in characters
; (tile column x 2: 2 bytes), left to right; then twice the number of doors, and the two tiles of
; each door: column in characters (2 bytes), tile row the player stands in
DR_CHAR         = 0
DR_COLOUR       = 1
DR_NROOMS       = 2
DR_END          = 3     ; bytes of one tile of a door
DR_MAX_ROOMS    = 8     ; rooms, with the first
DR_MAX_DOORS    = 16    ; (the engine reads the section with an 8-bit index)

; the title picture: a Koala picture (multicolour bitmap) without its load
; address, its colour RAM packed two cells a byte (version 11: before, 1000 bytes),
; then the viewer that shows it. Only the game file's level holds one, last in the block.
PIC_BITMAP      = 0     ; 8000 bytes
PIC_SCREEN      = 8000  ; 1000: colours of bit pairs 01 (high nibble) and 10 (low)
PIC_COLOUR      = 9000  ; 500: colour RAM, bit pair 11: cell 2n in byte n's low nibble, 2n + 1 in its high
PIC_BG          = 9500  ; 1: background colour, bit pair 00
PIC_SIZE        = 9501
; after the picture: its viewer (src/picview.s), copied here and run when the game loads
PIC_VIEWER      = $C400
PIC_VIEWER_MAX  = $300      ; ($C400-$C6FF: the streamer's, filled only at setup)
PIC_END         = $89A0 ; the block of a game file with a picture must end below this (picview.s, main.s)
PIC_FILE_AT     = $A000 ; where a bitmap of its own is loaded (LFF_PICFILE), and shown (picview.s)

; the map (version 5): the distinct columns of tiles, each kept once, and for
; each column of the map which of them it is. All offsets from the map start.
MP_NCOLS        = 0     ; number of distinct columns, 1-255 (0 = 256)
MP_OFS          = 1     ; NCOLS x 2: offset of each distinct column's runs
                        ; then MAP_W bytes: the distinct column of each map column
                        ; a column, top to bottom, adding up to the map height:
                        ; (count 1-127, tile) that many of one tile, or
                        ; (128 + count, tiles) that many tiles, each given
MAP_MIN_W       = 20    ; map width in tiles (one screen)
MAP_MAX_W       = 1000
MAP_MIN_H       = 12    ; map height in tiles (one screen)
MAP_MAX_H       = 25

LFF_PLAY        = 1     ; start playing at once, without the title screen (the editor's Play)
LFF_PICFILE     = 2     ; the title picture's bitmap is a file of its own ("TITLE"; on a cartridge EF_TITLE),
                        ; loaded to PIC_FILE_AT: the block holds the picture from PIC_SCREEN on (show_picture)
LFF_CONT        = $3c   ; bits 2-5: how many continues a game has, 0-9 (0: a game over goes back to the title)
LFF_MOVED       = $80   ; (set by the engine: the map and what follows are at mapdata; 0 in a file)
TITLE_LEN       = 21

; physics block (velocities in 1/256 pixel per frame, signed 16-bit)
PH_ACCEL        = 0
PH_FRICTION     = 2
PH_MAX_RUN      = 4
PH_GRAVITY      = 6
PH_JUMP_VEL     = 8     ; negative = up
PH_JUMP_CUT     = 10    ; upward speed is cut to this when jump is released
PH_MAX_FALL     = 12
PH_STOMP_BOUNCE = 14
PH_COYOTE       = 16    ; 1 byte: frames a jump still works after leaving a ledge
PH_JUMPBUF      = 17    ; 1 byte: frames a jump press is remembered before landing
PH_SIZE         = 18

MAX_ETYPES      = 4     ; enemy sprite memory holds 4 types x 2 frames (+ mirrored)

; sound effects: a count byte (0-SFX_MAX), then that many effects of SF_SIZE
; bytes, one for each event in SFX_* order (sfx.inc plays them on SID voice 3)
SF_WAVE         = 0     ; SID control bits without the gate: $10 triangle, $20 saw,
                        ; $40 pulse, $80 noise; 0 = no sound for this event
SF_AD           = 1     ; SID attack/decay
SF_SR           = 2     ; SID sustain/release
SF_FREQ         = 3     ; 2 bytes: starting pitch (SID frequency value)
SF_SLIDE        = 5     ; 2 bytes, signed: added to the pitch every frame
SF_PULSE        = 7     ; pulse width / 16 (128 = square)
SF_LEN          = 8     ; frames the note is held, 1-205; then it fades (release)
SF_STEP_AT      = 9     ; the frame the pitch steps (0 = never) ...
SF_STEP         = 10    ; 2 bytes, signed: ... by this much
SF_SIZE         = 12
SFX_MAX         = 9

; events, least important first (a more important one isn't cut off)
SFX_JUMP        = 0
SFX_COIN        = 1
SFX_STOMP       = 2
SFX_HURT        = 3
SFX_GOAL        = 4
SFX_OVER        = 5
SFX_SHOOT       = 6     ; (the least important: sfx_pri in sfx.inc)
SFX_BLOCK       = 7     ; a block bumped from below (version 8)
SFX_POWER       = 8     ; a pickup: an extra life, the power-up, a bonus (version 8)
SFX_EVENTS      = 9

; shooting (version 7): with it, fire shoots and up jumps (src/shots.inc)
SHT_SPEED       = 0     ; pixels a frame x 16, 1-SHT_MAX_SPEED (on NTSC the engine takes 5/6)
SHT_RANGE       = 1     ; frames (of 50 a second) a shot flies, 1-255
SHT_COUNT       = 2     ; shots in the air at once, 1-3
SHT_COLOUR      = 3     ; the shot's sprite colour (bit pair 10)
SHT_ART         = 4     ; 4 bytes: 4 rows of 4 multicolour pixels (the top-left of its sprite)
SHT_HITS        = 8     ; MAX_ETYPES bytes: hits each enemy type takes, 0 = can't be shot
SHT_EVERY       = 8 + MAX_ETYPES ; (version 9) enemy steps (2 frames each) between the shots of an
                        ; enemy type with ET_SHOOT
SHT_SIZE        = 9 + MAX_ETYPES
SHT_MAX_SPEED   = 128   ; 8 pixels a frame: shots look for enemies every other frame

; animated characters: a count byte (0-MAX_ANIMS), then for each animation
; a 4-byte entry followed by its frames: NUM_FRAMES x NUM_CHARS x 8 bytes
; (the characters of frame 0, then of frame 1, ...)
AN_FIRST_CHAR   = 0     ; first character of the run
AN_NUM_CHARS    = 1     ; characters in the run, 1-AN_MAX_CHARS
AN_NUM_FRAMES   = 2     ; frames, 2-255; 1 (0.7.0): a falling drop, with AN_NUM_CHARS 2 (anim.inc):
AD_DROP         = 0     ;   6 rows of the drop
AD_LEN          = 6     ;   how many characters it falls through, after AN_FIRST_CHAR (2-31)
AD_WAIT         = 7     ;   game frames until the next one
AD_SPLASH       = 8     ;   6 rows of its splash, then AD_LEN and AD_WAIT again
AD_SHOWN        = 7     ;   (game frames the splash shows)
AN_DELAY        = 3     ; game frames per animation frame, 1-255
AN_ENTRY        = 4
MAX_ANIMS       = 8
AN_MAX_CHARS    = 8     ; 64 bytes per frame

; enemy type flags
ET_GRAV         = 1     ; falls, lands on solid ground and platforms
ET_LEDGE        = 2     ; turns (or stops) at the edge of a ledge
ET_STOMP        = 4     ; can be killed by jumping on it
ET_SHOOT        = 8     ; (version 9) shoots at the player, with shooting on (shots.inc)

; enemy behaviours
EB_WALK         = 0     ; walks, turns at walls (and ledges with ET_LEDGE)
EB_HOP          = 1     ; hops forward every so often
EB_FLY          = 2     ; flies back and forth around its start, bobbing
EB_CHASE        = 3     ; walks towards the player when close
EB_RIDE         = 4     ; (0.7.0) no enemy: goes to and fro and carries the player (rides.inc); its
                        ;   object's bits 5-7: how far to the right (ET_GRAV: down), x 2 tiles, 1-7

; character behaviour bits (what a character does when the player touches it)
ATTR_SOLID      = 1
ATTR_ONEWAY     = 2     ; platform: solid from above only
ATTR_COIN       = 4
ATTR_GOAL       = 8     ; touching it finishes the level
                        ; (version 9) with ATTR_GIVES bits: GOAL_CHECK or GOAL_LOCKED (goals.inc)
GOAL_CHECK      = $20   ; with ATTR_GOAL: a checkpoint, where the player starts again after a life
GOAL_LOCKED     = $40   ; with ATTR_GOAL: a goal that opens once every enemy starting within
                        ; GOAL_NEAR pixels of it is beaten
GOAL_KEY        = $80   ; with ATTR_GOAL, also with GOAL_LOCKED: it needs the key (GIVE_KEY)
GOAL_NEAR       = 320   ; (20 tiles: a screen)
ATTR_BLOCK      = 16    ; (version 8) with ATTR_SOLID: bumped from below, it turns into
                        ;   the used-block tile and gives what ATTR_GIVES says
ATTR_GIVES      = $E0   ; a block: what it gives; a coin (ATTR_COIN): what it is (item = attr >> 5)
ATTR_HURT       = $10   ; (0.6.0) ATTR_BLOCK alone, not solid: hurts, as an enemy does (cactus, spikes, fire)
GIVE_KEY        = $C0   ; (version 10) a coin with these bits: the key (doors.inc)
GIVE_COIN       = $00   ;   a coin (a block: counted at once)
GIVE_LIFE       = $20   ;   an extra life (a block: the item appears on top of it)
GIVE_POWER      = $40   ;   the power-up: shooting, in a level that shoots after one
GIVE_BONUS      = $60   ;   1000 points
GIVE_HEART      = $80   ;   (version 9) a heart back
GIVE_AMMO       = $A0   ;   (version 9) ammunition: HL_AMMO_PICK shots

; blocks and pickups (version 8): blocks are 2 x 2 tiles on even cells, like coins
BK_USED         = 0     ; the tile a bumped block turns into
BK_ITEMS        = 1     ; 5 bytes: the tile of the item a block gives: extra life, power-up, bonus,
                        ;   heart, ammunition (version 8: 3 bytes, then the flags)
BK_FLAGS        = 6     ; BKF_* bits
BK_SIZE         = 7
BK_NITEMS       = 5
BKF_POWER_SHOOT = 1     ; shooting only after the power-up (lost with a life)
BKF_POWER_RAPID = 2     ; (version 9) the power-up gives rapid fire: fire held shoots every
                        ;   RAPID_GAP frames

; hearts and ammunition (version 9, src/hearts.inc). The numbers of shots are BCD.
HL_HEARTS       = 0     ; hearts in each life, 1-HL_MAX_HEARTS: a hit takes one, the last one a life
HL_AMMO         = 1     ; shots at the start of each life and level (BCD)
HL_AMMO_MAX     = 2     ; the most shots carried (BCD, 1-99); 0 = shots are unlimited
HL_AMMO_PICK    = 3     ; shots an ammunition pickup gives (BCD)
HL_SIZE         = 4
HL_MAX_HEARTS   = 3

; ---------------------------------------------------------------------------
; The status-bar font's glyph codes (src/font.inc), used for the game's name
GLYPH_SPACE     = 12

; Text as glyph codes: digits, space, A-Z, ! . -  (anything else becomes a space)
.macro GTEXT s
.repeat .strlen(s), i
    .if .strat(s, i) >= '0' .and .strat(s, i) <= '9'
        .byte .strat(s, i) - '0'
    .elseif .strat(s, i) >= 'A' .and .strat(s, i) <= 'Z'
        .byte .strat(s, i) - 'A' + 13
    .elseif .strat(s, i) = '!'
        .byte 39
    .elseif .strat(s, i) = '.'
        .byte 40
    .elseif .strat(s, i) = '-'
        .byte 41
    .else
        .byte GLYPH_SPACE
    .endif
.endrepeat
.endmacro

; music: one tune (a .sid's C64 data, with any number of songs) for the whole
; game. Only the game file's own level holds it; the engine copies it to
; MUSIC_ADDR at start-up, so the level files loaded later have none.
MS_SONGS        = 0     ; the number of songs, 1-255
MS_LOAD         = 1     ; 2 bytes: where the data goes: MUSIC_ADDR
MS_INIT         = 3     ; 2 bytes: init (A = song - 1)
MS_PLAY         = 5     ; 2 bytes: play, called once a frame
MS_LEN          = 7     ; 2 bytes: the length of the data, at most MUSIC_MAX
MS_DATA         = 9     ; the data
MUSIC_ADDR      = $5900 ; a tune is made for this address ...
MUSIC_END       = $6700 ; ... and must end below this (the left colour shift routine)
MUSIC_MAX       = MUSIC_END - MUSIC_ADDR
MUSIC_ZP        = $F0   ; zero page $F0-$FF is the tune's: the engine's ends below it
