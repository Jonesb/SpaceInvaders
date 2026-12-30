# Hoshikaze

A side-scrolling space shooter for desktop browsers. Enemy formations enter from the right, march up and down, and step towards the defence line behind you. Clear four waves, then destroy the carrier that sent them.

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
| Start or restart | Enter |
| Pause | P or Escape |
| Music on or off | M |
| Sound effects on or off | N |

- You have three lives. A bullet, an enemy or the carrier's hull costs one.
- The run ends at once if a ship still in formation reaches the defence line, however many lives you have left. Divers that have left the formation don't count.
- The beam needs a full second of charge and goes through every enemy in its path. It works with every weapon selected, but you can't fire a weapon while charging.
- Only the glowing core on the carrier's left side takes damage.
- The game pauses when its window loses focus.

## Weapons

You start with Pulse. Destroyed enemies sometimes leave one of the other five, and a run is short, so you will rarely find them all.

| Weapon | Damage | Strength | Drawback |
| :- | :- | :- | :- |
| Pulse | 1 | Fires fastest | None |
| Trident | 1 per dart | Three darts that spread out | Slow against the carrier |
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

- For 6 seconds, bullets, enemies and the carrier's hull can't cost you a life. You can still fire and charge the beam.
- The bubble around your ship blinks for the last 2 seconds.
- Enemies pass through you unharmed.
- The run still ends if a ship in formation reaches the defence line.
- No shield drops while one is active. If you catch one that was already out, the time goes back to 6 seconds.

## Sound

- Browsers don't allow sound until your first key press or click, so the title screen starts silent.
- The music follows the game: one tune for the waves, another for the boss, and a short one for a victory or a game over. It stops in the break before the boss.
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
