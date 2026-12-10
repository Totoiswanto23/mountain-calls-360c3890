// Boot and the one loop: input is drained every frame, each queued action is one
// keyboard turn, and the renderer paints what is there. The game moves between
// three screens: title, play and run-over, with help and inventory overlays.
//
// ?seed=TEXT fixes the mountain. ?shot=start|encounter|return|end (with &seed=)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { createWorld, step } from './world.js';
import { createInput, ACTION_CONFIRM, ACTION_NEW, ACTION_INVENTORY, ACTION_HELP } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = params.get('seed');
const seed = seedParam !== null && seedParam !== ''
  ? seedParam
  : `mtn-${Math.floor(Math.random() * 100000)}`;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let world = createWorld(seed);
const renderer = createRenderer(canvas);

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { help: false, inventory: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let screen = SCREEN_TITLE;
  const ui = { help: false, inventory: false };

  function startGame(newSeed) {
    if (newSeed) world = createWorld(newSeed);
    else world = createWorld(seed);
    ui.help = false;
    ui.inventory = false;
    screen = SCREEN_PLAY;
    announce(`Playing. Quest: ${world.state.quest.verb}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    const outcome = world.state.outcome;
    announce(outcome?.type === 'won'
      ? `Victory! ${world.state.quest.verb} in ${world.state.turns} turns.`
      : `You died. ${world.state.cause}. ${world.state.turns} turns.`);
  }

  function handleAction(action) {
    if (action === ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_OVER) startGame();
      else if (ui.help) ui.help = false;
      else if (ui.inventory) ui.inventory = false;
      return;
    }
    if (action === ACTION_NEW) {
      startGame(`mtn-${Math.floor(Math.random() * 100000)}`);
      return;
    }
    if (action === ACTION_INVENTORY) {
      if (screen === SCREEN_PLAY) ui.inventory = !ui.inventory;
      return;
    }
    if (action === ACTION_HELP) {
      if (screen === SCREEN_PLAY) ui.help = !ui.help;
      return;
    }
    if (screen !== SCREEN_PLAY || ui.help || ui.inventory) return;
    const events = step(world, action);
    if (world.state.outcome) endGame();
    void events;
  }

  function frame() {
    requestAnimationFrame(frame);
    for (const action of input.takeActions()) handleAction(action);
    renderer.draw(world.state, screen, ui);
  }

  announce('When the Mountain Calls. Press Enter to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
