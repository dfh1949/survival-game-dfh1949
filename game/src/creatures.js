// Wolves: the night's threat. They spawn after dark, stalk the player from
// the treeline, chase when close, and bite on contact. Firelight burns them
// and drives them back; the axe answers them. Pure state updates, no drawing.
import { CAMPFIRE, PLAYER, VITALS, WOLF, WORLD } from './config.js';
import { range } from './random.js';

export function createWolf(x, y) {
  return {
    x,
    y,
    hp: WOLF.hp,
    state: 'stalk',
    attackCooldown: 0,
    biteFlash: 0,
    growlTimer: 0,
    burnTimer: 0,
    angle: 0,
  };
}

// How many wolves the night may hold, growing with the days survived.
export function nightWolfCap(day) {
  return Math.min(WOLF.nightCapMax, WOLF.nightCapBase + WOLF.nightCapPerDay * (day - 1));
}

// Spawn one wolf just outside the player's view, in the forest.
export function spawnWolf(state, random) {
  const angle = random() * Math.PI * 2;
  const distance = range(random, 620, 760);
  const x = Math.min(WORLD.width - 40, Math.max(40, state.player.x + Math.cos(angle) * distance));
  const y = Math.min(WORLD.height - 40, Math.max(40, state.player.y + Math.sin(angle) * distance));
  const wolf = createWolf(x, y);
  wolf.growlTimer = range(random, 0, 1.5);
  state.wolves.push(wolf);
  return wolf;
}

// Is this point inside any lit campfire's glow?
export function nearCampfire(state, x, y, radius) {
  for (const structure of state.structures) {
    if (structure.kind !== 'campfire' || !structure.lit) continue;
    const dx = structure.x - x;
    const dy = structure.y - y;
    if (dx * dx + dy * dy < radius * radius) return structure;
  }
  return null;
}

function distanceToPlayer(state, wolf) {
  const dx = state.player.x - wolf.x;
  const dy = state.player.y - wolf.y;
  return { dx, dy, distance: Math.hypot(dx, dy) };
}

// Move one wolf one fixed step. Returns 'bite' when it lands a bite.
export function updateWolf(state, wolf, dt, random) {
  const toPlayer = distanceToPlayer(state, wolf);
  wolf.angle = Math.atan2(toPlayer.dy, toPlayer.dx);
  if (wolf.attackCooldown > 0) wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);
  if (wolf.biteFlash > 0) wolf.biteFlash = Math.max(0, wolf.biteFlash - dt);
  if (wolf.growlTimer > 0) wolf.growlTimer = Math.max(0, wolf.growlTimer - dt);

  const fire = nearCampfire(state, wolf.x, wolf.y, CAMPFIRE.burnRange);
  if (fire) {
    // Firelight burns and repels: the wolf takes damage and backs away.
    wolf.burnTimer += dt;
    wolf.hp -= WOLF.fireBurn * dt;
    wolf.state = 'flee';
    const away = Math.atan2(wolf.y - fire.y, wolf.x - fire.x);
    wolf.x += Math.cos(away) * WOLF.speed * 0.8 * dt;
    wolf.y += Math.sin(away) * WOLF.speed * 0.8 * dt;
    return wolf.hp <= 0 ? 'burned' : null;
  }
  wolf.burnTimer = 0;

  if (toPlayer.distance < WOLF.chaseRange) {
    wolf.state = 'chase';
    const speed = toPlayer.distance < 140 ? WOLF.speed : WOLF.speed * 0.85;
    wolf.x += (toPlayer.dx / toPlayer.distance) * speed * dt;
    wolf.y += (toPlayer.dy / toPlayer.distance) * speed * dt;
  } else {
    wolf.state = 'stalk';
    const speed = WOLF.stalkSpeed;
    wolf.x += (toPlayer.dx / toPlayer.distance) * speed * dt;
    wolf.y += (toPlayer.dy / toPlayer.distance) * speed * dt;
  }

  if (toPlayer.distance < WOLF.attackRange + PLAYER.radius && wolf.attackCooldown <= 0) {
    wolf.attackCooldown = WOLF.attackCooldown;
    wolf.biteFlash = 0.25;
    return 'bite';
  }
  return null;
}

// The axe swing: wolves inside the swing's arc take damage and are knocked back.
// Returns the wolves that were hit.
export function swingHitsWolves(state) {
  const player = state.player;
  const hit = [];
  for (const wolf of state.wolves) {
    const dx = wolf.x - player.x;
    const dy = wolf.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance > PLAYER.swingRange + WOLF.radius) continue;
    let angleDiff = Math.atan2(dy, dx) - player.swingAngle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    if (Math.abs(angleDiff) > PLAYER.swingArc / 2 + 0.35) continue;
    wolf.hp -= PLAYER.swingDamage;
    const push = 46;
    wolf.x += (dx / Math.max(1, distance)) * push;
    wolf.y += (dy / Math.max(1, distance)) * push;
    hit.push(wolf);
  }
  return hit;
}

// Drop the wolves that died (burned or axed) and count them.
export function removeDeadWolves(state) {
  let slain = 0;
  for (let index = state.wolves.length - 1; index >= 0; index -= 1) {
    if (state.wolves[index].hp <= 0) {
      state.wolves.splice(index, 1);
      slain += 1;
    }
  }
  return slain;
}

// At dawn the wolves melt back into the forest.
export function clearWolvesAtDawn(state) {
  const gone = state.wolves.length;
  state.wolves.length = 0;
  return gone;
}

export { VITALS };
