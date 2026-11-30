// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 logical view follows the player across the forest; the margin is
// filled with the backdrop colour. Day and night are painted with a darkness
// layer that firelight and torches punch holes through. Flat canvas shapes,
// canvas text for the HUD and the panels.
import { CAMPFIRE, DAY_FRACTION, FONT, PALETTE, VIEW, WORLD } from './config.js';
import { BUILD_ORDER, RECIPES } from './crafting.js';
import { ITEM_INFO, INVENTORY_SLOTS } from './config.js';
import { daylight, isNight } from './world.js';
import { isSwinging } from './player.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

// A stable hash of a grid cell, for ground patches that never move.
function cellHash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function lerpColor(a, b, t) {
  const pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
  const pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
  const mixed = pa.map((value, index) => Math.round(value + (pb[index] - value) * t));
  return 'rgb(' + mixed[0] + ',' + mixed[1] + ',' + mixed[2] + ')';
}

function timeLabel(state) {
  if (isNight(state)) {
    const t = (state.time - DAY_FRACTION) / (1 - DAY_FRACTION);
    return t < 0.4 ? 'Night' : t < 0.75 ? 'Deep night' : 'Near dawn';
  }
  const t = state.time / DAY_FRACTION;
  if (t < 0.15) return 'Dawn';
  if (t < 0.45) return 'Morning';
  if (t < 0.75) return 'Afternoon';
  return 'Dusk';
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightContext = lightCanvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    lightCanvas.width = width;
    lightCanvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, 'bold ' + size + 'px ' + FONT);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  function updateCamera(state) {
    camera.x = Math.min(WORLD.width - VIEW.width, Math.max(0, state.player.x - VIEW.width / 2));
    camera.y = Math.min(WORLD.height - VIEW.height, Math.max(0, state.player.y - VIEW.height / 2));
  }

  // Canvas pixels to world coordinates, for mouse clicks.
  function screenToWorld(canvasX, canvasY) {
    const logicalX = (canvasX * (window.devicePixelRatio || 1) - view.x) / view.scale;
    const logicalY = (canvasY * (window.devicePixelRatio || 1) - view.y) / view.scale;
    return { x: logicalX + camera.x, y: logicalY + camera.y };
  }

  function drawGround(state) {
    const light = daylight(state);
    const grass = lerpColor(PALETTE.grassNight, PALETTE.grassDay, light);
    context.fillStyle = grass;
    context.fillRect(camera.x, camera.y, VIEW.width, VIEW.height);
    // Patches of darker grass and dirt, fixed to the world by a cell hash.
    const cell = 90;
    const x0 = Math.floor(camera.x / cell);
    const y0 = Math.floor(camera.y / cell);
    for (let gx = x0; gx <= x0 + VIEW.width / cell + 1; gx += 1) {
      for (let gy = y0; gy <= y0 + VIEW.height / cell + 1; gy += 1) {
        const h = cellHash(gx, gy);
        if (h < 0.72) continue;
        context.fillStyle = h < 0.88 ? lerpColor('#162e1c', PALETTE.groundPatch, light) : lerpColor('#4a3a22', PALETTE.dirt, light);
        context.globalAlpha = 0.25;
        context.beginPath();
        context.ellipse(gx * cell + 45, gy * cell + 45, 26 + h * 14, 16 + h * 10, h * 3, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
    // The forest edge: a dark tree line hems the world in.
    context.strokeStyle = lerpColor('#0e2416', '#1d4a26', light);
    context.lineWidth = 26;
    context.strokeRect(13, 13, WORLD.width - 26, WORLD.height - 26);
  }

  function drawResource(state, resource) {
    const light = daylight(state);
    const sway = Math.sin(state.elapsed * 1.2 + resource.sway) * 3;
    if (resource.kind === 'tree') {
      context.fillStyle = PALETTE.trunk;
      context.fillRect(resource.x - 6, resource.y - 8, 12, 34);
      context.fillStyle = lerpColor(PALETTE.leafNight, PALETTE.leafDay, light);
      context.beginPath();
      context.arc(resource.x + sway, resource.y - 30, 30, 0, Math.PI * 2);
      context.arc(resource.x - 18 + sway, resource.y - 12, 20, 0, Math.PI * 2);
      context.arc(resource.x + 18 + sway, resource.y - 12, 20, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = lerpColor('#0f3418', PALETTE.leafLight, light);
      context.beginPath();
      context.arc(resource.x - 8 + sway, resource.y - 38, 12, 0, Math.PI * 2);
      context.fill();
    } else if (resource.kind === 'rock') {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.moveTo(resource.x - 26, resource.y + 10);
      context.lineTo(resource.x - 14, resource.y - 18);
      context.lineTo(resource.x + 12, resource.y - 22);
      context.lineTo(resource.x + 26, resource.y + 10);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(resource.x - 18, resource.y + 8);
      context.lineTo(resource.x - 10, resource.y - 12);
      context.lineTo(resource.x + 10, resource.y - 14);
      context.lineTo(resource.x + 18, resource.y + 8);
      context.closePath();
      context.fill();
    } else if (resource.kind === 'bush') {
      context.fillStyle = lerpColor('#123a1c', '#2c6b2f', light);
      context.beginPath();
      context.arc(resource.x - 14, resource.y, 16, 0, Math.PI * 2);
      context.arc(resource.x + 12, resource.y - 4, 18, 0, Math.PI * 2);
      context.arc(resource.x, resource.y - 14, 15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.berry;
      for (let n = 0; n < 6; n += 1) {
        const angle = n * 1.05 + resource.sway;
        context.beginPath();
        context.arc(resource.x + Math.cos(angle) * 15, resource.y - 6 + Math.sin(angle) * 10, 3.5, 0, Math.PI * 2);
        context.fill();
      }
    } else {
      context.strokeStyle = lerpColor('#8a7a2e', PALETTE.fibre, light);
      context.lineWidth = 3;
      for (let n = -2; n <= 2; n += 1) {
        context.beginPath();
        context.moveTo(resource.x + n * 7, resource.y + 8);
        context.quadraticCurveTo(resource.x + n * 9 + sway, resource.y - 8, resource.x + n * 8 + sway * 1.4, resource.y - 20 - Math.abs(n) * 2);
        context.stroke();
      }
    }
    // Chopped resources show their remaining health as a small bar.
    if (resource.hp < resource.maxHp) {
      const width = 44;
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(resource.x - width / 2, resource.y - 62, width, 7);
      context.fillStyle = PALETTE.gold;
      context.fillRect(resource.x - width / 2, resource.y - 62, (width * resource.hp) / resource.maxHp, 7);
    }
  }

  function drawCampfire(state, structure) {
    const flicker = Math.sin(state.elapsed * 9 + structure.x) * 0.5 + Math.sin(state.elapsed * 13.7) * 0.5;
    const glow = context.createRadialGradient(structure.x, structure.y - 10, 4, structure.x, structure.y - 10, 90);
    glow.addColorStop(0, 'rgba(255, 190, 60, 0.35)');
    glow.addColorStop(1, 'rgba(255, 120, 20, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(structure.x, structure.y - 10, 90, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.rock;
    for (let n = 0; n < 7; n += 1) {
      const angle = (n / 7) * Math.PI * 2;
      context.beginPath();
      context.arc(structure.x + Math.cos(angle) * 24, structure.y + Math.sin(angle) * 12, 6, 0, Math.PI * 2);
      context.fill();
    }
    context.strokeStyle = PALETTE.trunk;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(structure.x - 14, structure.y + 4);
    context.lineTo(structure.x + 14, structure.y - 4);
    context.moveTo(structure.x + 14, structure.y + 4);
    context.lineTo(structure.x - 14, structure.y - 4);
    context.stroke();
    const flameHeight = 26 + flicker * 4;
    context.fillStyle = PALETTE.fireOuter;
    context.beginPath();
    context.moveTo(structure.x - 12, structure.y);
    context.quadraticCurveTo(structure.x - 8, structure.y - flameHeight, structure.x + flicker * 3, structure.y - flameHeight - 8);
    context.quadraticCurveTo(structure.x + 10, structure.y - flameHeight * 0.6, structure.x + 12, structure.y);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(structure.x - 7, structure.y);
    context.quadraticCurveTo(structure.x - 4, structure.y - flameHeight * 0.62, structure.x + flicker * 2, structure.y - flameHeight * 0.8);
    context.quadraticCurveTo(structure.x + 6, structure.y - flameHeight * 0.4, structure.x + 7, structure.y);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.arc(structure.x + flicker, structure.y - 8, 5, 0, Math.PI * 2);
    context.fill();
  }

  function drawWall(structure) {
    context.fillStyle = PALETTE.wallTop;
    context.fillRect(structure.x - 30, structure.y - 26, 60, 8);
    context.fillStyle = PALETTE.wall;
    for (let row = 0; row < 3; row += 1) {
      context.fillRect(structure.x - 30, structure.y - 18 + row * 12, 60, 10);
    }
    context.fillStyle = PALETTE.trunk;
    context.fillRect(structure.x - 34, structure.y - 28, 8, 56);
    context.fillRect(structure.x + 26, structure.y - 28, 8, 56);
  }

  function drawWolf(state, wolf) {
    const night = isNight(state);
    const bob = Math.sin(state.elapsed * 8 + wolf.x * 0.05) * (wolf.state === 'chase' ? 3 : 1);
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + 12, 20, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = wolf.biteFlash > 0 ? '#a8adb6' : PALETTE.wolf;
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + bob, 24, 13, 0, 0, Math.PI * 2);
    context.fill();
    const headX = wolf.x + Math.cos(wolf.angle) * 22;
    const headY = wolf.y + bob + Math.sin(wolf.angle) * 10;
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(headX - 6, headY - 8);
    context.lineTo(headX - 10, headY - 18);
    context.lineTo(headX - 1, headY - 11);
    context.moveTo(headX + 6, headY - 8);
    context.lineTo(headX + 10, headY - 18);
    context.lineTo(headX + 1, headY - 11);
    context.fill();
    context.fillStyle = PALETTE.wolf;
    context.beginPath();
    context.arc(headX, headY, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.ellipse(headX + Math.cos(wolf.angle) * 9, headY + Math.sin(wolf.angle) * 6, 6, 4.5, wolf.angle, 0, Math.PI * 2);
    context.fill();
    // Eyes: pale by day, glowing gold at night.
    context.fillStyle = night ? PALETTE.wolfEye : '#1c1c1c';
    context.beginPath();
    context.arc(headX - 3, headY - 3, 2.2, 0, Math.PI * 2);
    context.arc(headX + 4, headY - 3, 2.2, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.wolfDark;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(wolf.x - Math.cos(wolf.angle) * 22, wolf.y + bob);
    context.quadraticCurveTo(wolf.x - Math.cos(wolf.angle) * 34, wolf.y + bob - 8, wolf.x - Math.cos(wolf.angle) * 30, wolf.y + bob - 16);
    context.stroke();
    if (wolf.hp < 30) {
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(wolf.x - 20, wolf.y - 30, 40, 6);
      context.fillStyle = PALETTE.health;
      context.fillRect(wolf.x - 20, wolf.y - 30, (40 * Math.max(0, wolf.hp)) / 30, 6);
    }
    if (wolf.state === 'chase' && wolf.growlTimer <= 0) {
      text('!', wolf.x, wolf.y - 36, 26, '#ff5a4d', 'center');
    }
  }

  function drawPlayer(state) {
    const player = state.player;
    const walkBob = player.moving ? Math.sin(player.stepPhase) * 2 : 0;
    const blink = player.hurtTimer > 0 && Math.floor(player.hurtTimer * 12) % 2 === 0;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(player.x, player.y + 16, 18, 6, 0, 0, Math.PI * 2);
    context.fill();
    if (blink) return;
    // Cloak body.
    context.fillStyle = PALETTE.playerCloak;
    context.beginPath();
    context.moveTo(player.x - 14, player.y + 16);
    context.quadraticCurveTo(player.x - 16, player.y - 6, player.x, player.y - 10 + walkBob);
    context.quadraticCurveTo(player.x + 16, player.y - 6, player.x + 14, player.y + 16);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.playerHood;
    context.beginPath();
    context.arc(player.x, player.y - 16 + walkBob, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerSkin;
    context.beginPath();
    context.arc(player.x + player.facing * 4, player.y - 15 + walkBob, 6, 0, Math.PI * 2);
    context.fill();
    // The axe, raised and sweeping while the player attacks.
    const armAngle = isSwinging(player) ? player.swingAngle : player.facing > 0 ? 0.5 : Math.PI - 0.5;
    const axeX = player.x + Math.cos(armAngle) * 22;
    const axeY = player.y + walkBob + Math.sin(armAngle) * 14;
    context.strokeStyle = PALETTE.axeHandle;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(player.x + player.facing * 8, player.y + 2);
    context.lineTo(axeX, axeY);
    context.stroke();
    context.fillStyle = PALETTE.axeHead;
    context.beginPath();
    context.arc(axeX, axeY, 7, 0, Math.PI * 2);
    context.fill();
    if (isSwinging(player)) {
      const progress = 1 - player.swingTimer / 0.35;
      context.strokeStyle = 'rgba(255, 255, 255,' + (0.7 * (1 - progress)) + ')';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(player.x, player.y, 62, player.swingAngle - 0.9 + progress * 0.9, player.swingAngle + 0.9);
      context.stroke();
    }
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      context.globalAlpha = Math.max(0, Math.min(1, particle.ttl * 2));
      context.fillStyle = particle.color;
      context.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    context.globalAlpha = 1;
  }

  function drawFloaters(state) {
    for (const floater of state.floaters) {
      context.globalAlpha = Math.max(0, Math.min(1, floater.ttl));
      text(floater.text, floater.x, floater.y, 18, floater.color, 'center');
    }
    context.globalAlpha = 1;
  }

  // Night darkness with holes punched for the player, torches and campfires.
  function drawNight(state) {
    const light = daylight(state);
    const darkness = Math.max(0, (0.62 - light) / 0.62) * 0.85;
    if (darkness <= 0.02) return;
    lightContext.setTransform(1, 0, 0, 1, 0, 0);
    lightContext.clearRect(0, 0, lightCanvas.width, lightCanvas.height);
    lightContext.fillStyle = 'rgba(4, 7, 20,' + darkness.toFixed(3) + ')';
    lightContext.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    lightContext.globalCompositeOperation = 'destination-out';
    const holes = [];
    const playerRadius = state.inventory.torch > 0 ? 240 : 130;
    holes.push({ x: state.player.x, y: state.player.y, radius: playerRadius });
    for (const structure of state.structures) {
      if (structure.kind === 'campfire' && structure.lit) {
        holes.push({ x: structure.x, y: structure.y - 8, radius: CAMPFIRE.lightRadius });
      }
    }
    for (const hole of holes) {
      const screenX = view.x + (hole.x - camera.x) * view.scale;
      const screenY = view.y + (hole.y - camera.y) * view.scale;
      const radius = hole.radius * view.scale;
      const gradient = lightContext.createRadialGradient(screenX, screenY, radius * 0.15, screenX, screenY, radius);
      gradient.addColorStop(0, 'rgba(0,0,0,1)');
      gradient.addColorStop(0.7, 'rgba(0,0,0,0.55)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      lightContext.fillStyle = gradient;
      lightContext.beginPath();
      lightContext.arc(screenX, screenY, radius, 0, Math.PI * 2);
      lightContext.fill();
    }
    lightContext.globalCompositeOperation = 'source-over';
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(lightCanvas, 0, 0);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // Warm firelight tint over the lit ground, so night reads warm, not grey.
    for (const structure of state.structures) {
      if (structure.kind !== 'campfire' || !structure.lit) continue;
      const glow = context.createRadialGradient(structure.x, structure.y - 8, 8, structure.x, structure.y - 8, CAMPFIRE.lightRadius);
      glow.addColorStop(0, 'rgba(255, 150, 40, 0.16)');
      glow.addColorStop(1, 'rgba(255, 150, 40, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(structure.x, structure.y - 8, CAMPFIRE.lightRadius, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawBar(x, y, width, height, fraction, fill, back, label, valueText) {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(x - 2, y - 2, width + 4, height + 4, 6);
    context.fill();
    context.fillStyle = back;
    context.fillRect(x, y, width, height);
    context.fillStyle = fill;
    context.fillRect(x, y, width * Math.max(0, Math.min(1, fraction)), height);
    text(label, x + 8, y + height / 2 + 1, 15, '#ffffff', 'left', 'middle');
    text(valueText, x + width - 8, y + height / 2 + 1, 15, '#ffffff', 'right', 'middle');
  }

  function drawHud(state, screen, selectedBuild, muted) {
    context.textBaseline = 'alphabetic';
    drawBar(20, 18, 280, 24, state.health / 100, PALETTE.health, PALETTE.healthBack, 'HEALTH', Math.ceil(state.health) + '');
    drawBar(20, 50, 280, 24, state.hunger / 100, PALETTE.hunger, PALETTE.hungerBack, 'HUNGER', Math.ceil(state.hunger) + '');
    // Day dial: a sun/moon ring with the day number in the middle.
    const dialX = VIEW.width / 2;
    const dialY = 40;
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.beginPath();
    context.arc(dialX, dialY, 34, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(dialX, dialY, 34, 0, Math.PI * 2);
    context.stroke();
    const angle = state.time * Math.PI * 2 - Math.PI / 2;
    const markerX = dialX + Math.cos(angle) * 34;
    const markerY = dialY + Math.sin(angle) * 34;
    context.fillStyle = isNight(state) ? '#dfe6f2' : PALETTE.gold;
    context.beginPath();
    context.arc(markerX, markerY, 8, 0, Math.PI * 2);
    context.fill();
    if (isNight(state)) {
      context.fillStyle = '#0b1026';
      context.beginPath();
      context.arc(markerX + 3, markerY - 2, 6, 0, Math.PI * 2);
      context.fill();
    }
    text('DAY ' + state.day, dialX, dialY - 2, 17, PALETTE.text, 'center');
    text(timeLabel(state), dialX, dialY + 16, 12, PALETTE.muted, 'center');
    // Stats, top right.
    text('Wolves driven off: ' + state.stats.wolvesSlain, VIEW.width - 20, 30, 16, PALETTE.text, 'right');
    text('Gathered: ' + state.stats.gathered + '  ·  Built: ' + state.stats.built, VIEW.width - 20, 54, 16, PALETTE.muted, 'right');
    text(muted ? 'MUTED (M)' : 'SOUND ON (M)', VIEW.width - 20, 78, 14, PALETTE.muted, 'right');
    // Wolf warning when danger is close.
    let nearestWolf = Infinity;
    for (const wolf of state.wolves) {
      nearestWolf = Math.min(nearestWolf, Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y));
    }
    if (nearestWolf < 520) {
      const pulse = 0.6 + 0.4 * Math.sin(state.elapsed * 6);
      context.globalAlpha = pulse;
      text('WOLF NEARBY!', VIEW.width / 2, 108, 24, '#ff5a4d', 'center');
      context.globalAlpha = 1;
    }
    // Toast message.
    if (state.message) {
      context.font = 'bold 17px ' + FONT;
      const messageWidth = context.measureText(state.message).width + 28;
      context.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(VIEW.width / 2 - messageWidth / 2, 118, messageWidth, 32, 8);
      context.fill();
      text(state.message, VIEW.width / 2, 141, 17, PALETTE.text, 'center');
    }
    // Build selector: three cards with keys, names and costs.
    const cardWidth = 190;
    const cardGap = 12;
    const totalWidth = cardWidth * 3 + cardGap * 2;
    const cardsX = (VIEW.width - totalWidth) / 2;
    const cardsY = VIEW.height - 158;
    for (let index = 0; index < BUILD_ORDER.length; index += 1) {
      const kind = BUILD_ORDER[index];
      const recipe = RECIPES[kind];
      const x = cardsX + index * (cardWidth + cardGap);
      const selected = selectedBuild === kind;
      const affordable = Object.keys(recipe.cost).every((key) => state.inventory[key] >= recipe.cost[key]);
      context.fillStyle = selected ? 'rgba(242, 201, 76, 0.28)' : 'rgba(0,0,0,0.55)';
      roundRect(x, cardsY, cardWidth, 52, 8);
      context.fill();
      context.strokeStyle = selected ? PALETTE.gold : PALETTE.panelEdge;
      context.lineWidth = selected ? 3 : 1;
      roundRect(x, cardsY, cardWidth, 52, 8);
      context.stroke();
      text((index + 1) + '  ' + recipe.name, x + 10, cardsY + 21, 16, affordable ? PALETTE.text : PALETTE.muted, 'left');
      const costText = Object.keys(recipe.cost).map((key) => recipe.cost[key] + ' ' + key).join(' + ');
      text(costText, x + 10, cardsY + 42, 13, affordable ? PALETTE.gold : PALETTE.muted, 'left');
    }
    text('Click to place the selected build · 3 crafts a torch into your pack', VIEW.width / 2, cardsY + 68, 13, PALETTE.muted, 'center');
    // Inventory bar: six slots with icons and counts.
    const slotSize = 62;
    const slotGap = 8;
    const barWidth = slotSize * 6 + slotGap * 5;
    const barX = (VIEW.width - barWidth) / 2;
    const barY = VIEW.height - 78;
    for (let index = 0; index < INVENTORY_SLOTS.length; index += 1) {
      const slot = INVENTORY_SLOTS[index];
      const x = barX + index * (slotSize + slotGap);
      context.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(x, barY, slotSize, slotSize, 8);
      context.fill();
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 1;
      roundRect(x, barY, slotSize, slotSize, 8);
      context.stroke();
      const info = ITEM_INFO[slot];
      context.fillStyle = info.color;
      context.beginPath();
      context.arc(x + slotSize / 2, barY + 22, 12, 0, Math.PI * 2);
      context.fill();
      text(info.glyph, x + slotSize / 2, barY + 27, 15, '#ffffff', 'center');
      text(info.name, x + slotSize / 2, barY + 48, 11, PALETTE.muted, 'center');
      text(String(state.inventory[slot]), x + slotSize - 6, barY + 16, 16, PALETTE.text, 'right');
    }
    text('WASD move · Click gather / attack · E gather · F eat · C cook at fire · P pause', 20, VIEW.height - 14, 14, PALETTE.muted, 'left');
  }

  function drawPanel(title, lines, prompt) {
    const width = 680;
    const height = 150 + lines.length * 32;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(10, 14, 24, 0.82)';
    roundRect(x, y, width, height, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, width, height, 14);
    context.stroke();
    text(title, VIEW.width / 2, y + 64, 46, PALETTE.gold, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], VIEW.width / 2, y + 108 + index * 32, 19, PALETTE.text, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 30, 20, PALETTE.gold, 'center');
  }

  function drawTitle(state, bestDays) {
    context.fillStyle = 'rgba(6, 10, 20, 0.55)';
    context.fillRect(camera.x, camera.y, VIEW.width, VIEW.height);
    const lines = [
      'A hooded woodcutter, one forest, and a night full of wolves.',
      'Gather wood, stone, berries and fibre by day.',
      'Build a campfire, raise walls, craft a torch — and survive.',
      'WASD / arrows move · Mouse click gathers, attacks and builds',
      'E gather · F eat · C cook at a campfire · 1 / 2 / 3 choose a build',
      'Space swing · P pause · M mute · R restart after the end',
    ];
    if (bestDays > 0) lines.push('Best run so far: ' + bestDays + (bestDays === 1 ? ' day' : ' days'));
    drawPanel('EMBERWOOD', lines, 'Press Space or click to survive the night');
    text('Survive the Night', VIEW.width / 2, 118, 24, PALETTE.text, 'center');
  }

  function drawOver(state, bestDays) {
    context.fillStyle = 'rgba(10, 6, 8, 0.6)';
    context.fillRect(camera.x, camera.y, VIEW.width, VIEW.height);
    const days = state.day - 1;
    const lines = [
      'You survived ' + days + (days === 1 ? ' day' : ' days') + ' in Emberwood.',
      'Gathered ' + state.stats.gathered + ' · Built ' + state.stats.built + ' · Wolves driven off ' + state.stats.wolvesSlain,
      'Best run so far: ' + Math.max(days, bestDays) + (Math.max(days, bestDays) === 1 ? ' day' : ' days'),
    ];
    drawPanel('THE FOREST CLAIMS YOU', lines, 'Press R or click to try again');
  }

  function draw(state, screen, bestDays, selectedBuild, muted) {
    updateCamera(state);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.save();
    context.translate(-camera.x, -camera.y);
    drawGround(state);
    for (const resource of state.resources) drawResource(state, resource);
    for (const structure of state.structures) {
      if (structure.kind === 'campfire') drawCampfire(state, structure);
      else drawWall(structure);
    }
    // Draw the pack sorted by depth so nearer things overlap farther ones.
    const actors = [];
    for (const wolf of state.wolves) actors.push({ y: wolf.y, draw: () => drawWolf(state, wolf) });
    actors.push({ y: state.player.y, draw: () => drawPlayer(state) });
    actors.sort((a, b) => a.y - b.y);
    for (const actor of actors) actor.draw();
    drawParticles(state);
    drawFloaters(state);
    context.restore();
    drawNight(state);
    if (screen === SCREEN_TITLE) {
      drawHud(state, screen, selectedBuild, muted);
      drawTitle(state, bestDays);
      return;
    }
    drawHud(state, screen, selectedBuild, muted);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The wolves will wait for you.'], 'Press P or click to carry on');
    } else if (screen === SCREEN_OVER) {
      drawOver(state, bestDays);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, screenToWorld, camera };
}
