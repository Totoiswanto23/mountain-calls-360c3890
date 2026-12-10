// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred. The map is an 80x30
// ASCII grid in a monospace font; the HUD above it always names the seed, the
// region, the quest, the clue, the gear, HP, stamina and turns, and the log below
// it tells the story of the last few turns.
import { COLS, ROWS, CELL_W, CELL_H, MAP_TOP, REGIONS, PALETTE, FONT, FONT_UI, ENEMIES } from './config.js';
import { questClueLine, gearLine, regionChain } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const TILE_COLORS = {
  '#': PALETTE.wall,
  '.': PALETTE.floor,
  ',': PALETTE.grass,
  T: PALETTE.tree,
  o: '#9aa0ae',
  O: '#6b7280',
  '~': PALETTE.water,
  '=': '#4a4f5a',
  '*': PALETTE.ice,
  D: '#6b5a7a',
  '!': PALETTE.curse,
  C: PALETTE.gold,
  '>': PALETTE.green,
  '<': PALETTE.green,
  X: PALETTE.orange,
  H: PALETTE.cyan,
  S: PALETTE.muted,
  A: PALETTE.purple,
  R: PALETTE.gold,
};

const ENEMY_COLORS = {
  crow: PALETTE.enemyCrow,
  wolf: PALETTE.enemyWolf,
  wraith: PALETTE.enemyWraith,
  beast: PALETTE.enemyBeast,
};

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / 1280, height / 720);
    view.x = (width - 1280 * view.scale) / 2;
    view.y = (height - 720 * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, font) {
    const key = `${size}|${font ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${size}px ${font ?? FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawHud(state) {
    const region = REGIONS[state.regionIndex];
    const line1 = `SEED ${state.seedText}   REGION ${state.regionIndex + 1}/9: ${region.name}   HP ${state.player.hp}/20   ST ${state.player.stamina}/10   TURNS ${state.turns}`;
    const quest = state.questDone
      ? `QUEST DONE: ${state.quest.verb} — return to Region 1!`
      : `QUEST: ${state.quest.verb}  →  ${state.quest.target} (Region ${state.quest.region})`;
    const line3 = `${questClueLine(state)}   GEAR: ${gearLine(state)}`;
    text(line1, 12, 24, 16, PALETTE.text, 'left', FONT_UI);
    text(`PASS ${regionChain(state)}`, 1268, 24, 16, PALETTE.muted, 'right', FONT_UI);
    text(quest, 12, 46, 16, PALETTE.gold, 'left', FONT_UI);
    text(line3, 12, 68, 16, PALETTE.green, 'left', FONT_UI);
  }

  function drawMap(state) {
    const grid = state.grid;
    const player = state.player;
    const dark = REGIONS[state.regionIndex].hazard === 'dark' && !state.gear.torch;
    const enemyHere = new Map();
    for (const enemy of state.enemies) enemyHere.set(enemy.y * COLS + enemy.x, enemy);
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const px = x * CELL_W;
        const py = MAP_TOP + y * CELL_H;
        if (dark) {
          const d = Math.max(Math.abs(x - player.x), Math.abs(y - player.y));
          if (d > 5) continue;
        }
        const tile = grid[y][x];
        const enemy = enemyHere.get(y * COLS + x);
        if (enemy) {
          const def = ENEMIES[enemy.kind];
          let color = ENEMY_COLORS[enemy.kind];
          if (enemy.windup) color = PALETTE.red;
          text(def.glyph, px + CELL_W / 2, py + 15, 16, color, 'center');
          if (enemy.windup && y > 0) text('!', px + CELL_W / 2, py + 15 - CELL_H, 16, PALETTE.gold, 'center');
          continue;
        }
        if (x === player.x && y === player.y) {
          context.fillStyle = '#2a2f3a';
          context.fillRect(px, py, CELL_W, CELL_H);
          text('@', px + CELL_W / 2, py + 15, 16, PALETTE.player, 'center');
          continue;
        }
        if (tile === ' ') continue;
        text(tile, px + CELL_W / 2, py + 15, 16, TILE_COLORS[tile] ?? PALETTE.text, 'center');
      }
    }
  }

  function drawBanner(state) {
    if (state.bannerTurns <= 0) return;
    const label = '!!  THE PASS HAS CHANGED — rockfall buries the old trail, a new shortcut opens  !!';
    context.fillStyle = 'rgba(60, 42, 8, 0.92)';
    context.fillRect(0, MAP_TOP + 2, 1280, 26);
    text(label, 640, MAP_TOP + 21, 16, PALETTE.gold, 'center', FONT_UI);
  }

  function drawLog(state) {
    const adjacent = state.enemies.some((e) => Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y) === 1);
    const winding = state.enemies.some((e) => e.windup && Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y) === 1);
    let y = 650;
    if (adjacent) {
      const tactics = winding
        ? 'TACTICS: the wraith is winding up — STEP AWAY now, or lure it onto a pit (O)!'
        : 'TACTICS: bump to attack · [.] wait restores stamina · lure foes onto pits (O) · torch scares crow & wolf · [E] eat herb';
      text(tactics, 12, y, 14, PALETTE.gold, 'left', FONT_UI);
      y += 20;
    }
    const lines = state.log.slice(0, 3);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], 12, y + i * 18, 14, i === 0 ? PALETTE.text : PALETTE.muted, 'left', FONT_UI);
    }
  }

  function drawPanel(title, lines, prompt, titleColor) {
    const width = 760;
    const lineH = 26;
    const height = 120 + lines.length * lineH + 56;
    const x = (1280 - width) / 2;
    const y = (720 - height) / 2;
    context.fillStyle = 'rgba(13, 15, 20, 0.88)';
    context.fillRect(0, 0, 1280, 720);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, 640, y + 62, 40, titleColor ?? PALETTE.text, 'center', FONT_UI);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], 640, y + 108 + i * lineH, 18, i === 0 ? PALETTE.text : PALETTE.muted, 'center', FONT_UI);
    }
    if (prompt) text(prompt, 640, y + height - 24, 18, PALETTE.gold, 'center', FONT_UI);
  }

  const MOUNTAIN = [
    '          /\\',
    '         /  \\        /\\',
    '        /    \\      /  \\',
    '       /  /\\  \\    /    \\',
    '      /  /  \\  \\  /  /\\  \\',
    '     /__/    \\__\\/__/    \\__\\',
  ];

  function drawTitle(state) {
    drawMap(state);
    const width = 820;
    const height = 560;
    const x = (1280 - width) / 2;
    const y = (720 - height) / 2;
    context.fillStyle = 'rgba(13, 15, 20, 0.92)';
    context.fillRect(0, 0, 1280, 720);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    let cy = y + 40;
    for (const line of MOUNTAIN) {
      text(line, 640, cy, 20, PALETTE.ice, 'center');
      cy += 24;
    }
    text('WHEN THE MOUNTAIN CALLS', 640, cy + 26, 34, PALETTE.gold, 'center', FONT_UI);
    text('An ASCII Roguelike — nine regions, one pass, one quest per seed', 640, cy + 62, 17, PALETTE.text, 'center', FONT_UI);
    const quest = state.questDone ? '' : `This seed: ${state.quest.verb} — ${state.quest.target} (Region ${state.quest.region})`;
    text(`SEED ${state.seedText}   ${quest}`, 640, cy + 92, 16, PALETTE.green, 'center', FONT_UI);
    text('Move: arrows / WASD / hjkl    Wait: .    Take: G    Eat herb: E', 640, cy + 132, 16, PALETTE.muted, 'center', FONT_UI);
    text('Inventory: I    Help: ?    New mountain: N', 640, cy + 158, 16, PALETTE.muted, 'center', FONT_UI);
    text('Gear gates danger: rope crosses chasms, crampons cross ice,', 640, cy + 194, 16, PALETTE.muted, 'center', FONT_UI);
    text('torch enters the dark, the ward charm faces the curse.', 640, cy + 218, 16, PALETTE.muted, 'center', FONT_UI);
    text('All art is original ASCII drawn by this game — no external assets.', 640, cy + 254, 15, PALETTE.dim, 'center', FONT_UI);
    text('Press Enter to begin', 640, y + height - 26, 19, PALETTE.gold, 'center', FONT_UI);
  }

  function drawOutcome(state) {
    const won = state.outcome?.type === 'won';
    const lines = won
      ? [
          'You carried the mountain’s answer home.',
          `Quest: ${state.quest.verb} — done in ${state.turns} turns.`,
          `Regions visited: ${state.visited.size}/9    Foes felled: ${state.kills}`,
          `Gear carried home: ${gearLine(state)}`,
          'All art is original ASCII drawn by this game — no external assets.',
        ]
      : [
          `Slain by ${state.cause || 'the mountain'} in Region ${state.regionIndex + 1} (${REGIONS[state.regionIndex].name}).`,
          `Quest: ${state.quest.verb} — ${state.questDone ? 'done, but the way home was too far' : 'unfinished'}.`,
          `Survived ${state.turns} turns, visited ${state.visited.size}/9 regions, felled ${state.kills} foes.`,
          `Gear carried: ${gearLine(state)}`,
          'Death ends the run. The mountain keeps its dead.',
        ];
    drawPanel(won ? 'THE MOUNTAIN IS CROSSED' : 'YOU DIED', lines, 'Press Enter to try again — N for a new mountain', won ? PALETTE.gold : PALETTE.red);
  }

  function drawOverlay(state, ui) {
    if (ui.help) {
      drawPanel('HELP', [
        'Arrows / WASD / hjkl — move (one turn each)',
        '. — wait: restores 3 stamina',
        'G — take: open a chest (C), lift the relic (R), break the curse at the altar (A)',
        'E — eat a mountain herb (+6 HP)    I — inventory    N — new mountain',
        'Bump a foe to attack. A winding-up wraith (red W, gold !) crushes everything',
        'beside it next turn — step away! Lure foes onto pits (O): they fall in.',
        'Torchlight scares crows and wolves. Gear gates danger: without the right',
        'gear a chasm, ice field, dark cave or cursed ground will not let you pass.',
        'Finish the quest, then return to Region 1 — but the pass will have changed.',
      ], 'Press ? or Esc to close', PALETTE.cyan);
      return;
    }
    if (ui.inventory) {
      const held = Object.keys(state.gear).filter((g) => state.gear[g]);
      drawPanel('INVENTORY', [
        `Gear: ${held.length > 0 ? held.join(', ') : 'none yet — open chests (C) with G'}`,
        `Herbs: ${state.herbs}  (press E to eat one, +6 HP)`,
        `Quest: ${state.quest.verb} — ${state.questDone ? 'DONE, return to Region 1' : state.quest.target}`,
        questClueLine(state),
        `HP ${state.player.hp}/20   Stamina ${state.player.stamina}/10   Turns ${state.turns}`,
      ], 'Press I or Esc to close', PALETTE.cyan);
    }
  }

  /** Paint one frame: the HUD, the map, the banner and the log, then any panel. */
  function draw(state, screen, ui) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawTitle(state);
      return;
    }
    drawHud(state);
    drawMap(state);
    drawBanner(state);
    drawLog(state);
    if (screen === SCREEN_OVER) drawOutcome(state);
    else if (ui) drawOverlay(state, ui);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
