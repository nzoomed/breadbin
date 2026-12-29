; ---------------------------------------------------------------------------
; engine.inc - shared constants for the Breadbin engine (C64 side-scroller)
; ---------------------------------------------------------------------------

.include "level_format.inc"

; The map size in 2x2 meta-tiles is the level's own (MAP_MIN_W-MAP_MAX_W x
; MAP_MIN_H-MAP_MAX_H): map_cw and map_ch, in characters, are read from the
; header by level_init.
MAP_H           = MAP_MAX_H * 2     ; the most character rows (50)

; The map is kept packed (MAPDATA) and only a strip of it around the camera is
; unpacked (stream.inc): RING_COLS character columns of the character map
; (CHARMAP) and the colour map (COLMAP), map column c in place c & 63. Each
; row is RING_STRIDE bytes: places 0-39 are also kept in 64-103, so the 40
; columns from any place can be read in one piece.
RING_COLS       = 64
RING_STRIDE     = RING_COLS + 40    ; 104
MAP_W           = RING_STRIDE       ; (a row of the maps, in bytes)
; The strips hold the columns from STREAM_BEHIND left of the screen, so 11
; spare on either side of the screen and the column after it. A column is
; filled in two steps (unpack, copy) of about 25 raster lines each (with the
; IRQs, up to 57), done while STREAM_LINES are left before the flip, or one on
; any frame once the strips are STREAM_FORCE columns behind.
STREAM_BEHIND   = 11
STREAM_FORCE    = 5
STREAM_LINES    = 60

; Visible playfield in characters
SCR_COLS        = 40
SCR_ROWS        = 23  ; rows kept up to date: rows 23-24 are always under the status strip

; Camera limits: cx_max, cy_max, camx_max, camy_max (level.inc, from the map size)

; Memory map ---------------------------------------------------------------
; $0801-$3FFF  engine, then the level block (level_data: the game file holds the
;              HICODE image there, then the block, moved down over it at the start)
; $02A7-$02FF  TOPCODE: a falling drop (anim.inc; c64.cfg, main.s boot)
; $0334-$0397  each map row's colour runs (RUN_R, DIF_R: stream.inc); $0398-$03FF BSS4: the enemy types, the physics, the map's size (level.inc)
; $0400-$07FF  LOWCODE: enemies' shots (shots.inc; c64.cfg, main.s boot)
; $4000-$43FF  screen A        (VIC bank 1)
; $4400-$47FF  screen B
; $4800-$4FFF  charset (256 chars)
; $5000-$51FF  player sprites (4 frames + mirrored)
; $5200-$53BF  status bar sprites
; $5400-$57FF  enemy sprites (8 frames + mirrored), $5800 squashed enemy ($5840-$58DF: debug histogram)
; $5900-$66FF  music: the game's tune (music.inc); it may also use zero page $F0-$FF
; $8000-        character map strip (RING_STRIDE x the level's rows: 2,912 bytes for 14 tiles, 5,200 for 25)
;   colmap_hi    colour map strip, the same size, from the next page (part under BASIC ROM, banked out)
;   mapdata      the level's packed map, characters and sprites, copied here at the start, to $BC9D
;                (strip_layout, main.s: 9,384 bytes for a map 14 tiles tall, 4,792 for 25)
; $BC08-$BF4F  COLCODE: the colour runs, the frame's timing and the camera's steps (c64.cfg, main.s boot, game.inc)
; $BF50-$BFFF  HUDCODE: the status bar's setup (c64.cfg, main.s boot)
; $6700-$7D30  generated colour shift routine (camera moving left)
; $7D40-$7DFF  SKYCODE: the background's colours (sky.inc; c64.cfg, main.s boot, game.inc)
; $C000-$C07F  entry points of the generated colour shift rows
; $C080-$C0FF  HLCODE: hearts and ammunition (hearts.inc)
; $C100-$C3FF  coins taken in this level (TAKEN_*, stream.inc)
; $C400-$C6FF  stream.inc: a column being filled, the code that copies it
; $C700-$C83F  BSS2: the streamer's variables, the level's enemy list (enemies.inc)
; $C840-$C9FF  EXCODE: what a life lost brings back (stream.inc), the player's outline (c64.cfg, main.s boot)
; $CA00-$CE4B  BSS: level tables (character behaviour, physics, enemy types),
;              multiplexer lists + enemy tables
; $CE4C-$CFFF  FARCODE: the far ridge (far.inc), what the player rides on (rides.inc; c64.cfg, main.s boot)
; $E000-$F6BA  generated colour shift routine (right / down), under KERNAL ROM
; $F6BB-$FFF9  HICODE: the code that only sets a level up (c64.cfg, main.s boot)
; $7E10-$7FFE  BSS3: shots, enemy hits and some enemy tables (cleared at each level)
; $7E00-$7E0F  game variables kept from level to level (game.inc; +10..+13 the
;              tune's init and play addresses, music.inc)
GAME_VARS       = $7E00
GV_INIT         = GAME_VARS + 10 ; the tune's init routine (music.inc: g_minit)
GV_PLAY         = GAME_VARS + 12 ; the tune's play routine (music.inc: g_mplay)
GV_PIC          = GAME_VARS + 14 ; a song started with the title picture (game.inc: g_pic; src/picview.s)
GV_ASIDE        = GAME_VARS + 15 ; music.inc: part of the map set aside at TUNE_ASIDE (1), to go back when it moves; or the tune (2), while a level loads
TUNE_ASIDE      = $E000          ; (2 bytes: how many, then them) where the colour shifts go later: free until then
COLSHIFT_LEFT   = $6700
COLSHIFT_ASC    = $E000
SKY_STAGE       = $CA44 ; SKY_ROOM bytes (SKYCODE until the title picture is gone: c64.cfg)
COLROW_TABS     = $C000 ; entry points of the generated rows (gen_colour_shifts)
colrow_asc_lo   = COLROW_TABS
colrow_asc_hi   = COLROW_TABS + $20
colrow_left_lo  = COLROW_TABS + $40
colrow_left_hi  = COLROW_TABS + $60
DBG_HIST        = $5840 ; debug builds: logic-time histogram, 2 x 40 buckets x 2 bytes
COLRUN          = $0334 ; each map row's colour runs (stream.inc, run_track): only while a level plays (the KERNAL's tape buffer)
RUN_R           = COLRUN
DIF_R           = COLRUN + MAP_H
.assert DIF_R + MAP_H <= $0400, error, "the colour runs run into LOWCODE"
COL_CODE        = $BC08 ; COLCODE (c64.cfg), before it
SKY_ROOM        = $C0
COL_STAGE       = $CB04 ; (COLCODE until the title picture is gone: c64.cfg)
MAP_TOP         = COL_CODE ; the packed map (at mapdata, map_max bytes: strip_layout) ends here
MAP_DATA_MOST   = MAP_TOP - CHARMAP - RING_STRIDE * 4 * MAP_MIN_H    ; (its room for the lowest map, or a little more)
TAKEN_LO        = $C100 ; coins taken: column (low, high byte), row of the top-left cell
TAKEN_HI        = $C200
TAKEN_ROW       = $C300
TAKEN_MAX       = 255
SCREEN_A        = $4000
SCREEN_B        = $4400
CHARSET         = $4800
CHARMAP         = $8000
; (the colour map strip: at the page colmap_hi, after the character map strip; then the
; packed map, at mapdata. Both depend on the level's height: strip_layout, main.s)
.assert CHARMAP + RING_STRIDE * MAP_H * 2 + $100 <= MAP_TOP, error, "the tallest map's strips run into HUDCODE"

; D018 values: screen offset in the high nibble, charset ($0800 in bank) in bits 1-3
D018_A          = ((SCREEN_A & $3FFF) / $0400) << 4 | ((CHARSET & $3FFF) / $0800) << 1
D018_B          = ((SCREEN_B & $3FFF) / $0400) << 4 | ((CHARSET & $3FFF) / $0800) << 1

; Raster line where the frame is flipped (bottom border, below the last visible row)
FLIP_LINE       = 250

; Screen preparation runs after the game logic and uses whatever time is left,
; row by row, until the next frame starts (see main_loop). On frames with no
; colour RAM work it also runs before the logic, until this raster line:
PREP_EARLY_LINE = 40
PREP_MARGIN     = 0       ; lines kept spare (16 made little difference) after the logic's time, before the flip (prep_early)
EST_FALL        = 8       ; how fast logic_est comes down again, half lines a frame
; Sprite multiplexer
MAXV            = 21    ; virtual sprites per frame (the player, MAXE enemies, SH_MAX shots)
STRIP_LINE      = 232   ; the playfield ends here: lines 232-246 are a black status strip
HUD_IRQ_LINE    = STRIP_LINE - 2 ; IRQ waits for the line before the strip, blanks, then sets up the status bar
SPR_Y_MIN       = 30    ; game sprites are shown with Y from here...
SPR_Y_MAX       = STRIP_LINE - 22 ; ...to here (they must end before the strip)
VIEW_H          = STRIP_LINE - 55 ; visible playfield height in pixels (177)

; Sprites ($5000+ in VIC bank 1; pointer = offset in bank / 64)
SPR_PLAYER      = $5000             ; 4 frames facing right, then 4 facing left
SPR_HUD         = $5200             ; 7 status-bar sprites
SPR_ENEMY       = $5400             ; 4 types x 2 frames facing right, then mirrored
SPR_SQUASH      = $5800             ; squashed enemy (shared by all types)
PTR_PLAYER      = (SPR_PLAYER & $3FFF) / 64
PTR_HUD         = (SPR_HUD & $3FFF) / 64
PTR_ENEMY       = (SPR_ENEMY & $3FFF) / 64
SPR_SHOT        = $53C0             ; the player's shot (after the status-bar sprites)
PTR_SQUASH      = (SPR_SQUASH & $3FFF) / 64
PTR_SHOT        = (SPR_SHOT & $3FFF) / 64
HUD_Y           = 238               ; raster line of the status bar digits (8 lines tall)
HUD_X           = 100               ; sprite X of the first status sprite

; Player hitbox (the physics values come from the level, see level_format.inc)
PL_W            = 12
PL_H            = 20

; Enemies
MAXE            = 16    ; enemies near the screen at once (slots)
MAXOBJ          = 48    ; enemies in a level (the list they come from)
RETRY_FRAMES    = 16    ; enemies waiting near the screen for a slot try again this often
E_W             = 16    ; enemy hitbox
E_H             = 16
E_GRAVITY       = 5     ; enemy speeds are in 1/32 pixel per frame
E_MAX_FALL      = 96
E_HOP_VEL       = -112
E_HOP_FRAMES    = 50    ; hopper: frames between hops
E_FLY_RANGE     = 64    ; flyer: turns this far from where it started
E_CHASE_UP      = 28    ; chaser: walks to and fro while the player is so far above (e_y - py: 20 a tile higher, 36 two)
E_CHASE_RANGE   = 128   ; chaser: follows the player when this close
SQUASH_FRAMES   = 24
STOMP_DEPTH     = 8     ; feet this far into an enemy's top still count as a stomp
INVUL_FRAMES    = 100   ; blinking after losing a life

; Shots (shots.inc)
SH_PL           = 3     ; the player's shots in the air at once, at most
SH_MAX          = 4     ; shots in the air: the player's (slots 0 to sh_n - 1), then the enemies'
EG_WAIT         = 12    ; enemy steps before an enemy that comes onto the screen may shoot
RAPID_GAP       = 8     ; frames between the shots of rapid fire (the power-up, BKF_POWER_RAPID)
EG_Y            = (E_H - SH_H) / 2 ; an enemy's shot: its top, below the enemy's top
SH_W            = 8     ; shot hitbox: the art is the top-left 8 x 4 pixels of its sprite
SH_H            = 4
SH_FLASH        = 6     ; frames an enemy that was hit (and not beaten) shows white
.assert 1 + MAXE + SH_MAX <= MAXV, error, "MAXV has no room for the player, the enemies and the shots"
; Enemies are updated (and drawn) from ACTIVE_LEFT pixels left of the screen to
; ACTIVE_RIGHT right of its left edge, and only in columns ACT_FROM to
; ACT_TO - 1 of the map strips (stream_active): an enemy looks one column left
; of its own and two right, which must be in the strips.
ACTIVE_LEFT     = 64
ACTIVE_RIGHT    = 368
ACT_FROM        = 1
ACT_TO          = RING_COLS - 3   ; (an enemy moves 2 pixels before it looks)

; Camera follow: dead zone around the player (pixels from camera top-left)
CAM_MAX         = 3     ; max camera speed, pixels per frame (horizontal): as fast as the screens are prepared, on average
CAM_MAX_Y       = 3     ; vertical: a new screen every 3 frames is sustainable
DIAG_NEAR       = 1     ; a diagonal step when both axes get to their edges within this many frames (diag_pick)
MATCH_PX        = 44    ; moving sideways too, the camera goes up or down in step with that for a player at most this far off the dead zone (cam_y)
SOON_PX         = 12    ; the camera starts moving up or down early for a player this near the dead zone's edge, rising or falling (y_soon)
DZ_LEFT         = 136
DZ_RIGHT        = 168
DZ_TOP          = VIEW_H / 2 - 14
DZ_BOTTOM       = VIEW_H / 2 + 14

