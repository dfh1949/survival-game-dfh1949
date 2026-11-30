// The screenshot scenes behind ?shot=day|night|build|hunt. Each one resets the
// world from the seed, plays the real rules forward a fixed number of steps,
// then places the scene's props (a campfire, walls, wolves, a stocked pack)
// so the frame is what a real game looks like at that moment — and the same
// seed always gives the same frame.
import { BUILD_CAMPFIRE, BUILD_WALL } from './crafting.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { addItems } from './inventory.js';
import { createWolf } from './creatures.js';

// Let the real rules idle for a moment so the forest is a lived-in one.
function idle(world, seconds) {
  const steps = Math.floor(seconds * 60);
  for (let index = 0; index < steps; index += 1) {
    world.step(1 / 60, { move: { x: 0, y: 0 } });
  }
}

function placeStructureNear(state, kind, dx, dy) {
  state.structures.push({ kind, x: state.player.x + dx, y: state.player.y + dy, lit: kind === BUILD_CAMPFIRE, hp: kind === BUILD_WALL ? 60 : 0 });
}

function placeWolfNear(state, dx, dy, hp) {
  const wolf = createWolf(state.player.x + dx, state.player.y + dy);
  wolf.hp = hp;
  wolf.state = 'chase';
  wolf.angle = Math.atan2(state.player.y - wolf.y, state.player.x - wolf.x);
  state.wolves.push(wolf);
  return wolf;
}

// Move a resource of a kind close to the player, so the scene shows gathering.
function pullResourceNear(state, kind, dx, dy) {
  for (const resource of state.resources) {
    if (resource.kind === kind) {
      resource.x = state.player.x + dx;
      resource.y = state.player.y + dy;
      resource.hp = resource.maxHp;
      return resource;
    }
  }
  return null;
}

function stockPack(state, bundle) {
  addItems(state.inventory, bundle);
}

// Day: a bright morning. The woodcutter stands by berry bushes and tall pines
// with a full pack and a campfire already lit behind them.
function stageDay(world) {
  world.reset(1);
  idle(world, 2);
  const state = world.state;
  state.time = 0.22;
  state.day = 1;
  pullResourceNear(state, 'tree', -260, -120);
  pullResourceNear(state, 'tree', 240, -160);
  pullResourceNear(state, 'tree', -300, 140);
  pullResourceNear(state, 'bush', 150, 110);
  pullResourceNear(state, 'bush', -140, 170);
  pullResourceNear(state, 'rock', 280, 120);
  pullResourceNear(state, 'fibre', -190, -60);
  placeStructureNear(state, BUILD_CAMPFIRE, -120, -90);
  stockPack(state, { wood: 12, stone: 6, berries: 8, fibre: 5, torch: 1, cooked: 2 });
  state.stats.gathered = 12;
  state.stats.built = 1;
  state.health = 92;
  state.hunger = 84;
  return { screen: SCREEN_PLAY, best: 0 };
}

// Night: deep night, three wolves closing in on the firelit camp while the
// woodcutter stands ready, torch in the pack.
function stageNight(world) {
  world.reset(1);
  idle(world, 2);
  const state = world.state;
  state.time = 0.72;
  state.day = 2;
  state.wasNight = true;
  pullResourceNear(state, 'tree', -280, -140);
  pullResourceNear(state, 'tree', 300, -120);
  pullResourceNear(state, 'tree', -320, 120);
  pullResourceNear(state, 'bush', 180, 140);
  placeStructureNear(state, BUILD_CAMPFIRE, -110, -80);
  placeWolfNear(state, 260, 60, 30);
  placeWolfNear(state, 330, -90, 30);
  placeWolfNear(state, 210, 180, 18);
  stockPack(state, { wood: 9, stone: 4, berries: 5, fibre: 3, torch: 2, cooked: 1 });
  state.stats.gathered = 21;
  state.stats.built = 1;
  state.stats.wolvesSlain = 1;
  state.health = 76;
  state.hunger = 58;
  state.message = 'Night falls — wolves are coming';
  state.messageTtl = 3;
  return { screen: SCREEN_PLAY, best: 1 };
}

// Build: a settled camp at noon — a lit campfire, two palisade walls, a stocked
// pack and the campfire build selected, ready for the next wall.
function stageBuild(world) {
  world.reset(1);
  idle(world, 2);
  const state = world.state;
    state.time = 0.35;
  state.day = 2;
  pullResourceNear(state, 'tree', -280, -150);
  pullResourceNear(state, 'tree', 280, -140);
  pullResourceNear(state, 'rock', 240, 150);
  pullResourceNear(state, 'bush', -160, 160);
  placeStructureNear(state, BUILD_CAMPFIRE, -100, -70);
  placeStructureNear(state, BUILD_WALL, 150, -110);
  placeStructureNear(state, BUILD_WALL, 150, 40);
  stockPack(state, { wood: 14, stone: 8, berries: 10, fibre: 6, torch: 1, cooked: 3 });
  state.stats.gathered = 34;
  state.stats.built = 3;
  state.stats.wolvesSlain = 2;
  state.health = 100;
  state.hunger = 92;
  state.message = 'Campfire lit — wolves fear its glow';
  state.messageTtl = 3;
  return { screen: SCREEN_PLAY, best: 1 };
}

// Hunt: dusk, the woodcutter mid-swing at a wolf that got too close, a second
// wolf stalking in from the trees.
function stageHunt(world) {
  world.reset(1);
  idle(world, 2);
  const state = world.state;
  state.time = 0.52;
  state.day = 1;
  state.wasNight = false;
  pullResourceNear(state, 'tree', -300, -130);
  pullResourceNear(state, 'tree', 300, -150);
  pullResourceNear(state, 'bush', -180, 150);
  placeStructureNear(state, BUILD_CAMPFIRE, -140, -100);
  const wolf = placeWolfNear(state, 84, 20, 18);
  wolf.biteFlash = 0.2;
  placeWolfNear(state, 380, -140, 30);
  state.player.swingTimer = 0.3;
  state.player.swingCooldown = 0.1;
  state.player.swingAngle = 0.2;
  stockPack(state, { wood: 7, stone: 3, berries: 4, fibre: 2, torch: 1, cooked: 1 });
  state.stats.gathered = 15;
  state.stats.built = 1;
  state.stats.wolvesSlain = 1;
  state.health = 68;
  state.hunger = 71;
  state.message = 'Wolf driven off!';
  state.messageTtl = 3;
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * Set `world` to the named scene (day, night, build or hunt; any other name is
 * day) and return the screen to draw over it and the best score to show.
 * Each scene resets the world, lets the real rules idle briefly so the forest
 * is a lived-in one, then stages its props.
 */
export function stageShot(name, world) {
  if (name === 'night') return stageNight(world);
  if (name === 'build') return stageBuild(world);
  if (name === 'hunt') return stageHunt(world);
  return stageDay(world);
}

export { SCREEN_TITLE };
