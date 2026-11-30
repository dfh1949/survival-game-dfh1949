// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and game over.
//
// ?seed=N fixes the forest. ?shot=day|night|build|hunt (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP, VITALS } from './config.js';
import { BUILD_CAMPFIRE, BUILD_TORCH, BUILD_WALL, RECIPES } from './crafting.js';
import { createRandom } from './random.js';
import {
  EVENT_BUILD,
  EVENT_CHOP,
  EVENT_COOK,
  EVENT_DAWN,
  EVENT_EAT,
  EVENT_GATHER,
  EVENT_HURT,
  EVENT_NIGHT,
  EVENT_OVER,
  EVENT_SWING,
  EVENT_TORCH,
  EVENT_WOLF_DIE,
  createWorld,
} from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_COOK,
  ACTION_EAT,
  ACTION_GATHER,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RESTART,
  ACTION_SWING,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

// The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed.
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, 'campfire', false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset(seed);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survive the night.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.gameOver();
    const days = world.state.day - 1;
    if (days > best) {
      best = days;
      saveBest(best);
    }
    announce('Game over. You survived ' + days + ' days. Best ' + best + '.');
  }

  function handleEvents(events) {
    if (events & EVENT_CHOP) audio.chop();
    if (events & EVENT_GATHER) audio.gather();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_TORCH) audio.torch();
    if (events & EVENT_COOK) audio.cook();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_SWING) audio.swing();
    if (events & EVENT_HURT) {
      audio.hurt();
      announce('A wolf bit you! Health ' + Math.ceil(world.state.health) + '.');
    }
    if (events & EVENT_WOLF_DIE) audio.wolfDie();
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_NIGHT) audio.night();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PLAY)) {
      startGame();
      return;
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = screen === SCREEN_PLAY ? SCREEN_PAUSED : SCREEN_PLAY;
      announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const state = world.state;
    const commands = { move: input.moveDirection() };
    if (actions & ACTION_GATHER) commands.gather = true;
    if (actions & ACTION_EAT) commands.eat = true;
    if (actions & ACTION_COOK) commands.cook = true;
    if (actions & ACTION_SWING) {
      const mouse = input.mousePosition();
      const target = renderer.screenToWorld(mouse.x, mouse.y);
      commands.swingAngle = Math.atan2(target.y - state.player.y, target.x - state.player.x);
    }
    const selectedBuild = input.selectedBuild();
    const clicks = input.takeClicks();
    let buildPlaced = false;
    for (const click of clicks) {
      const target = renderer.screenToWorld(click.x, click.y);
      const angle = Math.atan2(target.y - state.player.y, target.x - state.player.x);
      if (selectedBuild === BUILD_TORCH) {
        commands.craftTorch = true;
        continue;
      }
      if (selectedBuild === BUILD_CAMPFIRE || selectedBuild === BUILD_WALL) {
        const recipe = RECIPES[selectedBuild];
        const affordable = Object.keys(recipe.cost).every((key) => state.inventory[key] >= recipe.cost[key]);
        const near = Math.hypot(target.x - state.player.x, target.y - state.player.y) <= 280;
        if (affordable && near) {
          commands.build = { kind: selectedBuild, x: target.x, y: target.y };
          buildPlaced = true;
          continue;
        }
      }
      // A click that is not a build is a gather on a resource, or an axe swing.
      const resource = world.nearestResource(target.x, target.y, 60);
      if (resource && Math.hypot(resource.x - state.player.x, resource.y - state.player.y) <= 170) {
        commands.gatherAt = { x: target.x, y: target.y };
      } else if (commands.swingAngle === undefined) {
        commands.swingAngle = angle;
      }
    }
    if (buildPlaced) {
      // The build landed; keep the same build selected for the next placement.
    }
    if (screen === SCREEN_PLAY) {
      const events = world.step(STEP, commands);
      handleEvents(events);
      if (events & EVENT_OVER) endGame();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen's backdrop: the forest lives, nothing can hurt the player.
      world.step(STEP, { move: { x: 0, y: 0 } });
      if (world.state.over) world.reset(seed);
      world.state.health = VITALS.maxHealth;
      world.state.hunger = VITALS.maxHunger;
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    handleActions();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === SCREEN_TITLE) {
      // Title input (start, mute) is read once a frame; the backdrop steps below.
      handleActions();
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      handleActions();
    }
    audio.crackle(STEP, world.state.structures.some((s) => s.kind === 'campfire' && s.lit));
    renderer.draw(world.state, screen, best, input.selectedBuild(), audio.isMuted());
  }

  // Leaving the tab pauses a running game rather than letting wolves bite unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwood: Survive the Night. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
