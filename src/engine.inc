; ---------------------------------------------------------------------------
; engine.inc - shared constants for the C64 side-scroller engine
; ---------------------------------------------------------------------------

; Level size in 2x2 meta-tiles (as the editor will export it)
LEVEL_TW        = 80
LEVEL_TH        = 25

; Expanded level size in characters (8x8 pixel cells)
MAP_W           = LEVEL_TW * 2      ; 160
MAP_H           = LEVEL_TH * 2      ; 50

; Visible playfield in characters
SCR_COLS        = 40
SCR_ROWS        = 25

; Camera limits
CX_MAX          = MAP_W - SCR_COLS  ; last coarse column
CY_MAX          = MAP_H - SCR_ROWS  ; last coarse row
CAMX_MAX        = CX_MAX * 8        ; in pixels
CAMY_MAX        = CY_MAX * 8

; Memory map ---------------------------------------------------------------
; $0801-$3FFF  program + data
; $4000-$43FF  screen A        (VIC bank 1)
; $4400-$47FF  screen B
; $4800-$4FFF  charset (256 chars)
; $5000-$66FF  sprites (player, status bar, enemies in phase 3)
; $8000-$9F3F  expanded character map (MAP_W x MAP_H)
; $A000-$BF3F  expanded colour map    (under BASIC ROM, which is banked out)
; $6700-$7F06  generated colour shift routine (camera moving left)
; $C000-$CBD0  generated colour shift routine (up, bottom half of the screen)
; $CF00-$CF3F  edge buffers
; $E000-$F89C  generated colour shift routine (right / down), under KERNAL ROM
COLSHIFT_LEFT   = $6700
COLSHIFT_ASC    = $E000
COLSHIFT_UP     = $C000
UP_SPLIT        = 13    ; moving up: rows 13-24 shifted, rows 0-12 from the map
edge_left       = $CF00
edge_right      = $CF20
SCREEN_A        = $4000
SCREEN_B        = $4400
CHARSET         = $4800
CHARMAP         = $8000
COLMAP          = $A000

; D018 values: screen offset in the high nibble, charset ($0800 in bank) in bits 1-3
D018_A          = ((SCREEN_A & $3FFF) / $0400) << 4 | ((CHARSET & $3FFF) / $0800) << 1
D018_B          = ((SCREEN_B & $3FFF) / $0400) << 4 | ((CHARSET & $3FFF) / $0800) << 1

; Raster line where the frame is flipped (bottom border, below the last visible row)
FLIP_LINE       = 250

; How many screen rows of the back buffer to prepare per frame
PREP_ROWS_BUSY  = 6     ; on a frame that also shifts colour RAM
PREP_ROWS_UP    = 3     ; on a frame that moved up (heavier colour work)
PREP_ROWS_FREE  = 22    ; on a frame with no colour work

; Sprites ($5000+ in VIC bank 1; pointer = offset in bank / 64)
SPR_PLAYER      = $5000             ; 4 frames facing right, then 4 facing left
SPR_HUD         = $5200             ; 7 status-bar sprites
PTR_PLAYER      = (SPR_PLAYER & $3FFF) / 64
PTR_HUD         = (SPR_HUD & $3FFF) / 64
HUD_Y           = 236               ; raster line of the status bar digits
HUD_X           = 100               ; sprite X of the first status sprite

; Character attributes (what a tile does when the player touches it)
ATTR_SOLID      = 1
ATTR_ONEWAY     = 2     ; platform: solid from above only
ATTR_COIN       = 4

; Player hitbox and physics (velocities in 1/256 pixel per frame).
; These become sliders in the editor.
PL_W            = 12
PL_H            = 20
PL_START_X      = 16
PL_START_Y      = 20 * 16 - PL_H
ACCEL           = 28
FRICTION        = 40
MAX_RUN         = 400
GRAVITY         = 38
JUMP_VEL        = -1088
JUMP_CUT        = -320  ; upward speed is cut to this when jump is released
MAX_FALL        = 1024
COYOTE_FRAMES   = 6     ; can still jump this long after walking off a ledge
JUMPBUF_FRAMES  = 6     ; a jump pressed this long before landing still counts

; Camera follow: dead zone around the player (pixels from camera top-left)
CAM_MAX         = 4     ; max camera speed, pixels per frame (horizontal)
CAM_MAX_Y       = 3     ; vertical: a new screen every 3 frames is sustainable
DZ_LEFT         = 136
DZ_RIGHT        = 168
DZ_TOP          = 84
DZ_BOTTOM       = 116

; Colours
COL_BORDER      = 0     ; black
COL_SKY         = 14    ; light blue
COL_MC1         = 9     ; brown   (bit pair 01)
COL_MC2         = 11    ; d. grey (bit pair 10)
