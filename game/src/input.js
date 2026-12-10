// Keyboard input. Movement keys queue one turn each (holding a key repeats, as
// the browser does); one-shot keys (take, eat, inventory, help, new game,
// confirm) fire once per press. Nothing here knows about the world: it only
// hands the loop a queue of actions to spend, one turn at a time.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_NEW = 'new';
export const ACTION_INVENTORY = 'inventory';
export const ACTION_HELP = 'help';

const MOVES = {
  ArrowUp: 'up',
  KeyW: 'up',
  KeyK: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  KeyJ: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  KeyH: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyL: 'right',
};

export function createInput() {
  const queue = [];
  let overlay = null;

  window.addEventListener('keydown', (event) => {
    const move = MOVES[event.code];
    if (move) {
      queue.push(move);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'Period':
        queue.push('wait');
        event.preventDefault();
        break;
      case 'KeyG':
        queue.push('pickup');
        break;
      case 'KeyE':
        queue.push('eat');
        break;
      case 'KeyI':
        queue.push(ACTION_INVENTORY);
        break;
      case 'Slash':
        if (event.shiftKey) queue.push(ACTION_HELP);
        break;
      case 'KeyN':
        queue.push(ACTION_NEW);
        break;
      case 'Enter':
      case 'Space':
        queue.push(ACTION_CONFIRM);
        event.preventDefault();
        break;
      case 'Escape':
        queue.push(ACTION_HELP);
        break;
      default:
        break;
    }
  });

  return {
    /** Every queued action since the last call, in order. */
    takeActions() {
      return queue.splice(0, queue.length);
    },
    overlay,
  };
}
