# Hoshikaze

A side-scrolling formation shooter in TypeScript and Canvas 2D, built with Vite. It has no runtime dependencies. `README.md` covers how to run and play it.

## Commands

- `npm run dev`: the game, and every screen at `/preview.html`
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`: the four checks that CI runs
- `npx vitest run src/game/boss.test.ts`: one test file

To add or change a dependency, use npm 10.9.4: `npx --yes npm@10.9.4 install <package>`. The npm 10.1.0 that comes with Node 20.9.0 crashes when it writes this lockfile, though `npm ci` works with it. Keep every tool compatible with Node 20.9.0.

## Structure

- `src/game`: the rules. They are pure functions with no browser APIs, no clock and no `Math.random`. `step(state, input)` returns the next state and a list of events, and never changes its argument.
- `src/game/levels.ts`: the five levels as data. Each has a place, four waves, a march speed and a carrier attack.
- `src/game/flight.ts`: the paths of flying groups, made of lines and arcs. A ship stores only how far along its path it is.
- `src/game/summary.ts`: the bonuses at the end of a level. The rules add them and the renderer shows them, both from this one function.
- `src/game/config.ts`: every other tuning number, with its unit in the name.
- `src/input`, `src/loop.ts`, `src/main.ts`: the keyboard, the fixed 1/60 s step, and the code that joins everything up.
- `src/render`: the drawing. It reads game state and never changes it. Particles, the boss cut-in, the glow of a hit core and the boss's finale start from events, not from comparing states. The one thing taken from comparing states is the player's bank, because the rules keep no vertical speed.

Randomness comes from `nextRandom` in `rng.ts`, with the seed kept in the state, so the same seed and inputs always give the same game.

Tests sit beside the code they cover, as `name.test.ts`. `playthrough.test.ts` plays whole games. `pickupRates.test.ts` checks how many weapons and shields players of three skill levels collect, in whole games or in level 1 alone, using the simulated players in `testPlayers.ts`. Run both after changing a tuning number or a level.

## Artwork

Everything must be original and drawn in code. Don't add image files, trace anything, or borrow names, characters, ship shapes or pixel patterns from R-Type, Space Invaders or any other work.

- **Cel shading:** a flat base colour, one hard-edged shadow and one hard-edged highlight, inside a dark indigo outline of 2 to 3 px. No soft gradients on ships. `celShape` and `drawCel` in `shapes.ts` do this.
- **Colour:** take colours from `palette.ts`. Space is indigo and magenta, the player is white, cyan and coral, and enemies are violet and amber. Enemy bullets are the brightest warm colour and are drawn on top of everything that moves.
- **Shapes:** each enemy type must be recognisable by its outline alone.
- **Movement:** ships move in stepped poses from `poses.ts`, 12 a second. Pose 0 is the resting drawing. Hit areas never follow a pose.
- **Effects:** no full-screen flashes, for photosensitive players.

Check drawing changes on `/preview.html`, which plays the real rules from fixed starts and draws them with the real renderer. When you add a screen, add it to `src/preview.ts`.
