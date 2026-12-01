// Keyboard and mouse input. Held keys give a movement direction; one-shot
// presses (gather, eat, cook, pause, mute, restart, build select, swing) are
// queued as bit flags and taken once by the loop, so a press between two frames
// is never lost and never counted twice. Mouse clicks are queued with their
// canvas position, so the loop can tell a gather click from an attack swing.
import { BUILD_ORDER } from './crafting.js';

export const ACTION_GATHER = 1;
export const ACTION_EAT = 2;
export const ACTION_COOK = 4;
export const ACTION_PAUSE = 8;
export const ACTION_MUTE = 16;
export const ACTION_RESTART = 32;
export const ACTION_SWING = 64;
export const ACTION_CONFIRM = 128;

const MOVE = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let buildIndex = 0;
  const clicks = [];
  const mouse = { x: 0, y: 0, inside: false };

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.clientWidth,
      y: ((event.clientY - rect.top) / rect.height) * canvas.clientHeight,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE[event.code]) {
      held.add(event.code);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'KeyE':
        actions |= ACTION_GATHER;
        break;
      case 'KeyF':
        actions |= ACTION_EAT;
        break;
      case 'KeyC':
        actions |= ACTION_COOK;
        break;
      case 'KeyP':
      case 'Escape':
        actions |= ACTION_PAUSE;
        break;
      case 'KeyM':
        actions |= ACTION_MUTE;
        break;
      case 'KeyR':
        actions |= ACTION_RESTART;
        break;
      case 'Space':
        actions |= ACTION_SWING;
        event.preventDefault();
        break;
      case 'Enter':
        actions |= ACTION_CONFIRM;
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
        buildIndex = Number(event.code.slice(-1)) - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    held.clear();
  });

  canvas.addEventListener('pointermove', (event) => {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.inside = true;
    clicks.push(point);
    if (event.button === 0) actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointerleave', () => {
    mouse.inside = false;
  });

  return {
    // Normalised movement direction from the held keys.
    moveDirection() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const step = MOVE[code];
        if (step) {
          x += step[0];
          y += step[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    // The one-shot presses since the last call, as ACTION_* flags.
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    // The mouse clicks since the last call, in canvas pixels.
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    // The mouse position in canvas pixels, and whether it is over the canvas.
    mousePosition() {
      return mouse;
    },
    // The build the number keys selected (a key of RECIPES).
    selectedBuild() {
      return BUILD_ORDER[buildIndex];
    },
    // Cycle the selected build (used by the title screen's hint line).
    selectBuild(index) {
      buildIndex = ((index % BUILD_ORDER.length) + BUILD_ORDER.length) % BUILD_ORDER.length;
    },
  };
}
