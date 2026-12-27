# About this game

This is a 3D game made with Spritez. How scenes and scripts work: @.spritez/GUIDE.md

The person making it is new to game development. Explain what you did in plain words, keep scripts
short with a comment where something is not obvious, and prefer settings (`static props`) for numbers
they may want to tune.

## Notes about the game

- CS NO: the name is a joke on CS GO, but the feel is old Quake. Fast, chaotic, constant movement, lots of randomness.
- **The gameplay is retro, the graphics are not.** It should look like a modern game: detailed models and surfaces, real light. No low-poly, no plain colours.
- It should be fun without precise aiming (shaky hands). Prefer forgiving weapons, splash, luck and movement over
  careful aim. Mouse look is smoothed by `steadyAim` in `scripts/player.js`.
- The game starts in `scenes/menu.scene.json` (title and setup page). Choices go to the match with `save.set('setup', ...)`.
- Multiplayer works on a home network: `Start LAN Game.bat` runs `multiplayer/server.mjs`, friends join in a browser.
  How it works, and the steps for playing over the internet, are in `multiplayer/ONLINE.md`. New features that change the
  match (weapons, pickups, scoring) also need a message in `scripts/online.js`, or other players will not see them.
- Scripts can share code: `import { net } from './net.js'` works in Spritez, in the browser and in exports.
- Everyone for themselves: bots (`scripts/bot.js`) fight you and each other. `match.js` keeps score, `health.js` hit points,
  `paths.js` finds routes over the objects tagged `waypoint` (add some when adding rooms).
- Maps to fight on are listed in `scripts/maps.js`: "No Dust" is `scenes/forest.scene.json` (outdoors), "Concrete" is `scenes/arena.scene.json`; the menu also offers Random. For another map: copy one of
  the two, change it, add a line to that list. A map needs `Player`, `Game` with its scripts, both pickups (tag `pickup`), and things tagged `spawn`, `waypoint` (routes for bots, about 5 m apart), `rocket-spot` and `solid`.
- The forest is built from ground, land shapes, plants and water (see "Outdoors" in the guide). Its trees, rocks and cliffs are in `assets/nature`: one file holds several, `part` picks one.
  `edge.js` on `Game` keeps everyone inside. Thick bushes have the tag `cover`: bots do not see you in there from further than 7 m (`findsHidden` in `bot.js`), unless you just fired.
  The shaded cliffs are lit by lamp posts (`Pylon ...`). Each is a glowing box plus a real light, which costs nothing while playing.
- `scenes/main.scene.json` is the practice range, reached with Practice in the menu. `game.js` counts and runs the 60 second challenge (step on `Challenge Pad`), `target.js` targets that fall over and get up again, some sliding,
  `dummy.js` fighters that run around or stand still for the bayonet and never fight back, `crates.js` piles that build themselves up again, `hoops.js` the hoop run (things tagged `hoop`, in the order of the list).
- `scenes/course.scene.json` is the obstacle course, reached with Obstacle course in the menu; you run it alone, against the clock. `course.js` on `Game` keeps the time, the falls and
  the best run, and has the medal times as settings. It goes along the things tagged `checkpoint`, in the order of the list (first the start, last the finish). They are named after the part
  that follows and are turned the way you run: that is how you look after a fall. In the editor every part has its own folder (`1 Hurdles` to `11 The tower`). Pieces for more obstacles:
  `moving.js` (to and fro, spin, swing), `knock.js` (throws you when you touch it), `smasher.js` (shoots out of a wall), `crumble.js` (tile that drops), `gate.js` (door that opens when the
  targets near it are down), and `jumppad.js` with `forward` above 0 is a cannon. `bubbles.js` is only for looks. Nothing on the course takes health: obstacles push, only the goo sends you back.
- `prefabs/Fighter.prefab.json` is the character model (`assets/fighter/marine.glb`). It has no physics: it follows whatever its script's
  `owner` is, so the player and the bots share it. `fighter.js` picks the pose, `body.js` bends the skeleton on top of the animations (aiming, hands on
  the gun, the stab). The material named `Armor` gets the player's colour. In first person you see `arm-r`, `arm-l` and `arm-stab` instead, with `held` on.
- Guns (`assets/guns/*.glb`): Ray Gun (main, overheats), Pistol (secondary, bouncing goo), and two that are picked up: Rocket Launcher and Swarm Gun (`swarm.js`, six stingers that look for enemies by themselves). `pickup.js` moves
  each to a random `rocket-spot`, never both to the same one. Alien look: dark purple shell, bone claws, one glow colour per gun (cyan, green, pink, amber).
  All use `scripts/weapon.js` under the player's Eyes; `arsenal.js` switches them. Shots bend toward things tagged
  `enemy` or `crate` (`aimHelp`). Flying shots have no physics body: `projectile.js` moves them and checks for hits.
- With 100 health, the ray gun kills in 3 hits (34), the pistol in 2 (50), a rocket in 1 (100), a swarm stinger takes 20. Bots hit softer (`SKILLS` in `bot.js`).
- Melee: F thrusts a bayonet on the left arm (`scripts/melee.js` on `Bayonet Arm` under the Eyes; key, damage and reach are settings there).
  One stab kills. `fighter.js` plays the same move on the character model, and online it is the `melee` message. Everyone can stab once per second.
  Bots do it too, softer (`stab` in `SKILLS`), and about half the time they charge an enemy that comes close (`charges` in `bot.js`).
- Tag map pieces `solid` (the outside camera avoids them) and starting places `spawn`.
- Look: concrete and metal like a Halo map, made with "Realistic light" (a scene setting; the editor shows it too). Surfaces are in `assets/surfaces`:
  `wall`, `block`, `floor`, `metal`, `steel`, `tread`, `hazard`, `crate`, each with extra pictures for bumps and shine that come along by themselves. For new
  pieces use one of those with the right Picture size (wall, floor, metal 4; steel 2; block 1.5; tread, crate 1) and Rounded edges 0.03, and tag them `solid`: `scripts/look.js` then adds steel caps and kerbs when the
  game starts. Lamps are boxes with Glow and a colour per room, without a light part.
- Effects: `beam.js` is the ray, `blast.js` runs everything that bursts (prefabs `Rocket Blast`, `Goo Splat`, `Alien Pop`), `shine.js` the columns of light. Pictures are in
  `assets/effects`. For a short light use `scene.flash`, for burns and splats `scene.mark`.
- On screen: `hud.js` (crosshair, health, gun, score, who zapped who) with its style in `hudstyle.js`; the menu uses the same style. Other scripts call for example `hud.say('text')`.
- Where the art comes from, and what may be done with it, is in `assets/CREDITS.md`. `assets` is about 38 MB now: friends download it, so do not let it grow much.
