# Hoshikaze

A side-scrolling space shooter for desktop browsers. Ragged formations enter from the right, march up and down, and step towards the defence line behind you, while other ships fly past in curves and turrets fire from the ground. There are five levels, each with four waves and a boss.

"Hoshikaze" is a working title. All the artwork is original and drawn in code, and all the music and sound is original and made in code.

## Play

You need [Node.js](https://nodejs.org) 20.9.0 or later.

```sh
npm ci
npm run dev
```

Open the address that the second command prints, which is usually <http://localhost:5173>.

On Node 20.9.0, `npm ci` warns about the engine version of `eslint-visitor-keys` and says that ESLint 9 is deprecated. Both are expected.

## Controls

| Action | Keys |
| :- | :- |
| Move | Arrow keys or WASD |
| Fire the selected weapon | Space |
| Next or previous weapon | E or Q |
| Charge the beam, release to fire | X or K |
| Start, go on to the next level, or try again | Enter |
| Pause | P or Escape |
| Music on or off | M |
| Sound effects on or off | N |

- You have three lives. A bullet, a mine, a shell, a Sniper's beam, the arc between Twins, an enemy or the hull of a boss costs one.
- The game is over at once if a ship still in formation reaches the defence line, however many lives you have left. Only ships in formation count, so divers that have left it, and every enemy outside it, can pass.
- The beam needs a full second of charge and goes through every enemy in its path, though it can't hurt one behind a shut plate or a shield. It works with every weapon selected, but you can't fire a weapon while charging.
- Only the glowing core of a boss takes damage, and some bosses hide it for a while.
- The game pauses when its window loses focus.

## Levels

| Level | Place | New enemies | Formations march | Boss | Full speed bonus up to |
| :- | :- | :- | :- | :- | :- |
| 1 | Ringed planet | Drone, Gunner, Diver, Turret, Mite, Skipper, Needle, Bombardier | At normal speed | Queen | 75 s |
| 2 | Magenta nebula | Brood, Pinwheel, Layer, Phantom | 5% faster | Stinger | 85 s |
| 3 | Ice belt | Bulwark, Lobber, Dodger, Snare | 10% faster | Ram | 100 s |
| 4 | Broken moon | Sniper, Mirror, Warden, Mender | 15% faster | Reaper | 80 s |
| 5 | Dark star | Mimic, Nest, Chain, Twins | 20% faster | Coil | 110 s |

- Every level has its own waves. The top of the screen always shows the level and the wave.
- Destroying a boss gives 5,000 points and ends the level. A summary shows your bonuses, and Enter starts the next level.
- You keep your score, your weapons and any pickups still on the field. Lives go back up to three. An active shield ends with the level.
- After a game over, Enter starts another try at the same level with three lives, no score and only Pulse. After a victory, it starts a new game at level 1.

## Level bonuses

The summary after each level adds up to 3,000 points for each of these:

| Bonus | Rule | Examples |
| :- | :- | :- |
| Speed | 3,000 up to the time in the table above, then 50 less for each further second | Level 1, 75 s: 3,000. 90 s: 2,250. 135 s or more: 0 |
| Accuracy | 30 for each percent of shots that hit | 50%: 1,500. 100%: 3,000 |
| Enemies destroyed | 3,000 for all of them, then 500 less for each one missed | 2 missed: 2,000. 6 or more missed: 0 |

- Shots at a boss and between waves don't count towards accuracy. One press counts as one shot, even with Trident.
- Time includes the boss, but stops while the game is paused.
- Enemies that leave without being destroyed count as missed, and so do mites from a Brood and drones from a Nest that get away. Each link of a Chain and each of the Twins counts as one enemy.
- A shot that a plate, a shell or a shield stops counts as a miss. One that destroys a mine or a web counts as a hit.

## Enemies

| Enemy | Hits with Pulse | Points | What it does |
| :- | :- | :- | :- |
| Drone | 1 | 100 | Fires straight ahead |
| Gunner | 2 | 200 | Aims at you |
| Diver | 1 | 150 | Leaves the formation and heads for you |
| Turret | 3 | 250 | Stands on the ground and aims at you as it passes |
| Needle | 1 | 180 | Matches your height, shows its path for half a second, then charges along it. Never fires |
| Bombardier | 3 | 250 | Swells up, then sprays 5 bullets |
| Brood | 3 | 200 | Fires straight ahead, and lets out three mites when it is destroyed |
| Mite | 1 | 50 | Circles in a cloud of eight. Then they leave one at a time and fly at where you were. The ones from a Brood curve towards you |
| Skipper | 1 | 120 | Sits still, jumps up or down and forward, and fires straight ahead as it lands |
| Pinwheel | 4 | 350 | Spins out two spiral arms of bullets, then rests for about a second |
| Layer | 2 | 250 | Crosses in a slow wave and leaves a mine every second |
| Phantom | 2 | 250 | Fires two aimed bullets, fades out and moves unseen. Nothing can hit it while it is hidden |
| Bulwark | 3 | 350 | Opens its plate to fire 3 aimed bullets, and can't be hurt while the plate is shut |
| Lobber | 3 | 280 | Throws shells in a high arc to where you are. Each bursts into 8 bullets after 1.35 s |
| Dodger | 1 | 250 | Aims at you, and jumps up or down when a shot comes close |
| Snare | 2 | 300 | Hangs on a thread and spits slow webs at you |
| Sniper | 2 | 300 | Follows you with a thin line, holds it still for half a second, then fires a beam along it |
| Mirror | 3 | 400 | Sends your shots back while its shell is shut. Never fires |
| Warden | 3 | 400 | Shields the four ships nearest to it until it is destroyed. Never fires |
| Mender | 1 | 300 | Gives a damaged ship one hit back each second. Never fires |
| Mimic | 2 | 350 | Passes for a weapon capsule until you come close, then opens and lunges at you. Never fires |
| Nest | 14 | 1,200 | Opens its hatch every 4.7 s and lets out three drones, which fire once each |
| Chain | 1 for each link | 100 for each link | Weaves across in a line of eight. Shoot out a link, and the ones behind it turn the other way. Never fires |
| Twins | 4 each | 300 each | Sweep the field with an arc between them. Never fire |

- **Flying groups** follow a curved path in single file, and leave if you don't shoot them. Only gunners fire in flight.
- **Turrets** move left with the ground. They never fire once they are behind you, or when you are very close.
- **Needles** charge three times and then leave. Step aside once the line shows, or shoot one while it holds still.
- **Bombardiers** are easiest to dodge from far away, where the gaps between the bullets are wide, or from very close.
- **Broods** are best destroyed at long range, so that you have time for the mites. The splash of a Burst shell can catch all three.
- **Bulwarks** stop every weapon while their plate is shut. The rail gun and the beam still fly on to whatever is behind, and a Seeker looks for another target.
- **Mite clouds** miss a player who keeps moving in a wide arc. Trident thins one out before it breaks up.
- **Skippers** are easiest to hit while they sit. If you miss, change your height before one lands.
- **Pinwheels** ignore where you are. Move around one in the direction of its spiral, and attack while it rests.
- **Mines** blink for 0.7 s when you come near or after 4.5 s, and then burst into 6 bullets. One hit destroys a mine before it bursts, for no points.
- **Phantoms** leave a faint shimmer while they are hidden. Follow it, and be level with one when it returns. A hidden phantom can't hurt you, and a Seeker ignores it.
- **Lobbers** aim at where you are when they throw, so keep moving. A shell can't be shot. While the bar at the top hides one, an arrow under the bar shows where it is.
- **Dodgers** can't jump again for 1.2 s. Fire once, and then again at the place where one lands.
- **Webs** cost no life, but halve your speed for 2 s. One hit destroys a web, for no points. They pass through you while a shield is active.
- **Snipers** can't turn once their line gets thicker and blinks. Leave the line then.
- **Mirrors** are shut for 2.8 s and open for 1.5 s. Hold your fire while one is shut. Every shot that hits it comes back as one bullet, and so does a beam.
- **Wardens** have no shield of their own. Shoot one through a gap in the rows, or use the rail gun or the beam, which go through the ships that it shields.
- **Menders** fly to the ship with the least health. They never repair themselves, each other or turrets, and leave when no other ship is left.
- **Mimics** drift like a capsule, but an eye looks out every 2.5 s, and a Seeker ignores one until it opens. Shoot a capsule that you don't trust, because a real one can't be hit.
- **Nests** are worth your strongest weapon. The beam takes 8 of its 14 hits at once, and every drone gives points too.
- **Chains** split where you hit them. Shoot the head or the tail to keep one in a single piece.
- **Twins** lose their arc as soon as one is destroyed. The other one then charges at you three times, after a pause of 0.7 s, and leaves.
- A Pinwheel, Phantom, Dodger, Snare, Sniper, Mender or Nest leaves after 24 seconds, and so do the Twins while both are left.
- A wave ends when everything in it has been destroyed or has left. It doesn't wait for mines, shells or webs.

## Bosses

| Boss | Hits with Pulse | What it does | From half health down |
| :- | :- | :- | :- |
| Queen | 120 | Fires two fans of 5 bullets. Then her tail glows, and she lays three mites that follow you | The fans have 7 bullets, and she lays sooner |
| Stinger | 120 | Throws two shells while its claws are shut over its core, and each bursts into 5 bullets. Then it opens them for 3 s and fires three fans of 3 | It also lunges at you as its claws open |
| Ram | 120 | Matches your height, shows a wide band for a second, and charges through it. Then it rests for 3.4 s with its core showing, and fires three fans of 3 at you | The band shows for only 0.7 s, and it fires a fourth fan |
| Reaper | 150, and 25 for each arm | Raises one arm for a second, and then slashes 8 bullets across that half of the field. Its core can't be hurt while both arms are whole | It also fires 3 quick bullets at you after each slash |
| Coil | 200 | Turns a ring of links around its core and fires rings of 7 bullets outwards. The only way in is the gap between its head and its tail, which slows down as it passes your side | It turns the other way and faster, its ring loosens and tightens, and it fires rings of 9 more often |

- **The Queen's** core always shows. Stay level with it, and move up or down only for the fans. Her mites give no points and don't count for any bonus, and they go when she does.
- **The Stinger's** shells land above you and then below you, so move away from each. Be level with the core when the claws open, and stay well back once it lunges.
- **The Ram** can't be hurt until it rests. Stay near the middle, so that you can go either way, and leave the band as soon as it shows. The core is on its back, just above its head.
- **The Reaper** raises its arms in turn, so watch which one goes up and move to the other half. Break one arm to get at the core, and then stay on that side. An arm that breaks while it is up doesn't slash.
- **The Coil** never hides its core, but its ring stops every shot that isn't in line with the gap. No bullets come out of the gap. Save the rail gun or a charged beam for the moment when it faces you.
- A shot that a shut claw, a wing case, the guard of a Reaper or the ring of a Coil stops makes a spark and a dull sound.

## Weapons

You start with Pulse. Destroyed enemies sometimes leave one of the other five. You keep what you find from level to level, so a very good player can own them all before the end.

| Weapon | Damage | Strength | Drawback |
| :- | :- | :- | :- |
| Pulse | 1 | Fires fastest | None |
| Trident | 1 per dart | Three darts that spread out | Slow against a boss |
| Rail gun | 7 | Goes through every enemy in its path | Slow to fire, so a miss is costly |
| Seeker | 2 | Turns towards enemies | Flies slowly |
| Burst | 4 | Also does 1 damage to enemies near the one it hits | Weak against scattered enemies |
| Arc | 3 | Wide, and fires quickly | Reaches only a short way, so you must get close |

- **Earning weapons:** the chance depends on how often your shots hit and how quickly you destroy enemies. You need both. It is never more than 8% for each enemy, and it is nothing if about a third of your shots or fewer hit.
- **Collecting weapons:** fly into the capsule before it drifts off the left edge. It is always a weapon you don't hold, and it doesn't change the one you have selected.
- **Losing a life** costs you the selected weapon and puts you back on Pulse. You keep the others, and you can't lose Pulse.
- The slots at the top of the screen show which weapons you hold.

## Shield

Each destroyed enemy has a 4% chance of leaving a shield, however well you shoot. It is a round orb, and you collect it by flying into it before it drifts off the left edge.

- For 6 seconds, bullets, mines, shells, beams, arcs, enemies and the hull of a boss can't cost you a life. You can still fire and charge the beam.
- The bubble around your ship blinks for the last 2 seconds.
- Enemies pass through you unharmed.
- The game is still over if a ship in formation reaches the defence line.
- No shield drops while one is active. If you catch one that was already out, the time goes back to 6 seconds.

## Sound

- Browsers don't allow sound until your first key press or click, so the title screen starts silent.
- The music follows the game: one tune for the waves, another for the boss, and a short one for a finished level or a game over. It stops in the break before the boss.
- Pausing holds all sound, and so does leaving the window. It carries on from the same place.
- M and N work on every screen, and the browser remembers your choice.
- If the browser can't play sound, a short message says so and the game runs without it.

## Develop

| Command | What it does |
| :- | :- |
| `npm run dev` | Starts the game with live reload. `/preview.html` shows every screen at once, and `/sounds.html` plays every sound and tune |
| `npm test` | Runs the tests once |
| `npm run lint` | Runs ESLint |
| `npm run typecheck` | Runs the TypeScript compiler without writing files |
| `npm run build` | Builds the game into `dist` |
| `npm run preview` | Serves the build from `dist` |

Pull requests run the lint, type, test and build checks on Node 20.9.0 and 24.
