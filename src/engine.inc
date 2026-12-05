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
SCR_ROWS        = 23  ; rows kept up to date: rows 23-24 are always under the status strip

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
; $5000-$51FF  player sprites (4 frames + mirrored)
; $5200-$53BF  status bar sprites
; $5400-$57FF  enemy sprites (8 frames + mirrored), $5800 squashed enemy
; $8000-$9F3F  expanded character map (MAP_W x MAP_H)
; $A000-$BF3F  expanded colour map    (under BASIC ROM, which is banked out)
; $6700-$7D1A  generated colour shift routine (camera moving left)
; $C000-$C9D8  generated colour shift routine (up, bottom half of the screen)
; $CC00-$CEFF  BSS: multiplexer lists + enemy tables
; $CF00-$CF3F  edge buffers ($CF40-$CFDF: debug histogram)
; $E000-$F6A4  generated colour shift routine (right / down), under KERNAL ROM
COLSHIFT_LEFT   = $6700
COLSHIFT_ASC    = $E000
COLSHIFT_UP     = $C000
UP_SPLIT        = 13    ; moving up: rows 13-22 shifted, rows 0-12 from the map
edge_left       = $CF00
edge_right      = $CF20
DBG_HIST        = $CF40 ; debug builds: logic-time histogram, 2 x 40 buckets x 2 bytes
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

; Screen preparation runs after the game logic and uses whatever time is left,
; row by row, until the next frame starts (see main_loop). On frames with no
; colour RAM work it also runs before the logic, until this raster line:
PREP_EARLY_LINE = 40
; Sprite multiplexer
MAXV            = 16    ; virtual sprites per frame (player + enemies)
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
PTR_SQUASH      = (SPR_SQUASH & $3FFF) / 64
COL_PLAYER      = 2                 ; red
HUD_Y           = 238               ; raster line of the status bar digits (8 lines tall)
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

; Enemies
MAXE            = 16    ; enemies per level
E_W             = 16    ; enemy hitbox
E_H             = 16
E_GRAVITY       = 5     ; enemy speeds are in 1/32 pixel per frame
E_MAX_FALL      = 96
E_HOP_VEL       = -112
E_HOP_FRAMES    = 50    ; hopper: frames between hops
E_FLY_RANGE     = 64    ; flyer: turns this far from where it started
E_CHASE_RANGE   = 128   ; chaser: follows the player when this close
SQUASH_FRAMES   = 24
STOMP_DEPTH     = 8     ; feet this far into an enemy's top still count as a stomp
STOMP_BOUNCE    = -800
INVUL_FRAMES    = 100   ; blinking after losing a life
ACTIVE_LEFT     = 64    ; enemies are updated from this far left of the screen...
ACTIVE_WIDTH    = 432   ; ...across this many pixels

; Camera follow: dead zone around the player (pixels from camera top-left)
CAM_MAX         = 4     ; max camera speed, pixels per frame (horizontal)
CAM_MAX_Y       = 3     ; vertical: a new screen every 3 frames is sustainable
DZ_LEFT         = 136
DZ_RIGHT        = 168
DZ_TOP          = VIEW_H / 2 - 14
DZ_BOTTOM       = VIEW_H / 2 + 14

; Colours
COL_BORDER      = 0     ; black
COL_SKY         = 14    ; light blue
COL_MC1         = 9     ; brown   (bit pair 01)
COL_MC2         = 11    ; d. grey (bit pair 10)
