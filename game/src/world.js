// The game's rules and state, with no drawing and no browser in it: the
// forest and its resources, the day/night clock, hunger and health, gathering,
// building, wolves and the axe. step() advances one fixed step from a small
// commands object the loop builds from input, and returns what happened as
// bit flags, so the caller can play sounds without the world knowing about
// audio. Nothing here allocates after createWorld returns, except the small
// particle and floater lists it reuses.
import {
  CAMPFIRE,
  DAY_FRACTION,
  DAY_LENGTH,
  PLAYER,
  RESOURCE,
  STEP,
  VITALS,
  WOLF,
  WORLD,
} from './config.js';
import { addItems, createInventory } from './inventory.js';
import { BUILD_CAMPFIRE, BUILD_WALL, cookBerries, craftTorch, payForBuild } from './crafting.js';
import { createPlayer, eatFood, hurtPlayer, movePlayer, startSwing, wolfMeatDrop } from './player.js';
import {
  clearWolvesAtDawn,
  nearCampfire,
  nightWolfCap,
  removeDeadWolves,
  spawnWolf,
  swingHitsWolves,
  updateWolf,
} from './creatures.js';
import { range } from './random.js';

export const EVENT_CHOP = 1;
export const EVENT_GATHER = 2;
export const EVENT_BUILD = 4;
export const EVENT_TORCH = 8;
export const EVENT_COOK = 16;
export const EVENT_EAT = 32;
export const EVENT_HURT = 64;
export const EVENT_WOLF_DIE = 128;
export const EVENT_DAWN = 256;
export const EVENT_NIGHT = 512;
export const EVENT_SWING = 1024;
export const EVENT_OVER = 2048;
export const EVENT_BITE = 4096;

const RESOURCE_COUNTS = { tree: 26, rock: 12, bush: 14, fibre: 16 };
const PARTICLE_MAX = 120;

function scatterResources(state, random) {
  state.resources.length = 0;
  for (const kind of Object.keys(RESOURCE_COUNTS)) {
    for (let n = 0; n < RESOURCE_COUNTS[kind]; n += 1) {
      state.resources.push(makeResource(state, random, kind));
    }
  }
}

function makeResource(state, random, kind, nearX, nearY) {
  let x = 0;
  let y = 0;
  for (let tries = 0; tries < 40; tries += 1) {
    x = range(random, 80, WORLD.width - 80);
    y = range(random, 80, WORLD.height - 80);
    const fromSpawn = Math.hypot(x - state.player.x, y - state.player.y);
    if (fromSpawn > 220) break;
  }
  if (nearX !== undefined) {
    x = Math.min(WORLD.width - 60, Math.max(60, nearX + range(random, -160, 160)));
    y = Math.min(WORLD.height - 60, Math.max(60, nearY + range(random, -160, 160)));
  }
  return { kind, x, y, hp: RESOURCE[kind].hp, maxHp: RESOURCE[kind].hp, sway: random() * Math.PI * 2 };
}

function addFloater(state, x, y, text, color) {
  if (state.floaters.length > 24) state.floaters.shift();
  state.floaters.push({ x, y, text, color, ttl: 1.4 });
}

function addParticles(state, x, y, color, count, speed) {
  for (let n = 0; n < count; n += 1) {
    if (state.particles.length >= PARTICLE_MAX) return;
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.4 + Math.random() * 0.6);
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 30,
      ttl: 0.5 + Math.random() * 0.4,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

function say(state, text) {
  state.message = text;
  state.messageTtl = 3;
}

export function isNight(state) {
  return state.time >= DAY_FRACTION;
}

// Daylight from 1 (noon) to 0 (deep night), for the renderer.
export function daylight(state) {
  if (state.time < DAY_FRACTION) {
    const t = state.time / DAY_FRACTION;
    return 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t));
  }
  const t = (state.time - DAY_FRACTION) / (1 - DAY_FRACTION);
  return 0.12 + 0.1 * Math.sin(Math.PI * Math.min(1, t));
}

export function createWorld(random) {
  const state = {
    player: createPlayer(WORLD.width / 2, WORLD.height / 2),
    health: VITALS.maxHealth,
    hunger: VITALS.maxHunger,
    day: 1,
    time: 0.08,
    elapsed: 0,
    inventory: createInventory(),
    resources: [],
    structures: [],
    wolves: [],
    particles: [],
    floaters: [],
    message: '',
    messageTtl: 0,
    stats: { gathered: 0, built: 0, wolvesSlain: 0, cooked: 0 },
    over: false,
    wasNight: false,
    wolfTimer: 4,
    torchTimer: 0,
    respawns: [],
    seed: 0,
  };

  function reset(seed) {
    state.player = createPlayer(WORLD.width / 2, WORLD.height / 2);
    state.health = VITALS.maxHealth;
    state.hunger = VITALS.maxHunger;
    state.day = 1;
    state.time = 0.08;
    state.elapsed = 0;
    state.inventory = createInventory();
    state.structures.length = 0;
    state.wolves.length = 0;
    state.particles.length = 0;
    state.floaters.length = 0;
    state.message = '';
    state.messageTtl = 0;
    state.stats = { gathered: 0, built: 0, wolvesSlain: 0, cooked: 0 };
    state.over = false;
    state.wasNight = false;
    state.wolfTimer = 4;
    state.torchTimer = 0;
    state.respawns.length = 0;
    state.seed = seed;
    scatterResources(state, random);
  }

  function nearestResource(x, y, maxDistance) {
    let best = null;
    let bestDistance = maxDistance;
    for (const resource of state.resources) {
      const distance = Math.hypot(resource.x - x, resource.y - y);
      if (distance < bestDistance) {
        best = resource;
        bestDistance = distance;
      }
    }
    return best;
  }

  // One chop at a resource: it loses health, and when it breaks its yield
  // lands in the inventory. Returns true when a chop landed.
  function chopResource(resource) {
    resource.hp -= 1;
    addParticles(state, resource.x, resource.y - 10, '#c9a35f', 6, 120);
    if (resource.hp > 0) return false;
    const index = state.resources.indexOf(resource);
    if (index >= 0) state.resources.splice(index, 1);
    const gained = addItems(state.inventory, RESOURCE[resource.kind].yield);
    state.stats.gathered += gained;
    const names = { wood: 'Wood', stone: 'Stone', berries: 'Berries', fibre: 'Fibre' };
    const label = Object.keys(RESOURCE[resource.kind].yield)
      .map((key) => '+' + RESOURCE[resource.kind].yield[key] + ' ' + names[key])
      .join(', ');
    addFloater(state, resource.x, resource.y - 30, label, '#f2c94c');
    state.respawns.push({ kind: resource.kind, timer: RESOURCE[resource.kind].respawn });
    return true;
  }

  // Chop the nearest resource to the player (the E key). Returns an event flag.
  function gatherNearest() {
    const resource = nearestResource(state.player.x, state.player.y, PLAYER.gatherRange);
    if (!resource) return 0;
    const broke = chopResource(resource);
    return broke ? EVENT_GATHER : EVENT_CHOP;
  }

  // Chop the resource nearest a clicked world point, when the player can reach it.
  function gatherAt(worldX, worldY) {
    const resource = nearestResource(worldX, worldY, 60);
    if (!resource) return 0;
    if (Math.hypot(resource.x - state.player.x, resource.y - state.player.y) > PLAYER.gatherRange + 40) {
      say(state, 'Too far away to reach it');
      return 0;
    }
    const broke = chopResource(resource);
    return broke ? EVENT_GATHER : EVENT_CHOP;
  }

  // Place a campfire or a wall at a world point. Returns an event flag.
  function placeBuild(kind, worldX, worldY) {
    const player = state.player;
    if (Math.hypot(worldX - player.x, worldY - player.y) > PLAYER.placeRange) {
      say(state, 'Too far away to build there');
      return 0;
    }
    if (worldX < 50 || worldX > WORLD.width - 50 || worldY < 50 || worldY > WORLD.height - 50) {
      say(state, 'Too close to the edge of the forest');
      return 0;
    }
    for (const structure of state.structures) {
      if (Math.hypot(structure.x - worldX, structure.y - worldY) < 70) {
        say(state, 'Something is already built there');
        return 0;
      }
    }
    for (const resource of state.resources) {
      if (Math.hypot(resource.x - worldX, resource.y - worldY) < 46) {
        say(state, 'Clear the trees first');
        return 0;
      }
    }
    if (!payForBuild(state.inventory, kind)) {
      say(state, 'Not enough materials');
      return 0;
    }
    state.structures.push({ kind, x: worldX, y: worldY, lit: kind === BUILD_CAMPFIRE, hp: kind === BUILD_WALL ? 60 : 0 });
    state.stats.built += 1;
    addFloater(state, worldX, worldY - 30, kind === BUILD_CAMPFIRE ? 'Campfire lit' : 'Wall raised', '#ffd23e');
    addParticles(state, worldX, worldY, '#c9a35f', 10, 140);
    return EVENT_BUILD;
  }

  // Wolves cannot cross a wooden wall: push them back out of it.
  function pushWolvesOutOfWalls() {
    for (const wolf of state.wolves) {
      for (const structure of state.structures) {
        if (structure.kind !== BUILD_WALL) continue;
        const dx = wolf.x - structure.x;
        const dy = wolf.y - structure.y;
        const distance = Math.hypot(dx, dy);
        const minDistance = 26 + 17;
        if (distance > 0 && distance < minDistance) {
          wolf.x = structure.x + (dx / distance) * minDistance;
          wolf.y = structure.y + (dy / distance) * minDistance;
        }
      }
    }
  }

  // One fixed step. commands: { move, gather, gatherAt, eat, cook, craftTorch,
  // swingAngle, build }. Returns what happened as EVENT_* flags.
  function step(dt, commands) {
    let events = 0;
    if (state.over) return events;
    state.elapsed += dt;

    // The clock: wrap at dawn, and mark the moment night falls.
    state.time += dt / DAY_LENGTH;
    if (state.time >= 1) {
      state.time -= 1;
      state.day += 1;
      events |= EVENT_DAWN;
      say(state, 'Day ' + state.day + ' dawns — the wolves are gone');
      clearWolvesAtDawn(state);
      state.wolfTimer = 5;
    }
    const night = isNight(state);
    if (night && !state.wasNight) {
      events |= EVENT_NIGHT;
      say(state, 'Night falls — wolves are coming');
    }
    state.wasNight = night;

    movePlayer(state.player, commands.move, dt, WORLD.width, WORLD.height);

    // Hunger drains, faster at night; starving eats health instead.
    state.hunger = Math.max(0, state.hunger - (night ? VITALS.hungerDrainNight : VITALS.hungerDrainDay) * dt);
    if (state.hunger <= 0) {
      state.health = Math.max(0, state.health - VITALS.starveDamage * dt);
    }
    // Warmth by a lit campfire slowly mends the player.
    if (state.hunger > 30 && nearCampfire(state, state.player.x, state.player.y, CAMPFIRE.cookRange)) {
      state.health = Math.min(VITALS.maxHealth, state.health + VITALS.campfireHeal * dt);
    }

    if (commands.gather) events |= gatherNearest();
    if (commands.gatherAt) events |= gatherAt(commands.gatherAt.x, commands.gatherAt.y);
    if (commands.eat) {
      const eaten = eatFood(state);
      if (eaten) {
        say(state, eaten);
        events |= EVENT_EAT;
      } else {
        say(state, 'Nothing to eat — gather berries first');
      }
    }
    if (commands.cook) {
      const fire = nearCampfire(state, state.player.x, state.player.y, CAMPFIRE.cookRange);
      if (!fire) {
        say(state, 'Cook at a lit campfire');
      } else {
        const cooked = cookBerries(state.inventory, 3);
        if (cooked > 0) {
          state.stats.cooked += cooked;
          addFloater(state, state.player.x, state.player.y - 40, 'Cooked +' + cooked, '#e07b39');
          events |= EVENT_COOK;
        } else {
          say(state, 'No berries to cook');
        }
      }
    }
    if (commands.craftTorch) {
      if (craftTorch(state.inventory)) {
        say(state, 'Torch crafted — it lights your way at night');
        events |= EVENT_TORCH;
      } else {
        say(state, 'A torch needs 2 wood and 1 fibre');
      }
    }
    if (commands.build) {
      events |= placeBuild(commands.build.kind, commands.build.x, commands.build.y);
    }
    if (commands.swingAngle !== null && commands.swingAngle !== undefined) {
      if (startSwing(state.player, commands.swingAngle)) {
        events |= EVENT_SWING;
        const hit = swingHitsWolves(state);
        if (hit.length > 0) {
          addParticles(state, state.player.x + Math.cos(commands.swingAngle) * 60, state.player.y + Math.sin(commands.swingAngle) * 60, '#ffd94d', 8, 160);
          events |= EVENT_CHOP;
        }
      }
    }

    // Torches burn down through the night.
    if (state.inventory.torch > 0 && night) {
      state.torchTimer += dt;
      if (state.torchTimer >= 75) {
        state.torchTimer = 0;
        state.inventory.torch -= 1;
        if (state.inventory.torch === 0) say(state, 'Your last torch burned out');
      }
    }

    // Wolves spawn after dark, up to the night's cap.
    if (night) {
      state.wolfTimer -= dt;
      if (state.wolfTimer <= 0) {
        state.wolfTimer = WOLF.spawnInterval;
        if (state.wolves.length < nightWolfCap(state.day)) {
          spawnWolf(state, random);
          events |= EVENT_BITE;
        }
      }
    }

    // Wolves move, bite, burn and die.
    for (const wolf of state.wolves) {
      const result = updateWolf(state, wolf, dt, random);
      if (result === 'bite') {
        if (hurtPlayer(state, VITALS.wolfBite)) {
          addParticles(state, state.player.x, state.player.y, '#e8483f', 8, 150);
          events |= EVENT_HURT;
        }
      }
    }
    pushWolvesOutOfWalls();
    const slain = removeDeadWolves(state);
    if (slain > 0) {
      state.stats.wolvesSlain += slain;
      wolfMeatDrop(state);
      addFloater(state, state.player.x, state.player.y - 46, 'Wolf driven off! +2 cooked food', '#ffd94d');
      say(state, 'Wolf driven off — its meat will feed you');
      events |= EVENT_WOLF_DIE;
    }

    // Fallen resources grow back elsewhere in the forest.
    for (let index = state.respawns.length - 1; index >= 0; index -= 1) {
      state.respawns[index].timer -= dt;
      if (state.respawns[index].timer <= 0) {
        state.resources.push(makeResource(state, random, state.respawns[index].kind));
        state.respawns.splice(index, 1);
      }
    }

    // Campfire embers drift upward.
    for (const structure of state.structures) {
      if (structure.kind === BUILD_CAMPFIRE && structure.lit && state.particles.length < PARTICLE_MAX) {
        if (Math.random() < 0.25) {
          state.particles.push({
            x: structure.x + (Math.random() - 0.5) * 20,
            y: structure.y - 6,
            vx: (Math.random() - 0.5) * 12,
            vy: -34 - Math.random() * 26,
            ttl: 0.7 + Math.random() * 0.5,
            color: Math.random() < 0.5 ? '#ffd23e' : '#ff7a1a',
            size: 2 + Math.random() * 2,
          });
        }
      }
    }

    for (let index = state.particles.length - 1; index >= 0; index -= 1) {
      const particle = state.particles[index];
      particle.ttl -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      if (particle.ttl <= 0) state.particles.splice(index, 1);
    }
    for (let index = state.floaters.length - 1; index >= 0; index -= 1) {
      const floater = state.floaters[index];
      floater.ttl -= dt;
      floater.y -= 26 * dt;
      if (floater.ttl <= 0) state.floaters.splice(index, 1);
    }
    if (state.messageTtl > 0) {
      state.messageTtl -= dt;
      if (state.messageTtl <= 0) state.message = '';
    }

    if (state.health <= 0) {
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset(1);
  return { state, reset, step, gatherNearest, gatherAt, placeBuild, nearestResource };
}

export { STEP };
