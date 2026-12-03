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
; $5000-$7FFF  free (sprites in phase 3)
; $8000-$9F3F  expanded character map (MAP_W x MAP_H)
; $A000-$BF3F  expanded colour map    (under BASIC ROM, which is banked out)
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
PREP_ROWS_BUSY  = 3     ; on a frame that also rewrites colour RAM
PREP_ROWS_FREE  = 13    ; on a frame that does not

; Colours
COL_BORDER      = 0     ; black
COL_SKY         = 14    ; light blue
COL_MC1         = 9     ; brown   (bit pair 01)
COL_MC2         = 11    ; d. grey (bit pair 10)
