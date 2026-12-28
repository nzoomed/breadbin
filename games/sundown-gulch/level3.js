// level3.js - Sundown Gulch, level 3: the Silver Mine.
// The gang has put the miners to work for them behind a locked gate. Go down
// into the mine, over its shafts, and free them. The gate's key is in a side tunnel
// (up goes in through its mouth in the lantern hall, and back), a room after the end of the mine.
//
// The map is made of segments of 14 rows, side by side. Draw where rock is (#):
// SG.mine (mine.js) picks each tile and paints the cave behind. A column with no rock
// at the bottom is a shaft: falling in costs a life. Nothing hangs in the air: decks stand on
// trestles, strongboxes hang on chains from the roof. Symbols: the Mine tile set's
// (mine.js); also
//   M  the ore cart he rides (art.js)   @  the player's start      g  gunman   x  bandit   s  rattlesnake
// Decks are 3 rows above what the sheriff stands on; boxes 2 rows above his head.
var SG = window.SG || (window.SG = {});
SG.levels = SG.levels || [];

SG.levels.push({
    name: 'The Silver Mine',
    tileSet: 'Mine',
    song: 3,                    // the tense theme (tune.s)
    // the side tunnel: from column 154 on; its mouth, in the hall and inside
    rooms: [154],
    doors: [{ x: 110, y: 10, tx: 156, ty: 10 }],
    // the ambush: 4 at a time, 16 in all. One beaten, the next comes in from the side at once
    again: [{ x: 137, y: 10, times: 7 }, { x: 142, y: 10, times: 2 }, { x: 146, y: 10, times: 3 }],
    rides: { M: 'ore cart' },
    backdrop: SG.mine.backdrop,
    map: SG.mine.place(SG.joinSegments(14, '.', [
// the way in
`
####################
#####S##############
####################
##Y---------Y#####l#
..|.........|.###...
..|.........|.......
..|.........|.......
..|.........|.......
..|.........|.......
..|.$....$..|.......
@.|..a.B..P.|.o..s..
####################
#######S############
####################
`,
// a shaft, with trestles in it
`
################
######S#########
################
###..l....l.####
##............##
................
........$$......
................
..T__T....T__T..
..|==|....|==|..
..|..|....|..|..
##|==|....|==|##
##|..|....|..|##
##|==|....|==|##
`,
// rails and carts
`
######################
###########S##########
######################
##..l./.....##l.###..#
....../...../.........
....../...../.........
....../...../.........
......&.....+.........
......................
......................
.rrrrrCDrrVrrrCDrrrr.g
######################
######################
####S#################
`,
// a low tunnel
`
##################
##################
####S#####S#######
##################
################..
####.l######.l#...
..................
.....$$.$$........
..................
..................
.q.ox.P.aV.x.W.Vo.
##################
##################
##################
`,
// a shaft too wide to jump: an ore cart (M) goes to and fro over it, on a trestle's beam
`
####################
########S###########
####################
#####..l...l..######
##...............###
....................
....................
....$$...m...$$.....
....................
....................
....................
###M............####
###=============####
###.|..|..|..|..####
`,
// the lantern hall: gunmen on the scaffolds
`
########################
######S##########S######
########################
###..l......#.l....l.###
#.........../..........#
......$...../.....$.....
....h.g.$.../...$g..a...
....T___T.../...T___T...
....|===|...^.Z.|===|...
....|...|.....t.|...|...
.q.a|...|..X..y.|...|.O.
########################
########################
########################
`,
// the gate: the ambush (those on the ground come back: again, above)
`
##################################
##########S##################S####
##################################
###.l.###..l..##.l.#.../l.########
#....................../.....#####
......................./.....#####
......................./.....#####
.............g........./.....#####
............T__T.......+.....Z####
............|==|.............G####
.a.CDrrrrr..|..|.x.a..g.B.xa.H####
##################################
##################################
##################################
`,
// the side tunnel: over a shaft to the gate's key
`
############################
####S###########S###########
############################
#####l######...l...######l##
#.....####..........###....#
#..........................#
#..........................#
#...........h........g.K...#
#.........T_T..T_T..T___T..#
#.t.......|=|..|=|..|===|..#
#.yO..x.s.|.|..|.|..|...|g.#
#########.|=|..|=|..########
#########.|.|..|.|..########
#########.|=|..|=|..########
`
    ], []))
});
