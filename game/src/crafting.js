// Crafting and building: the three things the player can make from what they
// gather, what each costs, and what it does. Pure rules, no drawing.
import { canAfford, spendItems } from './inventory.js';

export const BUILD_CAMPFIRE = 'campfire';
export const BUILD_WALL = 'wall';
export const BUILD_TORCH = 'torch';

export const RECIPES = {
  [BUILD_CAMPFIRE]: {
    name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    hint: 'Light, warmth and safety: wolves fear its glow',
    placed: true,
  },
  [BUILD_WALL]: {
    name: 'Wooden wall',
    cost: { wood: 4 },
    hint: 'A palisade that blocks wolves',
    placed: true,
  },
  [BUILD_TORCH]: {
    name: 'Torch',
    cost: { wood: 2, fibre: 1 },
    hint: 'Portable light you carry through the night',
    placed: false,
  },
};

export const BUILD_ORDER = [BUILD_CAMPFIRE, BUILD_WALL, BUILD_TORCH];

// Can this recipe be afforded right now?
export function canBuild(inventory, kind) {
  return canAfford(inventory, RECIPES[kind].cost);
}

// Pay for a placed structure (campfire or wall). Returns true when paid.
export function payForBuild(inventory, kind) {
  if (!RECIPES[kind].placed || !canBuild(inventory, kind)) return false;
  spendItems(inventory, RECIPES[kind].cost);
  return true;
}

// Craft a torch into the inventory. Returns true when one was made.
export function craftTorch(inventory) {
  if (!canBuild(inventory, BUILD_TORCH)) return false;
  spendItems(inventory, RECIPES[BUILD_TORCH].cost);
  inventory.torch += 1;
  return true;
}

// Cook berries at a campfire into filling cooked food. Returns how many were cooked.
export function cookBerries(inventory, count) {
  const cookable = Math.min(count, inventory.berries);
  if (cookable <= 0) return 0;
  inventory.berries -= cookable;
  inventory.cooked += cookable;
  return cookable;
}
