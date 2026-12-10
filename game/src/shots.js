// The screenshot scenes behind ?shot=start|encounter|return|end. Each one plays
// the real rules forward from a fresh world with a fixed seed, steered by an
// autopilot that walks the world's own paths (breadth-first, through tiles the
// player may enter), opens the chests it finds and fights what it meets, so the
// frame is what a short game really looks like and the same seed always gives
// the same frame.
import { COLS, ROWS } from './config.js';
import { createWorld, step, findPath, walkableForPlayer } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];
const DIR_NAMES = { '0,-1': 'up', '0,1': 'down', '-1,0': 'left', '1,0': 'right' };

function scanTile(state, glyph) {
  const found = [];
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      if (state.grid[y][x] === glyph) found.push({ x, y });
    }
  }
  return found;
}

function nearestEnemy(state) {
  let best = null;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    const d = Math.abs(enemy.x - state.player.x) + Math.abs(enemy.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = enemy;
    }
  }
  return best;
}

/** The shortest path to any tile next to (tx, ty), or null. */
function pathToAdjacent(state, tx, ty, avoidStairs) {
  let best = null;
  for (const [dx, dy] of DIRS) {
    const ax = tx + dx;
    const ay = ty + dy;
    if (ax < 0 || ax >= COLS || ay < 0 || ay >= ROWS) continue;
    if (!walkableForPlayer(state, ax, ay)) continue;
    const path = findPath(state, state.player.x, state.player.y, ax, ay, avoidStairs);
    if (path && (best === null || path.length < best.length)) best = path;
  }
  return best;
}

/** One step along the shortest path to (tx, ty), or null when unreachable. */
function stepToward(state, tx, ty, avoidStairs) {
  const path = findPath(state, state.player.x, state.player.y, tx, ty, avoidStairs);
  if (!path || path.length === 0) return null;
  const next = path[0];
  return DIR_NAMES[`${next.x - state.player.x},${next.y - state.player.y}`] ?? null;
}

/** Step away from (tx, ty): the walkable tile that maximises the distance. */
function stepAway(state, tx, ty) {
  let best = null;
  let bestDist = -1;
  for (const [dx, dy] of DIRS) {
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    if (!walkableForPlayer(state, nx, ny)) continue;
    if (state.enemies.some((e) => e.x === nx && e.y === ny)) continue;
    const d = Math.abs(nx - tx) + Math.abs(ny - ty);
    if (d > bestDist) {
      bestDist = d;
      best = DIR_NAMES[`${dx},${dy}`];
    }
  }
  return best;
}

/** The careful climber: chests first, then the quest target, then the way on. */
function carefulAction(world) {
  const state = world.state;
  const player = state.player;
  const tile = state.grid[player.y][player.x];

  if (tile === 'C' || tile === 'R' || tile === 'A') return 'pickup';

  // Hurt and holding herbs: eat before anything else.
  if (player.hp <= 10 && state.herbs > 0 && player.hp < 20) return 'eat';

  // A winding-up foe beside you: step away, or the blow lands.
  const winding = state.enemies.find(
    (e) => e.windup && Math.abs(e.x - player.x) + Math.abs(e.y - player.y) === 1,
  );
  if (winding) {
    const away = stepAway(state, winding.x, winding.y);
    if (away) return away;
  }

  // Winded and a foe beside you: catch your breath before you swing.
  const adjacent = state.enemies.find((e) => Math.abs(e.x - player.x) + Math.abs(e.y - player.y) === 1);
  if (adjacent) {
    // Nearly dead beside a foe, with herbs to fall back on: retreat and heal.
    if (player.hp <= 6 && state.herbs > 0) {
      const away = stepAway(state, adjacent.x, adjacent.y);
      if (away) return away;
    }
    if (player.stamina < 2 && player.hp > 6) return 'wait';
    const dx = Math.sign(adjacent.x - player.x);
    const dy = Math.sign(adjacent.y - player.y);
    return DIR_NAMES[`${dx},${dy}`];
  }

  const avoidStairs = (x, y) => {
    const t = state.grid[y][x];
    return t === '<' || t === '>';
  };
  const avoidUp = (x, y) => state.grid[y][x] === '<';
  const avoidDown = (x, y) => state.grid[y][x] === '>';

  if (!state.questDone) {
    // The hermit in Region 3 carries the true clue: go and hear it.
    if (state.regionIndex === 2 && !state.clueFound) {
      const hermits = scanTile(state, 'H');
      if (hermits.length > 0) {
        const hermit = hermits[0];
        const dist = Math.abs(hermit.x - player.x) + Math.abs(hermit.y - player.y);
        if (dist === 1) {
          return DIR_NAMES[`${Math.sign(hermit.x - player.x)},${Math.sign(hermit.y - player.y)}`];
        }
        const path = pathToAdjacent(state, hermit.x, hermit.y, avoidStairs);
        if (path && path.length > 0) {
          const next = path[0];
          return DIR_NAMES[`${next.x - player.x},${next.y - player.y}`];
        }
      }
    }
    // Open every chest in this region before moving on: the gear is in them.
    const chests = scanTile(state, 'C');
    if (chests.length > 0) {
      let best = null;
      for (const chest of chests) {
        const path = findPath(state, player.x, player.y, chest.x, chest.y, avoidStairs);
        if (path && (best === null || path.length < best.length)) best = path;
      }
      if (best && best.length > 0) {
        const next = best[0];
        return DIR_NAMES[`${next.x - player.x},${next.y - player.y}`];
      }
    }
    // The quest's target, when it is in this region.
    if (state.quest.id === 'relic') {
      const relics = scanTile(state, 'R');
      if (relics.length > 0) return stepToward(state, relics[0].x, relics[0].y, avoidStairs) ?? 'wait';
    }
    if (state.quest.id === 'curse') {
      const altars = scanTile(state, 'A');
      if (altars.length > 0) return stepToward(state, altars[0].x, altars[0].y, avoidStairs) ?? 'wait';
    }
    if (state.quest.id === 'beast') {
      const beast = state.enemies.find((e) => e.kind === 'beast');
      if (beast) {
        const path = pathToAdjacent(state, beast.x, beast.y, avoidStairs);
        if (path && path.length > 0) {
          const next = path[0];
          return DIR_NAMES[`${next.x - player.x},${next.y - player.y}`];
        }
        return 'wait';
      }
    }
    // Otherwise: down the pass.
    const exits = scanTile(state, '>');
    if (exits.length > 0) return stepToward(state, exits[0].x, exits[0].y, avoidUp) ?? 'wait';
    return 'wait';
  }

  // Quest done: head home, up the pass.
  const entries = scanTile(state, '<');
  if (entries.length > 0) return stepToward(state, entries[0].x, entries[0].y, avoidDown) ?? 'wait';
  return 'wait';
}

/** The reckless climber: always toward the nearest foe, always swinging, never resting. */
function recklessAction(world) {
  const state = world.state;
  const player = state.player;
  const adjacent = state.enemies.find((e) => Math.abs(e.x - player.x) + Math.abs(e.y - player.y) === 1);
  if (adjacent) {
    const dx = Math.sign(adjacent.x - player.x);
    const dy = Math.sign(adjacent.y - player.y);
    return DIR_NAMES[`${dx},${dy}`];
  }
  const foe = nearestEnemy(state);
  if (foe) {
    const path = pathToAdjacent(state, foe.x, foe.y, null);
    if (path && path.length > 0) {
      const next = path[0];
      return DIR_NAMES[`${next.x - player.x},${next.y - player.y}`];
    }
  }
  const exits = scanTile(state, '>');
  if (exits.length > 0) {
    const avoidUp = (x, y) => state.grid[y][x] === '<';
    return stepToward(state, exits[0].x, exits[0].y, avoidUp) ?? 'wait';
  }
  const entries = scanTile(state, '<');
  if (entries.length > 0) {
    const avoidDown = (x, y) => state.grid[y][x] === '>';
    return stepToward(state, entries[0].x, entries[0].y, avoidDown) ?? 'wait';
  }
  return 'wait';
}

export { carefulAction, recklessAction };
export function stageShot(name, world) {
  if (name !== 'encounter' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE };
  }
  if (name === 'encounter') {
    for (let turn = 0; turn < 900 && !world.state.outcome; turn += 1) {
      step(world, carefulAction(world));
      const state = world.state;
      const adjacent = state.enemies.filter((e) => Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y) === 1);
      const meaty = adjacent.some((e) => e.kind === 'wolf' || e.kind === 'wraith' || e.kind === 'beast');
      const bloodied = state.kills >= 1 || state.player.hp < 20;
      // A wolf or wraith past the Pine Gate: the real choice.
      if (meaty && bloodied && state.regionIndex >= 1 && state.turns >= 10) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    let questDoneTurn = -1;
    for (let turn = 0; turn < 6000 && !world.state.outcome; turn += 1) {
      step(world, carefulAction(world));
      const state = world.state;
      if (state.questDone && questDoneTurn === -1) questDoneTurn = state.turns;
      if (questDoneTurn !== -1 && state.turns - questDoneTurn >= 3 && state.bannerTurns > 0) break;
    }
    return { screen: SCREEN_PLAY };
  }
  // end: the reckless climber fights everything, rests never, and dies.
  for (let turn = 0; turn < 2500 && !world.state.outcome; turn += 1) {
    step(world, recklessAction(world));
  }
  return { screen: world.state.outcome ? SCREEN_OVER : SCREEN_PLAY };
}
