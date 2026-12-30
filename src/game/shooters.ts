import { BOMBARDIER } from './config';
import { bulletAtAngle } from './projectiles';
import type { EnemyScene, EnemyUpdate } from './solos';
import { tickAct } from './timers';
import type { Act, Enemy } from './types';

/** Marches with the formation, which moves it. It swells up, and then sprays a fan of bullets. */
export function fireBombardier(bombardier: Enemy, { seed }: EnemyScene): EnemyUpdate {
  const act = nextAct(bombardier.act);
  const enemy = { ...bombardier, act };
  if (act.step === bombardier.act.step) return { enemy, seed };
  const { x, y } = bombardier;
  switch (act.step) {
    case 'warning':
      return { enemy, events: [{ kind: 'enemyWarning', x, y }], seed };
    case 'resting': {
      const muzzle = { x: x + BOMBARDIER.muzzleOffsetXPx, y };
      const bullets = BOMBARDIER.fanAnglesDegrees.map((degrees) =>
        bulletAtAngle(muzzle, Math.PI + (degrees * Math.PI) / 180, BOMBARDIER.bulletSpeedPxPerSecond),
      );
      return { enemy, bullets, seed };
    }
    default:
      return { enemy, seed };
  }
}

function nextAct(act: Act): Act {
  switch (act.step) {
    case 'waiting':
      return tickAct(act, BOMBARDIER.waitSeconds, 'warning');
    case 'warning':
      return tickAct(act, BOMBARDIER.swellSeconds, 'resting');
    default:
      return tickAct(act, BOMBARDIER.restSeconds, 'waiting');
  }
}
