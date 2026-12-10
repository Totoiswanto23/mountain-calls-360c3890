// The world: nine seeded regions, one @ adventurer, keyboard turns. Each player
// action is one turn; the enemies move after it. Gear gates danger, one true clue
// points at the quest target, and finishing the quest stirs the mountain: the old
// way back is buried under rockfall and a new shortcut opens in every region.
import { COLS, ROWS, REGION_COUNT, REGIONS, QUESTS, GEAR, HAZARD_GEAR, GEAR_REGION, ENEMIES, PLAYER } from './config.js';
import { createRandom, pick, chance, hashSeed } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WIN = 4;
export const EVENT_QUEST = 8;
export const EVENT_STIR = 16;

const SOLID = new Set(['#', 'T', 'o', '~', 'X', 'H', 'S']);
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

function inBounds(x, y) {
  return x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

function tileAt(grid, x, y) {
  return inBounds(x, y) ? grid[y][x] : '#';
}

/** What a tile needs before the player may step on it (null when it is open). */
export function gearNeededFor(tile) {
  if (tile === '=') return 'rope';
  if (tile === '*') return 'crampons';
  if (tile === 'D') return 'torch';
  if (tile === '!') return 'ward';
  return null;
}

function carvePath(grid, rng, from, to) {
  let x = from.x;
  let y = from.y;
  let guard = 0;
  while ((x !== to.x || y !== to.y) && guard < 3000) {
    guard += 1;
    grid[y][x] = '.';
    const dx = Math.sign(to.x - x);
    const dy = Math.sign(to.y - y);
    if (chance(rng, 0.72)) {
      if (Math.abs(to.x - x) > Math.abs(to.y - y)) x += dx;
      else y += dy;
    } else {
      const step = pick(rng, DIRS);
      x = Math.max(1, Math.min(COLS - 2, x + step[0]));
      y = Math.max(1, Math.min(ROWS - 2, y + step[1]));
    }
  }
  grid[to.y][to.x] = '.';
}

function randomFloor(rng, grid, awayFrom, minDist) {
  for (let tries = 0; tries < 400; tries += 1) {
    const x = 2 + Math.floor(rng() * (COLS - 4));
    const y = 2 + Math.floor(rng() * (ROWS - 4));
    const tile = grid[y][x];
    if (tile !== '.' && tile !== ',') continue;
    if (awayFrom && Math.abs(x - awayFrom.x) + Math.abs(y - awayFrom.y) < minDist) continue;
    return { x, y };
  }
  return null;
}

function buildRegion(rng, index, quest) {
  const def = REGIONS[index];
  const grid = [];
  for (let y = 0; y < ROWS; y += 1) {
    const row = [];
    for (let x = 0; x < COLS; x += 1) {
      row.push(x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1 ? '#' : def.floor);
    }
    grid.push(row);
  }

  const entrance = index === 0 ? { x: 2, y: Math.floor(ROWS / 2) } : { x: 1, y: 3 + Math.floor(rng() * (ROWS - 6)) };
  const exit = index === REGION_COUNT - 1 ? null : { x: COLS - 2, y: 3 + Math.floor(rng() * (ROWS - 6)) };
  const start = index === 0 ? entrance : { x: 2, y: entrance.y };
  if (exit) carvePath(grid, rng, start, exit);
  else carvePath(grid, rng, start, { x: COLS - 6, y: Math.floor(ROWS / 2) });
  // The stairs go in after the path is carved: carving paves over its own ends.
  if (index > 0) grid[entrance.y][entrance.x] = '<';
  if (exit) grid[exit.y][exit.x] = '>';

  // The hazard band: a wall of danger across the whole region, on the far side of
  // the exit, so the only way on is through it with the right gear.
  const hazard = def.hazard;
  if (hazard === 'chasm' || hazard === 'ice' || hazard === 'curse') {
    const glyph = hazard === 'chasm' ? '=' : hazard === 'ice' ? '*' : '!';
    const bandX = hazard === 'ice' ? COLS - 26 : COLS - 12;
    const width = hazard === 'ice' ? 4 : 2;
    for (let x = bandX; x < bandX + width; x += 1) {
      for (let y = 1; y < ROWS - 1; y += 1) {
        if (grid[y][x] !== '<' && grid[y][x] !== '>') grid[y][x] = glyph;
      }
    }
    // The exit stair sits past the band, so the band must be crossed to leave.
    if (exit) {
      grid[exit.y][exit.x] = '>';
    }
  }
  if (hazard === 'dark') {
    for (let x = 30; x < COLS - 1; x += 1) {
      for (let y = 1; y < ROWS - 1; y += 1) {
        if (grid[y][x] !== '>') grid[y][x] = 'D';
      }
    }
  }

  // Scatter: trees on the Pine Gate, boulders on the Scree, pits to lure foes into.
  const scatterCount = index === 0 ? 42 : 14;
  for (let i = 0; i < scatterCount; i += 1) {
    const spot = randomFloor(rng, grid, entrance, 3);
    if (!spot) break;
    grid[spot.y][spot.x] = index === 0 ? 'T' : 'o';
  }
  if (index === 1 || index === 2 || index === 4 || index === 6) {
    for (let i = 0; i < 3; i += 1) {
      const spot = randomFloor(rng, grid, entrance, 5);
      if (spot) grid[spot.y][spot.x] = 'O';
    }
  }

  // Chests: the gear the pass demands is hidden in an earlier region than the
  // hazard that needs it, so a careful climber is never stuck.
  const chests = [];
  const gearHere = Object.keys(GEAR_REGION).find((g) => GEAR_REGION[g] === index + 1);
  const chestCount = gearHere ? 2 : 1;
  for (let i = 0; i < chestCount; i += 1) {
    const spot = randomFloor(rng, grid, entrance, 4);
    if (!spot) break;
    grid[spot.y][spot.x] = 'C';
    chests.push({ x: spot.x, y: spot.y, contents: i === 0 && gearHere ? gearHere : 'herb' });
  }

  // The hermit (Region 3) and the signpost (Region 2) carry the true clue.
  if (index === 2) {
    const spot = randomFloor(rng, grid, entrance, 3);
    if (spot) grid[spot.y][spot.x] = 'H';
  }
  if (index === 1) {
    const spot = randomFloor(rng, grid, entrance, 3);
    if (spot) grid[spot.y][spot.x] = 'S';
  }

  // The quest's target: the relic in the Summit vault, the altar at the Shrine,
  // the beast's den at the Summit.
  if (quest.id === 'relic' && index === 8) {
    const spot = randomFloor(rng, grid, entrance, 6) ?? { x: COLS - 4, y: 4 };
    grid[spot.y][spot.x] = 'R';
  }
  if (quest.id === 'curse' && index === 7) {
    const spot = randomFloor(rng, grid, entrance, 6) ?? { x: COLS - 4, y: 4 };
    grid[spot.y][spot.x] = 'A';
  }

  const enemies = [];
  const kinds = enemyKindsFor(index, quest);
  for (const kind of kinds) {
    const spot = randomFloor(rng, grid, entrance, 7);
    if (!spot) continue;
    enemies.push({ x: spot.x, y: spot.y, kind, hp: ENEMIES[kind].hp, windup: false, bonus: 0, counter: 0 });
  }
  return { grid, enemies, entrance, exit };
}

function enemyKindsFor(index, quest) {
  const table = [
    ['crow', 'crow'],
    ['crow', 'crow', 'wolf'],
    ['wolf', 'wolf'],
    ['wolf', 'wolf'],
    ['wolf', 'wraith'],
    ['wraith', 'wraith'],
    ['wraith', 'wraith'],
    ['wraith', 'wraith', 'wolf'],
    ['wraith'],
  ];
  const kinds = [...table[index]];
  if (quest.id === 'beast' && index === 8) kinds.push('beast');
  return kinds;
}

/** Breadth-first path over tiles the player may enter (ignores enemies). `avoid`
 * is an optional (x, y) => boolean for tiles the route must not use. */
export function findPath(state, sx, sy, tx, ty, avoid) {
  const grid = state.grid;
  const key = (x, y) => y * COLS + x;
  const prev = new Map();
  const queue = [{ x: sx, y: sy }];
  prev.set(key(sx, sy), null);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === tx && cur.y === ty) {
      const path = [];
      let node = cur;
      while (node) {
        path.unshift({ x: node.x, y: node.y });
        node = prev.get(key(node.x, node.y));
      }
      return path.slice(1);
    }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny) || prev.has(key(nx, ny))) continue;
      if (avoid && avoid(nx, ny)) continue;
      if (!walkableForPlayer(state, nx, ny)) continue;
      prev.set(key(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

export function walkableForPlayer(state, x, y) {
  const tile = tileAt(state.grid, x, y);
  if (SOLID.has(tile)) return false;
  if (tile === 'O') return false;
  const need = gearNeededFor(tile);
  if (need && !state.gear[need]) return false;
  return true;
}

function enemyAt(state, x, y) {
  return state.enemies.find((e) => e.x === x && e.y === y) ?? null;
}

export function createWorld(seedText) {
  const seedNum = typeof seedText === 'number' ? seedText : hashSeed(String(seedText));
  const rng = createRandom(seedNum);
  const quest = QUESTS[Math.floor(rng() * QUESTS.length)];
  const regions = [];
  for (let i = 0; i < REGION_COUNT; i += 1) regions.push(buildRegion(rng, i, quest));

  const state = {
    seedText: String(seedText),
    seedNum,
    quest,
    regionIndex: 0,
    regions,
    grid: regions[0].grid,
    enemies: regions[0].enemies,
    player: { x: regions[0].entrance.x, y: regions[0].entrance.y, hp: PLAYER.hp, stamina: PLAYER.stamina },
    gear: { rope: false, crampons: false, torch: false, ward: false },
    herbs: 1,
    turns: 0,
    log: [],
    clueFound: false,
    questDone: false,
    stirred: false,
    bannerTurns: 0,
    visited: new Set([0]),
    outcome: null,
    cause: '',
    kills: 0,
  };
  log(state, 'You stand at the Pine Gate. The mountain calls — nine regions, one pass.');
  log(state, `Quest: ${quest.verb}. Seek the hermit in Region 3 for the true clue.`);
  return { state, rng };
}

export function log(state, message) {
  state.log.unshift(message);
  if (state.log.length > 40) state.log.length = 40;
}

function clueTextFor(quest) {
  if (quest.id === 'relic') return 'CLUE: The Sunken Relic sleeps in the Summit vault — Region 9, far east.';
  if (quest.id === 'curse') return 'CLUE: Break the curse at the Shrine Altar — Region 8. Bring the ward charm.';
  return 'CLUE: The beast dens at the Summit — Region 9. It fears torchlight.';
}

function switchRegion(world, nextIndex, arriveAt) {
  const { state } = world;
  state.regions[state.regionIndex].grid = state.grid;
  state.regions[state.regionIndex].enemies = state.enemies;
  state.regionIndex = nextIndex;
  state.grid = state.regions[nextIndex].grid;
  state.enemies = state.regions[nextIndex].enemies;
  const spot = arriveAt === 'entrance'
    ? state.regions[nextIndex].entrance
    : state.regions[nextIndex].exit ?? state.regions[nextIndex].entrance;
  let px = spot.x;
  let py = spot.y;
  if (enemyAt(state, px, py)) {
    for (const [dx, dy] of DIRS) {
      if (walkableForPlayer(state, px + dx, py + dy) && !enemyAt(state, px + dx, py + dy)) {
        px += dx;
        py += dy;
        break;
      }
    }
  }
  state.player.x = px;
  state.player.y = py;
  state.visited.add(nextIndex);
  log(state, `Region ${nextIndex + 1}/9: ${REGIONS[nextIndex].name}.`);
  if (state.stirred) log(state, 'The pass is changed — rockfall buries the old trail.');
  if (state.questDone && nextIndex === 0) {
    state.outcome = { type: 'won' };
    log(state, 'You are home. The mountain lets you go.');
  }
}

/** The mountain stirs: every region's way back is buried, a new shortcut opens. */
function stirMountain(world) {
  const { state, rng } = world;
  state.stirred = true;
  state.bannerTurns = 14;
  for (let i = 0; i < REGION_COUNT; i += 1) {
    const region = state.regions[i];
    const old = region.entrance;
    // Bury the old way back under rubble (Region 1 has no way back; bury its exit instead).
    if (i === 0) {
      if (region.exit) region.grid[region.exit.y][region.exit.x] = 'X';
    } else {
      region.grid[old.y][old.x] = 'X';
    }
    // Open a new shortcut stair somewhere reachable.
    const here = i === state.regionIndex ? state.grid : region.grid;
    for (let tries = 0; tries < 60; tries += 1) {
      const spot = randomFloor(rng, here, null, 0);
      if (!spot) break;
      const tile = here[spot.y][spot.x];
      if (tile !== '.' && tile !== ',') continue;
      here[spot.y][spot.x] = i === 0 ? '>' : '<';
      if (i === 0) region.exit = spot;
      else region.entrance = spot;
      break;
    }
    // The mountain's creatures gather and grow stronger — but only a little.
    for (const enemy of region.enemies) {
      enemy.hp += 1;
    }
    if (i >= 1 && i <= 7) {
      const kind = pick(rng, enemyKindsFor(i, state.quest));
      const spot = randomFloor(rng, here, null, 0);
      if (spot) region.enemies.push({ x: spot.x, y: spot.y, kind, hp: ENEMIES[kind].hp + 1, windup: false, bonus: 0, counter: 0 });
    }
  }
  // Refresh the live region's grid reference after the stir rewrote it.
  state.grid = state.regions[state.regionIndex].grid;
  state.enemies = state.regions[state.regionIndex].enemies;
  log(state, 'THE PASS HAS CHANGED — rockfall buries the old trail; a new shortcut opens.');
}

function completeQuest(world) {
  const { state } = world;
  state.questDone = true;
  state.player.hp = PLAYER.hp;
  state.player.stamina = PLAYER.stamina;
  log(state, `Quest done: ${state.quest.verb}. The mountain relents — your wounds close. Now come home!`);
  stirMountain(world);
}

function playerAttack(world, enemy) {
  const { state, rng } = world;
  const player = state.player;
  let damage = PLAYER.attack;
  if (player.stamina < PLAYER.attackCost) {
    damage = 1;
    log(state, 'You are winded — a weak blow (wait [.] to catch your breath).');
  } else {
    player.stamina -= PLAYER.attackCost;
  }
  if (chance(rng, 0.15)) {
    damage += 2;
    log(state, 'A clean strike! Critical hit.');
  }
  enemy.hp -= damage;
  log(state, `You strike the ${ENEMIES[enemy.kind].name} for ${damage}.`);
  if (enemy.hp <= 0) {
    state.enemies = state.enemies.filter((e) => e !== enemy);
    state.kills += 1;
    log(state, `The ${ENEMIES[enemy.kind].name} falls.`);
  }
  return EVENT_HIT;
}

function enemyTurn(world) {
  const { state, rng } = world;
  const player = state.player;
  let events = 0;
  for (const enemy of [...state.enemies]) {
    if (state.outcome) break;
    const def = ENEMIES[enemy.kind];
    const dist = Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y);
    if (enemy.windup) {
      enemy.windup = false;
      if (dist === 1) {
        const damage = (def.heavy ?? def.dmg + 3) + enemy.bonus;
        player.hp -= damage;
        state.cause = `a ${def.name}'s crushing blow`;
        log(state, `The ${def.name} slams down for ${damage}!`);
        events |= EVENT_HIT;
      } else {
        log(state, `The ${def.name}'s blow crashes into empty stone.`);
      }
      continue;
    }
    if (dist === 1) {
      // A wraith sometimes rears back instead of striking: the telegraph.
      if (enemy.kind === 'wraith' && chance(rng, 0.35)) {
        enemy.windup = true;
        log(state, 'The rock wraith rears back — its next blow will crush everything beside it! MOVE!');
        continue;
      }
      if (enemy.kind === 'beast') {
        enemy.counter += 1;
        if (enemy.counter % 3 === 0) {
          enemy.windup = true;
          log(state, 'The beast rears up — a crushing blow is coming! MOVE!');
          continue;
        }
      }
      const damage = def.dmg + enemy.bonus;
      player.hp -= damage;
      state.cause = `a ${def.name}'s attack`;
      log(state, `The ${def.name} hits you for ${damage}.`);
      events |= EVENT_HIT;
      continue;
    }
    // Torchlight frightens crows and wolves: they keep their distance.
    if (def.fearTorch && state.gear.torch && dist <= 3) {
      const dx = Math.sign(enemy.x - player.x);
      const dy = Math.sign(enemy.y - player.y);
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (inBounds(nx, ny) && walkableForPlayer(state, nx, ny) && !enemyAt(state, nx, ny)) {
        enemy.x = nx;
        enemy.y = ny;
      }
      continue;
    }
    if (dist > 7) {
      if (chance(rng, 0.4)) {
        const step = pick(rng, DIRS);
        const nx = enemy.x + step[0];
        const ny = enemy.y + step[1];
        if (inBounds(nx, ny) && walkableForPlayer(state, nx, ny) && !enemyAt(state, nx, ny) && tileAt(state.grid, nx, ny) !== 'O') {
          enemy.x = nx;
          enemy.y = ny;
        }
      }
      continue;
    }
    // Chase: step toward the player; a mindless chase can end in a pit.
    const dx = Math.sign(player.x - enemy.x);
    const dy = Math.sign(player.y - enemy.y);
    const steps = Math.abs(player.x - enemy.x) > Math.abs(player.y - enemy.y)
      ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
    for (const [sx, sy] of steps) {
      const nx = enemy.x + sx;
      const ny = enemy.y + sy;
      if (!inBounds(nx, ny) || enemyAt(state, nx, ny)) continue;
      const tile = tileAt(state.grid, nx, ny);
      if (tile === 'O' && !def.flies) {
        enemy.x = nx;
        enemy.y = ny;
        state.enemies = state.enemies.filter((e) => e !== enemy);
        state.kills += 1;
        log(state, `The ${def.name} tumbles into the pit!`);
        break;
      }
      if (tile === '=' && !def.flies) continue;
      if (walkableForPlayer(state, nx, ny) || tile === 'O') {
        if (tile !== 'O') {
          enemy.x = nx;
          enemy.y = ny;
        }
        break;
      }
    }
  }
  if (player.hp <= 0) {
    player.hp = 0;
    state.outcome = { type: 'dead' };
    events |= EVENT_OVER;
  }
  return events;
}

/** One keyboard turn. `action` is up/down/left/right/wait/pickup/eat. */
export function step(world, action) {
  const { state, rng } = world;
  if (state.outcome) return 0;
  const player = state.player;
  let events = 0;

  if (action === 'wait') {
    player.stamina = Math.min(PLAYER.stamina, player.stamina + PLAYER.waitRestore);
    log(state, 'You wait, catch your breath, listen to the mountain.');
  } else if (action === 'eat') {
    if (state.herbs > 0 && player.hp < PLAYER.hp) {
      state.herbs -= 1;
      player.hp = Math.min(PLAYER.hp, player.hp + 6);
      log(state, 'You eat a mountain herb. +6 HP.');
    } else if (state.herbs <= 0) {
      log(state, 'No herbs left. Chests sometimes hold them.');
      return 0;
    } else {
      log(state, 'Already at full health.');
      return 0;
    }
  } else if (action === 'pickup') {
    const tile = tileAt(state.grid, player.x, player.y);
    if (tile === 'C') {
      state.grid[player.y][player.x] = REGIONS[state.regionIndex].floor;
      const gearHere = Object.keys(GEAR_REGION).find((g) => GEAR_REGION[g] === state.regionIndex + 1);
      // The first chest of a gear region holds that gear; later chests hold herbs.
      const alreadyHasGear = gearHere && state.gear[gearHere];
      if (gearHere && !alreadyHasGear && !state.regions[state.regionIndex].gearTaken) {
        state.gear[gearHere] = true;
        state.regions[state.regionIndex].gearTaken = true;
        log(state, `You open the chest: ${GEAR[gearHere].name}! Now you can ${GEAR[gearHere].text}.`);
      } else {
        state.herbs += 2;
        log(state, 'You open the chest: mountain herbs (+2). Press E to eat one.');
      }
    } else if (tile === 'R' && state.quest.id === 'relic') {
      state.grid[player.y][player.x] = REGIONS[state.regionIndex].floor;
      log(state, 'You lift the Sunken Relic. It is warm as a coal.');
      completeQuest(world);
      events |= EVENT_QUEST | EVENT_STIR;
    } else if (tile === 'A' && state.quest.id === 'curse') {
      if (!state.gear.ward) {
        log(state, 'The altar burns cold. You need the ward charm to break the curse.');
        return 0;
      }
      state.grid[player.y][player.x] = REGIONS[state.regionIndex].floor;
      log(state, 'You press the ward charm to the altar. The curse shatters like ice.');
      completeQuest(world);
      events |= EVENT_QUEST | EVENT_STIR;
    } else {
      log(state, 'Nothing here to take.');
      return 0;
    }
  } else {
    const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[action];
    if (!dir) return 0;
    const nx = player.x + dir[0];
    const ny = player.y + dir[1];
    const foe = enemyAt(state, nx, ny);
    if (foe) {
      events |= playerAttack(world, foe);
      if (state.quest.id === 'beast' && state.questDone === false && foe.kind === 'beast' && foe.hp <= 0) {
        log(state, 'The beast is driven out! The pass is free — for now.');
        completeQuest(world);
        events |= EVENT_QUEST | EVENT_STIR;
      }
    } else {
      const tile = tileAt(state.grid, nx, ny);
      if (tile === 'H') {
        state.clueFound = true;
        log(state, `The hermit nods. "${clueTextFor(state.quest)}"`);
      } else if (tile === 'S') {
        log(state, `Signpost: "Summit — east, nine regions. ${state.quest.verb}."`);
      } else if (!walkableForPlayer(state, nx, ny)) {
        const need = gearNeededFor(tile);
        if (need) log(state, `Blocked: you need the ${GEAR[need].name} to ${GEAR[need].text}.`);
        else if (tile === 'O') log(state, 'A pit yawns here. Foes can be lured into it.');
        else if (tile === 'X') log(state, 'Rubble from the rockfall. The old trail is gone.');
        else log(state, 'No way through.');
        return 0;
      } else {
        player.x = nx;
        player.y = ny;
        if (tile === '>') {
          switchRegion(world, state.regionIndex + 1, 'entrance');
        } else if (tile === '<') {
          switchRegion(world, state.regionIndex - 1, 'exit');
        }
      }
    }
  }

  state.turns += 1;
  if (state.bannerTurns > 0) state.bannerTurns -= 1;
  if (!state.outcome) events |= enemyTurn(world);
  if (state.outcome?.type === 'won') events |= EVENT_WIN;
  if (state.outcome?.type === 'dead') events |= EVENT_OVER;
  return events;
}

export function questClueLine(state) {
  if (state.questDone) return 'QUEST DONE — return to Region 1!';
  return state.clueFound ? clueTextFor(state.quest) : 'CLUE: find the hermit in Region 3 (bump into H).';
}

export function gearLine(state) {
  const held = Object.keys(GEAR).filter((g) => state.gear[g]);
  return held.length > 0 ? held.map((g) => GEAR[g].name).join(' + ') : 'none yet — check the chests (C)';
}

export function regionChain(state) {
  let out = '';
  for (let i = 0; i < REGION_COUNT; i += 1) {
    const mark = i === state.regionIndex ? `[${i + 1}]` : state.visited.has(i) ? ` ${i + 1} ` : ` ${i + 1}·`;
    out += mark;
  }
  return out;
}
