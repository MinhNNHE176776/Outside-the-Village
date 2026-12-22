'use strict';
const WorldMap = (() => {
 const W = window.AMBIENCE_CONFIG.world;
 const [CX, CY] = W.regions[0].center;
 const FOG_GRID = 80;
 const FOG_CELL = W.width / FOG_GRID;
 let settlement = true, overview = false, camX = CX, camY = CY, nav = null, navKey = '', lastZone = '';

 // Exploration fog state
 let explored = new Uint8Array(FOG_GRID * FOG_GRID);
 let exploredCount = 0;
 let baseFogCanvas = null, liveFogCanvas = null, baseFogKey = '';

 // Open-world real-time combat state
 let lairs = [];
 let monsters = [];
 let respawnQueue = [];
 let squad = [];
 let floats = [];
 let rings = [];
 let hazards = [];
 let beams = [];
 let wildAuto = true;
 let focusTarget = null;
 let wildClock = 0;
 let wildInitKey = '';
 let uidSeq = 1;

 function isRegionUnlocked(r) {
  if (!r || r.stageId === 0) return true;
  return typeof state !== 'undefined' && Array.isArray(state.cleared) && state.cleared.includes(r.stageId);
 }

 function regionAt(x, y) {
  const camp = W.regions[0];
  if (camp && Math.hypot(x - camp.center[0], y - camp.center[1]) <= (W.safeRadius || 410)) return camp;
  for (let i = 1; i < W.regions.length; i++) {
   const r = W.regions[i];
   if (x >= r.bounds[0] && y >= r.bounds[1] && x <= r.bounds[2] && y <= r.bounds[3]) return r;
  }
  return camp;
 }

 function isInSafeCamp(x, y) {
  const c = W.regions[0].center;
  return Math.hypot(x - c[0], y - c[1]) <= (W.safeRadius || 410);
 }

 function isInSafeLight(x, y) {
  if (isInSafeCamp(x, y)) return true;
  for (const r of W.regions) {
   if (r.stageId > 0 && isRegionUnlocked(r) && r.outpost) {
    if (Math.hypot(x - r.outpost[0], y - r.outpost[1]) < 190) return true;
   }
  }
  return false;
 }

 function allPlots() {
  const list = [];
  for (const r of W.regions) {
   if (!Array.isArray(r.plots)) continue;
   for (const p of r.plots) list.push({ ...p, regionId: r.id, regionName: r.name, stageId: r.stageId });
  }
  return list;
 }

 function buildingsOn() {
  return window.AMBIENCE_CONFIG.village.buildingsEnabled !== false;
 }

 function walkable(x, y, home = true) {
  if (x < 32 || y < 32 || x > W.width - 32 || y > W.height - 32) return false;
  if (!W.walkable.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d)) return false;
  if (W.obstacles.some(([a, b, c, d]) => x > a && x < c && y > b && y < d)) return false;
  if (home) {
   const obs = buildingsOn()
    ? window.AMBIENCE_CONFIG.camp.obstacles
    : (window.AMBIENCE_CONFIG.village.campfire?.footprint ? [window.AMBIENCE_CONFIG.village.campfire.footprint] : []);
   if (obs.some(([a, b, c, d]) => x > a - 12 && x < c + 12 && y > b - 12 && y < d + 12)) return false;
  }
  if (home && buildingsOn() && typeof state !== 'undefined' && state.builtPlots) {
   for (const p of allPlots()) {
    if (!state.builtPlots[p.id]) continue;
    if (x > p.x - 58 && x < p.x + 58 && y > p.y - 40 && y < p.y + 18) return false;
   }
  }
  return true;
 }

 function currentNavKey() {
  const built = (typeof state !== 'undefined' && state.builtPlots) ? Object.keys(state.builtPlots).sort().join(',') : '';
  return built;
 }

 function grid() {
  const key = currentNavKey();
  if (nav && navKey === key) return nav;
  navKey = key;
  const cell = W.cell, cols = Math.floor(W.width / cell) + 1, rows = Math.floor(W.height / cell) + 1, nodes = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) nodes.push({ x: x * cell, y: y * cell, c: x, r: y, ok: walkable(x * cell, y * cell) });
  nav = { cell, cols, rows, nodes };
  return nav;
 }

 function route(a, target) {
  const g = grid();
  let start = -1, end = -1, ds = Infinity, de = Infinity;
  for (let i = 0; i < g.nodes.length; i++) {
   const n = g.nodes[i];
   if (!n.ok) continue;
   const s = (n.x - a.x) ** 2 + (n.y - a.y) ** 2, d = (n.x - target[0]) ** 2 + (n.y - target[1]) ** 2;
   if (s < ds) { ds = s; start = i; }
   if (d < de) { de = d; end = i; }
  }
  if (start < 0 || end < 0) return [];
  const q = [start], prev = new Int32Array(g.nodes.length).fill(-1);
  prev[start] = start;
  for (let head = 0; head < q.length && prev[end] < 0; head++) {
   const at = q[head], n = g.nodes[at];
   for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const x = n.c + dx, y = n.r + dy;
    if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) continue;
    const next = y * g.cols + x;
    if (prev[next] >= 0 || !g.nodes[next].ok) continue;
    if (dx && dy && (!g.nodes[n.r * g.cols + x].ok || !g.nodes[y * g.cols + n.c].ok)) continue;
    prev[next] = at;
    q.push(next);
   }
  }
  if (prev[end] < 0) return [];
  const result = [];
  for (let at = end; at !== start; at = prev[at]) result.push({ x: g.nodes[at].x, y: g.nodes[at].y });
  return result.reverse();
 }

 // --- Exploration Fog ---
 function loadExplored() {
  explored.fill(0);
  exploredCount = 0;
  if (typeof state !== 'undefined' && typeof state.exploredHex === 'string' && state.exploredHex.length === Math.ceil(explored.length / 4)) {
   for (let i = 0; i < state.exploredHex.length; i++) {
    const v = parseInt(state.exploredHex[i], 16) || 0;
    for (let b = 0; b < 4; b++) {
     const idx = i * 4 + b;
     if (idx < explored.length && (v & (1 << b))) { explored[idx] = 1; exploredCount++; }
    }
   }
  }
  // Always mark central camp explored
  revealAround(CX, CY, (W.safeRadius || 470) + 25, false);
 }

 function saveExplored() {
  if (typeof state === 'undefined') return;
  let hex = '';
  for (let i = 0; i < explored.length; i += 4) {
   let v = 0;
   for (let b = 0; b < 4; b++) if (i + b < explored.length && explored[i + b]) v |= (1 << b);
   hex += v.toString(16);
  }
  state.exploredHex = hex;
 }

 function revealAround(wx, wy, radius = W.visionRadius || 295, persist = true) {
  const minC = Math.max(0, Math.floor((wx - radius) / FOG_CELL));
  const maxC = Math.min(FOG_GRID - 1, Math.floor((wx + radius) / FOG_CELL));
  const minR = Math.max(0, Math.floor((wy - radius) / FOG_CELL));
  const maxR = Math.min(FOG_GRID - 1, Math.floor((wy + radius) / FOG_CELL));
  const r2 = radius * radius;
  let changed = false;
  for (let r = minR; r <= maxR; r++) {
   const cy = (r + 0.5) * FOG_CELL;
   for (let c = minC; c <= maxC; c++) {
    const idx = r * FOG_GRID + c;
    if (explored[idx]) continue;
    const cx = (c + 0.5) * FOG_CELL;
    if ((cx - wx) ** 2 + (cy - wy) ** 2 <= r2) {
     explored[idx] = 1;
     exploredCount++;
     changed = true;
    }
   }
  }
  if (changed) {
   baseFogKey = '';
   if (persist) saveExplored();
  }
 }

 function isExplored(wx, wy) {
  const reg = regionAt(wx, wy);
  if (reg && isRegionUnlocked(reg)) return true;
  const c = Math.max(0, Math.min(FOG_GRID - 1, Math.floor(wx / FOG_CELL)));
  const r = Math.max(0, Math.min(FOG_GRID - 1, Math.floor(wy / FOG_CELL)));
  return !!explored[r * FOG_GRID + c];
 }

 function isVisibleNow(wx, wy) {
  const reg = regionAt(wx, wy);
  if (reg && isRegionUnlocked(reg)) return true;
  const p = CampAI.playerPosition();
  const vr = (W.visionRadius || 295) + 45;
  if (p && Math.hypot(wx - p.x, wy - p.y) <= vr) return true;
  for (const s of squad) {
   if (s.hp > 0 && Math.hypot(wx - s.x, wy - s.y) <= 210) return true;
  }
  return false;
 }

 function buildBaseFog() {
  if (!baseFogCanvas) {
   baseFogCanvas = document.createElement('canvas');
   baseFogCanvas.width = 600;
   baseFogCanvas.height = 600;
  }
  const f = baseFogCanvas.getContext('2d'), s = 600 / W.width;
  f.clearRect(0, 0, 600, 600);
  // Base dark gothic shroud across the entire map
  f.globalCompositeOperation = 'source-over';
  f.fillStyle = 'rgba(10, 8, 15, 0.94)';
  f.fillRect(0, 0, 600, 600);

  // Subtle hand-drawn dark mist rings over unexplored shroud
  f.strokeStyle = 'rgba(26, 20, 32, 0.45)';
  f.lineWidth = 1.4;
  for (let i = 0; i < 42; i++) {
   const px = ((i * 137 + 43) % 580) + 10;
   const py = ((i * 97 + 29) % 580) + 10;
   const rad = 22 + (i % 4) * 10;
   f.beginPath();
   f.ellipse(px, py, rad * 1.3, rad * 0.75, (i % 5) * 0.3, 0.2, Math.PI * 1.45);
   f.stroke();
  }

  // Softly lighten cells that the player has already explored (partial veil)
  f.globalCompositeOperation = 'destination-out';
  const cellS = FOG_CELL * s;
  for (let r = 0; r < FOG_GRID; r++) {
   for (let c = 0; c < FOG_GRID; c++) {
    if (!explored[r * FOG_GRID + c]) continue;
    const cx = (c + 0.5) * cellS, cy = (r + 0.5) * cellS;
    const g = f.createRadialGradient(cx, cy, cellS * 0.15, cx, cy, cellS * 1.15);
    g.addColorStop(0, 'rgba(0,0,0,0.44)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = g;
    f.beginPath();
    f.arc(cx, cy, cellS * 1.15, 0, Math.PI * 2);
    f.fill();
   }
  }

  // Permanently clear central village clearing
  const punchClear = (wx, wy, wr) => {
   const cx = wx * s, cy = wy * s, cr = wr * s;
   const g = f.createRadialGradient(cx, cy, cr * 0.62, cx, cy, cr);
   g.addColorStop(0, 'rgba(0,0,0,1)');
   g.addColorStop(0.8, 'rgba(0,0,0,0.92)');
   g.addColorStop(1, 'rgba(0,0,0,0)');
   f.fillStyle = g;
   f.beginPath();
   f.arc(cx, cy, cr, 0, Math.PI * 2);
   f.fill();
  };
  punchClear(CX, CY, (W.safeRadius || 470) + 45);

  // Permanently clear every conquered/liberated region & built outposts
  for (const reg of W.regions) {
   if (reg.stageId > 0 && isRegionUnlocked(reg)) {
    const [x0, y0, x1, y1] = reg.bounds;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const rad = Math.max(x1 - x0, y1 - y0) * 0.66;
    punchClear(cx, cy, rad);
    if (reg.entry) punchClear(reg.entry[0], reg.entry[1], 240);
   }
  }
  if (typeof state !== 'undefined' && state.builtPlots) {
   for (const p of allPlots()) {
    const b = state.builtPlots[p.id];
    if (b) punchClear(p.x, p.y, b.type === 'guard' ? 360 : 250);
   }
  }
  f.globalCompositeOperation = 'source-over';
 }

 function drawFog(time) {
  const clearedKey = (typeof state !== 'undefined' && Array.isArray(state.cleared)) ? state.cleared.slice().sort().join(',') : '';
  const builtKey = currentNavKey();
  const k = clearedKey + '|' + builtKey + '|' + exploredCount;
  if (!baseFogCanvas || baseFogKey !== k) {
   baseFogKey = k;
   buildBaseFog();
  }
  if (!liveFogCanvas) {
   liveFogCanvas = document.createElement('canvas');
   liveFogCanvas.width = 600;
   liveFogCanvas.height = 600;
  }
  const lf = liveFogCanvas.getContext('2d'), s = 600 / W.width;
  lf.clearRect(0, 0, 600, 600);
  lf.globalCompositeOperation = 'source-over';
  lf.drawImage(baseFogCanvas, 0, 0);

  // Live vision torch around player + escort warriors
  lf.globalCompositeOperation = 'destination-out';
  const punchLive = (wx, wy, wr) => {
   const cx = wx * s, cy = wy * s, cr = wr * s;
   const g = lf.createRadialGradient(cx, cy, cr * 0.35, cx, cy, cr);
   g.addColorStop(0, 'rgba(0,0,0,1)');
   g.addColorStop(0.7, 'rgba(0,0,0,0.88)');
   g.addColorStop(1, 'rgba(0,0,0,0)');
   lf.fillStyle = g;
   lf.beginPath();
   lf.arc(cx, cy, cr, 0, Math.PI * 2);
   lf.fill();
  };
  const p = CampAI.playerPosition();
  const vr = (W.visionRadius || 255) + Math.sin(time * 4.2) * 5;
  if (p) punchLive(p.x, p.y - 16, vr);
  for (const a of squad) {
   if (a.id !== (squad[0]?.id || 'hero') && a.hp > 0) punchLive(a.x, a.y - 16, 155);
  }

  ctx.drawImage(liveFogCanvas, 0, 0, W.width, W.height);

  // Subtle frontier signposts at the 4 village exits pointing into unexplored darkness
  const avgLv = typeof squadAverageLevel === 'function' ? squadAverageLevel() : 1;
  for (const r of W.regions) {
   if (r.stageId === 0 || isRegionUnlocked(r) || !r.entry) continue;
   const [ex, ey] = r.entry;
   const arrow = r.id === 'north' ? '↑' : r.id === 'east' ? '→' : r.id === 'west' ? '←' : '↓';
   const rec = r.recLevel || 3;
   const signCol = avgLv >= rec ? '#a6e391' : avgLv >= rec - 2 ? '#f4cd7d' : '#f2826b';
   labelAt(`${arrow} ${r.name} · ${r.difficulty}`, ex, ey, signCol, '#1e1410eb');
   if (overview) {
    const v = view(canvasW, canvasH);
    ctx.save();
    ctx.translate(r.center[0], r.id === 'north' ? r.center[1] + 150 : r.center[1]);
    ctx.scale(1 / v.scale, 1 / v.scale);
    labelAt(`☠ ${r.lair.name} (LV.${r.lair.level || rec})`, 0, 0, signCol, '#231312eb');
    ctx.restore();
   }
  }
 }

 // --- Open-World Combat & Monster Lairs ---
 function makeMonster(id, x, y, region, opts = {}) {
  const c = byId[id] || byId['goblins-1'];
  const mult = region.lair?.mult || 1;
  const elite = !!opts.elite, boss = !!opts.boss;
  const tier = boss ? 'boss' : elite ? 'elite' : (opts.tier || 'inner');
  const baseHp = boss ? 580 : elite ? 375 : tier === 'outer' ? 148 : 192;
  const baseAtk = boss ? 25 : elite ? 24 : tier === 'outer' ? 15.5 : 18.5;
  const baseDef = boss ? 6 : elite ? 6.5 : tier === 'outer' ? 3.5 : 4.5;
  const maxHp = Math.round(baseHp * mult);
  const atk = Math.round(baseAtk * mult);
  const def = Math.round(baseDef * mult);
  const level = opts.level || Math.max(1, (region.recLevel || 3) + (boss ? 1 : elite ? 1 : tier === 'outer' ? -2 : 0));
  const stageScale = Math.pow(region.stageId || 1, 1.25);
  const xpReward = Math.round((boss ? 95 : elite ? 55 : tier === 'outer' ? 28 : 34) * stageScale);
  return {
   uid: uidSeq++,
   id: c.id,
   c,
   regionId: region.id,
   stageId: region.stageId,
   roamerIdx: typeof opts.roamerIdx === 'number' ? opts.roamerIdx : -1,
   tier,
   level,
   xpReward,
   x,
   y,
   homeX: x,
   homeY: y,
   maxHp,
   hp: maxHp,
   atk,
   def,
   speed: boss ? 76 : elite ? 88 : 94,
   elite,
   boss,
   attackCD: 0.4,
   anim: 0,
   flip: false,
   moving: false,
   burn: 0,
   burnPower: 0,
   burnTick: 0.8,
   slow: 0,
   freeze: 0,
   shred: 0,
   warning: 0,
   bossCD: boss ? 5.2 : 7.5,
   vfxFlash: 0,
   patrolAngle: (uidSeq * 1.7) % (Math.PI * 2),
   patrolWait: 1.5,
   deadAt: 0
  };
 }

 const squadCache = new Map();

 function syncSquadStats() {
  if (typeof state === 'undefined' || typeof HERO === 'undefined') return;
  const pool = typeof activeTeamIds === 'function' ? activeTeamIds() : (state.team || ['hero']).filter(id => id === 'hero' || state.owned[id]);
  const fallbackLeader = pool[0] || 'hero';
  const controlledId = typeof CampAI !== 'undefined' && CampAI.controlled ? CampAI.controlled() : fallbackLeader;
  const leaderId = (controlledId && byId[controlledId] && (controlledId === 'hero' || state.owned[controlledId])) ? controlledId : fallbackLeader;
  const followers = [];
  for (const id of pool) {
   if (id !== leaderId && !followers.includes(id) && followers.length < 2) followers.push(id);
  }
  const teamIds = [leaderId, ...followers];
  const elements = new Set(teamIds.map(id => byId[id].element));
  const buffs = state.buffs || {};
  for (const a of squad) squadCache.set(a.id, a);
  const next = [];
  for (let i = 0; i < teamIds.length; i++) {
   const id = teamIds[i], c = byId[id], st = characterStats(c);
   const maxHp = Math.round(st.hp * (elements.has('nature') ? 1.1 : 1) * (buffs.kitchen ? 1.12 : 1));
   const atk = st.atk * 1.08 * (buffs.forge ? 1.1 : 1);
   const def = (st.def + (elements.has('earth') ? 3 : 0)) * (buffs.guard ? 1.12 : 1);
   const prev = squadCache.get(id);
   const pos = CampAI.agentPos ? CampAI.agentPos(id) : null;
   const x = pos ? pos.x : (prev ? prev.x : CX + (i ? (i === 1 ? -50 : 50) : 55));
   const y = pos ? pos.y : (prev ? prev.y : CY + 80);
   const hpRatio = prev && prev.maxHp > 0 ? Math.min(1, prev.hp / prev.maxHp) : 1;
   const actor = {
    id,
    c,
    x,
    y,
    maxHp,
    hp: prev ? Math.max(prev.hp > 0 ? 1 : 0, Math.round(maxHp * hpRatio)) : maxHp,
    atk,
    def,
    shield: prev ? prev.shield : 0,
    shieldTime: prev ? prev.shieldTime : 0,
    cd: prev && prev.cd.length === 3 ? prev.cd : [0, 0, 0],
    attackCD: prev ? prev.attackCD : 0,
    anim: prev ? prev.anim : 0,
    moving: false,
    flip: prev ? prev.flip : false,
    haste: prev ? prev.haste : 0,
    atkBuff: prev ? (prev.atkBuff || 0) : 0,
    atkBuffTime: prev ? (prev.atkBuffTime || 0) : 0,
    critBuff: prev ? (prev.critBuff || 0) : 0,
    critBuffTime: prev ? (prev.critBuffTime || 0) : 0,
    defBuff: prev ? (prev.defBuff || 0) : 0,
    defBuffTime: prev ? (prev.defBuffTime || 0) : 0,
    taunt: prev ? (prev.taunt || 0) : 0,
    thorns: prev ? (prev.thorns || 0) : 0,
    thornsTime: prev ? (prev.thornsTime || 0) : 0,
    regenCarry: prev ? prev.regenCarry : 0,
    vfxFlash: prev ? prev.vfxFlash : 0,
    basicRange: ['archers', 'wizards', 'witchers'].includes(c.group) ? 245 : 114,
    speed: i ? 175 : 185
   };
   squadCache.set(id, actor);
   next.push(actor);
  }
  squad = next;
 }

 function initWild(force = false) {
  if (typeof state === 'undefined') return;
  const key = (state.cleared || []).slice().sort().join(',') + '|' + (state.savedAt && force ? Date.now() : 'ok');
  if (!force && wildInitKey && lairs.length) {
   // Remove lairs/monsters from newly cleared regions
   for (const l of lairs) {
    if (state.cleared.includes(l.stageId)) l.dead = true;
   }
   monsters = monsters.filter(m => !state.cleared.includes(m.stageId));
   syncSquadStats();
   return;
  }
  wildInitKey = key;
  lairs = [];
  monsters = [];
  respawnQueue = [];
  floats = [];
  rings = [];
  focusTarget = null;
  loadExplored();
  for (const r of W.regions) {
   if (r.stageId === 0 || !r.lair || isRegionUnlocked(r)) continue;
   lairs.push({
    ...r.lair,
    regionId: r.id,
    regionName: r.name,
    stageId: r.stageId,
    level: r.lair.level || (r.recLevel || 3) + 1,
    hp: r.lair.maxHp,
    spawnTimer: r.lair.spawnInterval * 0.65,
    vfxFlash: 0,
    dead: false,
    isLair: true,
    c: { element: 'shadow', name: r.lair.name },
    def: Math.round(4.5 * (r.lair.mult || 1))
   });
   (r.roamers || []).forEach((rm, idx) => {
    monsters.push(makeMonster(rm.id, rm.x, rm.y, r, { ...rm, roamerIdx: idx }));
   });
  }
  syncSquadStats();
 }

 function addFloat(text, x, y, color = '#f2dfb0') {
  floats.push({ text: typeof text === 'number' ? String(Math.round(text)) : String(text), x, y, life: 0.9, max: 0.9, color });
  if (floats.length > 40) floats.shift();
 }

 function addRing(x, y, color, radius, life = 0.55) {
  rings.push({ x, y, color, radius, life, max: life });
  if (rings.length > 24) rings.shift();
 }

 function aliveTargets() {
  return [...monsters.filter(m => m.hp > 0), ...lairs.filter(l => !l.dead && l.hp > 0)];
 }

 function nearestHostile(a, maxDist = Infinity) {
  let best = null, bd = maxDist;
  if (focusTarget && focusTarget.hp > 0 && !focusTarget.dead) {
   const fd = Math.hypot(focusTarget.x - a.x, focusTarget.y - a.y);
   if (fd <= Math.max(maxDist, a.basicRange + 80)) return focusTarget;
  }
  for (const m of monsters) {
   if (m.hp <= 0) continue;
   const d = Math.hypot(m.x - a.x, m.y - a.y);
   if (d < bd) { bd = d; best = m; }
  }
  for (const l of lairs) {
   if (l.dead || l.hp <= 0) continue;
   const d = Math.hypot(l.x - a.x, l.y - a.y) - 36;
   if (d < bd) { bd = d; best = l; }
  }
  return best;
 }

 function damageWildTarget(target, amount, element, attacker) {
  if (!target || target.hp <= 0 || target.dead) return 0;
  const mult = (COUNTER[element] === target.c?.element ? 1.3 : 1) * (element === 'fire' && target.burn > 0 ? 1.2 : 1) * (target.shred > 0 ? 1.25 : 1);
  const hit = Math.max(1, Math.round(amount * mult * 100 / (100 + (target.def || 3) * 5)));
  target.hp = Math.max(0, Math.round(target.hp) - hit);
  CombatVFX.hit(target, element, hit, attacker);
  addFloat(hit, target.x, target.y - (target.isLair ? 92 : 76), EL[element]?.color || '#f4d99f');

  if (target.isLair) {
   for (const m of monsters) {
    if (m.regionId === target.regionId && m.hp > 0) m.alerted = 12;
   }
   if (target.hp <= 0 && !target.dead) {
    destroyLair(target);
   }
  } else if (target.hp <= 0) {
   target.deadAt = wildClock;
   const stageScale = Math.pow(target.stageId || 1, 1.2);
   const multDrop = target.boss ? 2.8 : target.elite ? 1.75 : 1;
   const gold = Math.round(22 * stageScale * multDrop);
   const wood = (target.elite || target.boss ? 3 : 1) + (target.stageId >= 3 ? 1 : 0);
   const food = (target.regionId === 'north' || target.regionId === 'east') ? (target.elite ? 2 : 1) : 0;
   const ore = (target.regionId === 'west' || target.regionId === 'south') ? (target.elite || target.boss ? 2 : 1) : (target.elite ? 1 : 0);
   const gems = Math.round((target.boss ? 28 : target.elite ? 12 : 6) * Math.pow(target.stageId || 1, 0.95));
   const xpGain = target.xpReward || Math.round(28 * stageScale * multDrop);
   state.res.gold += gold;
   state.res.wood += wood;
   state.res.food += food;
   state.res.ore += ore;
   state.res.gems += gems;

   // Grant combat XP to active squad and celebrate level-ups!
   const leveled = typeof grantSquadXp === 'function' ? grantSquadXp(squad.map(s => s.id), xpGain) : [];
   if (leveled.length) {
    syncSquadStats();
    for (const lv of leveled) {
     const member = squad.find(s => s.id === lv.id);
     if (member) {
      member.hp = Math.min(member.maxHp, Math.round(member.hp + member.maxHp * 0.45));
      addRing(member.x, member.y, '#f5d26e', 135, 0.85);
      addFloat(`★ ${member.c.name} LV.${lv.level}!`, member.x, member.y - 106, '#ffe58f');
     }
    }
    toast(`★ Lên cấp! ${leveled.map(x => `${byId[x.id].name} đạt LV.${x.level}`).join(' · ')} — chỉ số chiến đấu đã tăng!`);
   }

   // Queue road monster respawn while its region lair is still alive (enables true farming loop!)
   const regionLair = lairs.find(l => l.regionId === target.regionId && !l.dead);
   if (regionLair && target.roamerIdx >= 0) {
    respawnQueue.push({
     regionId: target.regionId,
     roamerIdx: target.roamerIdx,
     timer: target.boss ? 36 : target.elite ? 28 : 18
    });
   }

   if (focusTarget === target) focusTarget = null;
   addFloat(`+${xpGain} XP · +${gold}v +${gems}◈`, target.x, target.y - 98, '#f4da90');
   save();
   updateTop();
  }
  return hit;
 }

 function destroyLair(lair) {
  lair.dead = true;
  lair.hp = 0;
  respawnQueue = respawnQueue.filter(q => q.regionId !== lair.regionId);
  if (focusTarget === lair) focusTarget = null;
  CombatVFX.shake(4);
  addRing(lair.x, lair.y, '#e8a24c', 220, 0.95);
  for (const m of monsters) {
   if (m.regionId === lair.regionId && m.hp > 0) {
    m.hp = 0;
    m.deadAt = wildClock;
    CombatVFX.hit(m, 'fire', 99);
   }
  }
  const region = W.regions.find(r => r.id === lair.regionId);
  if (region && typeof onLairDestroyed === 'function') {
   onLairDestroyed(region, lair);
  }
  baseFogKey = '';
 }

 function hurtSquad(a, amount, attacker = null) {
  if (!a || a.hp <= 0) return;
  const effDef = a.def * (1 + (a.defBuffTime > 0 ? (a.defBuff || 0) : 0));
  let value = Math.max(1, Math.round(amount * 100 / (100 + effDef * 5)));
  // Tank thorns reflection triggers even when shield absorbs the blow!
  if (a.thornsTime > 0 && a.thorns > 0 && attacker && attacker.hp > 0 && !attacker.isLair) {
   const refl = Math.max(4, Math.round(amount * a.thorns));
   damageWildTarget(attacker, refl, a.c.element, a);
   addRing(attacker.x, attacker.y, '#9bc8db', 44, 0.28);
  }
  if (a.shield > 0) {
   const absorbed = Math.min(a.shield, value);
   a.shield -= absorbed;
   value -= absorbed;
  }
  a.hp = Math.max(0, Math.round(a.hp) - value);
  if (value) {
   CombatVFX.hurt(a);
   addFloat('−' + value, a.x, a.y - 80, '#d86e5a');
  }
 }

 function healSquad(a, n) {
  if (!a || a.hp <= 0) return;
  const value = Math.max(0, Math.min(a.maxHp - Math.round(a.hp), Math.round(n)));
  a.hp = Math.min(a.maxHp, Math.round(a.hp) + value);
  if (value > 2) addFloat('+' + value, a.x, a.y - 78, '#7ec278');
 }

 function applyWildStatus(e, s, a) {
  if (e.isLair) return;
  if (s.burn) { e.burn = s.burn; e.burnPower = a.atk * 0.4; }
  if (s.freeze) { e.freeze = Math.max(e.freeze, s.freeze); e.vfxStatusElement = a.c.element; }
  if (s.slow) e.slow = Math.max(e.slow, s.slow);
  if (s.shred) e.shred = Math.max(e.shred || 0, s.shred);
 }

 function pushWildMonsters(cx, cy, force, rad = 165) {
  if (!force) return;
  for (const m of monsters) {
   if (m.hp <= 0) continue;
   const dx = m.x - cx, dy = m.y - cy, d = Math.hypot(dx, dy) || 1;
   if (d < rad) {
    const nx = m.x + dx / d * force, ny = m.y + dy / d * force;
    if (walkable(nx, ny, false) && !isInSafeCamp(nx, ny)) { m.x = nx; m.y = ny; }
    else if (walkable(nx, m.y, false) && !isInSafeCamp(nx, m.y)) m.x = nx;
    else if (walkable(m.x, ny, false) && !isInSafeCamp(m.x, ny)) m.y = ny;
   }
  }
 }

 function pullWildMonsters(cx, cy, strength, rad = 180) {
  for (const m of monsters) {
   if (m.hp <= 0) continue;
   const dx = cx - m.x, dy = cy - m.y, d = Math.hypot(dx, dy);
   if (d > 18 && d < rad) {
    const pull = Math.min(d - 14, strength);
    const nx = m.x + dx / d * pull, ny = m.y + dy / d * pull;
    if (walkable(nx, ny, false) && !isInSafeCamp(nx, ny)) { m.x = nx; m.y = ny; }
   }
  }
 }

 function distToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  if (!l2) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
 }

 function castWild(memberIdx, slot, quiet = false) {
  syncSquadStats();
  const a = squad[memberIdx];
  if (!a || a.hp <= 0 || slot < 0 || slot >= 3 || a.cd[slot] > 0.05) return false;
  const s = getSkills(a.c)?.[slot];
  if (!s || typeof s !== 'object') return false;
  const target = nearestHostile(a, memberIdx === 0 ? 440 : 340);
  const selfOrTeamKinds = ['heal', 'self', 'barrier', 'haste', 'frenzy', 'whirlwind', 'taunt', 'bless', 'sanctuary', 'aegis'];
  const freeManual = memberIdx === 0 && ['dash', 'pierce', 'snare', 'zone', 'meteor', 'vortex', 'barrage', 'volley', ...selfOrTeamKinds].includes(s.kind);
  if (!selfOrTeamKinds.includes(s.kind) && !target && !freeManual) {
   if (!quiet) toast('Tiến lại gần quái vật hoặc hang ổ để dùng kỹ năng.');
   return false;
  }
  const kdx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  const kdy = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0);
  const aimAng = target ? Math.atan2(target.y - a.y, target.x - a.x) : ((memberIdx === 0 && (kdx || kdy)) ? Math.atan2(kdy, kdx) : (a.flip ? Math.PI : 0));
  const aim = target || { x: a.x + Math.cos(aimAng) * 140, y: a.y + Math.sin(aimAng) * 140 };
  a.cd[slot] = s.cd;
  a.anim = 0.45;
  const ag = CampAI.getAgent ? CampAI.getAgent(a.id) : null;
  a.flip = aim.x < a.x;
  if (ag) { ag.combatAnim = Math.max(ag.combatAnim || 0, a.anim); ag.flip = a.flip; }
  const element = a.c.element, color = EL[element].color;
  const effAtk = a.atk * (1 + (a.atkBuffTime > 0 ? (a.atkBuff || 0) : 0));
  let hitTotal = 0;

  if (s.kind === 'frenzy') {
   // Offensive battle cry: AoE sword-aura blast + huge ATK / Crit / Haste steroid on caster!
   const dur = s.duration || 6, rad = s.radius || 155;
   a.atkBuff = Math.max(a.atkBuff || 0, s.atkBonus || 0.35);
   a.atkBuffTime = Math.max(a.atkBuffTime || 0, dur);
   a.critBuff = Math.max(a.critBuff || 0, s.critBonus || 0.25);
   a.critBuffTime = Math.max(a.critBuffTime || 0, dur);
   a.haste = Math.max(a.haste, dur);
   const boostedAtk = a.atk * (1 + a.atkBuff);
   const targets = aliveTargets().filter(e => Math.hypot(e.x - a.x, e.y - a.y) < rad + (e.isLair ? 35 : 0));
   for (const e of targets) {
    hitTotal += damageWildTarget(e, boostedAtk * (s.power || 1.45), element, a);
    applyWildStatus(e, s, a);
   }
   if (s.knockback) pushWildMonsters(a.x, a.y, s.knockback, rad);
   addRing(a.x, a.y, '#ff9a42', rad, 0.65);
   addFloat('⚔ CUỒNG NỘ!', a.x, a.y - 96, '#ffd26e');
  } else if (s.kind === 'whirlwind') {
   // Caster-attached 360-degree spinning blade storm!
   hazards.push({
    kind: 'whirlwind',
    attachCaster: true,
    x: a.x,
    y: a.y,
    radius: s.radius || 140,
    life: s.duration || 2.4,
    max: s.duration || 2.4,
    interval: s.interval || 0.6,
    tick: 0.02,
    caster: a,
    skill: s,
    element,
    color
   });
   addRing(a.x, a.y, color, s.radius || 140, 0.48);
  } else if (s.kind === 'volley') {
   // Fanning 5-arrow cone spread!
   const count = s.count || 5, spread = s.spread || 0.9, len = s.range || 310;
   const hitsByTarget = new Map();
   for (let i = 0; i < count; i++) {
    const frac = count > 1 ? (i / (count - 1) - 0.5) : 0;
    const ang = aimAng + frac * spread;
    const ex = a.x + Math.cos(ang) * len, ey = a.y + Math.sin(ang) * len;
    beams.push({ kind: 'pierce', x1: a.x, y1: a.y - 22, x2: ex, y2: ey - 22, color, life: 0.34, max: 0.34 });
    const rayTargets = aliveTargets().filter(e => distToSeg(e.x, e.y, a.x, a.y, ex, ey) < 42 + (e.isLair ? 34 : 0));
    for (const e of rayTargets) {
     const prevHits = hitsByTarget.get(e) || 0;
     if (prevHits >= 2) continue;
     hitsByTarget.set(e, prevHits + 1);
     const scale = prevHits === 0 ? 1 : 0.28;
     hitTotal += damageWildTarget(e, effAtk * s.power * scale, element, a);
     applyWildStatus(e, s, a);
    }
   }
   addRing(a.x + Math.cos(aimAng) * 95, a.y + Math.sin(aimAng) * 95, color, 88, 0.42);
  } else if (s.kind === 'taunt') {
   // Tank fortress taunt: forces nearby monsters to focus this Tank + massive shield + thorns reflection!
   const dur = s.duration || 5.5, rad = s.radius || 280;
   a.taunt = Math.max(a.taunt || 0, dur);
   a.thorns = Math.max(a.thorns || 0, s.thorns || 0.45);
   a.thornsTime = Math.max(a.thornsTime || 0, dur + 0.5);
   a.shield = Math.round(a.shield + a.maxHp * (s.shieldRatio || 0.32));
   a.shieldTime = Math.max(a.shieldTime, 9);
   for (const m of monsters) {
    if (m.hp <= 0) continue;
    if (Math.hypot(m.x - a.x, m.y - a.y) < rad) {
     m.alerted = 12;
     applyWildStatus(m, s, a);
    }
   }
   if (s.knockback) pushWildMonsters(a.x, a.y, s.knockback, 165);
   addRing(a.x, a.y, '#8ab5c9', rad, 0.72);
   addFloat('🛡 KHIÊU KHÍCH!', a.x, a.y - 96, '#a7d9ef');
  } else if (s.kind === 'bless') {
   // Support team-wide offensive/defensive blessing + optional enemy shred or freeze!
   const dur = s.duration || 5.5;
   squad.filter(p => p.hp > 0).forEach(p => {
    if (s.atkBonus) { p.atkBuff = Math.max(p.atkBuff || 0, s.atkBonus); p.atkBuffTime = Math.max(p.atkBuffTime || 0, dur); }
    if (s.critBonus) { p.critBuff = Math.max(p.critBuff || 0, s.critBonus); p.critBuffTime = Math.max(p.critBuffTime || 0, dur); }
    if (s.haste) p.haste = Math.max(p.haste, s.haste);
    if (s.shieldRatio) { p.shield = Math.round(p.shield + p.maxHp * s.shieldRatio); p.shieldTime = Math.max(p.shieldTime, 8); }
   });
   if (s.shredNear) {
    const e = nearestHostile(a, s.shredNear);
    if (e && !e.isLair) {
     e.shred = Math.max(e.shred || 0, 5);
     beams.push({ kind: 'snare', x1: a.x, y1: a.y - 24, x2: e.x, y2: e.y - 20, color: '#ff9a52', life: 0.4, max: 0.4 });
     addFloat('PHÁ GIÁP!', e.x, e.y - 90, '#ffae6e');
    }
   }
   if (s.freezeNear) {
    const e = nearestHostile(a, s.freezeNear);
    if (e && !e.isLair) {
     e.freeze = Math.max(e.freeze || 0, s.freeze || 1.6);
     e.vfxStatusElement = element;
     beams.push({ kind: 'pierce', x1: a.x, y1: a.y - 24, x2: e.x, y2: e.y - 20, color: '#9eddf2', life: 0.36, max: 0.36 });
    }
   }
   addRing(a.x, a.y, '#f5d878', 180, 0.65);
   addFloat('✦ CHÚC PHÚC!', a.x, a.y - 96, '#ffe694');
  } else if (s.kind === 'sanctuary') {
   // Support ground sanctuary: instant heal + persistent friendly ground zone pulsing heal & buffs!
   if (s.healInstant) squad.forEach(p => healSquad(p, p.maxHp * s.healInstant));
   hazards.push({
    kind: 'sanctuary',
    x: a.x,
    y: a.y,
    radius: s.radius || 180,
    life: s.duration || 5,
    max: s.duration || 5,
    interval: s.interval || 0.85,
    tick: 0.42,
    caster: a,
    skill: s,
    element,
    color
   });
   addRing(a.x, a.y, '#88df8c', s.radius || 180, 0.72);
   addFloat('✚ THÁNH ĐỊA!', a.x, a.y - 96, '#9cf09e');
  } else if (s.kind === 'aegis') {
   // Support grand ultimate buff: big shield + heal + ATK/Haste + optional AoE freeze or pushback!
   const dur = s.duration || 7;
   squad.filter(p => p.hp > 0).forEach(p => {
    if (s.healInstant) healSquad(p, p.maxHp * s.healInstant);
    if (s.shieldRatio) { p.shield = Math.round(p.shield + p.maxHp * s.shieldRatio); p.shieldTime = Math.max(p.shieldTime, dur + 2); }
    if (s.atkBonus) { p.atkBuff = Math.max(p.atkBuff || 0, s.atkBonus); p.atkBuffTime = Math.max(p.atkBuffTime || 0, dur); }
    if (s.haste) p.haste = Math.max(p.haste, s.haste);
   });
   if (s.freezeRadius) {
    for (const m of monsters) {
     if (m.hp > 0 && Math.hypot(m.x - a.x, m.y - a.y) < s.freezeRadius) {
      m.freeze = Math.max(m.freeze || 0, s.freeze || 2.5);
      m.vfxStatusElement = element;
     }
    }
   }
   if (s.knockback) pushWildMonsters(a.x, a.y, s.knockback, 195);
   addRing(a.x, a.y, '#f2c96b', s.freezeRadius || 215, 0.85);
   addFloat('★ HỘ MỆNH!', a.x, a.y - 102, '#fff0b2');
  } else if (s.kind === 'heal') {
   squad.forEach(p => { healSquad(p, p.maxHp * s.power); if (s.shield) { p.shield = Math.round(p.shield + s.shield); p.shieldTime = 9; } });
   addRing(a.x, a.y, color, 185, 0.75);
  } else if (s.kind === 'self') {
   healSquad(a, a.maxHp * 0.24); a.shield += 55; a.shieldTime = 9;
   if (s.knockback) pushWildMonsters(a.x, a.y, s.knockback, 165);
   addRing(a.x, a.y, color, 145, 0.7);
  } else if (s.kind === 'barrier') {
   squad.filter(p => p.hp > 0).forEach(p => { p.shield = Math.round(p.shield + s.power); p.shieldTime = 9; });
   if (s.slow) monsters.filter(m => m.hp > 0 && Math.hypot(m.x - a.x, m.y - a.y) < 260).forEach(m => m.slow = Math.max(m.slow, s.slow));
   if (s.knockback) pushWildMonsters(a.x, a.y, s.knockback, 175);
   addRing(a.x, a.y, color, 180, 0.75);
  } else if (s.kind === 'haste') {
   squad.forEach(p => { p.haste = 7; healSquad(p, p.maxHp * 0.12); });
   addRing(a.x, a.y, color, 165, 0.75);
  } else if (s.kind === 'dash') {
   // Physically dash forward toward WASD / target / facing direction — strictly respecting buildings & built plots!
   const ang = (memberIdx === 0 && (kdx || kdy)) ? Math.atan2(kdy, kdx) : aimAng;
   const sx = a.x, sy = a.y, dist = s.dist || 135;
   const ux = Math.cos(ang), uy = Math.sin(ang), seg = dist / 16;
   let nx = sx, ny = sy;
   for (let step = 1; step <= 16; step++) {
    const tx = nx + ux * seg;
    const ty = ny + uy * seg;
    if (walkable(tx, ty, true)) { nx = tx; ny = ty; }
    else if (walkable(tx, ny, true)) nx = tx;
    else if (walkable(nx, ty, true)) ny = ty;
    else break;
   }
   a.x = nx; a.y = ny; a.flip = Math.cos(ang) < 0;
   if (ag) { ag.x = nx; ag.y = ny; ag.path = []; ag.goal = null; ag.flip = a.flip; }
   beams.push({ kind: 'dash', x1: sx, y1: sy - 22, x2: nx, y2: ny - 22, color, life: 0.42, max: 0.42, id: a.id, flip: a.flip });
   const targets = aliveTargets().filter(e => distToSeg(e.x, e.y, sx, sy, nx, ny) < 62 + (e.isLair ? 38 : 0));
   for (const e of targets) {
    hitTotal += damageWildTarget(e, effAtk * s.power, element, a);
    applyWildStatus(e, s, a);
    if ((s.knockback || s.freeze) && !e.isLair) CombatVFX.launch(e, 0.78, e.x >= nx ? 1 : -1);
   }
   if (s.knockback) pushWildMonsters(nx, ny, s.knockback, 140);
   if (s.drainRatio && hitTotal > 0) healSquad(a, hitTotal * s.drainRatio);
   addRing(nx, ny, color, 78, 0.42);
  } else if (s.kind === 'pierce') {
   // Fast piercing elemental lance/beam straight through a line of enemies!
   const len = s.range || 320;
   const ex = a.x + Math.cos(aimAng) * len, ey = a.y + Math.sin(aimAng) * len;
   beams.push({ kind: 'pierce', x1: a.x, y1: a.y - 24, x2: ex, y2: ey - 24, color, life: 0.36, max: 0.36 });
   const targets = aliveTargets().filter(e => distToSeg(e.x, e.y, a.x, a.y, ex, ey) < 52 + (e.isLair ? 36 : 0));
   for (const e of targets) {
    hitTotal += damageWildTarget(e, effAtk * s.power, element, a);
    applyWildStatus(e, s, a);
   }
   addRing(aim.x, aim.y, color, 65, 0.4);
  } else if (s.kind === 'snare') {
   // Pull nearby enemies inward to target cluster and root/stun them!
   const rad = s.radius || 165;
   const targets = aliveTargets().filter(e => Math.hypot(e.x - aim.x, e.y - aim.y) < rad + (e.isLair ? 35 : 0));
   for (const e of targets) {
    if (!e.isLair) {
     beams.push({ kind: 'snare', x1: e.x, y1: e.y - 14, x2: aim.x, y2: aim.y - 14, color, life: 0.45, max: 0.45 });
     CombatVFX.launch(e, 1.05, e.x >= aim.x ? 1 : -1);
    }
    hitTotal += damageWildTarget(e, effAtk * s.power, element, a);
    applyWildStatus(e, s, a);
   }
   pullWildMonsters(aim.x, aim.y, 72, rad);
   addRing(aim.x, aim.y, color, rad, 0.65);
  } else if (s.kind === 'chain') {
   // Zigzag lightning arc bouncing from monster to monster!
   const targets = aliveTargets().filter(t => Math.hypot(t.x - a.x, t.y - a.y) < 420).sort((b, c) => Math.hypot(b.x - a.x, b.y - a.y) - Math.hypot(c.x - a.x, c.y - a.y)).slice(0, s.chainCount || 4);
   let px = a.x, py = a.y - 26;
   for (const e of targets) {
    beams.push({ kind: 'chain', x1: px, y1: py, x2: e.x, y2: e.y - 24, color, life: 0.38, max: 0.38 });
    px = e.x; py = e.y - 24;
    hitTotal += damageWildTarget(e, effAtk * s.power, element, a);
    applyWildStatus(e, s, a);
   }
   if (targets[0]) addRing(targets[0].x, targets[0].y, color, 70, 0.4);
  } else if (s.kind === 'zone' || s.kind === 'vortex') {
   // Persistent ground hazard zone OR spinning pulling vortex!
   hazards.push({
    kind: s.kind,
    x: aim.x,
    y: aim.y,
    radius: s.radius || 165,
    life: s.duration || 4,
    max: s.duration || 4,
    interval: s.interval || 0.65,
    tick: 0.05,
    caster: a,
    skill: s,
    element,
    color
   });
   addRing(aim.x, aim.y, color, s.radius || 165, 0.55);
  } else if (s.kind === 'meteor') {
   // Delayed dramatic impact reticle -> huge shockwave + stun + screen shake!
   hazards.push({
    kind: 'meteor',
    x: aim.x,
    y: aim.y,
    radius: s.radius || 190,
    life: s.delay || 0.72,
    max: s.delay || 0.72,
    caster: a,
    skill: s,
    element,
    color
   });
  } else if (s.kind === 'barrage') {
   // 5 rapid sequential sky-to-ground strikes on enemies in range!
   hazards.push({
    kind: 'barrage',
    x: aim.x,
    y: aim.y,
    radius: s.radius || 85,
    remaining: s.strikes || 5,
    interval: s.interval || 0.22,
    tick: 0.01,
    life: (s.strikes || 5) * (s.interval || 0.22) + 0.1,
    max: (s.strikes || 5) * (s.interval || 0.22) + 0.1,
    caster: a,
    skill: s,
    element,
    color
   });
  } else {
   // Focused burst / drain
   hitTotal += damageWildTarget(target, effAtk * s.power, element, a);
   applyWildStatus(target, s, a);
   if (s.kind === 'drain' || s.drainRatio) healSquad(a, hitTotal * (s.drainRatio || 0.55));
   addRing(target.x, target.y, color, 75, 0.5);
  }
  CombatVFX.cast(a, aim, s);
  return true;
 }

 function updateHazards(dt) {
  const next = [];
  for (const h of hazards) {
   h.life -= dt;
   const cAtk = h.caster ? h.caster.atk * (1 + (h.caster.atkBuffTime > 0 ? (h.caster.atkBuff || 0) : 0)) : 20;
   if (h.kind === 'whirlwind') {
    if (h.caster && h.caster.hp > 0) { h.x = h.caster.x; h.y = h.caster.y; }
    else continue;
    h.tick -= dt;
    if (h.tick <= 0) {
     h.tick = h.interval;
     const hits = aliveTargets().filter(e => Math.hypot(e.x - h.x, e.y - h.y) < h.radius + (e.isLair ? 36 : 0));
     let dealt = 0;
     for (const e of hits) {
      dealt += damageWildTarget(e, cAtk * h.skill.power, h.element, h.caster);
      applyWildStatus(e, h.skill, h.caster);
      if (h.skill.freeze && !e.isLair) CombatVFX.launch(e, 0.56, e.x >= h.x ? 1 : -1);
     }
     if (h.skill.drainRatio && dealt > 0) healSquad(h.caster, dealt * h.skill.drainRatio);
     CombatVFX.dustBurst(h.x, h.y, 4, 70);
     addRing(h.x, h.y, h.color, h.radius, 0.28);
    }
    if (h.life > 0) next.push(h);
   } else if (h.kind === 'sanctuary') {
    h.tick -= dt;
    if (h.tick <= 0) {
     h.tick = h.interval;
     for (const p of squad) {
      if (p.hp > 0 && Math.hypot(p.x - h.x, p.y - h.y) <= h.radius + 20) {
       if (h.skill.healTick) healSquad(p, p.maxHp * h.skill.healTick);
       if (h.skill.atkBonus) { p.atkBuff = Math.max(p.atkBuff || 0, h.skill.atkBonus); p.atkBuffTime = Math.max(p.atkBuffTime || 0, 1.5); }
       if (h.skill.defBonus) { p.defBuff = Math.max(p.defBuff || 0, h.skill.defBonus); p.defBuffTime = Math.max(p.defBuffTime || 0, 1.5); }
      }
     }
     if (h.skill.slow) {
      for (const m of monsters) {
       if (m.hp > 0 && Math.hypot(m.x - h.x, m.y - h.y) <= h.radius) m.slow = Math.max(m.slow, h.skill.slow);
      }
     }
     addRing(h.x, h.y, '#8ce696', h.radius * 0.78, 0.36);
    }
    if (h.life > 0) next.push(h);
   } else if (h.kind === 'zone' || h.kind === 'vortex') {
    if (h.kind === 'vortex') pullWildMonsters(h.x, h.y, 115 * dt, h.radius);
    h.tick -= dt;
    if (h.tick <= 0) {
     h.tick = h.interval;
     const hits = aliveTargets().filter(e => Math.hypot(e.x - h.x, e.y - h.y) < h.radius + (e.isLair ? 35 : 0));
     let dealt = 0;
     for (const e of hits) {
      dealt += damageWildTarget(e, cAtk * h.skill.power, h.element, h.caster);
      applyWildStatus(e, h.skill, h.caster);
     }
     if (h.skill.drainRatio && dealt > 0) healSquad(h.caster, dealt * h.skill.drainRatio);
     addRing(h.x, h.y, h.color, h.radius * 0.72, 0.35);
    }
    if (h.life > 0) next.push(h);
   } else if (h.kind === 'meteor') {
    if (h.life <= 0) {
     const isRanged = h.caster && h.caster.basicRange > 120;
     if (isRanged) {
      CombatVFX.fireBlast(h.x, h.y, h.radius);
      beams.push({ kind: 'meteorHit', x1: h.x - 45, y1: h.y - 260, x2: h.x, y2: h.y, color: h.color, life: 0.32, max: 0.32 });
     } else {
      CombatVFX.groundSlam(h.x, h.y, h.element, h.radius, { heavy: true });
     }
     addRing(h.x, h.y, h.color, h.radius, 0.75);
     const hits = aliveTargets().filter(e => Math.hypot(e.x - h.x, e.y - h.y) < h.radius + (e.isLair ? 40 : 0));
     for (const e of hits) {
      damageWildTarget(e, cAtk * h.skill.power, h.element, h.caster);
      applyWildStatus(e, h.skill, h.caster);
      if (!e.isLair) CombatVFX.launch(e, 1.25, e.x >= h.x ? 1 : -1);
     }
     if (h.skill.partyShieldRatio) {
      squad.filter(p => p.hp > 0).forEach(p => { p.shield = Math.round(p.shield + p.maxHp * h.skill.partyShieldRatio); p.shieldTime = Math.max(p.shieldTime, 9); });
     }
     if (h.skill.knockback) pushWildMonsters(h.x, h.y, h.skill.knockback, h.radius);
    } else next.push(h);
   } else if (h.kind === 'barrage') {
    h.tick -= dt;
    if (h.tick <= 0 && h.remaining > 0) {
     h.tick = h.interval;
     h.remaining--;
     const pool = aliveTargets().filter(e => Math.hypot(e.x - h.x, e.y - h.y) < 340);
     const pick = pool.length ? pool[h.remaining % pool.length] : null;
     const sx = pick ? pick.x : h.x + Math.cos(h.remaining * 2.1) * 65;
     const sy = pick ? pick.y : h.y + Math.sin(h.remaining * 2.1) * 45;
     beams.push({ kind: 'barrage', x1: sx + (h.remaining % 2 ? 22 : -22), y1: sy - 190, x2: sx, y2: sy - 10, color: h.color, life: 0.28, max: 0.28 });
     addRing(sx, sy, h.color, h.radius, 0.36);
     CombatVFX.dustBurst(sx, sy, 5, 78);
     const hits = aliveTargets().filter(e => Math.hypot(e.x - sx, e.y - sy) < h.radius + (e.isLair ? 35 : 0));
     for (const e of hits) {
      damageWildTarget(e, cAtk * h.skill.power, h.element, h.caster);
      applyWildStatus(e, h.skill, h.caster);
      if (!e.isLair) CombatVFX.launch(e, 0.52, e.x >= sx ? 1 : -1);
     }
     if (h.skill.healParty) squad.forEach(p => healSquad(p, p.maxHp * h.skill.healParty));
    }
    if (h.remaining > 0 && h.life > 0) next.push(h);
   }
  }
  hazards = next;
  beams = beams.filter(b => (b.life -= dt) > 0);
 }

 function basicWild(a, target, windBonus) {
  if (a.attackCD > 0 || target.hp <= 0 || target.dead || a.hp <= 0) return;
  a.attackCD = 0.88 / (windBonus ? 1.08 : 1) / (a.haste > 0 ? 1.35 : 1);
  a.anim = 0.38;
  a.flip = target.x < a.x;
  const ag = CampAI.getAgent ? CampAI.getAgent(a.id) : null;
  if (ag) { ag.combatAnim = Math.max(ag.combatAnim || 0, a.anim); ag.flip = a.flip; }
  CombatVFX.attack(a, target);
  const effAtk = a.atk * (1 + (a.atkBuffTime > 0 ? (a.atkBuff || 0) : 0));
  const critChance = (a.c.element === 'lightning' ? 0.2 : 0) + (a.critBuffTime > 0 ? (a.critBuff || 0) : 0);
  const crit = critChance > 0 && Math.random() < critChance;
  const hit = damageWildTarget(target, effAtk * (crit ? 2 : 1), a.c.element, a);
  if (a.c.element === 'shadow') healSquad(a, hit * 0.12);
  if (a.c.element === 'ice' && !target.isLair) target.slow = Math.max(target.slow, 1);
 }

 function retreatToCampfire() {
  const leaderId = squad[0]?.id || 'hero';
  const leaderAgent = CampAI.getAgent ? CampAI.getAgent(leaderId) : null;
  const fallenReg = leaderAgent ? regionAt(leaderAgent.x, leaderAgent.y) : null;
  if (leaderAgent) {
   leaderAgent.x = CX + 55;
   leaderAgent.y = CY + 80;
   leaderAgent.path = [];
   leaderAgent.goal = null;
  }
  for (let i = 0; i < squad.length; i++) {
   const a = squad[i];
   a.hp = Math.round(a.maxHp * 0.65);
   a.shield = 0;
   a.cd = [0, 0, 0];
   const ag = CampAI.getAgent ? CampAI.getAgent(a.id) : null;
   if (ag && i > 0) {
    ag.x = CX + (i === 1 ? -48 : 96);
    ag.y = CY + 88;
    ag.path = [];
   }
  }
  focusTarget = null;
  state.survival.sanity = Math.max(15, state.survival.sanity - 15);
  save();
  const hint = fallenReg && fallenReg.stageId > 0
   ? `${fallenReg.name} đề xuất LV.${fallenReg.recLevel}+ — hãy farm quái rìa bãi để lên cấp, nâng cấp tướng hoặc chiêu mộ chiến binh SR/SSR!`
   : 'Nâng cấp chiến binh, chiêu mộ tướng mạnh hoặc thu hoạch buff trước khi tiến sâu hơn.';
  toast(`Đội đã rút về lửa trại hồi sức! ${hint}`);
 }

 function isEngaged() {
  const p = CampAI.playerPosition();
  if (!p) return false;
  if (!isInSafeCamp(p.x, p.y)) return true;
  return monsters.some(m => m.hp > 0 && Math.hypot(m.x - p.x, m.y - p.y) < 320);
 }

 function updateWild(dt) {
  if (battle || page !== 'home' || $('#modalRoot')?.firstElementChild) return;
  initWild(false);
  syncSquadStats();
  wildClock += dt;

  // Sync squad positions with CampAI agents
  const heroPos = CampAI.playerPosition();
  if (heroPos) revealAround(heroPos.x, heroPos.y, W.visionRadius || 255);
  const elements = new Set(squad.map(a => a.c.element));
  const windBonus = elements.has('wind'), waterBonus = elements.has('water');

  for (const a of squad) {
   const ag = CampAI.getAgent ? CampAI.getAgent(a.id) : null;
   if (ag) { a.x = ag.x; a.y = ag.y; a.moving = ag.moving; if (a.anim <= 0) a.flip = ag.flip; }
   a.cd = a.cd.map(v => Math.max(0, v - dt));
   a.attackCD = Math.max(0, a.attackCD - dt);
   a.anim = Math.max(0, a.anim - dt);
   a.haste = Math.max(0, a.haste - dt);
   a.atkBuffTime = Math.max(0, (a.atkBuffTime || 0) - dt);
   if (a.atkBuffTime <= 0) a.atkBuff = 0;
   a.critBuffTime = Math.max(0, (a.critBuffTime || 0) - dt);
   if (a.critBuffTime <= 0) a.critBuff = 0;
   a.defBuffTime = Math.max(0, (a.defBuffTime || 0) - dt);
   if (a.defBuffTime <= 0) a.defBuff = 0;
   a.taunt = Math.max(0, (a.taunt || 0) - dt);
   a.thornsTime = Math.max(0, (a.thornsTime || 0) - dt);
   if (a.thornsTime <= 0) a.thorns = 0;
   a.vfxFlash = Math.max(0, (a.vfxFlash || 0) - dt);
   a.shieldTime -= dt;
   if (a.shieldTime <= 0) a.shield = 0;

   // Heal near central campfire or liberated outpost
   const safeHeal = isInSafeLight(a.x, a.y);
   if (safeHeal) {
    if (a.hp <= 0) a.hp = Math.round(a.maxHp * 0.35);
    if (a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.14 * dt);
   } else if (waterBonus && a.hp > 0 && a.hp < a.maxHp) {
    a.regenCarry = (a.regenCarry || 0) + dt;
    if (a.regenCarry >= 1) { healSquad(a, 1); a.regenCarry -= 1; }
   }
  }

  // Squad auto-attacks; main hero (i=0) uses J/K/L manually, followers (i>0) auto-cast all 3 role skills smartly!
  for (let i = 0; i < squad.length; i++) {
   const a = squad[i];
   if (a.hp <= 0) continue;
   const target = nearestHostile(a, 340);
   if (target) {
    const reach = a.basicRange + (target.isLair ? 42 : 0);
    if (Math.hypot(target.x - a.x, target.y - a.y) <= reach) {
     basicWild(a, target, windBonus);
     const ag = CampAI.getAgent ? CampAI.getAgent(a.id) : null;
     if (ag) { ag.combatAnim = a.anim; ag.flip = a.flip; }
    }
   }
   // Followers (i > 0) automatically cast their 3 skills according to role whenever off cooldown!
   if (i > 0) {
    const anyHurt = squad.some(p => p.hp > 0 && p.hp < p.maxHp * 0.84);
    const lowHurt = squad.some(p => p.hp > 0 && p.hp < p.maxHp * 0.68);
    for (let k = 0; k < 3; k++) {
     if (a.cd[k] > 0.05) continue;
     const sk = getSkills(a.c)?.[k];
     if (!sk || typeof sk !== 'object') continue;
     if (sk.kind === 'sanctuary') {
      if (anyHurt || (target && (sk.atkBonus || sk.defBonus))) { castWild(i, k, true); break; }
      continue;
     }
     if (sk.kind === 'bless') {
      if (target || anyHurt) { castWild(i, k, true); break; }
      continue;
     }
     if (sk.kind === 'aegis') {
      if (lowHurt || (target && Math.hypot(target.x - a.x, target.y - a.y) < 300)) { castWild(i, k, true); break; }
      continue;
     }
     if (sk.kind === 'taunt') {
      if (target && Math.hypot(target.x - a.x, target.y - a.y) < 280) { castWild(i, k, true); break; }
      continue;
     }
     if (sk.kind === 'frenzy' || sk.kind === 'whirlwind') {
      if (target && Math.hypot(target.x - a.x, target.y - a.y) < 210) { castWild(i, k, true); break; }
      continue;
     }
     if (!target) continue;
     const skillRange = Math.max(a.basicRange + 65, 250) + (target.isLair ? 40 : 0);
     if (Math.hypot(target.x - a.x, target.y - a.y) <= skillRange) {
      castWild(i, k, true);
      break;
     }
    }
   }
  }

  // Respawn slain road monsters while their region's lair is still active (farmable core loop!)
  if (respawnQueue.length) {
   const keep = [];
   for (const q of respawnQueue) {
    const lair = lairs.find(l => l.regionId === q.regionId && !l.dead && l.hp > 0);
    if (!lair) continue;
    q.timer -= dt;
    if (q.timer > 0) { keep.push(q); continue; }
    const reg = W.regions.find(r => r.id === q.regionId);
    const rm = reg?.roamers?.[q.roamerIdx];
    if (!rm) continue;
    if (heroPos && Math.hypot(heroPos.x - rm.x, heroPos.y - rm.y) < 240) {
     q.timer = 2.5; // Wait until player steps back slightly so monsters don't pop on top of them
     keep.push(q);
     continue;
    }
    const nm = makeMonster(rm.id, rm.x, rm.y, reg, { ...rm, roamerIdx: q.roamerIdx });
    monsters.push(nm);
    addRing(nm.x, nm.y, '#8c4b62', 56, 0.5);
   }
   respawnQueue = keep;
  }

  // Update Lairs (reinforcement spawns)
  for (const l of lairs) {
   if (l.dead || l.hp <= 0) continue;
   l.vfxFlash = Math.max(0, (l.vfxFlash || 0) - dt);
   if (!heroPos || Math.hypot(heroPos.x - l.x, heroPos.y - l.y) > 580) continue;
   const aliveInReg = monsters.filter(m => m.regionId === l.regionId && m.hp > 0).length;
   if (aliveInReg < (l.maxAlive || 5)) {
    l.spawnTimer -= dt;
    if (l.spawnTimer <= 0) {
     l.spawnTimer = l.spawnInterval || 15;
     const reg = W.regions.find(r => r.id === l.regionId);
     const pick = l.spawnPool[Math.floor(Math.random() * l.spawnPool.length)];
     const ang = Math.random() * Math.PI * 2;
     const sx = l.x + Math.cos(ang) * 62, sy = l.y + Math.sin(ang) * 48;
     const m = makeMonster(pick, walkable(sx, sy, false) ? sx : l.x, walkable(sx, sy, false) ? sy : l.y + 45, reg, { tier: 'inner', level: Math.max(1, (l.level || 4) - 1) });
     m.alerted = 12;
     monsters.push(m);
     addRing(m.x, m.y, '#a4546d', 64, 0.55);
    }
   }
  }

  // Update Roaming Monsters
  for (const m of monsters) {
   if (m.hp <= 0) continue;
   m.anim = Math.max(0, m.anim - dt);
   m.attackCD = Math.max(0, m.attackCD - dt);
   m.slow = Math.max(0, m.slow - dt);
   m.freeze = Math.max(0, m.freeze - dt);
   m.shred = Math.max(0, (m.shred || 0) - dt);
   m.vfxFlash = Math.max(0, (m.vfxFlash || 0) - dt);
   m.alerted = Math.max(0, (m.alerted || 0) - dt);
   m.moving = false;
   if (m.burn > 0) {
    m.burn -= dt; m.burnTick -= dt;
    if (m.burnTick <= 0) { damageWildTarget(m, m.burnPower, 'fire'); m.burnTick = 0.85; }
   }
   if (m.hp <= 0 || m.freeze > 0) continue;

   // Boss & Elite telegraphed AoE slam
   if (m.warning > 0) {
    m.warning -= dt;
    if (m.warning <= 0) {
     const rad = m.boss ? 145 : 115;
     const multSlam = m.boss ? 1.75 : 1.45;
     CombatVFX.groundSlam(m.x, m.y, m.c?.element || 'earth', rad, { heavy: m.boss });
     addRing(m.x, m.y, '#c96245', rad, 0.55);
     squad.filter(a => a.hp > 0 && Math.hypot(a.x - m.x, a.y - m.y) < rad).forEach(a => {
      hurtSquad(a, m.atk * multSlam, m);
      CombatVFX.launch(a, m.boss ? 1.05 : 0.78, a.x >= m.x ? 1 : -1);
     });
    }
    continue;
   }

   const aliveParty = squad.filter(a => a.hp > 0 && !isInSafeCamp(a.x, a.y));
   const taunters = aliveParty.filter(a => a.taunt > 0 && Math.hypot(a.x - m.x, a.y - m.y) < 340);
   const targetPool = taunters.length ? taunters : aliveParty;
   const target = targetPool.sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0];
   const distToTarget = target ? Math.hypot(target.x - m.x, target.y - m.y) : Infinity;
   const distFromHome = Math.hypot(m.x - m.homeX, m.y - m.homeY);
   const aggroDist = m.alerted > 0 ? 440 : 235;

   if (target && distToTarget < aggroDist && distFromHome < 400) {
    m.flip = target.x < m.x;
    if (m.boss || m.elite) {
     m.bossCD -= dt;
     if (m.bossCD <= 0 && distToTarget < (m.boss ? 170 : 125)) {
      m.warning = 1.15;
      m.bossCD = m.boss ? 7.2 : 8.5;
      CombatVFX.leapSlam(m, 1.15, m.boss ? 62 : 46, { dir: target.x >= m.x ? 1 : -1, element: m.c?.element || 'earth' });
      continue;
     }
    }
    if (distToTarget > 62) {
     const sp = m.speed * (m.slow > 0 ? 0.5 : 1) * dt;
     const nx = m.x + (target.x - m.x) / distToTarget * sp;
     const ny = m.y + (target.y - m.y) / distToTarget * sp;
     if (!isInSafeCamp(nx, ny) && walkable(nx, ny, false)) { m.x = nx; m.y = ny; m.moving = true; }
     else if (!isInSafeCamp(nx, m.y) && walkable(nx, m.y, false)) { m.x = nx; m.moving = true; }
     else if (!isInSafeCamp(m.x, ny) && walkable(m.x, ny, false)) { m.y = ny; m.moving = true; }
    } else if (m.attackCD <= 0) {
     CombatVFX.swing(m, 'melee', target.x >= m.x ? 1 : -1);
     hurtSquad(target, m.atk, m);
     m.attackCD = m.boss ? 1.55 : m.elite ? 1.38 : 1.32;
     m.anim = 0.4;
    }
   } else if (distFromHome > 70) {
    // Return toward home patrol zone
    const sp = m.speed * 0.72 * dt;
    const nx = m.x + (m.homeX - m.x) / distFromHome * sp;
    const ny = m.y + (m.homeY - m.y) / distFromHome * sp;
    if (walkable(nx, ny, false)) { m.x = nx; m.y = ny; m.moving = true; m.flip = m.homeX < m.x; }
   } else {
    // Gentle patrol around home
    m.patrolWait -= dt;
    if (m.patrolWait <= 0) {
     m.patrolAngle += 1.4 + (m.uid % 3) * 0.4;
     m.patrolWait = 2.6;
    }
    const px = m.homeX + Math.cos(m.patrolAngle) * 44;
    const py = m.homeY + Math.sin(m.patrolAngle) * 32;
    const pd = Math.hypot(px - m.x, py - m.y);
    if (pd > 6) {
     const sp = m.speed * 0.35 * dt;
     const nx = m.x + (px - m.x) / pd * sp, ny = m.y + (py - m.y) / pd * sp;
     if (walkable(nx, ny, false) && !isInSafeCamp(nx, ny)) { m.x = nx; m.y = ny; m.moving = true; m.flip = px < m.x; }
    }
   }
  }

  // Cleanup old dead monsters
  updateHazards(dt);
  monsters = monsters.filter(m => m.hp > 0 || (wildClock - m.deadAt) < 0.8);
  floats = floats.filter(f => { f.y -= 26 * dt; return (f.life -= dt) > 0; });
  rings = rings.filter(r => (r.life -= dt) > 0);

  // If hero falls in the wild -> retreat safely to central campfire
  const hero = squad[0];
  if (hero && hero.hp <= 0) {
   retreatToCampfire();
  }
 }

 // --- Picking helpers ---
 function pickHostile(p) {
  for (const m of monsters) {
   if (m.hp <= 0 || !isVisibleNow(m.x, m.y)) continue;
   if (Math.hypot(m.x - p.x, m.y - 36 - p.y) < 44 || Math.hypot(m.x - p.x, m.y - p.y) < 34) return m;
  }
  for (const l of lairs) {
   if (l.dead || l.hp <= 0 || !isVisibleNow(l.x, l.y)) continue;
   if (Math.hypot(l.x - p.x, l.y - 32 - p.y) < 76) return l;
  }
  return null;
 }

 function pickPlot(p) {
  if (!buildingsOn()) return null;
  for (const pl of allPlots()) {
   const reg = W.regions.find(r => r.id === pl.regionId);
   if (!reg || !isRegionUnlocked(reg)) continue;
   if (Math.hypot(pl.x - p.x, pl.y - 20 - p.y) < 62) return pl;
  }
  return null;
 }

 function setFocusTarget(t) { focusTarget = t; }

 // --- Camera controls ---
 function toggle() {
  settlement = false;
  overview = !overview;
  const b = $('#worldOverview');
  if (b) {
   const l = b.querySelector('[data-world-label]');
   if (l) l.textContent = overview ? 'Theo người' : 'Toàn cảnh';
   else b.textContent = overview ? 'Theo nhân vật' : 'Toàn bản đồ';
   b.classList.toggle('active', overview);
  }
 }

 function follow() {
  settlement = false;
  if (overview) toggle();
 }

 function showVillage() {
  settlement = true;
  overview = false;
  const b = $('#worldOverview');
  if (b) {
   const l = b.querySelector('[data-world-label]');
   if (l) l.textContent = 'Toàn cảnh';
   else b.textContent = 'Toàn bản đồ';
   b.classList.remove('active');
  }
 }

 function backHome() {
  if (!CampAI.controlled()) { CampAI.select(typeof activeTeamIds === 'function' ? activeTeamIds()[0] : 'hero'); refreshHomeController(); }
  focusTarget = null;
  follow();
  CampAI.clickMove({ x: CX + 55, y: CY + 80 });
  canvas?.focus();
  toast('Đang dẫn đội quay về đống lửa trại trung tâm.');
 }

 function update(dt) {
  if (battle || page !== 'home') return;
  updateWild(dt);
  const p = CampAI.playerPosition();
  const x = p ? p.x : CX, y = p ? p.y - 25 : CY, s = Math.min(1, dt * 4.5);
  camX += (x - camX) * s;
  camY += (y - camY) * s;
 }

 function view(width, height) {
  if (settlement) {
   const v = window.AMBIENCE_CONFIG.village, reserve = v.uiReserve || 0, scale = Math.min((width - reserve) / v.frame[0], height / v.frame[1]), hw = width / (2 * scale), hh = height / (2 * scale);
   return { x: Math.max(hw, Math.min(W.width - hw, v.camera[0] + reserve / (2 * scale))), y: Math.max(hh, Math.min(W.height - hh, v.camera[1])), scale };
  }
  if (overview) {
   const scale = Math.min(width / W.width, height / W.height) * 0.98;
   return { x: W.width / 2, y: W.height / 2, scale };
  }
  const scale = Math.max(0.68, width / W.width, height / 1020, height / W.height), hw = width / (2 * scale), hh = height / (2 * scale);
  return { x: Math.max(hw, Math.min(W.width - hw, camX)), y: Math.max(hh, Math.min(W.height - hh, camY)), scale };
 }

 function zone(x, y) {
  return regionAt(x, y)?.name || 'Đường mòn trong rừng';
 }

 function activeForageNodes() {
  const day = typeof state !== 'undefined' ? state.day : 1;
  const foraged = typeof state !== 'undefined' && state.foraged ? state.foraged : {};
  const list = [];
  for (const r of W.regions) {
   if (!Array.isArray(r.forage)) continue;
   for (const n of r.forage) {
    if (foraged[n.id] !== day && (isRegionUnlocked(r) || isVisibleNow(n.x, n.y))) {
     list.push({ ...n, regionId: r.id, regionName: r.name });
    }
   }
  }
  return list;
 }

 function pickForage(p) {
  return activeForageNodes().find(n => Math.hypot(n.x - p.x, n.y - p.y) < 42) || null;
 }

 function pickLockedRegion() { return null; }

 // --- Drawing ---
 function drawForageNode(n, time, idx) {
  const bob = Math.sin(time * 2.8 + idx * 1.4) * 2.5;
  const keys = Object.keys(n.bundle || {});
  const kind = keys.includes('gems') ? 'gems' : keys.includes('ore') ? 'ore' : keys.includes('food') ? 'food' : keys.includes('gold') ? 'gold' : 'wood';
  ctx.save();
  ctx.translate(n.x, n.y);
  const g = ctx.createRadialGradient(0, -8, 2, 0, -8, 28);
  g.addColorStop(0, kind === 'gems' ? '#b07bd855' : '#e6b86855');
  g.addColorStop(1, '#00000000');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, -8, 28, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14100d55';
  ctx.beginPath(); ctx.ellipse(0, 5, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(0, bob - 8);
  ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.strokeStyle = '#17110d';
  if (kind === 'wood') {
   ctx.fillStyle = '#6f4e31'; rounded(-13, -4, 24, 9, 4); ctx.fill(); ctx.stroke();
   ctx.fillStyle = '#87603e'; rounded(-9, -11, 21, 9, 4); ctx.fill(); ctx.stroke();
   ctx.fillStyle = '#c49b66'; ctx.beginPath(); ctx.arc(10, -7, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (kind === 'food') {
   ctx.fillStyle = '#d7c39a'; rounded(-5, -4, 10, 11, 3); ctx.fill(); ctx.stroke();
   ctx.fillStyle = '#a84737'; ctx.beginPath(); ctx.ellipse(0, -7, 13, 8, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
   ctx.fillStyle = '#f2dec0'; ctx.beginPath(); ctx.arc(-5, -10, 2, 0, Math.PI * 2); ctx.arc(4, -9, 1.8, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'ore') {
   ctx.fillStyle = '#64696d'; ctx.beginPath(); ctx.moveTo(-12, 6); ctx.lineTo(-9, -9); ctx.lineTo(2, -13); ctx.lineTo(13, -3); ctx.lineTo(10, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
   ctx.fillStyle = '#9ea6a8'; ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(2, -11); ctx.lineTo(6, -3); ctx.lineTo(-2, 1); ctx.closePath(); ctx.fill();
  } else if (kind === 'gems') {
   ctx.fillStyle = '#8c4c7e'; ctx.beginPath(); ctx.moveTo(-8, 7); ctx.lineTo(-4, -14); ctx.lineTo(5, -11); ctx.lineTo(9, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
   ctx.fillStyle = '#d98cc4'; ctx.beginPath(); ctx.moveTo(-3, -10); ctx.lineTo(2, -8); ctx.lineTo(1, 2); ctx.closePath(); ctx.fill();
  } else {
   ctx.fillStyle = '#7e5a36'; ctx.beginPath(); ctx.ellipse(0, 0, 11, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
   ctx.fillStyle = '#cfa04b'; ctx.fillRect(-5, -11, 10, 4); ctx.strokeRect(-5, -11, 10, 4);
  }
  ctx.restore();
  if (!overview) labelAt('✦ ' + n.label, n.x, n.y + 18, '#f1dfb5', '#241b14e0');
 }

 function drawEmptyPlot(pl, time) {
  const pulse = 0.65 + Math.sin(time * 3 + pl.x) * 0.25;
  ctx.save();
  ctx.translate(pl.x, pl.y);
  // Hand-drawn staked building foundation
  ctx.fillStyle = `rgba(218, 174, 96, ${(0.14 * pulse).toFixed(2)})`;
  ctx.strokeStyle = '#d4a65a';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([8, 6]);
  rounded(-56, -34, 112, 58, 10);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  // 4 wooden corner stakes with ink outlines
  ctx.fillStyle = '#785434';
  ctx.strokeStyle = '#15100c';
  ctx.lineWidth = 2;
  for (const [sx, sy] of [[-52, -30], [52, -30], [-52, 20], [52, 20]]) {
   rounded(sx - 4, sy - 11, 8, 16, 2);
   ctx.fill(); ctx.stroke();
  }
  // Hammer emblem in center
  ctx.fillStyle = '#f2d9a0';
  ctx.font = '700 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚒', 0, 2);
  ctx.restore();
  if (!overview) labelAt('⚒ Xây công trình', pl.x, pl.y + 36, '#f6dca0', '#2b1e12ee');
 }

 function drawBuiltPlot(pl, built) {
  const im = images['building-' + built.type];
  const cfg = typeof BUILD_TYPES !== 'undefined' ? BUILD_TYPES[built.type] : null;
  ctx.save();
  // Soft warm glow around frontier structure
  const g = ctx.createRadialGradient(pl.x, pl.y - 25, 10, pl.x, pl.y - 20, built.type === 'guard' ? 145 : 100);
  g.addColorStop(0, '#f2a94e38');
  g.addColorStop(1, '#00000000');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(pl.x, pl.y - 20, built.type === 'guard' ? 145 : 100, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#120d0a50';
  ctx.beginPath(); ctx.ellipse(pl.x, pl.y + 10, 62, 18, 0, 0, Math.PI * 2); ctx.fill();
  if (im?.complete && im.naturalWidth) {
   const w = built.type === 'guard' ? 140 : 168;
   const h = w * im.naturalHeight / im.naturalWidth;
   ctx.drawImage(im, pl.x - w / 2, pl.y + 24 - h, w, h);
  }
  ctx.restore();
  labelAt(cfg ? cfg.name : built.type, pl.x, pl.y + 34, '#f0d8a2', '#211812eb');
  if (built.pending > 0) labelAt('✧ ' + built.pending + ' lượt', pl.x, pl.y - 125, '#f6dca6', '#2c1e12f0');
 }

 function drawLair(l, time) {
  if (l.dead || l.hp <= 0) return;
  const pulse = 0.6 + 0.4 * Math.sin(time * 3.5 + l.stageId);
  ctx.save();
  // Sinister crimson-violet aura beneath the lair
  const g = ctx.createRadialGradient(l.x, l.y - 22, 12, l.x, l.y - 22, 125);
  g.addColorStop(0, `rgba(178, 52, 62, ${(0.28 * pulse).toFixed(2)})`);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(l.x, l.y - 22, 125, 0, Math.PI * 2); ctx.fill();

  if (focusTarget === l) {
   ctx.strokeStyle = '#df6a4f';
   ctx.lineWidth = 3;
   ctx.setLineDash([8, 5]);
   ctx.beginPath(); ctx.ellipse(l.x, l.y + 4, 82, 28, 0, 0, Math.PI * 2); ctx.stroke();
   ctx.setLineDash([]);
  }

  ctx.fillStyle = '#120c0c66';
  ctx.beginPath(); ctx.ellipse(l.x, l.y + 8, 76, 22, 0, 0, Math.PI * 2); ctx.fill();

  const im = images.lair;
  if (im?.complete && im.naturalWidth) {
   const w = 178, h = w * im.naturalHeight / im.naturalWidth;
   if (l.vfxFlash > 0) ctx.filter = 'brightness(1.75) sepia(0.4)';
   ctx.drawImage(im, l.x - w / 2, l.y + 18 - h, w, h);
   ctx.filter = 'none';
  }
  ctx.restore();

  // HP bar + level-tagged label above lair
  const barY = l.y - 108;
  const avgLv = typeof squadAverageLevel === 'function' ? squadAverageLevel() : 1;
  const lvCol = (l.level || 4) <= avgLv ? '#a6e391' : (l.level || 4) <= avgLv + 2 ? '#f6d48a' : '#f47b67';
  ctx.fillStyle = '#160f0de0';
  ctx.strokeStyle = '#120c0a';
  ctx.lineWidth = 2;
  rounded(l.x - 58, barY, 116, 10, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c4463d';
  rounded(l.x - 56, barY + 2, 112 * Math.max(0, l.hp / l.maxHp), 6, 3); ctx.fill();
  labelAt(`☠ ${l.name} · LV.${l.level || 4} · ${Math.ceil(l.hp)}/${l.maxHp}`, l.x, barY - 14, lvCol, '#281312ee');
 }

 function drawMonster(m, time) {
  const pose = CombatVFX.pose ? CombatVFX.pose(m) : null;
  const zAlt = pose?.z || 0;
  if (m.hp <= 0) {
   const opacity = Math.max(0, 1 - (wildClock - m.deadAt) / 0.7);
   if (opacity <= 0) return;
   drawSprite(m.id, 1, m.x, m.y, m.boss ? 120 : 90, m.flip, opacity, pose);
   return;
  }
  const size = m.boss ? 132 : m.elite ? 106 : 86;
  const shadowScale = Math.max(0.4, 1 - zAlt / 155);
  ctx.fillStyle = `rgba(18, 13, 10, ${(0.34 * shadowScale).toFixed(2)})`;
  ctx.beginPath(); ctx.ellipse(m.x + (pose?.ox || 0) * 0.4, m.y + 4, size * 0.24 * shadowScale, size * 0.08 * shadowScale, 0, 0, Math.PI * 2); ctx.fill();
  if (focusTarget === m) {
   ctx.strokeStyle = '#e06c4f';
   ctx.lineWidth = 2.5;
   ctx.beginPath(); ctx.ellipse(m.x, m.y + 4, 28, 10, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (m.warning > 0) {
   const rad = m.boss ? 145 : 115;
   ctx.fillStyle = '#9e382e38'; ctx.strokeStyle = '#df8057'; ctx.lineWidth = 3;
   ctx.beginPath(); ctx.arc(m.x, m.y, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
   ctx.strokeStyle = '#f6cc8d';
   ctx.beginPath(); ctx.arc(m.x, m.y, rad * (1 - m.warning / 1.15), 0, Math.PI * 2); ctx.stroke();
  }
  if (m.freeze > 0) {
   ctx.fillStyle = (EL[m.vfxStatusElement || 'ice']?.color || '#b6e6ff') + '55';
   ctx.beginPath(); ctx.ellipse(m.x + (pose?.ox || 0), m.y - 20 - zAlt, 34, 28, 0, 0, Math.PI * 2); ctx.fill();
  }
  const frame = pose?.frame != null ? pose.frame : m.anim > 0 ? (m.anim > 0.2 ? 4 : 5) : m.moving ? 2 + Math.floor(time * 8) % 2 : Math.floor(time * 2) % 2;
  const walkBob = (m.moving && zAlt <= 0.5) ? Math.abs(Math.sin(time * 18)) * 2 : 0;
  drawSprite(m.id, frame, m.x, m.y - walkBob, size, m.flip, 1, pose);
  CombatVFX.entity(m, size, pose);

  const y = m.y - size * 0.85 - zAlt;
  ctx.fillStyle = '#18120ed0';
  rounded(m.x - 28, y, 56, 5, 2); ctx.fill();
  ctx.fillStyle = m.boss ? '#df8a3c' : m.elite ? '#c95c48' : '#b85042';
  rounded(m.x - 28, y, 56 * Math.max(0, m.hp / m.maxHp), 5, 2); ctx.fill();
  const avgLv = typeof squadAverageLevel === 'function' ? squadAverageLevel() : 1;
  const mlv = m.level || 1;
  const lvColor = mlv <= avgLv ? '#a6e391' : mlv <= avgLv + 2 ? '#f5cf7a' : '#f2725e';
  const tag = m.boss ? `THỦ LĨNH · LV.${mlv}` : m.elite ? `TINH ANH · LV.${mlv}` : `LV.${mlv}`;
  ctx.font = m.boss || m.elite ? '700 10.5px Segoe UI' : '700 9.5px Segoe UI';
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#140d0a'; ctx.lineWidth = 3;
  ctx.strokeText(tag, m.x, y - 5);
  ctx.fillStyle = lvColor;
  ctx.fillText(tag, m.x, y - 5);
 }

 // ==========================================================================
 // CRISP PROCEDURAL DON'T STARVE TOGETHER TERRAIN & HAND-DRAWN INK PROPS
 // Zero stretched raster blur: vector biomes, 1:1 grain tiles, bold-ink props
 // ==========================================================================
 let terrainReady = false;
 let turfPatterns = null;
 let terrainGeom = null;
 let worldProps = [];
 let minimapBaseCanvas = null;

 function dstRng(seed) {
  let a = seed >>> 0;
  return function () {
   a |= 0; a = (a + 0x6D2B79F5) | 0;
   let t = Math.imul(a ^ (a >>> 15), 1 | a);
   t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
   return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
 }

 function makeTurfPattern(baseColor, drawDetails) {
  const c = document.createElement('canvas');
  c.width = 192; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = baseColor;
  g.fillRect(0, 0, 192, 192);
  drawDetails(g);
  return ctx.createPattern(c, 'repeat');
 }

 function organicPolyPath(pts) {
  const p = new Path2D();
  if (!pts.length) return p;
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
  p.closePath();
  return p;
 }

 function buildFeatheredEdge(points, axis, amp, seed) {
  const rnd = dstRng(seed);
  const out = [];
  for (let i = 0; i < points.length; i++) {
   const [x, y] = points[i];
   out.push([x, y]);
   if (i < points.length - 1) {
    const [nx, ny] = points[i + 1];
    const steps = 4;
    for (let s = 1; s < steps; s++) {
     const t = s / steps;
     const mx = x + (nx - x) * t;
     const my = y + (ny - y) * t;
     const jitter = (rnd() - 0.5) * amp;
     if (axis === 'x') out.push([mx + jitter, my + (rnd() - 0.5) * 14]);
     else out.push([mx + (rnd() - 0.5) * 18, my + jitter]);
    }
   }
  }
  return out;
 }

 function ensureTerrain() {
  if (terrainReady || !ctx) return;
  terrainReady = true;

  // 1. Crisp 1:1 native-resolution tileable turf patterns
  const pr = dstRng(104729);
  turfPatterns = {
   olive: makeTurfPattern('#595c2c', g => {
    for (let i = 0; i < 42; i++) {
     const x = pr() * 192, y = pr() * 192;
     g.fillStyle = pr() > 0.5 ? '#4c5024' : '#686b35';
     g.beginPath(); g.ellipse(x, y, 8 + pr() * 16, 4 + pr() * 7, 0, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = '#333718'; g.lineWidth = 1.4;
    for (let i = 0; i < 24; i++) {
     const x = pr() * 184 + 4, y = pr() * 184 + 4;
     g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y - 5); g.moveTo(x + 2, y); g.lineTo(x + 4, y - 4); g.stroke();
    }
   }),
   snow: makeTurfPattern('#dcebf2', g => {
    // Subtle seamless snow grain & tiny twigs (large snowdrifts are drawn non-repeating in drawTerrain)
    for (let i = 0; i < 18; i++) {
     const x = pr() * 192, y = pr() * 192;
     g.fillStyle = pr() > 0.5 ? '#d0e2ec' : '#e6f2f7';
     g.beginPath(); g.arc(x, y, 2 + pr() * 4, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#3a2a1e';
    for (let i = 0; i < 4; i++) {
     const x = 14 + pr() * 164, y = 14 + pr() * 164;
     g.fillRect(x, y, 3 + pr() * 3, 1.8);
    }
   }),
   mud: makeTurfPattern('#3d281c', g => {
    for (let i = 0; i < 34; i++) {
     const x = pr() * 192, y = pr() * 192;
     g.fillStyle = pr() > 0.5 ? '#2f1e14' : '#4a3223';
     g.beginPath(); g.ellipse(x, y, 10 + pr() * 20, 5 + pr() * 8, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#1b110b';
    for (let i = 0; i < 20; i++) {
     g.beginPath(); g.arc(pr() * 192, pr() * 192, 1.2 + pr() * 1.6, 0, Math.PI * 2); g.fill();
    }
   }),
   slate: makeTurfPattern('#4c4d50', g => {
    for (let i = 0; i < 24; i++) {
     const x = pr() * 192, y = pr() * 192;
     g.fillStyle = pr() > 0.5 ? '#5c5e62' : '#3d3e42';
     g.beginPath(); g.ellipse(x, y, 12 + pr() * 18, 6 + pr() * 9, (pr() - 0.5) * 0.3, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = '#252427'; g.lineWidth = 1.4;
    for (let i = 0; i < 12; i++) {
     const x = pr() * 180 + 6, y = pr() * 180 + 6;
     g.beginPath(); g.moveTo(x, y); g.lineTo(x + 9, y + 3); g.lineTo(x + 15, y - 2); g.stroke();
    }
   }),
   earth: makeTurfPattern('#75623d', g => {
    for (let i = 0; i < 30; i++) {
     const x = pr() * 192, y = pr() * 192;
     g.fillStyle = pr() > 0.5 ? '#665432' : '#857048';
     g.beginPath(); g.ellipse(x, y, 9 + pr() * 15, 4 + pr() * 6, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#382c1a';
    for (let i = 0; i < 18; i++) g.fillRect(pr() * 190, pr() * 190, 2.5, 2);
   })
  };

  // 2. Organic biome polygons with feathered DST edges
  const northEdge = buildFeatheredEdge([
   [0, 1340], [420, 1460], [880, 1520], [1340, 1480], [1680, 1530],
   [2000, 1465], [2320, 1525], [2620, 1420], [2880, 1260], [3120, 960],
   [3420, 740], [3740, 620], [4000, 580]
  ], 'y', 56, 2011);
  const northPoly = [[0, 0], [4000, 0], ...northEdge.slice().reverse()];

  const eastEdge = buildFeatheredEdge([
   [4000, 560], [3620, 620], [3260, 740], [2920, 920], [2680, 1220],
   [2520, 1540], [2475, 1840], [2460, 2120], [2540, 2460], [2720, 2820],
   [3060, 3140], [3520, 3320], [4000, 3400]
  ], 'x', 64, 3037);
  const eastPoly = [...eastEdge, [4000, 3400], [4000, 560]];

  const southEdge = buildFeatheredEdge([
   [0, 2720], [460, 2680], [920, 2610], [1360, 2560], [1690, 2505],
   [2000, 2535], [2310, 2505], [2640, 2600], [3080, 2760], [3560, 3040], [4000, 3260]
  ], 'y', 54, 4051);
  const southPoly = [...southEdge, [4000, 4000], [0, 4000]];

  // Central village organic clearing (two layered blobs: outer meadow moss + inner warm earth)
  const rng = dstRng(5077);
  const blob = (cx, cy, rx, ry, n, wob) => {
   const pts = [];
   for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 1 + Math.sin(a * 5 + cx) * wob + (rng() - 0.5) * wob * 1.4;
    pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]);
   }
   return pts;
  };
  const villageOuter = blob(CX, CY, 520, 485, 42, 0.06);
  const villageInner = blob(CX, CY + 10, 335, 305, 36, 0.07);

  // Savanna / ochre patches in West & transitions
  const ochrePatches = [
   blob(780, 1680, 240, 155, 22, 0.14),
   blob(1120, 2260, 270, 170, 24, 0.13),
   blob(440, 2120, 220, 160, 20, 0.14),
   blob(1460, 1820, 145, 95, 18, 0.12),
   blob(2680, 2480, 195, 115, 20, 0.14)
  ];

  // Snowdrift curved shadow ribbons across North biome
  const snowDrifts = [];
  for (let i = 0; i < 42; i++) {
   const x = 180 + rng() * 3200;
   const y = 110 + rng() * 1340;
   if (x > 2820 && y > 820) continue;
   snowDrifts.push({ x, y, w: 95 + rng() * 140, h: 16 + rng() * 16, flip: rng() > 0.5 });
  }

  // Cracked slate islands in South biome
  const slateIslands = [];
  for (let i = 0; i < 24; i++) {
   const x = 220 + rng() * 3300;
   const y = 2640 + rng() * 1220;
   slateIslands.push(blob(x, y, 70 + rng() * 90, 42 + rng() * 55, 14, 0.16));
  }

  // Dark purple bog ponds in East biome (main obstacle pond + 2 small scenic pools)
  const ponds = [
   { cx: 3420, cy: 1290, rx: 375, ry: 255, pts: blob(3420, 1290, 380, 255, 34, 0.11), main: true },
   { cx: 3175, cy: 2305, rx: 105, ry: 68, pts: blob(3175, 2305, 105, 68, 20, 0.13), main: false },
   { cx: 3530, cy: 1745, rx: 86, ry: 54, pts: blob(3530, 1745, 86, 54, 18, 0.14), main: false }
  ];

  // Smooth gently-winding organic DST dirt trails (4 cardinal roads)
  const makeRoadPath = (pts) => {
   const p = new Path2D();
   p.moveTo(pts[0][0], pts[0][1]);
   for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    p.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
   }
   const last = pts[pts.length - 1];
   p.lineTo(last[0], last[1]);
   return p;
  };
  const roadPaths = [
   makeRoadPath([[CX, CY - 55], [CX - 18, 1620], [CX + 22, 1180], [CX - 14, 780], [CX, 390]]),
   makeRoadPath([[CX + 55, CY], [2420, CY + 16], [2860, CY - 22], [3240, CY + 14], [3570, CY]]),
   makeRoadPath([[CX - 55, CY], [1580, CY - 16], [1160, CY + 20], [780, CY - 14], [430, CY]]),
   makeRoadPath([[CX, CY + 55], [CX + 18, 2380], [CX - 20, 2820], [CX + 14, 3220], [CX, 3610]])
  ];

  // Subtle organic flat stepping stones flush along the village plaza & road edges (never blocky dominoes!)
  const stones = [];
  for (let i = 0; i < 64; i++) {
   const a = (i / 64) * Math.PI * 2 + (rng() - 0.5) * 0.1;
   const r = 105 + rng() * 210;
   stones.push({
    x: CX + Math.cos(a) * r,
    y: CY + 8 + Math.sin(a) * r * 0.9,
    rx: 7 + rng() * 9,
    ry: 4 + rng() * 5,
    ang: (rng() - 0.5) * 0.7,
    fill: rng() > 0.5 ? '#847f6e' : '#6f6c5e'
   });
  }
  const addTrailPebbles = (x0, y0, x1, y1, count) => {
   for (let i = 0; i < count; i++) {
    const t = 0.08 + (i / count) * 0.88;
    const bx = x0 + (x1 - x0) * t + (rng() - 0.5) * 58;
    const by = y0 + (y1 - y0) * t + (rng() - 0.5) * 58;
    stones.push({
     x: bx, y: by,
     rx: 5 + rng() * 8,
     ry: 3.5 + rng() * 4.5,
     ang: (rng() - 0.5) * 0.9,
     fill: rng() > 0.45 ? '#807a67' : '#65604f'
    });
   }
  };
  addTrailPebbles(CX, CY - 90, CX, 420, 26);
  addTrailPebbles(CX + 90, CY, 3540, CY, 26);
  addTrailPebbles(CX - 90, CY, 460, CY, 26);
  addTrailPebbles(CX, CY + 90, CX, 3580, 26);

  terrainGeom = {
   northPath: organicPolyPath(northPoly),
   eastPath: organicPolyPath(eastPoly),
   southPath: organicPolyPath(southPoly),
   villageOuterPath: organicPolyPath(villageOuter),
   villageInnerPath: organicPolyPath(villageInner),
   ochrePaths: ochrePatches.map(pts => ({ path: organicPolyPath(pts), bx: pts[0][0], by: pts[0][1] })),
   slatePaths: slateIslands.map(pts => ({ path: organicPolyPath(pts), bx: pts[0][0], by: pts[0][1] })),
   snowDrifts,
   ponds: ponds.map(p => ({ ...p, path: organicPolyPath(p.pts) })),
   roadPaths,
   stones
  };

  // 3. Deterministic bold-ink upright props (trees, hollow logs, boulders, ruin pillars, reeds, bushes)
  generateWorldProps();
  // 4. Pre-bake crisp minimap terrain base
  buildMinimapBase();
 }

 function biomeAt(x, y) {
  if (Math.hypot(x - CX, y - CY) < 500) return 'village';
  if (x > 2500 && y > 620 && y < 3320) return 'east';
  if (y < 1490) return 'north';
  if (y > 2530) return 'south';
  return 'west';
 }

 function isPropSpotClear(x, y, pad = 64) {
  if (x < 110 || y < 110 || x > W.width - 110 || y > W.height - 110) return false;
  // Keep central village plaza & buildings clean
  if (Math.hypot(x - CX, y - CY) < 435) return false;
  // Keep the 4 main cardinal roads open and readable
  if (Math.abs(x - CX) < 92 && y > 320 && y < 3680) return false;
  if (Math.abs(y - CY) < 92 && x > 320 && x < 3680) return false;
  // Keep bog pond interior clear (shoreline props placed separately)
  if (x > 2945 && x < 3885 && y > 955 && y < 1630) return false;
  if (Math.hypot(x - 3175, y - 2305) < 130 || Math.hypot(x - 3530, y - 1745) < 110) return false;
  // Keep lairs, outposts, plots, forage nodes clear
  for (const r of W.regions) {
   if (r.lair && Math.hypot(x - r.lair.x, y - r.lair.y) < 155) return false;
   if (r.outpost && Math.hypot(x - r.outpost[0], y - r.outpost[1]) < 120) return false;
   for (const pl of (r.plots || [])) if (Math.hypot(x - pl.x, y - pl.y) < 115) return false;
   for (const f of (r.forage || [])) if (Math.hypot(x - f.x, y - f.y) < 75) return false;
  }
  for (const p of worldProps) {
   if (Math.hypot(x - p.x, y - p.y) < pad) return false;
  }
  return true;
 }

 function generateWorldProps() {
  worldProps = [];
  const rnd = dstRng(99371);

  const tryAdd = (kind, x, y, pad, extra = {}) => {
   if (!isPropSpotClear(x, y, pad)) return false;
   worldProps.push({ kind, x, y, scale: 0.86 + rnd() * 0.34, flip: rnd() > 0.5, variant: Math.floor(rnd() * 3), seed: rnd() * 10, ...extra });
   return true;
  };

  // Ring of charming DST village border trees & logs outside the clearing
  for (let i = 0; i < 28; i++) {
   const a = (i / 28) * Math.PI * 2 + (rnd() - 0.5) * 0.16;
   const dist = 485 + rnd() * 140;
   const x = CX + Math.cos(a) * dist, y = CY + Math.sin(a) * dist;
   const b = biomeAt(x, y);
   const kind = b === 'north' ? 'snowPine' : b === 'east' ? 'marshTree' : b === 'south' ? 'ruinPillar' : (rnd() > 0.25 ? 'woodTree' : 'fallenLog');
   tryAdd(kind, x, y, 78);
  }

  // Shoreline marsh trees & spiky reeds around the main dark-purple bog pond
  for (let i = 0; i < 22; i++) {
   const a = (i / 22) * Math.PI * 2 + (rnd() - 0.5) * 0.14;
   const x = 3420 + Math.cos(a) * (410 + rnd() * 48);
   const y = 1290 + Math.sin(a) * (280 + rnd() * 38);
   if (x < 3920 && y > 130 && y < 3880) {
    worldProps.push({ kind: i % 2 === 0 ? 'marshTree' : 'reeds', x, y, scale: 0.85 + rnd() * 0.3, flip: rnd() > 0.5, variant: i % 3, seed: rnd() * 10 });
   }
  }

  // Scatter biome props sparsely across the entire 4000x4000 world (wide, breathable DST layout!)
  const biomeBudgets = [
   { name: 'north', x0: 140, x1: 3180, y0: 140, y1: 1460, count: 82 },
   { name: 'east', x0: 2540, x1: 3860, y0: 680, y1: 3260, count: 72 },
   { name: 'west', x0: 140, x1: 1480, y0: 1460, y1: 2620, count: 64 },
   { name: 'south', x0: 140, x1: 3760, y0: 2560, y1: 3860, count: 78 }
  ];
  for (const reg of biomeBudgets) {
   let placed = 0, tries = 0;
   while (placed < reg.count && tries < reg.count * 6) {
    tries++;
    const x = reg.x0 + rnd() * (reg.x1 - reg.x0);
    const y = reg.y0 + rnd() * (reg.y1 - reg.y0);
    const r = rnd();
    let kind = 'woodTree', pad = 92;
    if (reg.name === 'north') {
     kind = r < 0.54 ? 'snowPine' : r < 0.72 ? 'fallenLog' : r < 0.86 ? 'boulder' : 'bush';
     pad = kind === 'snowPine' ? 96 : 82;
    } else if (reg.name === 'east') {
     kind = r < 0.48 ? 'marshTree' : r < 0.68 ? 'reeds' : r < 0.86 ? 'fallenLog' : 'boulder';
     pad = kind === 'marshTree' ? 92 : 76;
    } else if (reg.name === 'west') {
     kind = r < 0.46 ? 'woodTree' : r < 0.68 ? 'boulder' : r < 0.84 ? 'fallenLog' : 'bush';
     pad = kind === 'woodTree' ? 105 : 82;
    } else {
     kind = r < 0.40 ? 'ruinPillar' : r < 0.66 ? 'boulder' : r < 0.84 ? 'marshTree' : 'fallenLog';
     pad = 96;
    }
    if (tryAdd(kind, x, y, pad, { snow: reg.name === 'north' })) placed++;
   }
  }
 }

 function drawProp(p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const s = p.scale;
  ctx.scale(p.flip ? -s : s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Soft ground shadow
  ctx.fillStyle = 'rgba(14, 10, 8, 0.32)';
  const sw = p.kind === 'fallenLog' ? 42 : p.kind === 'reeds' ? 18 : 30;
  ctx.beginPath(); ctx.ellipse(0, 3, sw, sw * 0.34, 0, 0, Math.PI * 2); ctx.fill();

  if (p.kind === 'snowPine') {
   // Exact Klei DST Snowy Evergreen Pine from reference image!
   ctx.fillStyle = '#4e3623'; ctx.strokeStyle = '#141110'; ctx.lineWidth = 2.8;
   ctx.fillRect(-6, -18, 12, 20); ctx.strokeRect(-6, -18, 12, 20);
   const tiers = [
    { y: -16, w: 34, h: 34 },
    { y: -40, w: 28, h: 32 },
    { y: -62, w: 21, h: 30 }
   ];
   for (const t of tiers) {
    // Dark evergreen underside
    ctx.fillStyle = '#263a38';
    ctx.beginPath();
    ctx.moveTo(0, t.y - t.h);
    ctx.lineTo(t.w, t.y + 2);
    ctx.lineTo(t.w * 0.45, t.y - 4);
    ctx.lineTo(t.w * 0.15, t.y + 6);
    ctx.lineTo(-t.w * 0.15, t.y - 2);
    ctx.lineTo(-t.w * 0.5, t.y + 5);
    ctx.lineTo(-t.w, t.y + 1);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Crisp layered snow blanket draped over upper tier
    ctx.fillStyle = '#dcecf3';
    ctx.beginPath();
    ctx.moveTo(0, t.y - t.h);
    ctx.lineTo(t.w * 0.86, t.y - 6);
    ctx.lineTo(t.w * 0.38, t.y - 12);
    ctx.lineTo(t.w * 0.08, t.y - 4);
    ctx.lineTo(-t.w * 0.32, t.y - 13);
    ctx.lineTo(-t.w * 0.84, t.y - 6);
    ctx.closePath();
    ctx.fill();
    // Subtle pale blue snow shadow on right slope
    ctx.fillStyle = '#b4cedb';
    ctx.beginPath();
    ctx.moveTo(0, t.y - t.h);
    ctx.lineTo(t.w * 0.84, t.y - 6);
    ctx.lineTo(t.w * 0.25, t.y - 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
   }
  } else if (p.kind === 'marshTree') {
   // Exact Klei DST Gnarled Spiky Dead Bog Tree!
   ctx.strokeStyle = '#141110'; ctx.lineWidth = 2.8;
   ctx.fillStyle = '#5a412a';
   ctx.beginPath();
   ctx.moveTo(-16, 4); ctx.lineTo(-8, -6); ctx.lineTo(-9, -36);
   ctx.lineTo(-26, -54); ctx.lineTo(-19, -58); ctx.lineTo(-7, -45);
   ctx.lineTo(-4, -74); ctx.lineTo(2, -76); ctx.lineTo(3, -52);
   ctx.lineTo(22, -68); ctx.lineTo(25, -62); ctx.lineTo(9, -43);
   ctx.lineTo(26, -34); ctx.lineTo(24, -29); ctx.lineTo(8, -32);
   ctx.lineTo(9, -6); ctx.lineTo(18, 4); ctx.lineTo(5, 1); ctx.lineTo(-2, 5); ctx.lineTo(-6, 0);
   ctx.closePath();
   ctx.fill();
   // Dark bark shadow strip
   ctx.fillStyle = '#362417';
   ctx.beginPath();
   ctx.moveTo(0, -50); ctx.lineTo(7, -34); ctx.lineTo(9, -6); ctx.lineTo(15, 2); ctx.lineTo(2, 0);
   ctx.closePath(); ctx.fill();
   ctx.stroke();
   // Hand-drawn ink bark lines
   ctx.lineWidth = 1.6;
   ctx.beginPath(); ctx.moveTo(-3, -12); ctx.lineTo(-3, -34); ctx.moveTo(2, -8); ctx.lineTo(3, -24); ctx.stroke();
  } else if (p.kind === 'woodTree') {
   // DST Autumn-Crimson / Olive Lumpy Woodland Tree (matches right side of reference image!)
   const palettes = [
    ['#8d3b2b', '#6d2a1f', '#a74c36'], // Autumn crimson
    ['#48572a', '#34401d', '#5c6e37'], // Deep olive forest
    ['#9a632b', '#76491d', '#b87a38']  // Burnt ochre birch
   ];
   const [mid, dark, hi] = palettes[p.variant % 3];
   ctx.strokeStyle = '#141110'; ctx.lineWidth = 2.8;
   // Trunk (birch-pale for crimson/ochre, dark brown for olive)
   ctx.fillStyle = p.variant === 1 ? '#4d3724' : '#b7ad9a';
   ctx.beginPath();
   ctx.moveTo(-11, 3); ctx.lineTo(-6, -38); ctx.lineTo(6, -38); ctx.lineTo(11, 3);
   ctx.closePath(); ctx.fill(); ctx.stroke();
   // Bark hatch marks
   ctx.lineWidth = 1.6;
   ctx.beginPath(); ctx.moveTo(-4, -10); ctx.lineTo(2, -10); ctx.moveTo(-2, -22); ctx.lineTo(4, -22); ctx.stroke();
   // Lumpy cloud-crown foliage
   ctx.lineWidth = 2.8;
   ctx.fillStyle = mid;
   ctx.beginPath();
   ctx.arc(-18, -48, 17, 0, Math.PI * 2);
   ctx.arc(18, -48, 17, 0, Math.PI * 2);
   ctx.arc(-12, -68, 19, 0, Math.PI * 2);
   ctx.arc(13, -67, 18, 0, Math.PI * 2);
   ctx.arc(0, -76, 20, 0, Math.PI * 2);
   ctx.fill();
   // Lower shadow lobe
   ctx.fillStyle = dark;
   ctx.beginPath(); ctx.ellipse(2, -42, 26, 12, 0, 0, Math.PI); ctx.fill();
   // Top highlight
   ctx.fillStyle = hi;
   ctx.beginPath(); ctx.arc(-6, -77, 10, 0, Math.PI * 2); ctx.fill();
   // Crisp bold exterior silhouette stroke
   ctx.beginPath();
   ctx.moveTo(-30, -40);
   ctx.quadraticCurveTo(-39, -56, -24, -66);
   ctx.quadraticCurveTo(-24, -88, -3, -95);
   ctx.quadraticCurveTo(18, -96, 26, -75);
   ctx.quadraticCurveTo(40, -60, 29, -42);
   ctx.quadraticCurveTo(14, -30, 0, -34);
   ctx.quadraticCurveTo(-16, -30, -30, -40);
   ctx.closePath(); ctx.stroke();
  } else if (p.kind === 'fallenLog') {
   // Signature Hollow Fallen Log from reference image!
   ctx.strokeStyle = '#141110'; ctx.lineWidth = 2.8;
   ctx.fillStyle = '#5c4128';
   ctx.beginPath();
   ctx.moveTo(-28, -18); ctx.lineTo(28, -22); ctx.quadraticCurveTo(36, -12, 31, 0);
   ctx.lineTo(-26, 3); ctx.closePath(); ctx.fill();
   // Lower shaded half
   ctx.fillStyle = '#3b2818';
   ctx.beginPath(); ctx.moveTo(-26, -6); ctx.lineTo(32, -8); ctx.lineTo(31, 0); ctx.lineTo(-26, 3); ctx.closePath(); ctx.fill();
   ctx.stroke();
   // Snow cap if in north biome
   if (p.snow) {
    ctx.fillStyle = '#dcecf3';
    ctx.beginPath(); ctx.moveTo(-24, -18); ctx.lineTo(26, -22); ctx.lineTo(22, -13); ctx.lineTo(-18, -11); ctx.closePath(); ctx.fill(); ctx.stroke();
   }
   // Hollow dark opening on left end
   ctx.fillStyle = '#140e0a';
   ctx.beginPath(); ctx.ellipse(-27, -7, 7, 11, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
   // Bark ink grain + twigs
   ctx.lineWidth = 1.6;
   ctx.beginPath();
   ctx.moveTo(-12, -12); ctx.lineTo(14, -14);
   ctx.moveTo(-6, -4); ctx.lineTo(20, -6);
   ctx.moveTo(14, 2); ctx.lineTo(24, 9);
   ctx.moveTo(-8, 2); ctx.lineTo(-15, 8);
   ctx.stroke();
  } else if (p.kind === 'boulder') {
   // Faceted Klei Granite Boulder
   ctx.strokeStyle = '#141110'; ctx.lineWidth = 2.8;
   ctx.fillStyle = '#73746e';
   ctx.beginPath();
   ctx.moveTo(-26, 2); ctx.lineTo(-22, -18); ctx.lineTo(-6, -30); ctx.lineTo(14, -26); ctx.lineTo(26, -10); ctx.lineTo(24, 3);
   ctx.closePath(); ctx.fill();
   ctx.fillStyle = '#535450';
   ctx.beginPath(); ctx.moveTo(4, -27); ctx.lineTo(14, -26); ctx.lineTo(26, -10); ctx.lineTo(24, 3); ctx.lineTo(2, 3); ctx.closePath(); ctx.fill();
   ctx.fillStyle = '#90918a';
   ctx.beginPath(); ctx.moveTo(-22, -18); ctx.lineTo(-6, -30); ctx.lineTo(4, -27); ctx.lineTo(-8, -14); ctx.closePath(); ctx.fill();
   ctx.stroke();
   // Internal facet lines
   ctx.lineWidth = 1.8;
   ctx.beginPath(); ctx.moveTo(-6, -30); ctx.lineTo(-8, -14); ctx.lineTo(4, -10); ctx.lineTo(2, 3); ctx.stroke();
   if (p.snow) {
    ctx.fillStyle = '#dcecf3';
    ctx.beginPath(); ctx.moveTo(-19, -19); ctx.lineTo(-6, -30); ctx.lineTo(12, -26); ctx.lineTo(2, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
   }
  } else if (p.kind === 'ruinPillar') {
   // Broken Gothic Stone Pillar for South Ruins
   ctx.strokeStyle = '#141110'; ctx.lineWidth = 2.8;
   ctx.fillStyle = '#626369';
   ctx.beginPath();
   ctx.moveTo(-16, 4); ctx.lineTo(-14, -56); ctx.lineTo(-2, -48); ctx.lineTo(12, -62); ctx.lineTo(16, 4);
   ctx.closePath(); ctx.fill();
   ctx.fillStyle = '#45464b';
   ctx.beginPath(); ctx.moveTo(2, -52); ctx.lineTo(12, -62); ctx.lineTo(16, 4); ctx.lineTo(3, 4); ctx.closePath(); ctx.fill();
   ctx.stroke();
   // Pedestal & cracks
   ctx.fillStyle = '#4e4f55';
   ctx.fillRect(-20, -4, 40, 9); ctx.strokeRect(-20, -4, 40, 9);
   ctx.lineWidth = 1.6;
   ctx.beginPath(); ctx.moveTo(-9, -32); ctx.lineTo(-2, -24); ctx.lineTo(-6, -16); ctx.stroke();
  } else if (p.kind === 'reeds') {
   // Spiky Dark Marsh Reeds
   ctx.strokeStyle = '#141110'; ctx.lineWidth = 2.2;
   const blades = [[-12, -26], [-5, -34], [2, -30], [9, -35], [14, -22]];
   for (const [bx, by] of blades) {
    ctx.fillStyle = '#4a4f25';
    ctx.beginPath(); ctx.moveTo(bx * 0.4 - 2, 2); ctx.lineTo(bx, by); ctx.lineTo(bx * 0.4 + 3, 2); ctx.closePath();
    ctx.fill(); ctx.stroke();
   }
  } else {
   // DST Bush / Grass Tuft
   ctx.strokeStyle = '#141110'; ctx.lineWidth = 2.5;
   ctx.fillStyle = p.snow ? '#465a49' : '#4a5a29';
   ctx.beginPath();
   ctx.arc(-12, -10, 12, 0, Math.PI * 2);
   ctx.arc(11, -10, 11, 0, Math.PI * 2);
   ctx.arc(0, -18, 13, 0, Math.PI * 2);
   ctx.fill(); ctx.stroke();
   if (p.snow) {
    ctx.fillStyle = '#dcecf3';
    ctx.beginPath(); ctx.arc(0, -22, 9, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
   } else if (p.variant === 0) {
    ctx.fillStyle = '#b93f32';
    ctx.beginPath(); ctx.arc(-6, -14, 3, 0, Math.PI * 2); ctx.arc(7, -11, 3, 0, Math.PI * 2); ctx.fill();
   }
  }
  ctx.restore();
 }

 function drawTerrain(v, time = 0) {
  ensureTerrain();
  if (!terrainGeom || !turfPatterns) return;
  const hw = canvasW / (2 * v.scale) + 120;
  const hh = canvasH / (2 * v.scale) + 120;
  const minX = Math.max(0, v.x - hw), maxX = Math.min(W.width, v.x + hw);
  const minY = Math.max(0, v.y - hh), maxY = Math.min(W.height, v.y + hh);

  // 1. Base Olive Woodland Turf (viewport-clipped for ultra-fast 60 FPS!)
  ctx.fillStyle = turfPatterns.olive;
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY);

  // Subtle ochre savanna patches in West & transitions
  ctx.fillStyle = '#7b6c3c';
  for (const op of terrainGeom.ochrePaths) {
   if (op.bx + 320 < minX || op.bx - 320 > maxX || op.by + 240 < minY || op.by - 240 > maxY) continue;
   ctx.fill(op.path);
  }

  // 2. South Biome: Gothic Ash-Slate Ruins (only draw if visible)
  if (maxY > 2430) {
   ctx.fillStyle = turfPatterns.slate;
   ctx.fill(terrainGeom.southPath);
   ctx.strokeStyle = 'rgba(28, 26, 30, 0.55)'; ctx.lineWidth = 4;
   ctx.stroke(terrainGeom.southPath);
   ctx.fillStyle = '#606266';
   for (const sp of terrainGeom.slatePaths) {
    if (sp.bx + 180 < minX || sp.bx - 180 > maxX || sp.by + 120 < minY || sp.by - 120 > maxY) continue;
    ctx.fill(sp.path);
   }
  }

  // 3. North Biome: Icy Snow Forest (only draw if visible)
  if (minY < 1600) {
   ctx.fillStyle = turfPatterns.snow;
   ctx.fill(terrainGeom.northPath);
   ctx.strokeStyle = 'rgba(155, 183, 199, 0.55)'; ctx.lineWidth = 4;
   ctx.stroke(terrainGeom.northPath);
   ctx.fillStyle = '#c1d8e5';
   for (const d of terrainGeom.snowDrifts) {
    if (d.x + d.w < minX || d.x - d.w > maxX || d.y + d.h < minY || d.y - d.h > maxY) continue;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, d.w, d.h, d.flip ? 0.06 : -0.06, 0, Math.PI * 2);
    ctx.fill();
   }
  }

  // 4. East Biome: Dark Chocolate Marsh Mud (only draw if visible)
  if (maxX > 2400) {
   ctx.fillStyle = turfPatterns.mud;
   ctx.fill(terrainGeom.eastPath);
   ctx.strokeStyle = 'rgba(24, 14, 9, 0.65)'; ctx.lineWidth = 4;
   ctx.stroke(terrainGeom.eastPath);

   // 5. Dark Purple Bog Ponds with chunky hand-drawn mud rim & peering eyes
   for (const p of terrainGeom.ponds) {
    if (p.cx + p.rx + 40 < minX || p.cx - p.rx - 40 > maxX || p.cy + p.ry + 40 < minY || p.cy - p.ry - 40 > maxY) continue;
    ctx.save();
    ctx.strokeStyle = '#120b09'; ctx.lineWidth = 18; ctx.lineJoin = 'round';
    ctx.stroke(p.path);
    ctx.strokeStyle = '#281811'; ctx.lineWidth = 11;
    ctx.stroke(p.path);
    ctx.fillStyle = '#3d2831';
    ctx.fill(p.path);
    ctx.strokeStyle = 'rgba(20, 10, 16, 0.45)'; ctx.lineWidth = 14;
    ctx.stroke(p.path);
    if (p.main) {
     ctx.strokeStyle = 'rgba(130, 102, 118, 0.35)'; ctx.lineWidth = 2;
     for (let i = 0; i < 4; i++) {
      const rx = p.cx - 140 + i * 95, ry = p.cy - 45 + (i % 2) * 85;
      const pulse = (Math.sin(time * 1.4 + i * 1.7) + 1) * 0.5;
      ctx.beginPath(); ctx.ellipse(rx, ry, 14 + pulse * 14, 5 + pulse * 4, 0, 0, Math.PI * 2); ctx.stroke();
     }
     ctx.fillStyle = '#d9cdd2';
     const eyes = [[p.cx - 90, p.cy - 18], [p.cx + 55, p.cy + 34], [p.cx + 125, p.cy - 45]];
     for (const [ex, ey] of eyes) {
      ctx.fillRect(ex - 4, ey, 3, 2); ctx.fillRect(ex + 3, ey, 3, 2);
     }
    }
    ctx.restore();
   }
  }

  // 6. Central Village Clearing (only draw if visible)
  if (maxX > CX - 580 && minX < CX + 580 && maxY > CY - 550 && minY < CY + 550) {
   ctx.fillStyle = turfPatterns.olive;
   ctx.fill(terrainGeom.villageOuterPath);
   ctx.fillStyle = turfPatterns.earth;
   ctx.fill(terrainGeom.villageInnerPath);
   ctx.strokeStyle = 'rgba(42, 32, 20, 0.32)'; ctx.lineWidth = 4;
   ctx.stroke(terrainGeom.villageInnerPath);
  }

  // 7. Smooth Organic Hand-Drawn DST Dirt Trails + Flush Rounded Stepping Stones
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const rp of terrainGeom.roadPaths) {
   ctx.strokeStyle = 'rgba(34, 24, 14, 0.45)'; ctx.lineWidth = 78;
   ctx.stroke(rp);
   ctx.strokeStyle = '#6c5838'; ctx.lineWidth = 66;
   ctx.stroke(rp);
   ctx.strokeStyle = '#7e6945'; ctx.lineWidth = 42;
   ctx.stroke(rp);
  }
  if (v.scale >= 0.42) {
   ctx.strokeStyle = 'rgba(26, 20, 14, 0.55)'; ctx.lineWidth = 1.6;
   for (const st of terrainGeom.stones) {
    if (st.x + 24 < minX || st.x - 24 > maxX || st.y + 24 < minY || st.y - 24 > maxY) continue;
    ctx.fillStyle = st.fill;
    ctx.beginPath();
    ctx.ellipse(st.x, st.y, st.rx, st.ry, st.ang, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
   }
  }
  ctx.restore();
 }

 function buildMinimapBase() {
  const c = document.createElement('canvas');
  c.width = 200; c.height = 200;
  const g = c.getContext('2d');
  const s = 200 / W.width;
  g.save();
  g.scale(s, s);
  g.fillStyle = '#595c2c';
  g.fillRect(0, 0, W.width, W.height);
  g.fillStyle = '#7b6c3c';
  for (const op of terrainGeom.ochrePaths) g.fill(op.path);
  g.fillStyle = '#4c4d50';
  g.fill(terrainGeom.southPath);
  g.fillStyle = '#d8e8f0';
  g.fill(terrainGeom.northPath);
  g.fillStyle = '#3d281c';
  g.fill(terrainGeom.eastPath);
  g.fillStyle = '#3e2731';
  for (const p of terrainGeom.ponds) g.fill(p.path);
  g.fillStyle = '#75623d';
  g.fill(terrainGeom.villageInnerPath);
  g.strokeStyle = '#8b7752'; g.lineWidth = 72; g.lineCap = 'round';
  for (const rp of terrainGeom.roadPaths) g.stroke(rp);
  g.restore();
  minimapBaseCanvas = c;
 }

 function collectDepthDrawables(time) {
  ensureTerrain();
  const items = [];
  const v = view(canvasW, canvasH);
  const hw = canvasW / (2 * v.scale) + 170;
  const hh = canvasH / (2 * v.scale) + 190;
  const minX = v.x - hw, maxX = v.x + hw, minY = v.y - hh, maxY = v.y + hh;

  // Frustum-culled crisp bold-ink DST world props (Y-sorted with characters!)
  for (const p of worldProps) {
   if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
   if (overview && (p.kind === 'bush' || p.kind === 'reeds')) continue;
   items.push({ y: p.y, draw: () => drawProp(p) });
  }

  // Outposts on cleared regions
  for (const r of W.regions) {
   if (r.stageId > 0 && isRegionUnlocked(r) && r.outpost) {
    const [ox, oy] = r.outpost;
    items.push({
     y: oy + 6,
     draw: () => {
      const g = ctx.createRadialGradient(ox, oy - 35, 6, ox, oy - 25, 130);
      g.addColorStop(0, '#f2a94e4c'); g.addColorStop(1, '#00000000');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ox, oy - 25, 130, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#14100d48'; ctx.beginPath(); ctx.ellipse(ox, oy + 6, 30, 11, 0, 0, Math.PI * 2); ctx.fill();
      const im = images.outpost;
      if (im?.complete && im.naturalWidth) {
       const w = 94, h = w * im.naturalHeight / im.naturalWidth;
       ctx.drawImage(im, ox - w / 2, oy + 10 - h, w, h);
      }
      labelAt('⚑ Tiền đồn · ' + r.name, ox, oy + 28, '#f2d89f', '#241b14eb');
     }
    });
   }
  }
  // Buildable plots & built frontier structures
  if (buildingsOn()) {
   for (const pl of allPlots()) {
    const reg = W.regions.find(r => r.id === pl.regionId);
    if (!reg || !isRegionUnlocked(reg)) continue;
    const built = typeof state !== 'undefined' && state.builtPlots ? state.builtPlots[pl.id] : null;
    items.push({
     y: pl.y + (built ? 18 : -10),
     draw: () => built ? drawBuiltPlot(pl, built) : drawEmptyPlot(pl, time)
    });
   }
  }
  // Active monster lairs (drawn under fog if unexplored, visible when explored/near)
  for (const l of lairs) {
   if (l.dead || l.hp <= 0) continue;
   if (!isExplored(l.x, l.y) && !isVisibleNow(l.x, l.y)) continue;
   items.push({ y: l.y + 12, draw: () => drawLair(l, time) });
  }
  // Active roaming monsters (only drawn when within live vision)
  for (const m of monsters) {
   if (!isVisibleNow(m.x, m.y)) continue;
   items.push({ y: m.y, draw: () => drawMonster(m, time) });
  }
  return items;
 }

 function drawPreEntityOverlay(time = 0) {
  // Subtle safe-village border stones/glow
  const camp = W.regions[0];
  ctx.save();
  ctx.strokeStyle = 'rgba(226, 178, 102, 0.22)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  ctx.arc(camp.center[0], camp.center[1], W.safeRadius || 410, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Persistent skill hazards on ground (zones, spinning vortices, sanctuary runes, whirlwind blades, meteor reticles)
  for (const h of hazards) {
   ctx.save();
   if (h.kind === 'zone') {
    const fade = Math.min(1, h.life / 0.6);
    ctx.globalAlpha = 0.9 * fade;
    // Scorched ink ground crater + glowing ember rim
    ctx.fillStyle = '#1b0f0a70';
    ctx.beginPath(); ctx.ellipse(h.x, h.y - 4, h.radius * 1.03, h.radius * 0.56, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = h.color + '30';
    ctx.strokeStyle = '#140c08'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(h.x, h.y - 6, h.radius, h.radius * 0.54, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = h.color; ctx.lineWidth = 2.6; ctx.stroke();
    // Pulsing magma inner wave
    const pulse = 0.35 + 0.55 * ((time * 1.6) % 1);
    ctx.strokeStyle = '#ffd278'; ctx.lineWidth = 2; ctx.globalAlpha = 0.6 * (1 - (time * 1.6) % 1) * fade;
    ctx.beginPath(); ctx.ellipse(h.x, h.y - 6, h.radius * pulse, h.radius * 0.54 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    // Dancing hand-drawn flame tongues inside the fire zone
    ctx.globalAlpha = 0.92 * fade;
    for (let i = 0; i < 7; i++) {
     const ang = i * 2.399 + Math.sin(time * 2 + i) * 0.12;
     const dist = (i === 0 ? 0.12 : 0.42 + (i % 3) * 0.18) * h.radius;
     const fx = h.x + Math.cos(ang) * dist;
     const fy = h.y - 6 + Math.sin(ang) * dist * 0.5;
     const fh = (22 + Math.sin(time * 11 + i * 1.9) * 8) * fade;
     const lean = Math.sin(time * 9 + i) * 5;
     ctx.fillStyle = i % 2 ? '#f0822a' : '#d64e1e';
     ctx.strokeStyle = '#140c08'; ctx.lineWidth = 1.8;
     ctx.beginPath();
     ctx.moveTo(fx - 8, fy);
     ctx.quadraticCurveTo(fx - 10 + lean * 0.4, fy - fh * 0.55, fx + lean, fy - fh);
     ctx.quadraticCurveTo(fx + 10 + lean * 0.4, fy - fh * 0.45, fx + 8, fy);
     ctx.closePath(); ctx.fill(); ctx.stroke();
     ctx.fillStyle = '#ffe585';
     ctx.beginPath();
     ctx.moveTo(fx - 4, fy - 1);
     ctx.quadraticCurveTo(fx + lean * 0.3, fy - fh * 0.55, fx + 4, fy - 1);
     ctx.closePath(); ctx.fill();
    }
   } else if (h.kind === 'vortex') {
    const fade = Math.min(1, h.life / 0.55);
    ctx.globalAlpha = 0.92 * fade;
    // Deep abyssal ink center + outer suction ring
    const g = ctx.createRadialGradient(h.x, h.y - 6, 4, h.x, h.y - 6, h.radius);
    g.addColorStop(0, '#100818dd');
    g.addColorStop(0.45, h.color + '44');
    g.addColorStop(1, h.color + '00');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(h.x, h.y - 6, h.radius, h.radius * 0.54, 0, 0, Math.PI * 2); ctx.fill();
    // 4 bold tapered spiral arms pulling inward
    for (let arm = 0; arm < 4; arm++) {
     const a0 = time * 6.5 + arm * (Math.PI / 2);
     const rr = h.radius * (0.34 + (arm % 3) * 0.24);
     ctx.strokeStyle = '#140d18'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
     ctx.beginPath(); ctx.ellipse(h.x, h.y - 6, rr, rr * 0.54, 0, a0, a0 + 1.65); ctx.stroke();
     ctx.strokeStyle = arm % 2 ? '#f0d8ff' : h.color; ctx.lineWidth = 3.2;
     ctx.beginPath(); ctx.ellipse(h.x, h.y - 6, rr, rr * 0.54, 0, a0, a0 + 1.65); ctx.stroke();
    }
    // Orbiting sucked debris shards
    for (let i = 0; i < 6; i++) {
     const p = ((time * 1.4 + i * 0.17) % 1);
     const ang = time * 5.8 + i * 1.05;
     const dist = h.radius * (1 - p * 0.82);
     const sx = h.x + Math.cos(ang) * dist, sy = h.y - 6 + Math.sin(ang) * dist * 0.54;
     ctx.fillStyle = i % 2 ? '#fff0ff' : h.color;
     ctx.beginPath(); ctx.arc(sx, sy, 3.2 * (1 - p * 0.5), 0, Math.PI * 2); ctx.fill();
    }
   } else if (h.kind === 'sanctuary') {
    const fade = Math.min(1, h.life / 0.65);
    const tint = h.skill?.atkBonus ? '#f2ba66' : h.element === 'ice' ? '#8fd4eb' : '#85e08a';
    ctx.globalAlpha = 0.88 * fade;
    ctx.fillStyle = tint + '22';
    ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(h.x, h.y - 6, h.radius, h.radius * 0.54, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = tint; ctx.lineWidth = 2.8; ctx.stroke();
    // Rotating inner arcane rune ring + 6 cardinal sigils
    ctx.setLineDash([12, 8]); ctx.lineDashOffset = -time * 36;
    ctx.strokeStyle = '#fff5cc'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(h.x, h.y - 6, h.radius * 0.76, h.radius * 0.41, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // Rising healing/buff motes inside the sanctuary
    for (let i = 0; i < 6; i++) {
     const p = (time * 0.9 + i * 0.17) % 1;
     const ang = i * 1.05 + time * 0.8;
     const mx = h.x + Math.cos(ang) * h.radius * 0.58;
     const my = h.y - 8 + Math.sin(ang) * h.radius * 0.28 - p * 44;
     ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9 * fade;
     ctx.fillStyle = '#fff7d4';
     if (h.skill?.atkBonus) {
      // Rising upward buff chevron ▲
      ctx.beginPath(); ctx.moveTo(mx, my - 6); ctx.lineTo(mx + 5, my + 2); ctx.lineTo(mx - 5, my + 2); ctx.closePath(); ctx.fill();
     } else {
      // Rising healing cross +
      ctx.fillRect(mx - 1.6, my - 5, 3.2, 10);
      ctx.fillRect(mx - 5, my - 1.6, 10, 3.2);
     }
    }
   } else if (h.kind === 'whirlwind') {
    const fade = Math.min(1, h.life / 0.35);
    ctx.globalAlpha = 0.95 * fade;
    // Bold DST-ink double tapered spinning crescent blades!
    for (let arm = 0; arm < 2; arm++) {
     const a0 = time * 13.5 + arm * Math.PI;
     const rx = h.radius * (0.96 - arm * 0.08), ry = rx * 0.52;
     ctx.save();
     ctx.translate(h.x, h.y - 18);
     ctx.scale(1, 0.54);
     ctx.fillStyle = h.color + 'cc';
     ctx.strokeStyle = '#140d0a';
     ctx.lineWidth = 4;
     ctx.beginPath();
     ctx.arc(0, 0, rx, a0, a0 + 1.95);
     ctx.arc(0, 0, rx * 0.72, a0 + 1.95, a0, true);
     ctx.closePath();
     ctx.fill(); ctx.stroke();
     // Hot white-gold leading blade edge
     ctx.strokeStyle = '#fff6cf';
     ctx.lineWidth = 4.2;
     ctx.lineCap = 'round';
     ctx.beginPath();
     ctx.arc(0, 0, rx * 0.96, a0 + 0.55, a0 + 1.9);
     ctx.stroke();
     ctx.restore();
    }
   } else if (h.kind === 'meteor') {
    const prog = 1 - Math.max(0, h.life / h.max);
    ctx.fillStyle = h.color + '26';
    ctx.strokeStyle = '#140c08'; ctx.lineWidth = 5;
    ctx.setLineDash([10, 6]);
    ctx.beginPath(); ctx.ellipse(h.x, h.y - 6, h.radius, h.radius * 0.54, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = h.color; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.setLineDash([]);
    // Shrinking bright impact lock-on ring
    ctx.strokeStyle = '#fff2c4'; ctx.lineWidth = 3.2;
    const ir = Math.max(10, h.radius * (1 - prog));
    ctx.beginPath(); ctx.ellipse(h.x, h.y - 6, ir, ir * 0.54, 0, 0, Math.PI * 2); ctx.stroke();
   }
   ctx.restore();
  }

  // Active status auras under squad members (Tank taunt/thorns + DPS/Support frenzy/ATK buff)
  for (const a of squad) {
   if (a.hp <= 0) continue;
   if (a.taunt > 0) {
    ctx.save();
    ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(a.x, a.y - 4, 48, 24, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#8fd0ea';
    ctx.fillStyle = 'rgba(126, 188, 214, 0.2)';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([10, 5]); ctx.lineDashOffset = -time * 32;
    ctx.beginPath(); ctx.ellipse(a.x, a.y - 4, 48, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    // Orbiting thorn spikes pointing outward around Tank
    for (let i = 0; i < 4; i++) {
     const ang = time * 2.6 + i * (Math.PI / 2);
     const sx = a.x + Math.cos(ang) * 48, sy = a.y - 4 + Math.sin(ang) * 24;
     ctx.fillStyle = '#d4f2ff'; ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 1.6;
     ctx.beginPath();
     ctx.moveTo(sx + Math.cos(ang) * 9, sy + Math.sin(ang) * 5);
     ctx.lineTo(sx - Math.sin(ang) * 4, sy + Math.cos(ang) * 2.5);
     ctx.lineTo(sx + Math.sin(ang) * 4, sy - Math.cos(ang) * 2.5);
     ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
   }
   if (a.atkBuffTime > 0) {
    ctx.save();
    const p = 32 + Math.sin(time * 9) * 3;
    ctx.strokeStyle = '#ffaa4d'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.ellipse(a.x, a.y - 4, p, p * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
    // Rising golden attack-buff chevrons ▲
    for (let i = 0; i < 3; i++) {
     const u = (time * 1.4 + i * 0.33) % 1;
     const cx = a.x + (i - 1) * 18, cy = a.y - 16 - u * 44;
     ctx.globalAlpha = Math.sin(u * Math.PI) * 0.9;
     ctx.fillStyle = '#ffd978'; ctx.strokeStyle = '#18100a'; ctx.lineWidth = 1.4;
     ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 5, cy + 2); ctx.lineTo(cx - 5, cy + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
   }
  }

  CombatVFX.ground();
  for (const r of rings) {
   const u = 1 - r.life / r.max;
   ctx.save();
   ctx.globalAlpha = (1 - u) * 0.78;
   ctx.strokeStyle = r.color;
   ctx.fillStyle = r.color + '24';
   ctx.lineWidth = 4 * (1 - u) + 1;
   ctx.beginPath();
   ctx.ellipse(r.x, r.y - 8, r.radius * (0.2 + u * 0.8), r.radius * (0.12 + u * 0.46), 0, 0, Math.PI * 2);
   ctx.fill(); ctx.stroke();
   ctx.restore();
  }
  const nodes = activeForageNodes();
  nodes.forEach((n, idx) => drawForageNode(n, time, idx));
 }

 function drawPostEntityOverlay(time = 0) {
  // Falling meteor comet orb right before detonation (ranged casters only; melee casters leap-slam themselves!)
  for (const h of hazards) {
   if (h.kind !== 'meteor' || (h.caster && h.caster.basicRange <= 120)) continue;
   const prog = 1 - Math.max(0, h.life / h.max);
   const cx = h.x - (1 - prog) * 75;
   const cy = h.y - 12 - (1 - prog) * 320;
   ctx.save();
   ctx.strokeStyle = h.color; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.globalAlpha = 0.72;
   ctx.beginPath(); ctx.moveTo(cx - 28, cy - 75); ctx.lineTo(cx, cy); ctx.stroke();
   ctx.strokeStyle = '#fff0b2'; ctx.lineWidth = 4;
   ctx.beginPath(); ctx.moveTo(cx - 18, cy - 48); ctx.lineTo(cx, cy); ctx.stroke();
   ctx.globalAlpha = 1;
   ctx.fillStyle = h.color; ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 3;
   ctx.beginPath(); ctx.arc(cx, cy, 18 + prog * 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
   ctx.fillStyle = '#fff5cf';
   ctx.beginPath(); ctx.arc(cx - 4, cy - 4, 7, 0, Math.PI * 2); ctx.fill();
   ctx.restore();
  }

  // Distinct skill beams, dash afterimages, chain lightning, and barrage sky strikes
  for (const b of beams) {
   const alpha = Math.max(0, b.life / b.max);
   const u = 1 - alpha;
   ctx.save();
   ctx.globalAlpha = alpha;
   ctx.lineCap = 'round';
   ctx.lineJoin = 'round';
   if (b.kind === 'dash') {
    const dx = b.x2 - b.x1, dy = b.y2 - b.y1, ang = Math.atan2(dy, dx), dir = dx < 0 ? -1 : 1;
    // 4 staggered crouching ghost afterimages
    if (b.id) {
     for (let g = 0; g < 4; g++) {
      const f = g / 4;
      const gx = b.x1 + dx * f, gy = b.y1 + dy * f + 22;
      drawSprite(b.id, g < 2 ? 4 : 5, gx, gy, 82, b.flip, alpha * (0.2 + f * 0.45), { sx: 1.24, sy: 0.78, rot: 0.22 * dir });
     }
    }
    // Tapered speed ribbon + 4 sharp wind streaks
    ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 18 * alpha + 3;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = b.color; ctx.lineWidth = 13 * alpha + 2;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = '#fff7d6'; ctx.lineWidth = 4.5 * alpha + 1;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    for (let s = -2; s <= 2; s++) {
     if (s === 0) continue;
     const off = s * 10;
     ctx.strokeStyle = s % 2 ? '#fff4cc' : b.color;
     ctx.lineWidth = 2.2 * alpha;
     ctx.beginPath();
     ctx.moveTo(b.x1 + nx * off + dx * 0.12, b.y1 + ny * off + dy * 0.12);
     ctx.lineTo(b.x2 + nx * off * 0.5, b.y2 + ny * off * 0.5);
     ctx.stroke();
    }
   } else if (b.kind === 'pierce') {
    const dx = b.x2 - b.x1, dy = b.y2 - b.y1, ang = Math.atan2(dy, dx), len = Math.hypot(dx, dy) || 1;
    // Muzzle shock-ring perpendicular to launch point
    ctx.save();
    ctx.translate(b.x1 + Math.cos(ang) * 24, b.y1 + Math.sin(ang) * 24);
    ctx.rotate(ang);
    ctx.strokeStyle = '#fff5cf'; ctx.lineWidth = 2.8 * alpha;
    ctx.beginPath(); ctx.ellipse(0, 0, 5 + u * 10, 16 + u * 14, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // Bold-ink lance beam + bright core + kinetic chevron rings
    ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 14 * alpha + 3;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = b.color; ctx.lineWidth = 9.5 * alpha + 2;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.2 * alpha + 1;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    // Sharp glowing spearhead / arrowhead tip
    ctx.save();
    ctx.translate(b.x2, b.y2); ctx.rotate(ang);
    ctx.fillStyle = '#fff7d6'; ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-10, -8); ctx.lineTo(-5, 0); ctx.lineTo(-10, 8); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Kinetic wind chevrons along the beam
    ctx.strokeStyle = '#fff5cf'; ctx.lineWidth = 2.2 * alpha;
    for (let k = 1; k <= 3; k++) {
     const cx = -len * (k * 0.24);
     ctx.beginPath(); ctx.moveTo(cx - 8, -11); ctx.lineTo(cx + 6, 0); ctx.lineTo(cx - 8, 11); ctx.stroke();
    }
    ctx.restore();
   } else if (b.kind === 'chain') {
    // 7-segment jagged crackling lightning arc + micro fork!
    const dx = b.x2 - b.x1, dy = b.y2 - b.y1, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const pts = [];
    for (let i = 0; i <= 6; i++) {
     const f = i / 6;
     const j = (i > 0 && i < 6) ? Math.sin(i * 11.3 + Math.floor(time * 28)) * 18 : 0;
     pts.push([b.x1 + dx * f + nx * j, b.y1 + dy * f + ny * j]);
    }
    for (const [w, col] of [[10 * alpha + 2, '#140e0a'], [6 * alpha + 1.5, b.color], [2.4 * alpha + 0.8, '#fffce0']]) {
     ctx.strokeStyle = col; ctx.lineWidth = w;
     ctx.beginPath(); pts.forEach(([x, y], idx) => idx ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    }
    // Branching mini fork from midpoint
    const [mx, my] = pts[3];
    ctx.strokeStyle = '#fffce0'; ctx.lineWidth = 2 * alpha;
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + nx * 22 + dx * 0.12, my + ny * 22 + dy * 0.12); ctx.stroke();
   } else if (b.kind === 'snare') {
    ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = b.color; ctx.lineWidth = 3.2; ctx.setLineDash([7, 4]);
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.setLineDash([]);
   } else if (b.kind === 'barrage') {
    // 3 angled feathered arrows OR crackling sky thunderbolt!
    const isBolt = b.color === EL.lightning.color;
    if (isBolt) {
     const dx = b.x2 - b.x1, dy = b.y2 - b.y1;
     const pts = [];
     for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      const j = (i > 0 && i < 5) ? (i % 2 ? 14 : -14) : 0;
      pts.push([b.x1 + dx * f + j, b.y1 + dy * f]);
     }
     for (const [w, col] of [[13 * alpha + 2, '#140e0a'], [8 * alpha + 2, b.color], [3 * alpha + 1, '#fffee0']]) {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); pts.forEach(([x, y], idx) => idx ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
     }
    } else {
     // Triple-arrow sky volley
     for (let k = -1; k <= 1; k++) {
      const ox = k * 14, oy = Math.abs(k) * -10;
      const ax1 = b.x1 + ox, ay1 = b.y1 + oy, ax2 = b.x2 + ox, ay2 = b.y2 + oy;
      const ang = Math.atan2(ay2 - ay1, ax2 - ax1);
      ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 6 * alpha + 1.5;
      ctx.beginPath(); ctx.moveTo(ax1, ay1); ctx.lineTo(ax2, ay2); ctx.stroke();
      ctx.strokeStyle = b.color; ctx.lineWidth = 3.5 * alpha + 1;
      ctx.beginPath(); ctx.moveTo(ax1, ay1); ctx.lineTo(ax2, ay2); ctx.stroke();
      ctx.save(); ctx.translate(ax2, ay2); ctx.rotate(ang);
      ctx.fillStyle = '#fff5cf'; ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -4); ctx.lineTo(-5, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
     }
    }
   } else {
    // Meteor impact sky pillar
    ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 22 * alpha + 3;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = b.color; ctx.lineWidth = 16 * alpha + 2;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = '#fff9de'; ctx.lineWidth = 5 * alpha + 1;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
   }
   ctx.restore();
  }

  CombatVFX.overlay();
  for (const f of floats) {
   ctx.save();
   ctx.globalAlpha = Math.min(1, f.life * 2);
   ctx.font = 'bold 19px Segoe UI';
   ctx.textAlign = 'center';
   ctx.strokeStyle = '#18110c';
   ctx.lineWidth = 3.5;
   ctx.strokeText(f.text, f.x, f.y);
   ctx.fillStyle = f.color;
   ctx.fillText(f.text, f.x, f.y);
   ctx.restore();
  }
  drawFog(time);
 }

 // --- Minimap ---
 function markup() {
  return `<div class="world-minimap"><div class="world-minimap-title"><span id="worldLocation">Trại Tàn Tro</span><small>Làng trung tâm · 4 hướng dị giới</small></div><canvas id="worldMinimap" width="144" height="144" aria-label="Minimap: click để di chuyển tới mọi vùng đất"></canvas><small>Click bản đồ để dẫn đội tới · Phá hang ổ ☠ để mở rộng đất xây nhà · M toàn cảnh</small></div>`;
 }

 function bind() {
  const el = $('#worldMinimap');
  if (!el) return;
  el.addEventListener('pointerdown', e => {
   e.preventDefault();
   e.stopPropagation();
   const r = el.getBoundingClientRect();
   const wx = (e.clientX - r.left) / r.width * W.width;
   const wy = (e.clientY - r.top) / r.height * W.height;
   if (!CampAI.controlled()) { CampAI.select(typeof activeTeamIds === 'function' ? activeTeamIds()[0] : 'hero'); refreshHomeController(); }
   keys.clear();
   follow();
   CampAI.clickMove({ x: wx, y: wy });
   canvas?.focus();
   if ($('#modalRoot')?.querySelector('.map-dialog')) closeModal();
  });
 }

 function drawMinimap() {
  const el = $('#worldMinimap');
  if (!el) return;
  ensureTerrain();
  const m = el.getContext('2d'), size = el.width, s = size / W.width;
  m.clearRect(0, 0, size, size);
  m.fillStyle = '#24231d';
  m.fillRect(0, 0, size, size);
  if (minimapBaseCanvas) m.drawImage(minimapBaseCanvas, 0, 0, size, size);
  if (liveFogCanvas) m.drawImage(liveFogCanvas, 0, 0, size, size);

  // Lairs (red skull dot if discovered or faint pulse in fog)
  for (const l of lairs) {
   if (l.dead || l.hp <= 0) continue;
   m.fillStyle = '#d94d42';
   m.strokeStyle = '#180d0b';
   m.lineWidth = 1.6;
   m.beginPath();
   m.arc(l.x * s, l.y * s, 4.4, 0, Math.PI * 2);
   m.fill(); m.stroke();
  }

  // Visible monsters
  m.fillStyle = '#e87858';
  for (const mon of monsters) {
   if (mon.hp <= 0 || !isVisibleNow(mon.x, mon.y)) continue;
   m.beginPath(); m.arc(mon.x * s, mon.y * s, 2.3, 0, Math.PI * 2); m.fill();
  }

  // Outposts & built frontier structures
  for (const r of W.regions) {
   if (r.stageId > 0 && isRegionUnlocked(r) && r.outpost) {
    m.fillStyle = '#f2ae4c'; m.strokeStyle = '#18110b'; m.lineWidth = 1.4;
    m.beginPath(); m.arc(r.outpost[0] * s, r.outpost[1] * s, 3.8, 0, Math.PI * 2); m.fill(); m.stroke();
   }
  }
  for (const pl of allPlots()) {
   const reg = W.regions.find(r => r.id === pl.regionId);
   if (!reg || !isRegionUnlocked(reg)) continue;
   const built = state.builtPlots?.[pl.id];
   m.fillStyle = built ? '#8bd17c' : '#f2d98a';
   m.fillRect(pl.x * s - 2.5, pl.y * s - 2.5, 5, 5);
  }

  // Central village campfire
  const cf = window.AMBIENCE_CONFIG.village.campfire;
  if (cf) {
   m.fillStyle = '#f38c42';
   m.beginPath(); m.arc(cf.x * s, cf.y * s, 3.2, 0, Math.PI * 2); m.fill();
  }

  const p = CampAI.playerPosition(), v = view(canvasW, canvasH);
  if (!overview) {
   m.strokeStyle = '#f3dfab'; m.lineWidth = 1.4;
   m.strokeRect((v.x - canvasW / (2 * v.scale)) * s, (v.y - canvasH / (2 * v.scale)) * s, canvasW / v.scale * s, canvasH / v.scale * s);
  }
  if (p) {
   m.fillStyle = '#fff0b2'; m.strokeStyle = '#1d150e'; m.lineWidth = 1.8;
   m.beginPath(); m.arc(p.x * s, p.y * s, 4, 0, Math.PI * 2); m.fill(); m.stroke();
   const name = zone(p.x, p.y);
   lastZone = name;
   const label = $('#worldLocation');
   if (label && label.textContent !== name) label.textContent = name;
  }
 }

 function labels() {
  if (!overview) return;
  const v = view(canvasW, canvasH);
  for (const r of W.regions) {
   if (!isRegionUnlocked(r)) continue;
   ctx.save();
   ctx.translate(r.label[0], r.label[1]);
   ctx.scale(1 / v.scale, 1 / v.scale);
   labelAt(r.name + (r.stageId ? ' · Đã chiếm' : ' · Làng trung tâm'), 0, 0, '#f3dfb2', '#1d1612eb');
   ctx.restore();
  }
 }

 function territories() {
  const day = typeof state !== 'undefined' ? state.day : 1;
  const foraged = typeof state !== 'undefined' && state.foraged ? state.foraged : {};
  const built = typeof state !== 'undefined' && state.builtPlots ? state.builtPlots : {};
  return W.regions.map(r => {
   const lair = lairs.find(l => l.regionId === r.id);
   const aliveMonsters = monsters.filter(m => m.regionId === r.id && m.hp > 0).length;
   const plots = (r.plots || []).map(pl => ({ id: pl.id, name: pl.name, x: pl.x, y: pl.y, built: built[pl.id] || null }));
   return {
    id: r.id,
    name: r.name,
    dir: r.dir || 'Trung tâm',
    difficulty: r.difficulty || 'An toàn',
    stageId: r.stageId,
    unlocked: isRegionUnlocked(r),
    center: r.center,
    outpost: r.outpost || null,
    tribute: r.tribute || null,
    lair: lair ? { id: lair.id, name: lair.name, hp: lair.hp, maxHp: lair.maxHp, dead: lair.dead, x: lair.x, y: lair.y } : null,
    aliveMonsters,
    plots,
    forageAvailable: (r.forage || []).filter(n => foraged[n.id] !== day).length
   };
  });
 }

 function snapshot() {
  const p = CampAI.playerPosition();
  return {
   width: W.width,
   height: W.height,
   overview,
   settlement,
   player: p,
   zone: p ? zone(p.x, p.y) : W.regions[0].name,
   camera: view(canvasW, canvasH),
   exploredCells: exploredCount,
   respawnPending: respawnQueue.length,
   squad: squad.map(a => {
    const pr = typeof charProgress === 'function' ? charProgress(a.id) : null;
    return { id: a.id, level: pr?.level || 1, xp: pr?.xp || 0, hp: Math.round(a.hp), maxHp: a.maxHp, atk: Math.round(a.atk), def: Math.round(a.def), x: Math.round(a.x), y: Math.round(a.y), cd: a.cd, anim: Number((a.anim || 0).toFixed(2)) };
   }),
   lairs: lairs.map(l => ({ id: l.id, regionId: l.regionId, level: l.level || 4, hp: Math.round(l.hp), maxHp: l.maxHp, def: l.def, dead: l.dead, x: l.x, y: l.y })),
   monsters: monsters.filter(m => m.hp > 0).map(m => ({ id: m.id, regionId: m.regionId, tier: m.tier, level: m.level || 1, hp: Math.round(m.hp), maxHp: m.maxHp, atk: m.atk, def: m.def, xpReward: m.xpReward, x: Math.round(m.x), y: Math.round(m.y) })),
   regions: W.regions.map(r => ({ id: r.id, name: r.name, stageId: r.stageId, recLevel: r.recLevel || 0, unlocked: isRegionUnlocked(r), center: r.center }))
  };
 }

 return {
  width: W.width,
  height: W.height,
  isOverview: () => overview,
  isRegionUnlocked,
  isInSafeCamp,
  isVisibleNow,
  isExplored,
  isEngaged,
  regionAt,
  allPlots,
  walkable,
  route,
  update,
  view,
  toggle,
  follow,
  showVillage,
  backHome,
  markup,
  bind,
  drawTerrain,
  drawMinimap,
  drawPreEntityOverlay,
  drawPostEntityOverlay,
  drawTerritoryOverlay: drawPreEntityOverlay,
  collectDepthDrawables,
  activeForageNodes,
  pickForage,
  pickLockedRegion,
  pickHostile,
  pickPlot,
  setFocusTarget,
  initWild,
  syncSquad: syncSquadStats,
  followerIds: () => squad.slice(1).map(a => a.id),
  castWild,
  squad: () => squad,
  monsters: () => monsters,
  lairs: () => lairs,
  wildAuto: () => wildAuto,
  toggleWildAuto: () => { wildAuto = !wildAuto; return wildAuto; },
  territories,
  labels,
  snapshot
 };
})();
