# Hoshikaze

A side-scrolling space shooter for desktop browsers. Enemy formations enter from the right, march up and down, and step towards the defence line behind you. Clear four waves, then destroy the carrier that sent them.

"Hoshikaze" is a working title. All the artwork is original and drawn in code.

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
| Rapid fire | Space |
| Charge the beam, release to fire | X or K |
| Start or restart | Enter |
| Pause | P or Escape |

- You have three lives. A bullet, an enemy or the carrier's hull costs one.
- The run ends at once if a ship still in formation reaches the defence line, however many lives you have left. Divers that have left the formation don't count.
- The beam needs a full second of charge and goes through every enemy in its path. You can't use rapid fire while charging.
- Only the glowing core on the carrier's left side takes damage.
- The game pauses when its window loses focus.

## Develop

| Command | What it does |
| :- | :- |
| `npm run dev` | Starts the game with live reload. `/preview.html` shows every screen at once |
| `npm test` | Runs the tests once |
| `npm run lint` | Runs ESLint |
| `npm run typecheck` | Runs the TypeScript compiler without writing files |
| `npm run build` | Builds the game into `dist` |
| `npm run preview` | Serves the build from `dist` |

Pull requests run the lint, type, test and build checks on Node 20.9.0 and 24.
