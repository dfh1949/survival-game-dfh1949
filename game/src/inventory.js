// The player's small inventory: six named slots, each a count. Pure data and
// pure helpers, no drawing and no browser in this file, so the node smoke test
// can import it directly.
import { INVENTORY_MAX, INVENTORY_SLOTS } from './config.js';

export function createInventory() {
  const items = {};
  for (const slot of INVENTORY_SLOTS) items[slot] = 0;
  return items;
}

// Add a bundle of items ({ wood: 3 }) to an inventory, capped per slot.
// Returns how many items actually landed.
export function addItems(inventory, bundle) {
  let added = 0;
  for (const key of Object.keys(bundle)) {
    if (!(key in inventory)) continue;
    const room = INVENTORY_MAX - inventory[key];
    const take = Math.max(0, Math.min(room, bundle[key]));
    inventory[key] += take;
    added += take;
  }
  return added;
}

// True when the inventory holds at least the named cost ({ wood: 5 }).
export function canAfford(inventory, cost) {
  for (const key of Object.keys(cost)) {
    if ((inventory[key] ?? 0) < cost[key]) return false;
  }
  return true;
}

// Remove a cost from the inventory. Callers check canAfford first.
export function spendItems(inventory, cost) {
  for (const key of Object.keys(cost)) {
    inventory[key] = Math.max(0, (inventory[key] ?? 0) - cost[key]);
  }
}

// Total items carried, for the HUD's weight line.
export function totalCarried(inventory) {
  let total = 0;
  for (const slot of INVENTORY_SLOTS) total += inventory[slot];
  return total;
}
