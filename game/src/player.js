// The player: movement, the axe swing, eating, and the hurt flash. The player
// is a hooded woodcutter; this file owns how they move and fight, the world
// owns where they are and what they carry.
import { PLAYER, VITALS } from './config.js';
import { addItems } from './inventory.js';

export function createPlayer(x, y) {
  return {
    x,
    y,
    facing: 1,
    moving: false,
    swingTimer: 0,
    swingCooldown: 0,
    swingAngle: 0,
    hurtTimer: 0,
    stepPhase: 0,
  };
}

// Move the player one fixed step. Returns true while the player is moving.
export function movePlayer(player, direction, dt, worldWidth, worldHeight) {
  const moving = direction.x !== 0 || direction.y !== 0;
  if (moving) {
    player.x = Math.min(worldWidth - PLAYER.radius, Math.max(PLAYER.radius, player.x + direction.x * PLAYER.speed * dt));
    player.y = Math.min(worldHeight - PLAYER.radius, Math.max(PLAYER.radius, player.y + direction.y * PLAYER.speed * dt));
    if (direction.x !== 0) player.facing = direction.x > 0 ? 1 : -1;
    player.stepPhase += dt * 10;
  }
  player.moving = moving;
  if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
  if (player.swingCooldown > 0) player.swingCooldown = Math.max(0, player.swingCooldown - dt);
  if (player.hurtTimer > 0) player.hurtTimer = Math.max(0, player.hurtTimer - dt);
  return moving;
}

// Start an axe swing toward an angle, when the cooldown allows. Returns true
// when a swing started.
export function startSwing(player, angle) {
  if (player.swingCooldown > 0) return false;
  player.swingAngle = angle;
  player.swingTimer = PLAYER.swingTime;
  player.swingCooldown = PLAYER.swingCooldown;
  return true;
}

// Is the axe mid-swing right now?
export function isSwinging(player) {
  return player.swingTimer > 0;
}

// Eat the best food in the inventory: cooked food first, then a berry.
// Returns a label for the HUD message, or null when there is nothing to eat.
export function eatFood(state) {
  if (state.inventory.cooked > 0) {
    state.inventory.cooked -= 1;
    state.hunger = Math.min(VITALS.maxHunger, state.hunger + VITALS.cookedHunger);
    return 'Ate cooked food (+' + VITALS.cookedHunger + ' hunger)';
  }
  if (state.inventory.berries > 0) {
    state.inventory.berries -= 1;
    state.hunger = Math.min(VITALS.maxHunger, state.hunger + VITALS.berryHunger);
    return 'Ate berries (+' + VITALS.berryHunger + ' hunger)';
  }
  return null;
}

// Hurt the player: lose health and flash invulnerable so one bite cannot chain.
export function hurtPlayer(state, damage) {
  const player = state.player;
  if (player.hurtTimer > 0) return false;
  state.health = Math.max(0, state.health - damage);
  player.hurtTimer = PLAYER.hurtInvulnerable;
  return true;
}

// A slain wolf drops food: its meat is cooked over the nearest fire in the story.
export function wolfMeatDrop(state) {
  addItems(state.inventory, { cooked: 2 });
}
