# Hoshikaze

A side-scrolling formation shooter in TypeScript and Canvas 2D, built with Vite. It has no runtime dependencies. `README.md` covers how to run and play it.

## Commands

- `npm run dev`: the game, and every screen at `/preview.html`
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`: the four checks that CI runs
- `npx vitest run src/game/boss.test.ts`: one test file

To add or change a dependency, use npm 10.9.4: `npx --yes npm@10.9.4 install <package>`. The npm 10.1.0 that comes with Node 20.9.0 crashes when it writes this lockfile, though `npm ci` works with it. Keep every tool compatible with Node 20.9.0.

## Structure

- `src/game`: the rules. They are pure functions with no browser APIs, no clock and no `Math.random`. `step(state, input)` returns the next state and a list of events, and never changes its argument.
- `src/game/levels.ts`: the five levels as data. Each has a place, four waves, a march speed and a boss. `bossAttack` is only for the carrier.
- `src/game/flight.ts`: the paths of flying groups, made of lines and arcs. A ship stores only how far along its path it is.
- `src/game/formation.ts`: moves formations, divers, flying groups and turrets.
- `src/game/solos.ts`: applies the rules of every other kind of enemy, from one file for each role: `swarm.ts`, `shooters.ts`, `defenders.ts`, `tricksters.ts` and `heavies.ts`. `courses.ts` holds the movement that they share. `act` is the step of an enemy's own cycle. Enemies in a formation use it only to attack.
- `src/game/hazards.ts`: what enemies leave behind that bursts by itself. Mines are projectiles and not enemies, so no wave waits for them.
- `src/game/defenders.ts`: `defenceOf` says whether an enemy can be hurt now. The rules for shots, the rules for touching the player and the simulated players all ask it.
- `src/game/boss.ts`: what all bosses share: the way in, the health, the core and the hull, both of which are boxes. Only the ring of a coil is not, because its gap is an angle. `bossCore` gives nothing while the core is shut, and `bossTargets` gives whatever can be hurt. The attacks of each kind are in its own file: `carrier.ts`, `queen.ts`, `stinger.ts`, `ram.ts`, `reaper.ts` and `coil.ts`, with the drawings in files of the same names in `src/render`.
- `src/game/summary.ts`: the bonuses at the end of a level. The rules add them and the renderer shows them, both from this one function.
- `src/game/config.ts`: every other tuning number, with its unit in the name.
- `src/audio`: the music and sound effects. `soundtrack.ts` chooses them from events and state, `jukebox.ts` makes every other decision, and only `webAudio.ts` uses Web Audio. Like the drawing, it never changes the game.
- `src/input`, `src/loop.ts`, `src/main.ts`: the keyboard, the fixed 1/60 s step, and the code that joins everything up.
- `src/render`: the drawing. It reads game state and never changes it. Particles, the boss cut-in, the glow of a hit core and the boss's finale start from events, not from comparing states. The drawings of the enemies in `solos.ts` are in files of the same names, and `links.ts` draws what lies under the ships, such as warning lines. The one thing taken from comparing states is the player's bank, because the rules keep no vertical speed.

Randomness comes from `nextRandom` in `rng.ts`, with the seed kept in the state, so the same seed and inputs always give the same game.

Tests sit beside the code they cover, as `name.test.ts`. `playthrough.test.ts` plays whole games. `pickupRates.test.ts` checks how many weapons and shields players of three skill levels collect, in whole games or in level 1 alone, using the simulated players in `testPlayers.ts`. Run both after changing a tuning number or a level.

## Artwork

Everything must be original and drawn in code. Don't add image files, trace anything, or borrow names, characters, ship shapes or pixel patterns from R-Type, Space Invaders or any other work.

- **Cel shading:** a flat base colour, one hard-edged shadow and one hard-edged highlight, inside a dark indigo outline of 2 to 3 px. No soft gradients on ships. `celShape` and `drawCel` in `shapes.ts` do this, and `offsetCelShape` works out the shadow and highlight from the outline alone.
- **Colour:** take colours from `palette.ts`. Space is indigo and magenta, the player is white, cyan and coral, and enemies are violet and amber. Enemy bullets are the brightest warm colour and are drawn on top of everything that moves.
- **Shapes:** each enemy type must be recognisable by its outline alone.
- **Movement:** ships move in stepped poses from `poses.ts`, 12 a second. Pose 0 is the resting drawing. Hit areas never follow a pose.
- **Effects:** no full-screen flashes, for photosensitive players. Warnings change at most 3 times a second, which `warningBeat` in `poses.ts` takes care of.

Check drawing changes on `/preview.html`, which plays the real rules from fixed starts and draws them with the real renderer. When you add a screen, add it to `src/preview.ts`.

## Sound

Everything must be original and made in code. Don't add audio files, or borrow melodies or sounds from any other work.

- **New sounds:** add the recipe to `effects.ts` or the notes to `tunes.ts`. `library.ts` and the worker pick them up by name. A new `GameEvent` fails the typecheck until `soundtrack.ts` gives it a sound.
- **Volume:** `peak` is the largest sample. Keep frequent sounds short and quiet. `mix.test.ts` plays real games and fails if the whole mix clips, so run it after changing a sound.
- **Events, not guesses:** effects start from events. Only the music and the hum of a charging beam read the state.

Check sound changes on `/sounds.html`, which plays every sound and tune, and two busy scenes. The dev server needs Firefox 114 or later for this, because older versions can't run its worker.
