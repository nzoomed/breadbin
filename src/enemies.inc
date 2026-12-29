; ---------------------------------------------------------------------------
; enemies.inc - enemies driven by a type table + a list of start positions
;
; Each enemy type is one row in the tables below: behaviour, flags, speed,
; colour and stomp score. The editor (phase 4) will write these tables and the
; level's object list; the behaviours themselves are engine code.
;
; Behaviours
;   0 walk   walks, turns at walls (and at ledges with ET_LEDGE)
;   1 hop    hops every E_HOP_FRAMES, moving sideways while in the air
;   2 fly    flies back and forth around its start, bobbing up and down
;   3 chase  walks towards the player when close, stops at walls and ledges
;   4 ride   carries the player to and fro (rides.inc)
;
; Each enemy is updated every 2nd frame (even ones on even frames), moving
; twice as far; touching the player is checked every frame.
; Positions: e_xh:e_xl:e_xf and e_yh:e_yl:e_yf (pixels + 1/256), top-left of a
; 16x16 hitbox. Speeds e_vx/e_vy are signed, in 1/32 pixel per frame.
; ---------------------------------------------------------------------------


.pushseg
.segment "BSS"
e_type:  .res MAXE
e_state: .res MAXE      ; 0 gone, 1 alive, 2 squashed (e_timer counts down), 3 something to ride on (rides.inc)
e_act:   .res MAXE      ; near the screen this frame (updated + drawn)
e_xl:    .res MAXE
e_xh:    .res MAXE
e_xf:    .res MAXE
e_yl:    .res MAXE
e_yh:    .res MAXE
e_yf:    .res MAXE
e_vx:    .res MAXE
e_vy:    .res MAXE
e_dir:   .res MAXE      ; 0 right, 1 left
.popseg

.pushseg
.segment "BSS3"
e_ground: .res MAXE
e_timer: .res MAXE
e_phase: .res MAXE
e_hxl:   .res MAXE      ; start position (flyers turn / bob around it)
e_hxh:   .res MAXE
e_ccol:  .res MAXE      ; last front cell that passed the wall/ledge checks
e_hyl:   .res MAXE      ; (as far after e_hxl as e_yl is after e_xl: rides.inc)
e_hyh:   .res MAXE
e_crow:  .res MAXE
e_hits:  .res MAXE      ; shots taken (shots.inc)
e_flash: .res MAXE      ; frames left showing white after a hit
vis_e:   .res MAXE      ; the enemies drawn last frame alive (draw_enemies), and
vis_n:   .res 1         ;   how many
vis_i:   .res 1
.popseg

.pushseg
.segment "BSS2"
OB_KEPT  = $82          ; ob_st: beaten before the last checkpoint
OB_TYPE  = 3            ; ob_t: the bits of the type
; the level's enemies, sorted by x (enemies_load)
ob_t:    .res MAXOBJ    ; bits 0-1 type, 5-7 how often it comes back once beaten (LF_OFS_OBJECTS), 2-4 how often still
ob_xl:   .res MAXOBJ    ; start x in pixels
ob_xh:   .res MAXOBJ
ob_ty:   .res MAXOBJ    ; start row in tiles
ob_st:   .res MAXOBJ    ; 0 waiting, 1 in a slot, 2 gone (squashed or fallen out), $82 gone for good
ob_n:    .res 1
ob_lo:   .res 1         ; ob_lo .. ob_hi - 1: the enemies starting in act_lo .. act_hi
ob_hi:   .res 1
ob_all:  .res 1         ; 1: place every enemy starting there (after a reset)
ob_retry: .res 1        ; frames until enemies waiting near the screen try again (0: none)
ob_hin:  .res 2         ; enemies_spawn looks at the list only when act_hi >= ob_hin
ob_hout: .res 2         ;   or act_hi < ob_hout, or act_lo < ob_lin, or act_lo >= ob_lout:
ob_lin:  .res 2         ;   when an end of act_lo .. act_hi crossed the start of an enemy
ob_lout: .res 2         ;   (ob_gate)
ob_key:  .res 4         ; enemies_load: the entry being sorted
e_obj:   .res MAXE      ; the slot's enemy in the list
.popseg

; ---------------------------------------------------------------------------
; At the start of a level: read the level's enemies (MAXOBJ at most), sorted
; by x, then place them (enemies_init).
;
; Only MAXE enemies are kept in slots and moved: those near the screen. An
; enemy takes a slot when its start comes inside act_lo .. act_hi (the area
; around the screen, stream_active) as the camera moves; away from that area
; it is frozen, as long as no other enemy needs its slot (then it starts again
; from its start the next time).
; A squashed enemy, or one that fell out, stays gone until a life is lost; one that
; was gone when the player touched a checkpoint stays gone after that too.
; One that comes back (ob_t) is waiting again instead, as often as it says: so a few keep coming, rather than
; all standing there at once. It comes in at once, from the side of the screen (ob_edge), or else from its
; start if that is off the screen; a chaser then comes however far away the player is.
.segment "HICODE"
enemies_load:
        ldx #0
        ldy #0
@obj:   lda (lv_obj),y
        cmp #$ff
        beq @sort
        cpx #MAXOBJ
        bcs @sort
        sta ob_t,x
        iny
        lda (lv_obj),y          ; tile X * 16 (2 bytes)
        jsr tile_px
        sta ob_xl,x
        iny
        lda (lv_obj),y          ; (the high byte x 16)
        asl a
        asl a
        asl a
        asl a
        ora et
        sta ob_xh,x
        iny
        lda (lv_obj),y
        sta ob_ty,x
        lda #0                  ; (not beaten)
        sta ob_st,x
        iny
        inx
        bne @obj
@sort:  stx ob_n                ; insertion sort by x
        ldx #1
@si:    cpx ob_n
        bcc :+
        jmp enemies_init        ; (in CODE: a branch cannot reach it)
:
        lda ob_t,x
        sta ob_key
        lda ob_xl,x
        sta ob_key + 1
        lda ob_xh,x
        sta ob_key + 2
        lda ob_ty,x
        sta ob_key + 3
        txa
        tay
@sj:    cpy #0
        beq @put
        lda ob_key + 1          ; key >= entry j - 1: it goes at j
        cmp ob_xl - 1,y
        lda ob_key + 2
        sbc ob_xh - 1,y
        bcs @put
        lda ob_t - 1,y          ; else entry j - 1 moves up
        sta ob_t,y
        lda ob_xl - 1,y
        sta ob_xl,y
        lda ob_xh - 1,y
        sta ob_xh,y
        lda ob_ty - 1,y
        sta ob_ty,y
        dey
        jmp @sj
@put:   lda ob_key
        sta ob_t,y
        lda ob_key + 1
        sta ob_xl,y
        lda ob_key + 2
        sta ob_xh,y
        lda ob_key + 3
        sta ob_ty,y
        inx
        jmp @si

.segment "CODE"

.pushseg
.segment "BSS3"
dbase:  .res 1                  ; the sprite number of the enemies' frames shown now
.popseg

.pushseg
.segment "BSS3"                  ; (0 at the start of a level)
ob_side:    .res 1              ; the side the next one comes from (ob_edge)
.popseg

; The player touched a checkpoint: whoever is beaten now stays so, also after a life
.pushseg
.segment "EXCODE"
enemies_keep:
        lda taken_n             ; (and what was taken by now: taken_back, and
        sta tk_keep             ; the shots: hearts_fill)
        lda ammo
        sta cp_ammo
        ldx #MAXE - 1
@lie:   lda e_state,x           ; (one still lying there squashed: gone at once)
        cmp #2
        bne :+
        jsr e_free
:       dex
        bpl @lie
        ldx ob_n
        beq @done
@obj:   lda ob_st - 1,x
        cmp #2
        bne :+
        lda #OB_KEPT
        sta ob_st - 1,x
:       dex
        bne @obj
@done:  rts
.popseg

; Place the level's enemies again (at the start, and after losing a life):
; every slot free, every enemy waiting (but those gone for good, enemies_keep); the next enemies_update places those
; starting around the screen.
; enemies_room: the player went through a door (doors.inc): the same, but those
; beaten stay so, also one still lying there squashed.
enemies_room:
        lda #OB_KEPT
        .byte $2c               ; (skip the next instruction)
enemies_init:
        lda #OB_KEPT & $80
        sta ob_key              ; what is kept of ob_st
        ldx #MAXE - 1
@clr:   lda e_state,x
        cmp #2
        bne :+
        ldy e_obj,x
        jsr ob_beaten
        sta ob_st,y
:       lda #0
        sta e_state,x
        sta e_act,x
        dex
        bpl @clr
        ldx #SH_MAX - 1         ; and no shots in the air (shots.inc), and the
:       sta sh_st,x             ; next shot needs a new press (not the one
        dex                     ; that started the game)
        bpl :-
        lda #1
        sta sh_fire
        ldx ob_n
        beq @none
@ob:    lda ob_st - 1,x
        and ob_key
        sta ob_st - 1,x
        lda ob_key
        and #2
        bne :+                  ; (a door: they come back as often as was left)
        lda ob_t - 1,x
        and #$e3
        sta ob_t - 1,x
        lsr a
        lsr a
        lsr a
        ora ob_t - 1,x          ; (bits 0-1 of it are 0: bits 3-4 were)
        sta ob_t - 1,x
:       dex
        bne @ob
@none:  lda #0
        sta ob_retry
        lda #1
        sta ob_all
        rts

; Once a frame, after stream_active (not in frames that shift colour RAM):
; enemies whose start came inside act_lo .. act_hi take a free slot. It looks
; at the list only when an end of act_lo .. act_hi crossed the start of an
; enemy, so most frames it only compares.
enemies_spawn:
        lda ob_all
        bne @all
        lda act_hi
        cmp ob_hin
        lda act_hi + 1
        sbc ob_hin + 1
        bcs @edges
        lda act_hi
        cmp ob_hout
        lda act_hi + 1
        sbc ob_hout + 1
        bcc @edges
        lda act_lo
        cmp ob_lin
        lda act_lo + 1
        sbc ob_lin + 1
        bcc @edges
        lda act_lo
        cmp ob_lout
        lda act_lo + 1
        sbc ob_lout + 1
        bcs @edges
        lda ob_retry            ; enemies waiting near the screen: again
        beq :+                  ; when the count runs out
        dec ob_retry
        bne :+
        jmp ob_again
:       rts

@all:
        lda #0                  ; after a reset: all of them
        sta ob_all
        ldy #0
@a1:    cpy ob_n                ; ob_lo: the first at act_lo or right of it
        bcs @a1d
        lda ob_xl,y
        cmp act_lo
        lda ob_xh,y
        sbc act_lo + 1
        bcs @a1d
        iny
        bne @a1
@a1d:   sty ob_lo
@a2:    cpy ob_n                ; then up to act_hi, each placed
        bcs @a2d
        lda ob_xl,y
        cmp act_hi
        lda ob_xh,y
        sbc act_hi + 1
        bcs @a2d
        jsr e_spawn
        iny
        bne @a2
@a2d:   sty ob_hi
        jmp ob_gate

@edges: ldy ob_hi               ; the right end moved right: enemies come in
@r1:    cpy ob_n
        bcs @r2
        lda ob_xl,y
        cmp act_hi
        lda ob_xh,y
        sbc act_hi + 1
        bcs @r2
        lda ob_xl,y             ; (and not left of act_lo)
        cmp act_lo
        lda ob_xh,y
        sbc act_lo + 1
        bcc :+
        jsr e_spawn
:       iny
        bne @r1
@r2:    cpy #0                  ; ... or left: they go out
        beq @r2d
        lda ob_xl - 1,y
        cmp act_hi
        lda ob_xh - 1,y
        sbc act_hi + 1
        bcc @r2d
        dey
        jmp @r2
@r2d:   sty ob_hi
        ldy ob_lo               ; the left end moved left: enemies come in
@q1:    cpy #0
        beq @q2
        lda ob_xl - 1,y
        cmp act_lo
        lda ob_xh - 1,y
        sbc act_lo + 1
        bcc @q2
        dey
        lda ob_xl,y             ; (and not right of act_hi)
        cmp act_hi
        lda ob_xh,y
        sbc act_hi + 1
        bcs @q1
        jsr e_spawn
        jmp @q1
@q2:    cpy ob_n                ; ... or right: they go out
        bcs @q2d
        lda ob_xl,y
        cmp act_lo
        lda ob_xh,y
        sbc act_lo + 1
        bcs @q2d
        iny
        bne @q2
@q2d:   sty ob_lo
        ; fall through

; The starts nearest each end of act_lo .. act_hi, around ob_lo and ob_hi
; (+1, so each test is >= or <; with none there, values no test passes)
ob_gate:
        ldy ob_hi               ; ob_hin: entry ob_hi
        cpy ob_n
        bcs @h1
        lda ob_xl,y
        clc
        adc #1
        sta ob_hin
        lda ob_xh,y
        adc #0
        sta ob_hin + 1
        jmp @h2
@h1:    lda #$ff
        sta ob_hin
        sta ob_hin + 1
@h2:    lda #0                  ; ob_hout: entry ob_hi - 1
        sta ob_hout
        sta ob_hout + 1
        cpy #0
        beq @l1
        lda ob_xl - 1,y
        clc
        adc #1
        sta ob_hout
        lda ob_xh - 1,y
        adc #0
        sta ob_hout + 1
@l1:    ldy ob_lo               ; ob_lin: entry ob_lo - 1
        lda #0
        sta ob_lin
        sta ob_lin + 1
        cpy #0
        beq @l2
        lda ob_xl - 1,y
        clc
        adc #1
        sta ob_lin
        lda ob_xh - 1,y
        adc #0
        sta ob_lin + 1
@l2:    cpy ob_n                ; ob_lout: entry ob_lo
        bcs @l3
        lda ob_xl,y
        clc
        adc #1
        sta ob_lout
        lda ob_xh,y
        adc #0
        sta ob_lout + 1
        rts
@l3:    lda #$ff
        sta ob_lout
        sta ob_lout + 1
        rts

; Enemies starting in act_lo .. act_hi that wait (no slot was free, or theirs
; was taken): up to 2 of those whose start is off the screen take a slot. One
; whose start is on the screen waits, so that it doesn't appear from nowhere.
ob_again:
        lda #2
        sta ob_key + 1
        ldy ob_lo
@a:     cpy ob_hi
        bcs @d
        lda ob_st,y
        bne @n
        lda ob_xl,y             ; off the screen: x - camx + 32 >= 360
        sec
        sbc camx
        sta t16
        lda ob_xh,y
        sbc camx + 1
        sta t16 + 1
        lda t16
        clc
        adc #32
        sta t16
        lda t16 + 1
        adc #0
        beq @on
        cmp #>360
        bne @off                ; (far right, or left: negative)
        lda t16
        cmp #<360
        bcs @off
@on:    jsr ob_back             ; on the screen: one that comes back comes in from the side
        beq @wait
        jsr ob_edge
        bcc @one
@wait:  lda #RETRY_FRAMES       ; (or later)
        sta ob_retry
        bne @n
@off:   jsr ob_back
        beq :+
        jsr ob_edge             ; (from the side too, near the player, if it can)
        bcc @one
:       jsr e_spawn
        bcs @d                  ; no slot: it tries again later
@one:   dec ob_key + 1
        beq @more
@n:     iny
        bne @a
@d:     rts
@more:  lda #RETRY_FRAMES       ; (2 placed: any more, later)
        sta ob_retry
        rts

; Enemy Y of the list is beaten: A = its new ob_st, waiting (0) if it comes back once more, else gone (2)
ob_beaten:
        lda ob_t,y
        and #$1c
        beq @gone
        lda ob_t,y
        sec
        sbc #4
        sta ob_t,y
        lda #0
        rts
@gone:  lda #2
        rts

; Z clear if enemy Y was beaten before (and comes back)
ob_back:
        lda ob_t,y
        lsr a
        lsr a
        lsr a
        eor ob_t,y
        and #$1c
        rts

; Enemy Y comes back: into a free slot just off the screen, from the left and
; the right in turn, or else from the other side, where there is room for it at its start's height (and, if it falls, ground
; somewhere below). Carry set if it can't. Keeps Y.
ob_edge:
        sty ob_key + 2
        lda ob_side             ; 0 from the left, 1 from the right (facing left)
        sta ob_key + 3
        eor #1
        sta ob_side
        jsr @try
        bcc @in
        lda ob_key + 3
        eor #1
        sta ob_key + 3
        jsr @try
        ldy ob_key + 2
        bcs @out
@in:    ldy ob_key + 2
        jsr e_spawn
        bcs @out
        lda t16
        sta e_xl,x
        lda t16 + 1
        sta e_xh,x
        lda ob_key + 3
        sta e_dir,x
@out:   rts
; Is there room at side ob_key + 3? t16 = the x there
@try:   ldx ob_key + 3
        lda camx
        clc
        adc @lo,x
        and #$f8                ; (on a cell, so it is 2 wide)
        sta t16
        lda camx + 1
        adc @hi,x
        sta t16 + 1
        bmi @no
        lda t16                 ; in the room, and where the map strips hold the map
        cmp camx_min
        lda t16 + 1
        sbc camx_min + 1
        bcc @no
        lda t16
        cmp act_lo
        lda t16 + 1
        sbc act_lo + 1
        bcc @no
        lda px_max
        cmp t16
        lda px_max + 1
        sbc t16 + 1
        bcc @no
        lda t16
        adc #E_W - 1            ; (carry set)
        tax
        lda t16 + 1
        adc #0
        cpx act_hi
        sbc act_hi + 1
        bcc :+
@no:    sec
        rts
:
        lda t16 + 1             ; its columns and rows
        lsr a
        sta ccol1
        lda t16
        ror a
        lsr ccol1
        ror a
        lsr ccol1
        ror a
        sta ccol0
        clc
        adc #1
        sta ccol1
        ldy ob_key + 2
        lda ob_ty,y
        asl a
        sta crow
        lda #ATTR_SOLID
        sta cmask
        jsr scan_row
        bcs @no
        inc crow
        jsr scan_row
        bcs @no
        ldy ob_key + 2          ; ground below?
        lda ob_t,y
        and #OB_TYPE
        tay
        lda et_flags,y
        and #ET_GRAV
        beq @yes
        lda #ATTR_SOLID | ATTR_ONEWAY
        sta cmask
@down:  inc crow
        lda crow
        cmp map_ch
        bcs @no
        jsr scan_row
        bcc @down
@yes:   clc
        rts
@lo:    .byte <(-24), <336
@hi:    .byte >(-24), >336

; Enemy Y of the list into a free slot (X), if it is waiting and there is one.
; Keeps Y.
e_spawn:
        lda ob_st,y
        bne @nw
        ldx #MAXE - 1
@f:     lda e_state,x
        beq @slot
        dex
        bpl @f
        ldx #MAXE - 1           ; none free: take one from an enemy frozen
@fz:    lda e_act,x             ; away from the screen
        beq @take
        dex
        bpl @fz
@no:    lda #RETRY_FRAMES       ; no slot: it stays waiting, and tries again
        sta ob_retry            ; later
@nw:    sec
        rts
@take:  lda e_state,x           ; (that one waits to come back, unless it
        cmp #2                  ; was squashed: then it stays gone)
        beq :+
        lda #0
:       sty ob_key
        jsr e_free
        ldy ob_key
@slot:  tya
        sta e_obj,x
        lda #1
        sta ob_st,y
        sta e_state,x
        sta e_dir,x             ; start facing left
        lda ob_t,y
        and #OB_TYPE
        sta e_type,x
        lda ob_xl,y
        sta e_xl,x
        sta e_hxl,x
        lda ob_xh,y
        sta e_xh,x
        sta e_hxh,x
        lda ob_ty,y             ; tile Y * 16
        jsr tile_px
        sta e_yl,x
        sta e_hyl,x
        lda et
        sta e_yh,x
        sta e_hyh,x
        lda #0
        sta e_xf,x
        sta e_yf,x
        sta e_vx,x
        sta e_vy,x
        sta e_ground,x
        sta e_phase,x
        sta e_act,x             ; (active from its first move)
        sta e_hits,x
        sta e_flash,x
        lda #$ff
        sta e_ccol,x
        lda e_hop_t
        sta e_timer,x
        jsr ob_back             ; (a chaser that comes back: from any distance)
        beq :+
        lda #1
        sta e_phase,x
:       clc
        rts

; Slot X gives its enemy back: waiting again (A = 0), or beaten (A = 2)
e_free:
        ldy e_obj,x
        cmp #2
        bne :+
        jsr ob_beaten
:       sta ob_st,y
        lda #0
        sta e_state,x
        sta e_act,x
        lda ob_retry            ; a slot came free: enemies waiting near the
        bne :+                  ; screen may take it
        lda #RETRY_FRAMES
        sta ob_retry
:       rts

; A = tile coordinate -> A = low byte of A * 16, et = high byte. Keeps X, Y.
tile_px:
        sta et
        asl a
        asl a
        asl a
        asl a
        pha
        lda et
        lsr a
        lsr a
        lsr a
        lsr a
        sta et
        pla
        rts

; ---------------------------------------------------------------------------
enemies_update:
        ; enemies move every 2nd frame, half of them each time. A frame that
        ; shifts colour RAM has little time left, and so does one that will
        ; probably take a step (colour_pre runs after its logic): those skip
        ; the move and a later frame does both halves (e_owed counts them).
        jsr stream_active       ; where enemies are updated (stream.inc)
        lda had_colour          ; enemies coming near the screen take a
        bne :+                  ; slot (not in a frame with colour work)
        jsr enemies_spawn
:
        inc e_owed
        lda had_colour
        bne @busy
        lda prep_active         ; likewise a frame that will probably take a
        beq @free               ; step (the prepared screen is ready and the
        lda prep_row            ; camera reaches the next cell this frame):
        cmp #SCR_ROWS           ; colour RAM gets the time after the logic
        bne @free
        lda tx
        cmp #1
        beq @busy
        lda ty
        cmp #1
        bne @free
@busy:  lda e_owed
        cmp #2
        bcc @touch
        jsr enemies_half
        jmp @touch
@free:  jsr enemies_half
        lda e_owed
        beq @touch
        jsr enemies_half

@touch: lda gstate              ; the title: no player, so nothing to touch
        bne @out                ; (else an enemy at the start costs a life, with its sound)
        lda px                  ; touching the player: every frame. The cheap
        clc                     ; test first: x overlap, px - ex + (PL_W - 1)
        adc #PL_W - 1           ; in 0 .. PL_W + E_W - 2 (etx: px + PL_W - 1)
        sta etx
        lda px+1
        adc #0
        sta etx+1
        lda #0                  ; only those on the screen, alive when drawn:
        sta vis_i               ; one not seen can't hurt (vis_e, draw_enemies)
@tl:    ldy vis_i
        cpy vis_n
        bcs @out
        ldx vis_e,y
        lda etx
        sec
        sbc e_xl,x
        tay
        lda etx+1
        sbc e_xh,x
        bne @tn
        cpy #PL_W + E_W - 1
        bcs @tn
        lda e_act,x
        beq @tn
        lda e_state,x
        cmp #1
        bne @tn
        stx ei
        ldy e_type,x
        lda et_flags,y
        sta eflags
        jsr enemy_touch
        lda cam_reset           ; player lost a life: enemies were reset
        bne @out
        ldx ei
@tn:    inc vis_i
        jmp @tl
@out:   rts

; Move every other enemy (odd or even, alternating)
enemies_half:
        dec e_owed
        lda e_half
        eor #1
        sta e_half
        tax
@loop:  stx ei
        lda e_state,x
        beq @next
        ; active if act_lo <= ex < act_hi (stream_active: around the screen,
        ; where the map strips hold all it looks at)
        lda e_xl,x
        cmp act_lo
        lda e_xh,x
        sbc act_lo + 1
        bcc @off
        lda e_xl,x
        cmp act_hi
        lda e_xh,x
        sbc act_hi + 1
        bcc @on
@off:   lda #0                  ; away from the screen: frozen (its slot may
        sta e_act,x             ; be taken for another: e_spawn)
        jmp @next
@on:    lda #1
        sta e_act,x
        lda e_state,x
        cmp #2
        bne @alive
        dec e_timer,x           ; squashed: disappear after a moment
        bne @next
@gone:  lda #2
        jsr e_free
        jmp @next
@alive: jsr enemy_think
@next:  ldx ei
        inx
        inx
        cpx #MAXE
        bcc @loop
        rts
; Run the enemy's behaviour. X = ei.
enemy_think:
        ldy e_type,x
        lda et_flags,y
        sta eflags
        lda et_speed,y
        sta espeed
        lda eflags
        and #ET_SHOOT
        beq :+
        jsr e_gun               ; shoots at the player? (shots.inc; keeps X, Y)
:       lda et_beh,y
        beq beh_walk
        cmp #1
        beq beh_hop
        cmp #2
        bne :+
        jmp beh_fly
:       lsr a                   ; 3: carry set
        bcc :+
        jmp beh_chase
:       lda #ST_RIDE            ; 4: moved every frame, with the player on it (rides.inc)
        sta e_state,x
        sta rd_on
        rts

beh_walk:
        jsr e_walk_step
        bcc @fall               ; turned at a wall
        lda enew
        beq @fall
        lda eflags
        and #ET_LEDGE
        beq @ok
        lda e_ground,x
        beq @ok
        jsr e_ledge
        bcc @ok
        jsr e_restore_x
        jsr e_turn
        jmp @fall
@ok:    jsr e_cell_ok
@fall:  jmp e_fall

beh_hop:
        lda e_ground,x
        beq @air
        lda #0                  ; standing: wait for the next hop
        sta e_vx,x
        dec e_timer,x
        bne @fall
        lda e_hop_t
        sta e_timer,x
        lda e_hop_vel
        sta e_vy,x
        lda #0
        sta e_ground,x
@air:   jsr e_step
@fall:  jmp e_fall

beh_fly:
        jsr e_step
        bcc @bob                ; hit a wall: already turned
        ; turn when too far from the start
        lda e_xl,x
        sec
        sbc e_hxl,x
        sta t16
        lda e_xh,x
        sbc e_hxh,x
        sta t16+1
        lda e_dir,x
        bne @left
        BGE16S t16, E_FLY_RANGE, @turn
        jmp @bob
@left:  BLT16S t16, -E_FLY_RANGE + 1, @turn
        jmp @bob
@turn:  jsr e_turn
@bob:   lda e_phase,x           ; 8 a move (NTSC 7): the sine's 32 steps are phase / 8
        clc
        adc e_bob_step
        sta e_phase,x
        lsr a
        lsr a
        lsr a
        tay
        lda fly_sine,y
        clc
        adc e_hyl,x
        sta e_yl,x
        lda fly_sine_h,y
        adc e_hyh,x
        sta e_yh,x
        rts

beh_chase:
        lda #0
        sta e_vx,x
        ; t16 = player x - enemy x (both left edges; centres differ by 2)
        lda px
        sec
        sbc e_xl,x
        sta t16
        lda px+1
        sbc e_xh,x
        sta t16+1
        bmi @left
        bne @far                ; 256+ pixels away
        lda t16
        cmp #E_CHASE_RANGE
        bcs @far
        cmp #4
        bcc @fall               ; right underneath: stay put
        lda #0
        beq @go
@far:   lda e_phase,x           ; too far, but for one that came back (e_spawn)
        beq @fall
        lda #0
        beq @go
@left:  cmp #$ff
        bne @farl
        lda t16
        cmp #<(-E_CHASE_RANGE)
        bcs @l
@farl:  lda e_phase,x
        beq @fall
@l:     lda #1
@go:    sta e_dir,x
        lda espeed
        jsr e_set_vx
        jsr e_move_x
        jsr e_cell_key
        beq @fall               ; same cell as last checked
        jsr e_wall
        bcs @stop
        lda e_ground,x
        beq @ok
        jsr e_ledge
        bcs @stop
@ok:    jsr e_cell_ok
        jmp @fall
@stop:  jsr e_restore_x
        lda #0
        sta e_vx,x
@fall:  jmp e_fall

; ---------------------------------------------------------------------------
; Move sideways at espeed in e_dir; at a wall, step back and turn.
; Carry set if it moved (no wall).
; The wall/ledge checks only run when the front edge enters a new cell (enew).
e_walk_step:
        ldy e_type,x            ; the step for its type and direction (et_sr*,
        lda e_dir,x             ; et_sl*: e_move_x for +/- espeed, made at setup)
        bne @left
        lda espeed
        sta e_vx,x
        lda et_srl,y
        sta eox
        lda et_srh,y
        sta eox+1
        lda et_sre,y
        jmp @move
@left:  lda #0
        sec
        sbc espeed
        sta e_vx,x
        lda et_sll,y
        sta eox
        lda et_slh,y
        sta eox+1
        lda et_sle,y
@move:  sta eox+2
        lda eox
        clc
        adc e_xf,x
        sta e_xf,x
        lda e_xl,x
        adc eox+1
        sta e_xl,x
        lda e_xh,x
        adc eox+2
        sta e_xh,x
        jsr e_cell_key
        beq @ok                 ; same cell as last checked: still clear
        jsr e_wall
        bcc @ok
        jsr e_restore_x
        jsr e_turn
        clc
        rts
@ok:    sec
        rts

; The same for what heeds no ledges: the cell is remembered at once. Keeps the carry.
.pushseg
.segment "LOWCODE"
e_step: jsr e_walk_step
        bcc @r
        lda enew
        beq @r
        jsr e_cell_ok
@r:     rts
.popseg

; Front cell (column in front, row of the top) -> ekcol/ekrow, and enew = 1
; if it differs from the last cell that passed the checks. Z set if the same.
; ekx: the x in front (E_W right of the enemy, or 1 left), for e_wall/e_ledge.
e_cell_key:
        lda e_dir,x
        bne @left
        lda e_xl,x
        clc
        adc #E_W
        sta ekx
        lda e_xh,x
        adc #0
        jmp @col
@left:  lda e_xl,x
        sec
        sbc #1
        sta ekx
        lda e_xh,x
        sbc #0
@col:   sta ekx+1
        ldy ekx
        sty ekcol
        lsr a
        ror ekcol
        lsr a
        ror ekcol
        lsr a
        ror ekcol
        lda e_yl,x
        and #$f8
        sta ekrow
        lda #0
        sta enew
        lda ekcol
        cmp e_ccol,x
        bne @new
        lda ekrow
        cmp e_crow,x
        bne @new
        rts
@new:   inc enew                ; Z clear
        rts

; The checks passed for the cell e_cell_key found: remember it
e_cell_ok:
        lda ekcol
        sta e_ccol,x
        lda ekrow
        sta e_crow,x
        rts

e_turn:
        lda e_dir,x
        eor #1
        sta e_dir,x
        rts

; e_vx = A (speed) in the facing direction
e_set_vx:
        ldy e_dir,x
        beq :+
        eor #$ff
        clc
        adc #1
:       sta e_vx,x
        rts

; Move by e_vx (signed, 1/32 px; x 16 = 1/256 px, as it moves every 2nd
; frame). The step stays in eox (3 bytes) for e_restore_x.
e_move_x:
        lda e_vx,x
        bmi @neg
        lsr a
        lsr a
        lsr a
        lsr a
        sta eox+1
        lda #0
        beq @lo
@neg:   lsr a
        lsr a
        lsr a
        lsr a
        ora #$f0
        sta eox+1
        lda #$ff
@lo:    sta eox+2
        lda e_vx,x
        asl a
        asl a
        asl a
        asl a
        sta eox
        clc
        adc e_xf,x
        sta e_xf,x
        lda e_xl,x
        adc eox+1
        sta e_xl,x
        lda e_xh,x
        adc eox+2
        sta e_xh,x
        rts

; Undo the last e_move_x
e_restore_x:
        lda e_xf,x
        sec
        sbc eox
        sta e_xf,x
        lda e_xl,x
        sbc eox+1
        sta e_xl,x
        lda e_xh,x
        sbc eox+2
        sta e_xh,x
        rts

; t16 = A (signed 1/32 px) * 16 = 1/256 px (x8, and x2 for every 2nd frame),
; eext = sign byte. Keeps X.
vel_to_t16:
        sta t16+1
        asl a
        asl a
        asl a
        asl a
        sta t16
        lda t16+1
        bmi @neg
        lsr a
        lsr a
        lsr a
        lsr a
        sta t16+1
        lda #0
        sta eext
        rts
@neg:   lsr a
        lsr a
        lsr a
        lsr a
        ora #$f0
        sta t16+1
        lda #$ff
        sta eext
        rts

; eside = 1 if ekx (e_cell_key) is off the map: left of it, or at its width or
; right of it (solid there)
e_side:
        lda #1
        sta eside
        lda ekx+1
        bmi @out
        cmp map_px + 1          ; (the high bytes first)
        bcc @in
        bne @out
        lda ekx
        cmp map_px
        bcs @out
@in:    dec eside
@out:   rts

; A = attribute of the cell in front (ekcol, after e_side) at enemy y + Y.
; Keeps X (= ei).
e_front_attr:
        lda eside
        bne @side
        tya
        clc
        adc e_yl,x
        sta t16
        lda e_yh,x
        adc #0
        lsr a
        ror t16
        lsr a
        ror t16
        lsr a
        ror t16
        ldy t16
        ldx ekcol
        jsr get_attr
        ldx ei
        rts
@side:  lda #ATTR_SOLID
        rts

; Carry set if a wall is in front (probed at two heights; after e_cell_key)
e_wall:
        jsr e_side
        ldy #4
        jsr e_front_attr
        and #ATTR_SOLID
        bne @hit
        ldy #E_H - 4
        jsr e_front_attr
        and #ATTR_SOLID
        bne @hit
        clc
        rts
@hit:   sec
        rts

; Carry set if there is no floor just in front of its feet (after e_cell_key)
e_ledge:
        jsr e_side
        ldy #E_H
        jsr e_front_attr
        and #ATTR_SOLID | ATTR_ONEWAY
        beq @none
        clc
        rts
@none:  sec
        rts

; A = attribute at (enemy x + A signed, enemy y + Y). Returns with X = ei.
eprobe:
        sty eyo
        ldx ei
        sta eo
        clc
        adc e_xl,x
        sta t16
        lda eo
        and #$80
        beq :+
        lda #$ff
:       adc e_xh,x
        sta t16+1
        bmi @side               ; left of the map: solid
        cmp map_px + 1          ; right of it too (only near the end: the
        bcc :+                  ; high bytes first)
        bne @side
        lda t16
        cmp map_px
        bcs @side
:       jsr shr3
        sta ecol
        lda eyo
        clc
        adc e_yl,x
        sta t16
        lda e_yh,x
        adc #0
        sta t16+1
        jsr shr3
        tay
        ldx ecol
        jsr get_attr
        ldx ei
        rts
@side:  lda #ATTR_SOLID
        ldx ei
        rts

; Gravity for types with ET_GRAV
; (an enemy standing on the ground stays there: walkers and chasers check the
; floor ahead before stepping, hoppers clear e_ground when they jump)
e_fall:
        lda eflags
        and #ET_GRAV
        beq :+
        lda e_ground,x
        beq e_gravity
:       rts

e_gravity:
        lda e_vy,x
        clc
        adc e_grav2
        bmi @set
        cmp e_max_fall
        bcc @set
        lda e_max_fall
@set:   sta e_vy,x
        jsr vel_to_t16
        lda e_yf,x
        clc
        adc t16
        sta e_yf,x
        lda e_yl,x
        adc t16+1
        sta e_yl,x
        lda e_yh,x
        adc eext
        sta e_yh,x
        lda #0
        sta e_ground,x
        lda e_vy,x
        bmi @up
        ; falling: floor under either foot?
        lda #2
        ldy #E_H
        jsr eprobe
        and #ATTR_SOLID | ATTR_ONEWAY
        bne @land
        lda #E_W - 3
        ldy #E_H
        jsr eprobe
        and #ATTR_SOLID | ATTR_ONEWAY
        beq @out
@land:  lda e_yl,x              ; y = ((y + 16) & ~7) - 16
        clc
        adc #E_H
        and #$f8
        sta t16
        lda e_yh,x
        adc #0
        sta t16+1
        lda t16
        sec
        sbc #E_H
        sta e_yl,x
        lda t16+1
        sbc #0
        sta e_yh,x
        lda #0
        sta e_vy,x
        sta e_yf,x
        lda #1
        sta e_ground,x
        rts
@up:    lda #E_W / 2            ; head against a solid ceiling
        ldy #0
        jsr eprobe
        and #ATTR_SOLID
        beq @out
        lda e_yl,x
        and #$f8
        clc
        adc #8
        sta e_yl,x
        lda e_yh,x
        adc #0
        sta e_yh,x
        lda #0
        sta e_vy,x
        sta e_yf,x
@out:   ; fell out of the bottom of the map?
        lda e_yh,x
        cmp py_out + 1
        bcc @in
        bne @gone
        lda e_yl,x
        cmp py_out
        bcc @in
@gone:  lda #2                  ; (gone until a life is lost)
        jsr e_free
        ldx ei
@in:    rts

; ---------------------------------------------------------------------------
; Player against enemy X, which is on screen and overlaps it in x (enemies_update):
; stomp it, or get hurt.
enemy_touch:
        ; y overlap: py - ey + (PL_H - 1) in 0 .. PL_H + E_H - 2
        lda py
        sec
        sbc e_yl,x
        sta t16
        lda py+1
        sbc e_yh,x
        sta t16+1
        lda t16
        clc
        adc #PL_H - 1
        sta t16
        lda t16+1
        adc #0
        bne @no
        lda t16
        cmp #PL_H + E_H - 1
        bcs @no
        sta et                  ; how far the feet are below the enemy's top
        lda eflags
        and #ET_STOMP
        beq @hurt
        lda pvy+1               ; must be falling
        bmi @hurt
        ora pvy
        beq @hurt
        lda et
        cmp #STOMP_DEPTH
        bcs @hurt
        ; stomp
        lda #SFX_STOMP
        jsr sfx_play            ; (keeps X)
        lda #2
        sta e_state,x
        lda e_squash_t
        sta e_timer,x
        lda jump_now            ; holding jump bounces higher
        beq :+
        lda ph_jump_vel
        sta pvy
        lda ph_jump_vel+1
        sta pvy+1
        jmp @score
:       lda ph_stomp
        sta pvy
        lda ph_stomp+1
        sta pvy+1
@score: ldy e_type,x
        lda et_score,y
        jmp add_score
@hurt:
.ifdef AUTOPILOT
        rts                     ; test runs walk through enemies to cover the level
.endif
        lda invul
        bne @no
        jmp player_hit          ; a heart, or a life (hearts.inc)
@no:    rts

; ---------------------------------------------------------------------------
; Queue the enemies near the screen for the multiplexer (written straight
; into its table: sprite X = ex - camx + 27, Y = ey - camy + 49, the art being
; centred in the sprite with 16 rows at the bottom).
draw_enemies:
        lda #0
        sta vis_n
        lda anim_tick           ; 2 frames, or 4 (LF_XSPR), 8 game frames each: which one now
        lsr a
        lsr a
        lsr a
        ldx #PTR_ENEMY
        ldy level_data + LF_XSPR
        beq :+
        and #3
        cmp #2
        bcc :+
        ldx level_data + LF_XSPR
:       and #1
        stx dbase
        clc
        adc dbase
        sta dbase
        lda camx
        sec
        sbc #27
        sta dcx
        lda camx+1
        sbc #0
        sta dcx+1
        lda camy
        sec
        sbc #49
        sta dcy
        lda camy+1
        sbc #0
        sta dcy+1
        ldx #MAXE - 1
        ldy v_count             ; (there is room for them all: MAXV)
@loop:  lda e_act,x
        beq @next
        lda e_xl,x
        sec
        sbc dcx
        sta v_xl,y
        lda e_xh,x
        sbc dcx+1
        bmi @next
        cmp #2
        bcs @next
        sta v_xh,y
        cmp #0                  ; (sta keeps the flags of the cmp #2 above)
        beq :+
        lda v_xl,y              ; X 344+ is off the right edge
        cmp #<344
        bcs @next
:       lda e_yl,x
        sec
        sbc dcy
        sta v_y,y
        lda e_yh,x
        sbc dcy+1
        bne @next
        lda v_y,y
        cmp #SPR_Y_MIN
        bcc @next
        cmp #SPR_Y_MAX + 1
        bcc @show
@next:  dex
        bpl @loop
        sty v_count
        rts

@show:  lda e_state,x
        beq @next
        cmp #2
        bcc @alive
        bne @ride
        lda #PTR_SQUASH
        bne @ptr                ; (always)
@ride:  lda e_xl,x              ; something to ride on: 2 frames, by where it is (its
        and #4                  ; wheels turn as it rolls); nothing touches or hits it
        cmp #4
        lda e_type,x
        rol a
        adc #PTR_ENEMY          ; (carry clear)
        bne @ptr                ; (always)
@alive: txa                     ; alive: on the list of those that touch the
        ldx vis_n               ; player or a shot (vis_e)
        sta vis_e,x
        inc vis_n
        tax
        lda e_dir,x             ; its frame: type x 2, + 8 facing left (dbase: the
        cmp #1                  ; animation's)
        lda e_type,x
        bcc :+
        adc #4 - 1              ; (carry set; then clear)
:       asl a
        adc dbase
@ptr:   sta v_ptr,y
        lda e_flash,x           ; hit by a shot: white for a moment
        beq :+
        dec e_flash,x
        lda #1
        bne @col                ; (always)
:       stx ei
        lda e_type,x
        tax
        lda et_col,x
        ldx ei
@col:   sta v_col,y
        iny
        bne @next               ; (always)
; flyer bob: 10 * sin, 32 steps
fly_sine:
        .byte 0, 2, 4, 6, 7, 8, 9, 10, 10, 10, 9, 8, 7, 6, 4, 2
        .byte 0, <-2, <-4, <-6, <-7, <-8, <-9, <-10, <-10, <-10, <-9, <-8, <-7, <-6, <-4, <-2
fly_sine_h:                     ; (its high bytes)
        .byte 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
        .byte 0, $ff, $ff, $ff, $ff, $ff, $ff, $ff, $ff, $ff, $ff, $ff, $ff, $ff, $ff, $ff
