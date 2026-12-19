'use strict';
// Cosmetic randomness is isolated from recruitment, combat rolls and save data.
const AmbienceRandom = (() => {
 let seed = 0x7ab21e;
 return () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
 };
})();
const cosmeticBetween = (a, b) => a + (b - a) * AmbienceRandom();

const CampAI = (() => {
 const C = window.AMBIENCE_CONFIG.camp, agents = new Map(), history = [], samples = [];
 const [CX, CY] = window.AMBIENCE_CONFIG.world.regions[0].center;
 const buildingsOn = () => window.AMBIENCE_CONFIG.village.buildingsEnabled !== false;
 const activeObstacles = () => {
  if (buildingsOn()) return C.obstacles;
  const fp = window.AMBIENCE_CONFIG.village.campfire?.footprint;
  return fp ? [fp] : [];
 };
 const motes = Array.from({ length: 26 }, () => ({
  x: cosmeticBetween(CX - 260, CX + 260),
  y: cosmeticBetween(CY - 180, CY + 180),
  vx: cosmeticBetween(-8, 8),
  vy: cosmeticBetween(-16, -5),
  phase: cosmeticBetween(0, Math.PI * 2),
  size: cosmeticBetween(1.6, 3.2)
 }));
 // Realistic campfire simulation pools (purely cosmetic, driven by AmbienceRandom)
 const fireWisps = Array.from({ length: 14 }, (_, i) => ({
  x: 0, y: -12, vx: 0, vy: -50, life: (i / 14) * 0.65, max: 0.65, size: 7, phase: cosmeticBetween(0, Math.PI * 2)
 }));
 const fireSparks = Array.from({ length: 24 }, (_, i) => ({
  x: 0, y: -8, px: 0, py: -8, vx: 0, vy: -45, life: (i / 24) * 1.4, max: 1.4, size: 2, phase: cosmeticBetween(0, Math.PI * 2)
 }));
 const fireSmoke = Array.from({ length: 12 }, (_, i) => ({
  x: 0, y: -36, vx: 6, vy: -22, life: (i / 12) * 2.4, max: 2.4, r0: 6, r1: 22, phase: cosmeticBetween(0, Math.PI * 2)
 }));
 let clock = 0, debug = false, grid = null, controlled = 'hero', lightCanvas = null, lightCtx = null;
 const [xmin, ymin, xmax, ymax] = C.bounds;

 const inside = (x, y) => x >= xmin && x <= xmax && y >= ymin && y <= ymax && !activeObstacles().some(([a, b, c, d]) => x > a - C.agentRadius && x < c + C.agentRadius && y > b - C.agentRadius && y < d + C.agentRadius);

 function makeGrid() {
  const cols = Math.floor((xmax - xmin) / C.cell) + 1, rows = Math.floor((ymax - ymin) / C.cell) + 1, nodes = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
   const x = xmin + c * C.cell, y = ymin + r * C.cell;
   nodes.push({ x, y, c, r, ok: inside(x, y) });
  }
  return { cols, rows, nodes };
 }

 function nearestNode(x, y) {
  let best = null, d = Infinity;
  for (const n of grid.nodes) {
   if (!n.ok) continue;
   const dd = (n.x - x) ** 2 + (n.y - y) ** 2;
   if (dd < d) { best = n; d = dd; }
  }
  return best;
 }

 function route(a, target) {
  if (!grid) grid = makeGrid();
  const start = nearestNode(a.x, a.y), end = nearestNode(target[0], target[1]);
  if (!start || !end) return [];
  const ix = n => n.r * grid.cols + n.c, si = ix(start), ei = ix(end), queue = [si], prev = new Int32Array(grid.nodes.length).fill(-1);
  prev[si] = si;
  for (let head = 0; head < queue.length && prev[ei] < 0; head++) {
   const cur = grid.nodes[queue[head]];
   for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const x = cur.c + dx, y = cur.r + dy;
    if (x < 0 || y < 0 || x >= grid.cols || y >= grid.rows) continue;
    const ni = y * grid.cols + x, n = grid.nodes[ni];
    if (!n.ok || prev[ni] >= 0) continue;
    if (dx && dy && (!grid.nodes[cur.r * grid.cols + x].ok || !grid.nodes[y * grid.cols + cur.c].ok)) continue;
    prev[ni] = queue[head];
    queue.push(ni);
   }
  }
  if (prev[ei] < 0) return [];
  const path = [];
  for (let at = ei; at !== si; at = prev[at]) {
   const n = grid.nodes[at];
   path.push({ x: n.x, y: n.y });
  }
  return path.reverse();
 }

 function transition(a, mode, seconds, bubble = '') {
  history.push({ id: a.id, from: a.mode, to: mode, time: Number(clock.toFixed(2)) });
  if (history.length > C.transitionHistory) history.shift();
  a.mode = mode;
  a.wait = seconds;
  if (bubble) { a.bubble = bubble; a.bubbleTime = C.bubbleSeconds; }
 }

 function go(a, point, arrival, activity) {
  a.goal = point;
  a.path = route(a, point);
  a.arrival = arrival;
  a.stuck = 0;
  transition(a, 'walking', 0);
  a.activity = activity;
  if (!a.path.length) arrive(a);
 }

 function survivalLine() {
  const s = typeof state !== 'undefined' ? state.survival : null;
  if (s) {
   if (s.fire < 28) return 'Lửa sắp tàn rồi...';
   if (s.hunger < 28) return 'Bụng đói cồn cào';
   if (s.clock >= (window.AMBIENCE_CONFIG.survival?.nightAt || 0.78)) return 'Đứng gần lửa thôi!';
  }
  const lines = ['Sương ngoài kia dày quá', 'Nghỉ chân cạnh lửa chút', 'Cố giữ lấy ngọn lửa'];
  return lines[Math.floor(AmbienceRandom() * lines.length)];
 }

 function arrive(a) {
  a.returning = false;
  a.path = [];
  a.moving = false;
  if (a.arrival === 'working') {
   transition(a, 'working', cosmeticBetween(C.workMin, C.workMax), {
    kitchen: 'Hầm nấm sưởi ấm',
    forge: 'Rèn giáo phòng thân',
    guard: 'Canh sương ngoài rào'
   }[a.job] || 'Đang dựng trại');
   a.activity = 'Đang làm tại ' + STATIONS[a.job]?.name;
  } else {
   transition(a, 'resting', cosmeticBetween(C.idleMin, C.idleMax), AmbienceRandom() < .42 ? survivalLine() : '');
   a.activity = 'Nghỉ ngơi';
  }
 }

 function choose(a) {
  if (a.job) {
   if (a.mode !== 'working' && a.mode !== 'patrolling') {
    go(a, C.workSpots[a.job], 'working', 'Ghé ' + STATIONS[a.job].name);
    return;
   }
   if (a.job === 'guard') {
    const point = C.patrol[Math.floor(AmbienceRandom() * C.patrol.length)];
    go(a, point, 'resting', 'Đi tuần quanh trại');
    a.walkKind = 'patrol';
    return;
   }
   if (AmbienceRandom() < .58) {
    const point = C.places[Math.floor(AmbienceRandom() * C.places.length)];
    go(a, point, 'resting', 'Đi nghỉ chân');
    return;
   }
   go(a, C.workSpots[a.job], 'working', 'Trở lại công việc');
   return;
  }
  const peer = [...agents.values()].find(p => p !== a && !p.moving && Math.hypot(p.x - a.x, p.y - a.y) < 95);
  if (peer && AmbienceRandom() < .35 && a.mode !== 'chatting') {
   transition(a, 'chatting', 3, 'Chào ' + byId[peer.id].name + '!');
   peer.bubble = 'Giữ vững tinh thần nhé!';
   peer.bubbleTime = C.bubbleSeconds;
   a.activity = 'Trò chuyện';
   return;
  }
  const point = C.places[Math.floor(AmbienceRandom() * C.places.length)];
  go(a, [point[0] + cosmeticBetween(-20, 20), point[1] + cosmeticBetween(-16, 16)], 'resting', 'Dạo quanh trại');
 }

 function sync() {
  if (!grid) grid = makeGrid();
  const teamIds = typeof activeTeamIds === 'function' ? activeTeamIds() : (Array.isArray(state.team) ? state.team : []);
  const ids = [...new Set([...teamIds, 'hero', ...Object.keys(state.owned)])].slice(0, C.maxAgents);
  for (const id of [...agents.keys()]) if (!ids.includes(id)) agents.delete(id);
  if (controlled && !ids.includes(controlled)) controlled = ids[0] || 'hero';
  for (const [i, id] of ids.entries()) {
   const job = buildingsOn() ? (workerStation(id) || '') : '';
   let a = agents.get(id);
   if (!a) {
    const spot = id === 'hero' ? [CX + 55, CY + 80] : job ? (C.workSpots[job] || [CX, CY + 75]) : C.spawnSpots[i % C.spawnSpots.length];
    const n = nearestNode(...spot);
    a = { id, x: n ? n.x : CX + 55, y: n ? n.y : CY + 80, speed: cosmeticBetween(C.speedMin, C.speedMax), mode: 'resting', wait: i === 0 ? .4 : cosmeticBetween(.1, 1.8), job, goal: null, path: [], moving: false, flip: false, bubbleTime: 0, stuck: 0, combatAnim: 0, activity: 'Nghỉ ngơi' };
    agents.set(id, a);
    if (job && C.workSpots[job]) go(a, C.workSpots[job], 'working', 'Ghé ' + STATIONS[job].name);
   }
   if (a.job !== job) {
    a.job = job;
    a.path = [];
    a.wait = 0;
    transition(a, 'resting', 0);
    if (job && id !== controlled && C.workSpots[job]) {
     if (!inside(a.x, a.y)) {
      a.returning = true;
      a.path = WorldMap.route(a, C.workSpots[job]);
      a.goal = C.workSpots[job];
      a.arrival = 'working';
      transition(a, 'walking', 0);
      a.activity = 'Trở về trại';
     } else go(a, C.workSpots[job], 'working', 'Nhận việc mới');
    }
   }
   if (id === controlled && a.mode !== 'controlled') {
    a.path = [];
    a.goal = null;
    a.bubbleTime = 0;
    transition(a, 'controlled', 0);
    a.activity = 'Bạn đang điều khiển';
   }
  }
 }

 function select(id) {
  sync();
  if (id && !agents.has(id)) return false;
  const old = agents.get(controlled);
  controlled = id || null;
  if (WorldMap.syncSquad) WorldMap.syncSquad();
  const activeFollowers = WorldMap.followerIds ? WorldMap.followerIds() : (state.team || []);
  if (old && old.id !== controlled) {
   old.path = [];
   old.goal = null;
   old.moving = false;
   transition(old, 'resting', 0);
   old.activity = 'Nghỉ ngơi';
   if (!inside(old.x, old.y) && !activeFollowers.includes(old.id)) {
    const dest = old.job && C.workSpots[old.job] ? C.workSpots[old.job] : [CX + 55, CY + 80];
    old.path = WorldMap.route(old, dest);
    old.goal = dest;
    old.returning = true;
    old.arrival = old.job ? 'working' : 'resting';
    transition(old, 'walking', 0);
    old.activity = 'Trở về trại';
   }
  }
  if (controlled) WorldMap.follow();
  const a = agents.get(controlled);
  if (a) {
   a.returning = false;
   a.path = [];
   a.goal = null;
   a.bubbleTime = 0;
   a.moving = false;
   transition(a, 'controlled', 0);
   a.activity = 'Bạn đang điều khiển';
  }
  keys.clear();
  return true;
 }

 function clickMove(p) {
  const a = agents.get(controlled);
  if (!a) return false;
  a.path = WorldMap.route(a, [p.x, p.y]);
  WorldMap.follow();
  a.goal = a.path.length ? [a.path.at(-1).x, a.path.at(-1).y] : null;
  a.moving = false;
  return true;
 }

 function cancelMove() {
  const a = agents.get(controlled);
  if (a) { a.path = []; a.goal = null; a.moving = false; }
 }

 function playerStep(a, dt) {
  let vx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  let vy = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0);
  let distance = Infinity;
  if (vx || vy) {
   a.path = [];
   a.goal = null;
   WorldMap.follow();
  } else if (a.path.length) {
   const p = a.path[0];
   vx = p.x - a.x;
   vy = p.y - a.y;
   distance = Math.hypot(vx, vy);
   if (distance < 3) {
    a.path.shift();
    if (!a.path.length) a.goal = null;
    return;
   }
  } else return;
  if (!WorldMap.walkable(a.x, a.y, true)) {
   for (let r = 12; r <= 120; r += 12) {
    let freed = false;
    for (let k = 0; k < 12; k++) {
     const ang = (k / 12) * Math.PI * 2;
     const fx = a.x + Math.cos(ang) * r, fy = a.y + Math.sin(ang) * r;
     if (WorldMap.walkable(fx, fy, true)) { a.x = fx; a.y = fy; freed = true; break; }
    }
    if (freed) break;
   }
  }
  const len = Math.hypot(vx, vy) || 1, step = Math.min(C.manualSpeed * dt, distance), dx = vx / len * step, dy = vy / len * step, ox = a.x, oy = a.y;
  if (WorldMap.walkable(a.x + dx, a.y + dy, true)) { a.x += dx; a.y += dy; }
  else if (WorldMap.walkable(a.x + dx, a.y, true)) a.x += dx;
  else if (WorldMap.walkable(a.x, a.y + dy, true)) a.y += dy;
  a.moving = Math.hypot(a.x - ox, a.y - oy) > .01;
  if (Math.abs(a.x - ox) > .01 && (a.combatAnim || 0) <= 0) a.flip = a.x < ox;
 }

 function escortStep(a, slotIndex, dt) {
  const leaderId = controlled || (typeof activeTeamIds === 'function' ? activeTeamIds()[0] : 'hero');
  const leader = agents.get(leaderId) || agents.get('hero');
  if (!leader) return;
  const squadMember = (WorldMap.squad ? WorldMap.squad() : []).find(s => s.id === a.id);
  const basicRange = squadMember ? squadMember.basicRange : 114;
  let tx = leader.x + (slotIndex === 0 ? -54 : 54);
  let ty = leader.y + 42;
  a.activity = 'Hộ tống khai phá';
  const hostiles = [...(WorldMap.monsters ? WorldMap.monsters().filter(m => m.hp > 0) : []), ...(WorldMap.lairs ? WorldMap.lairs().filter(l => !l.dead && l.hp > 0) : [])];
  const near = hostiles.filter(h => Math.hypot(h.x - leader.x, h.y - leader.y) < 350).sort((x, y) => Math.hypot(x.x - a.x, x.y - a.y) - Math.hypot(y.x - a.x, y.y - a.y))[0];
  if (near) {
   const reach = basicRange * 0.85 + (near.isLair ? 38 : 0);
   const d = Math.hypot(near.x - a.x, near.y - a.y);
   if (d > reach) { tx = near.x; ty = near.y; }
   else { tx = a.x; ty = a.y; }
   a.flip = near.x < a.x;
   a.activity = 'Đang chiến đấu';
  }
  const dx = tx - a.x, dy = ty - a.y, dist = Math.hypot(dx, dy);
  if (dist > 420) {
   const px = leader.x + (slotIndex === 0 ? -24 : 24), py = leader.y + 18;
   if (WorldMap.walkable(px, py, true)) { a.x = px; a.y = py; }
   else if (WorldMap.walkable(leader.x, leader.y, true)) { a.x = leader.x; a.y = leader.y; }
   return;
  }
  if (dist > 14) {
   const sp = Math.min(dist, 212 * dt);
   const nx = a.x + dx / dist * sp, ny = a.y + dy / dist * sp, ox = a.x, oy = a.y;
   if (WorldMap.walkable(nx, ny, true)) { a.x = nx; a.y = ny; }
   else if (WorldMap.walkable(nx, a.y, true)) a.x = nx;
   else if (WorldMap.walkable(a.x, ny, true)) a.y = ny;
   a.moving = Math.hypot(a.x - ox, a.y - oy) > .01;
   if (!near && Math.abs(a.x - ox) > .01 && (a.combatAnim || 0) <= 0) a.flip = a.x < ox;
  }
 }

 function pick(p) {
  sync();
  return [...agents.values()].sort((a, b) => b.y - a.y).find(a => Math.hypot(a.x - p.x, a.y - 40 - p.y) < 36 || Math.hypot(a.x - p.x, a.y - p.y) < 23)?.id || null;
 }

 function fireWind(t = clock) {
  return Math.sin(t * 1.45) * 0.65 + Math.sin(t * 3.35 + 1.1) * 0.35 + Math.sin(t * 6.8) * 0.12;
 }
 function fireFlicker(t = clock) {
  return Math.sin(t * 7.8) * 0.45 + Math.sin(t * 14.3 + 0.9) * 0.32 + Math.cos(t * 23.7 + 2.1) * 0.23;
 }

 let firePrewarmed = false;
 function readFireLevel() {
  try { return (typeof state !== 'undefined' && state?.survival) ? state.survival.fire : 85; } catch { return 85; }
 }

 function updateFireSim(dt, fireOverride) {
  const fire = typeof fireOverride === 'number' ? fireOverride : readFireLevel();
  const intensity = Math.max(0, Math.min(1, fire / 100));
  const scale = 0.42 + intensity * 0.72;
  const wind = fireWind();

  for (const w of fireWisps) {
   w.life -= dt;
   if (w.life <= 0) {
    w.max = cosmeticBetween(0.36, 0.72);
    w.life = w.max;
    w.x = cosmeticBetween(-13, 13) * scale;
    w.y = cosmeticBetween(-22, -10) * scale;
    w.vx = wind * 14 + cosmeticBetween(-12, 12);
    w.vy = -cosmeticBetween(44, 82) * (0.65 + intensity * 0.5);
    w.size = cosmeticBetween(5.5, 11.5) * scale;
    w.phase = cosmeticBetween(0, Math.PI * 2);
   } else {
    w.vx += (wind * 26 + Math.sin(clock * 9 + w.phase) * 24 - w.vx * 1.4) * dt;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    w.vy *= Math.max(0.5, 1 - 0.35 * dt);
   }
  }

  for (const s of fireSparks) {
   s.life -= dt;
   if (s.life <= 0) {
    s.max = cosmeticBetween(0.75, 1.65);
    s.life = s.max;
    s.x = cosmeticBetween(-18, 18) * scale;
    s.y = cosmeticBetween(-14, -4) * scale;
    s.px = s.x;
    s.py = s.y;
    s.vx = wind * 12 + cosmeticBetween(-22, 22);
    s.vy = -cosmeticBetween(32, 74) * (0.55 + intensity * 0.65);
    s.size = cosmeticBetween(1.3, 2.7);
    s.phase = cosmeticBetween(0, Math.PI * 2);
   } else {
    s.px = s.x;
    s.py = s.y;
    s.vx += (wind * 22 + Math.sin(clock * 6.5 + s.phase) * 34 - s.vx * 0.9) * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 12 * dt;
   }
  }

  for (const sm of fireSmoke) {
   sm.life -= dt;
   if (sm.life <= 0) {
    sm.max = cosmeticBetween(1.8, 3.1);
    sm.life = sm.max;
    sm.x = wind * 6 + cosmeticBetween(-8, 8);
    sm.y = -28 - intensity * 26;
    sm.vx = wind * 10 + cosmeticBetween(-5, 8);
    sm.vy = -cosmeticBetween(16, 28);
    sm.r0 = cosmeticBetween(5, 8);
    sm.r1 = cosmeticBetween(17, 26);
    sm.phase = cosmeticBetween(0, Math.PI * 2);
   } else {
    sm.vx += (wind * 12 + Math.sin(clock * 2.2 + sm.phase) * 6 - sm.vx * 0.6) * dt;
    sm.x += sm.vx * dt;
    sm.y += sm.vy * dt;
   }
  }
 }
 function ensureFirePrewarmed() {
  if (firePrewarmed) return;
  firePrewarmed = true;
  for (let i = 0; i < 18; i++) { clock += 0.08; updateFireSim(0.08, 85); }
 }

 function update(dt) {
  const started = performance.now();
  ensureFirePrewarmed();
  clock += dt;
  sync();
  updateFireSim(dt);
  for (const m of motes) {
   m.x += m.vx * dt;
   m.y += m.vy * dt;
   if (m.y < CY - 190 || m.x < CX - 280 || m.x > CX + 280) {
    m.x = CX + Math.sin(clock * 7 + m.phase) * 55;
    m.y = CY - 5 + Math.cos(clock * 5 + m.phase) * 20;
   }
  }
  const followers = WorldMap.followerIds ? WorldMap.followerIds() : (typeof state !== 'undefined' && Array.isArray(state.team) ? state.team : []);
  for (const a of agents.values()) {
   a.bubbleTime = Math.max(0, a.bubbleTime - dt);
   a.combatAnim = Math.max(0, (a.combatAnim || 0) - dt);
   a.moving = false;
   if (a.id === controlled) { playerStep(a, dt); continue; }
   const teamIdx = followers.indexOf(a.id);
   if (teamIdx >= 0 && !a.job) { escortStep(a, teamIdx, dt); continue; }
   if (a.path.length) {
    const next = a.path[0], dx = next.x - a.x, dy = next.y - a.y, d = Math.hypot(dx, dy);
    if (d < 4) {
     a.path.shift();
     if (!a.path.length) arrive(a);
     continue;
    }
    let vx = dx / d, vy = dy / d;
    for (const p of agents.values()) {
     if (p === a) continue;
     const px = a.x - p.x, py = a.y - p.y, pd = Math.hypot(px, py);
     if (pd > 1 && pd < C.separation) {
      vx += px / pd * (1 - pd / C.separation) * .8;
      vy += py / pd * (1 - pd / C.separation) * .8;
     }
    }
    const l = Math.hypot(vx, vy) || 1, step = Math.min(d, a.speed * dt), ox = a.x, oy = a.y, nx = a.x + vx / l * step, ny = a.y + vy / l * step;
    const allowed = a.returning ? WorldMap.walkable : inside;
    if (allowed(nx, ny)) { a.x = nx; a.y = ny; }
    else if (allowed(nx, a.y)) a.x = nx;
    else if (allowed(a.x, ny)) a.y = ny;
    a.moving = Math.hypot(a.x - ox, a.y - oy) > .01;
    if (Math.abs(a.x - ox) > .01) a.flip = a.x < ox;
    a.stuck = a.moving ? 0 : a.stuck + dt;
    if (a.stuck > 1.5) {
     a.path = a.returning ? WorldMap.route(a, a.goal) : route(a, a.goal);
     a.stuck = 0;
    }
    if (a.moving) a.bubbleTime = 0;
   } else {
    a.wait -= dt;
    if (a.wait <= 0) choose(a);
   }
  }
  samples.push(performance.now() - started);
  if (samples.length > 600) samples.shift();
 }

 function bubble(a) {
  if (a.bubbleTime <= 0 || !a.bubble) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, a.bubbleTime * 3);
  ctx.font = '600 13px Segoe UI';
  const w = ctx.measureText(a.bubble).width + 22, x = a.x - w / 2, y = a.y - 91;
  ctx.fillStyle = '#241b14f0';
  ctx.strokeStyle = '#9b7440';
  ctx.lineWidth = 1.6;
  rounded(x, y, w, 26, 7);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(a.x - 4, y + 26);
  ctx.lineTo(a.x, y + 31);
  ctx.lineTo(a.x + 4, y + 26);
  ctx.fill();
  ctx.fillStyle = '#f2deb0';
  ctx.textAlign = 'center';
  ctx.fillText(a.bubble, a.x, y + 18);
  ctx.restore();
 }

 function drawCampfire(cf) {
  const fire = typeof state !== 'undefined' && state.survival ? state.survival.fire : 85;
  const intensity = Math.max(0, Math.min(1, fire / 100));
  const flicker = fireFlicker();
  const wind = fireWind();
  const s = 0.42 + intensity * 0.72;

  ctx.save();
  ctx.translate(cf.x, cf.y);

  // 1. Multi-layered breathing warm firelight on the ground
  if (intensity > 0.03) {
   const outerR = 105 + intensity * 135 + flicker * 14;
   const gOuter = ctx.createRadialGradient(wind * 4, -8, 10, wind * 4, -8, outerR);
   gOuter.addColorStop(0, `rgba(255, 166, 64, ${(0.28 + intensity * 0.24 + flicker * 0.04).toFixed(3)})`);
   gOuter.addColorStop(0.45, `rgba(232, 106, 36, ${(0.12 + intensity * 0.14).toFixed(3)})`);
   gOuter.addColorStop(1, 'rgba(220, 88, 28, 0)');
   ctx.fillStyle = gOuter;
   ctx.beginPath();
   ctx.ellipse(wind * 4, -4, outerR, outerR * 0.62, 0, 0, Math.PI * 2);
   ctx.fill();

   const innerR = 46 + intensity * 34 + flicker * 5;
   const gInner = ctx.createRadialGradient(0, -8, 4, 0, -8, innerR);
   gInner.addColorStop(0, `rgba(255, 224, 130, ${(0.22 + intensity * 0.26).toFixed(3)})`);
   gInner.addColorStop(1, 'rgba(255, 132, 42, 0)');
   ctx.fillStyle = gInner;
   ctx.beginPath();
   ctx.ellipse(0, -4, innerR, innerR * 0.56, 0, 0, Math.PI * 2);
   ctx.fill();
  }

  // 2. Scorched ash pit & drop shadow
  ctx.fillStyle = 'rgba(18, 12, 9, 0.58)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 48, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241b16';
  ctx.beginPath();
  ctx.ellipse(0, 3, 38, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawPitStone = (sx, sy, rx, ry, rot, fill, rimDir) => {
   ctx.save();
   ctx.translate(sx, sy);
   ctx.rotate(rot);
   ctx.fillStyle = fill;
   ctx.strokeStyle = '#140e0b';
   ctx.lineWidth = 2.6;
   ctx.beginPath();
   ctx.moveTo(-rx, 1);
   ctx.quadraticCurveTo(-rx * 0.85, -ry * 1.05, 0, -ry);
   ctx.quadraticCurveTo(rx * 0.9, -ry * 0.95, rx, 1);
   ctx.quadraticCurveTo(rx * 0.65, ry * 0.88, 0, ry * 0.82);
   ctx.quadraticCurveTo(-rx * 0.72, ry * 0.85, -rx, 1);
   ctx.closePath();
   ctx.fill();
   // Warm flickering firelight bounce on the stone face oriented toward the fire
   if (intensity > 0.05) {
    ctx.strokeStyle = `rgba(255, 152, 62, ${(0.28 + intensity * 0.42 + flicker * 0.1).toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    if (rimDir > 0) ctx.arc(0, 0, rx * 0.72, 0.25, Math.PI - 0.25);
    else ctx.arc(0, 0, rx * 0.72, Math.PI + 0.3, Math.PI * 2 - 0.3);
    ctx.stroke();
   }
   ctx.strokeStyle = '#140e0b';
   ctx.lineWidth = 2.6;
   ctx.beginPath();
   ctx.moveTo(-rx, 1);
   ctx.quadraticCurveTo(-rx * 0.85, -ry * 1.05, 0, -ry);
   ctx.quadraticCurveTo(rx * 0.9, -ry * 0.95, rx, 1);
   ctx.quadraticCurveTo(rx * 0.65, ry * 0.88, 0, ry * 0.82);
   ctx.quadraticCurveTo(-rx * 0.72, ry * 0.85, -rx, 1);
   ctx.closePath();
   ctx.stroke();
   ctx.restore();
  };

  // 3. Back ring of chunky hand-drawn stones (behind logs & fire)
  drawPitStone(-35, -3, 11, 7.5, -0.22, '#4a403a', 1);
  drawPitStone(-20, -11, 11.5, 7, -0.1, '#584c44', 1);
  drawPitStone(0, -13, 12, 7.5, 0.04, '#453b35', 1);
  drawPitStone(20, -11, 11, 7, 0.14, '#544841', 1);
  drawPitStone(35, -3, 11.5, 7.5, 0.25, '#423833', 1);

  // 4. Glowing charred coal & ember bed
  ctx.fillStyle = '#1c1310';
  ctx.beginPath();
  ctx.ellipse(0, 0, 27, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  const coalSpots = [[-14, 1, 5.2], [-6, -4, 4.6], [4, -5, 5.0], [14, -1, 4.8], [-10, 5, 4.5], [0, 3, 5.6], [10, 4, 4.6], [-2, -1, 4.2], [7, 1, 4.4]];
  for (let i = 0; i < coalSpots.length; i++) {
   const [cx, cy, cr] = coalSpots[i];
   const pulse = 0.55 + 0.45 * Math.sin(clock * (3.2 + (i % 4) * 0.9) + i * 1.7);
   const heat = Math.max(0.08, intensity) * pulse;
   ctx.fillStyle = heat > 0.55 ? `rgba(255, 196, 78, ${heat.toFixed(2)})` : `rgba(226, 78, 28, ${(0.25 + heat * 0.75).toFixed(2)})`;
   ctx.beginPath();
   ctx.ellipse(cx, cy, cr, cr * 0.55, i * 0.4, 0, Math.PI * 2);
   ctx.fill();
  }

  // 5. Crossed split firewood logs (hand-drawn DST bold ink + hot charred glow)
  const drawLog = (x1, y1, x2, y2, thick) => {
   const ang = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1);
   ctx.save();
   ctx.translate(x1, y1);
   ctx.rotate(ang);
   ctx.fillStyle = '#5c3c24';
   ctx.strokeStyle = '#150e0a';
   ctx.lineWidth = 2.4;
   ctx.beginPath();
   ctx.roundRect(0, -thick / 2, len, thick, 4);
   ctx.fill();
   // Warm split wood grain highlight
   ctx.fillStyle = '#7c5333';
   ctx.fillRect(4, -thick * 0.28, len * 0.52, thick * 0.34);
   // Charred dark tip near center of pit
   ctx.fillStyle = '#231712';
   ctx.beginPath();
   ctx.roundRect(len * 0.58, -thick / 2, len * 0.42, thick, [0, 4, 4, 0]);
   ctx.fill();
   // Glowing ember crust along the charred inner end
   if (intensity > 0.05) {
    ctx.strokeStyle = `rgba(255, 118, 34, ${(0.35 + intensity * 0.55 + flicker * 0.1).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(len * 0.62, -thick * 0.35);
    ctx.lineTo(len * 0.94, 0);
    ctx.lineTo(len * 0.62, thick * 0.35);
    ctx.stroke();
   }
   // Re-stroke bold ink outline
   ctx.strokeStyle = '#150e0a';
   ctx.lineWidth = 2.4;
   ctx.beginPath();
   ctx.roundRect(0, -thick / 2, len, thick, 4);
   ctx.stroke();
   // Cut log end ring on outer butt
   ctx.fillStyle = '#996f48';
   ctx.beginPath();
   ctx.ellipse(2, 0, 3.2, thick * 0.45, 0, 0, Math.PI * 2);
   ctx.fill();
   ctx.stroke();
   ctx.restore();
  };
  drawLog(-33, 6, 14, -10, 10.5);
  drawLog(33, 6, -14, -10, 10.5);
  drawLog(-25, -5, 18, 4, 9);
  drawLog(25, -4, -16, 5, 9);

  // 6. Feathered curling smoke puffs (soft radial gradient, heavier when fire is low)
  const smokeAlphaBase = intensity < 0.3 ? 0.32 : 0.14;
  for (const sm of fireSmoke) {
   const u = 1 - Math.max(0, sm.life / sm.max);
   const a = Math.sin(u * Math.PI) * smokeAlphaBase;
   if (a <= 0.01) continue;
   const r = sm.r0 + (sm.r1 - sm.r0) * u;
   const sg = ctx.createRadialGradient(sm.x, sm.y, r * 0.12, sm.x, sm.y, r);
   sg.addColorStop(0, `rgba(54, 46, 42, ${a.toFixed(3)})`);
   sg.addColorStop(0.55, `rgba(42, 36, 34, ${(a * 0.45).toFixed(3)})`);
   sg.addColorStop(1, 'rgba(34, 30, 28, 0)');
   ctx.fillStyle = sg;
   ctx.beginPath();
   ctx.arc(sm.x, sm.y, r, 0, Math.PI * 2);
   ctx.fill();
  }

  // 7. Lifelike billowing S-wave flames (fluid turbulence, glowing fringe, 3 thermal layers + detached licks)
  const drawFlameRibbon = (bx, by, halfW, height, lean, sway, curl, grad, alpha = 1) => {
   const tipX = bx + lean + sway * 1.4;
   const tipY = by - height;
   const bellyY = by - height * 0.24;
   const neckY = by - height * 0.62;
   ctx.save();
   if (alpha < 1) ctx.globalAlpha = alpha;
   ctx.fillStyle = grad;
   ctx.beginPath();
   ctx.moveTo(bx - halfW * 0.86, by + 2);
   // Left billowing belly -> turbulent S-curve pinch -> curling tip
   ctx.bezierCurveTo(
    bx - halfW * 1.48 + curl * 0.45, bellyY,
    bx - halfW * 0.32 + lean * 0.45 - sway * 0.55, neckY,
    tipX, tipY
   );
   // Right asymmetric S-curve back down to rounded glowing base
   ctx.bezierCurveTo(
    bx + halfW * 0.52 + lean * 0.55 + sway * 0.72, neckY + height * 0.05,
    bx + halfW * 1.45 - curl * 0.35, bellyY + 2,
    bx + halfW * 0.86, by + 2
   );
   ctx.quadraticCurveTo(bx, by + halfW * 0.58, bx - halfW * 0.86, by + 2);
   ctx.closePath();
   ctx.fill();
   ctx.restore();
  };

  if (intensity > 0.06) {
   // Additive heat bloom behind flame heart
   ctx.save();
   ctx.globalCompositeOperation = 'lighter';
   const bloomR = 38 + intensity * 38 + flicker * 6;
   const bg = ctx.createRadialGradient(wind * 3, -22 * s, 2, wind * 3, -22 * s, bloomR);
   bg.addColorStop(0, `rgba(255, 206, 98, ${(0.32 + intensity * 0.26).toFixed(2)})`);
   bg.addColorStop(0.5, `rgba(238, 96, 26, ${(0.16 + intensity * 0.16).toFixed(2)})`);
   bg.addColorStop(1, 'rgba(210, 48, 10, 0)');
   ctx.fillStyle = bg;
   ctx.beginPath();
   ctx.arc(wind * 3, -22 * s, bloomR, 0, Math.PI * 2);
   ctx.fill();
   ctx.restore();

   // Layer A: Soft glowing outer crimson-orange heat fringe + billowing main tongues
   const outerGrad = ctx.createLinearGradient(0, 4, 0, -62 * s);
   outerGrad.addColorStop(0, '#b5280d');
   outerGrad.addColorStop(0.38, '#e35317');
   outerGrad.addColorStop(0.78, '#f58c24');
   outerGrad.addColorStop(1, 'rgba(255, 196, 72, 0.82)');
   const outerDefs = [
    [-11 * s, -2, 12.5 * s, (37 + Math.sin(clock * 8.4 + 0.5) * 7 + Math.cos(clock * 14.8) * 3) * s, (-5 + wind * 9) * s, Math.sin(clock * 10.2 + 1.1) * 6.5 * s, Math.cos(clock * 7.1) * 5 * s],
    [11 * s, -2, 12 * s, (35 + Math.cos(clock * 9.1 + 2.2) * 7 + Math.sin(clock * 15.6) * 3) * s, (5 + wind * 9) * s, Math.cos(clock * 10.8 + 2.4) * 6.5 * s, Math.sin(clock * 7.6 + 1.5) * 5 * s],
    [0, -3, 17 * s, (52 + Math.sin(clock * 7.3) * 8 + Math.sin(clock * 13.9 + 1.2) * 4.5) * s, wind * 12 * s, Math.sin(clock * 11.4 + 0.3) * 7.5 * s, Math.sin(clock * 6.4) * 6 * s]
   ];
   for (const [bx, by, hw, h, lean, sw, crl] of outerDefs) {
    drawFlameRibbon(bx, by, hw * 1.16, h * 1.05, lean, sw, crl, 'rgba(214, 62, 16, 0.32)', 0.9);
    drawFlameRibbon(bx, by, hw, h, lean, sw, crl, outerGrad, 0.96);
   }

   // Layer B: Mid luminous amber-gold fluid tongues
   const midGrad = ctx.createLinearGradient(0, 2, 0, -46 * s);
   midGrad.addColorStop(0, '#ee781c');
   midGrad.addColorStop(0.45, '#ffbe3c');
   midGrad.addColorStop(1, 'rgba(255, 240, 148, 0.9)');
   const midDefs = [
    [-6 * s, -1, 9.5 * s, (31 + Math.sin(clock * 10.8 + 1.7) * 5.5) * s, (-3 + wind * 8) * s, Math.sin(clock * 13.2 + 0.5) * 5.5 * s, Math.sin(clock * 8.9) * 4 * s],
    [6 * s, -1, 9 * s, (29 + Math.cos(clock * 10.1 + 0.6) * 5.5) * s, (3 + wind * 8) * s, Math.cos(clock * 13.6 + 2.2) * 5.5 * s, Math.cos(clock * 8.3) * 4 * s],
    [0, -2, 12 * s, (40 + Math.sin(clock * 9.4 + 2.6) * 6.5 + flicker * 3) * s, wind * 10 * s, Math.sin(clock * 14.4 + 1.4) * 6 * s, Math.sin(clock * 9.2 + 0.7) * 4.5 * s]
   ];
   for (const [bx, by, hw, h, lean, sw, crl] of midDefs) {
    drawFlameRibbon(bx, by, hw, h, lean, sw, crl, midGrad, 0.96);
   }

   // Layer C: White-hot incandescent flame heart hugging the burning logs
   const coreGrad = ctx.createRadialGradient(0, -8 * s, 2, 0, -10 * s, 22 * s);
   coreGrad.addColorStop(0, '#fffef2');
   coreGrad.addColorStop(0.48, '#fff2ad');
   coreGrad.addColorStop(1, 'rgba(255, 206, 84, 0.12)');
   drawFlameRibbon(0, 0, 8.8 * s + flicker * 1.1, (24 + Math.sin(clock * 12.8) * 3.8) * s, wind * 4.5 * s, Math.sin(clock * 16.4) * 3 * s, Math.cos(clock * 11.1) * 2.5 * s, coreGrad, 0.98);

   // Layer D: Detached curling flame licks pinching off the top!
   for (const w of fireWisps) {
    const u = 1 - Math.max(0, w.life / w.max);
    const sz = w.size * (1 - u * 0.78);
    if (sz < 1.1) continue;
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(Math.atan2(w.vx, -w.vy) * 0.55);
    ctx.globalAlpha = Math.min(1, (1 - u) * 1.35);
    ctx.fillStyle = u < 0.35 ? '#ffe174' : u < 0.72 ? '#f58222' : '#c93a14';
    ctx.beginPath();
    ctx.moveTo(0, -sz * 1.75);
    ctx.bezierCurveTo(sz * 0.95, -sz * 0.55, sz * 0.72, sz * 0.55, 0, sz * 0.82);
    ctx.bezierCurveTo(-sz * 0.85, sz * 0.48, -sz * 0.65, -sz * 0.45, 0, -sz * 1.75);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
   }
  }

  // 8. Front ring stones (drawn OVER log base for crisp 2.5D stone-pit depth!)
  drawPitStone(-29, 8, 11.5, 7.2, 0.24, '#544942', -1);
  drawPitStone(-11, 13, 12, 7.5, 0.08, '#463c36', -1);
  drawPitStone(11, 13, 12, 7.5, -0.09, '#594d45', -1);
  drawPitStone(29, 8, 11.5, 7.2, -0.22, '#483e38', -1);

  // 9. Live swirling sparks & glowing embers with motion trails
  if (intensity > 0.05) {
   for (const sp of fireSparks) {
    const u = 1 - Math.max(0, sp.life / sp.max);
    const alpha = Math.sin(Math.min(1, u * 4) * Math.PI * 0.5) * (1 - u) * (0.55 + intensity * 0.45);
    if (alpha <= 0.02) continue;
    ctx.save();
    ctx.globalAlpha = alpha;
    const col = u < 0.3 ? '#fff7c4' : u < 0.68 ? '#ffb440' : '#db4c1d';
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1, sp.size * (1 - u * 0.5));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sp.px, sp.py);
    ctx.lineTo(sp.x, sp.y);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.size * (1 - u * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
   }
  }

  ctx.restore();
  if (fire < 30) labelAt('⚠ Lửa sắp tàn · Cần củi', cf.x, cf.y - 68, '#ffd49c', '#451d14ee');
  else labelAt(cf.name, cf.x, cf.y + 34, '#f4d99f', '#211812eb');
 }

 function render() {
  sync();
  const drawables = WorldMap.collectDepthDrawables ? WorldMap.collectDepthDrawables(clock) : [];
  if (buildingsOn()) {
   for (const s of window.AMBIENCE_CONFIG.village.buildings) {
    drawables.push({ y: s.footprint[3], draw: () => drawBuildingArt(s.id, s.x, s.y, selectedStation === s.id) });
   }
  }
  const cf = window.AMBIENCE_CONFIG.village.campfire;
  if (cf) {
   drawables.push({ y: cf.footprint[3], draw: () => drawCampfire(cf) });
  }
  const squadMap = new Map((WorldMap.squad ? WorldMap.squad() : []).map(s => [s.id, s]));
  for (const a of agents.values()) {
   const sq = squadMap.get(a.id);
   drawables.push({
    y: a.y,
    draw: () => {
     if (a.id === controlled) {
      ctx.strokeStyle = '#f2c166';
      ctx.fillStyle = '#d48d3a3a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(a.x, a.y + 3, 24, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
     } else if (sq) {
      ctx.strokeStyle = '#89b88a88';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(a.x, a.y + 3, 20, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
     }
     ctx.fillStyle = '#120d0a4d';
     ctx.beginPath();
     ctx.ellipse(a.x, a.y + 4, 18, 6, 0, 0, Math.PI * 2);
     ctx.fill();
     if (sq && sq.shield > 0) {
      ctx.strokeStyle = '#87c6c299';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(a.x, a.y - 32, 32, 42, 0, 0, Math.PI * 2);
      ctx.stroke();
     }
     const atkT = Math.max(sq ? sq.anim : 0, a.combatAnim || 0);
     const isFighting = atkT > 0;
     const frame = isFighting ? (atkT > .19 ? 4 : 5) : a.moving ? 2 + Math.floor(clock * 7) % 2 : a.mode === 'working' ? 4 + Math.floor(clock * 2.2) % 2 : Math.floor(clock * 1.8) % 2;
     const size = a.id === 'hero' ? 84 : 78;
     const lungeX = isFighting ? Math.sin(Math.min(1, atkT / 0.38) * Math.PI) * (a.flip ? -8 : 8) : 0;
     drawSprite(a.id, frame, a.x + lungeX, a.y - (a.moving ? Math.abs(Math.sin(clock * 18)) * 2 : 0), size, a.flip, sq && sq.hp <= 0 ? 0.35 : 1);
     if (sq) CombatVFX.entity(sq, size);
     if (sq && (sq.hp < sq.maxHp || !WorldMap.isInSafeCamp(a.x, a.y))) {
      const by = a.y - size * 0.88;
      ctx.fillStyle = '#16100cd8';
      rounded(a.x - 24, by, 48, 5, 2); ctx.fill();
      ctx.fillStyle = sq.hp / sq.maxHp < 0.35 ? '#d4634c' : '#7bbd74';
      rounded(a.x - 24, by, 48 * Math.max(0, sq.hp / sq.maxHp), 5, 2); ctx.fill();
     }
    }
   });
  }
  drawables.sort((a, b) => a.y - b.y).forEach(a => a.draw());
  for (const a of agents.values()) {
   if (a.id === controlled) labelAt(byId[a.id].name + ' · Bạn', a.x, a.y - 84, '#f6dfb2', '#261b12ee');
   else bubble(a);
  }
  const player = agents.get(controlled);
  if (player?.goal) {
   ctx.strokeStyle = '#f2cf84';
   ctx.lineWidth = 2.2;
   ctx.beginPath();
   ctx.ellipse(player.goal[0], player.goal[1], 12, 6, 0, 0, Math.PI * 2);
   ctx.stroke();
  }
  if (buildingsOn()) {
   for (const [id, s] of Object.entries(STATIONS)) {
    if (state.jobs[id].pending) labelAt('✧ ' + state.jobs[id].pending + ' lượt', s.x, s.y - 165, '#f4dca6', '#2a1e13f0');
   }
  }
  if (debug) {
   ctx.lineWidth = 1;
   for (const a of agents.values()) {
    if (!a.path.length) continue;
    ctx.strokeStyle = '#6da1b8';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    a.path.forEach(p => ctx.lineTo(p.x, p.y));
    ctx.stroke();
   }
   ctx.strokeStyle = '#c45e4e';
   activeObstacles().forEach(([a, b, c, d]) => ctx.strokeRect(a, b, c - a, d - b));
  }
 }

 function atmosphere(v) {
  const surv = typeof state !== 'undefined' && state.survival ? state.survival : { fire: 85, hunger: 85, sanity: 90, clock: 0.12 };
  const cfg = window.AMBIENCE_CONFIG.survival || { duskAt: 0.55, nightAt: 0.78 };
  const t = surv.clock || 0;
  let darkAlpha = 0.06, duskTint = 0;
  if (t >= cfg.duskAt && t < cfg.nightAt) {
   const u = (t - cfg.duskAt) / (cfg.nightAt - cfg.duskAt);
   darkAlpha = 0.06 + u * 0.28;
   duskTint = Math.sin(u * Math.PI) * 0.18;
  } else if (t >= cfg.nightAt) {
   const u = (t - cfg.nightAt) / (1 - cfg.nightAt);
   const fadeOut = u > 0.85 ? (1 - u) / 0.15 : 1;
   const targetNight = surv.fire < 20 ? 0.68 : 0.52;
   darkAlpha = 0.34 + (targetNight - 0.34) * Math.min(1, u * 4) * fadeOut;
  }

  // Drifting embers / dust motes in world space
  ctx.save();
  ctx.translate(canvasW / 2, canvasH / 2);
  ctx.scale(v.scale, v.scale);
  ctx.translate(-v.x, -v.y);
  for (const m of motes) {
   const pulse = 0.4 + 0.5 * Math.sin(clock * 4 + m.phase);
   ctx.fillStyle = `rgba(246, 178, 86, ${(pulse * (0.28 + darkAlpha * 0.6)).toFixed(2)})`;
   ctx.beginPath();
   ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
   ctx.fill();
  }
  ctx.restore();

  if (duskTint > 0.01) {
   ctx.fillStyle = `rgba(128, 62, 46, ${duskTint.toFixed(3)})`;
   ctx.fillRect(0, 0, canvasW, canvasH);
  }

  if (darkAlpha > 0.07) {
   if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCtx = lightCanvas.getContext('2d');
   }
   if (lightCanvas.width !== canvasW || lightCanvas.height !== canvasH) {
    lightCanvas.width = Math.max(1, Math.round(canvasW));
    lightCanvas.height = Math.max(1, Math.round(canvasH));
   }
   lightCtx.clearRect(0, 0, lightCanvas.width, lightCanvas.height);
   lightCtx.globalCompositeOperation = 'source-over';
   lightCtx.fillStyle = `rgba(12, 10, 18, ${darkAlpha.toFixed(3)})`;
   lightCtx.fillRect(0, 0, lightCanvas.width, lightCanvas.height);

   lightCtx.globalCompositeOperation = 'destination-out';
   const punch = (wx, wy, wr) => {
    if (wr <= 2) return;
    const sx = (wx - v.x) * v.scale + canvasW / 2;
    const sy = (wy - v.y) * v.scale + canvasH / 2;
    const sr = wr * v.scale;
    const g = lightCtx.createRadialGradient(sx, sy, sr * 0.14, sx, sy, sr);
    g.addColorStop(0, 'rgba(0,0,0,0.96)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.58)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lightCtx.fillStyle = g;
    lightCtx.beginPath();
    lightCtx.arc(sx, sy, sr, 0, Math.PI * 2);
    lightCtx.fill();
   };

   const cf = window.AMBIENCE_CONFIG.village.campfire;
   if (cf && surv.fire > 0) punch(cf.x, cf.y - 12, 175 + surv.fire * 2.9 + fireFlicker() * 14);
   if (buildingsOn()) {
    punch(CX - 260, CY - 115, 115);
    punch(CX + 260, CY - 115, 125);
   }
   for (const r of window.AMBIENCE_CONFIG.world.regions) {
    if (r.stageId > 0 && WorldMap.isRegionUnlocked(r) && r.outpost) punch(r.outpost[0], r.outpost[1] - 35, 240);
   }
   if (buildingsOn() && typeof state !== 'undefined' && state.builtPlots && WorldMap.allPlots) {
    for (const pl of WorldMap.allPlots()) {
     const b = state.builtPlots[pl.id];
     if (b) punch(pl.x, pl.y - 20, b.type === 'guard' ? 280 : 165);
    }
   }
   const p = playerPosition();
   if (p) punch(p.x, p.y - 24, 185);

   ctx.drawImage(lightCanvas, 0, 0);
  }

  // Low sanity gothic edge tendrils
  if (surv.sanity < 40) {
   const sAlpha = ((40 - surv.sanity) / 40) * 0.55;
   const vg = ctx.createRadialGradient(canvasW / 2, canvasH / 2, Math.min(canvasW, canvasH) * 0.25, canvasW / 2, canvasH / 2, Math.max(canvasW, canvasH) * 0.7);
   vg.addColorStop(0, 'rgba(10, 6, 14, 0)');
   vg.addColorStop(1, `rgba(10, 6, 14, ${sAlpha.toFixed(2)})`);
   ctx.fillStyle = vg;
   ctx.fillRect(0, 0, canvasW, canvasH);
  }
 }

 function snapshot() {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
   controlled,
   agents: [...agents.values()].map(a => ({ id: a.id, x: a.x, y: a.y, job: a.job, mode: a.mode, moving: a.moving, returning: !!a.returning, activity: a.activity, goal: a.goal, path: a.path.map(p => ({ ...p })) })),
   transitions: history.slice(),
   profile: { samples: samples.length, mean: samples.reduce((a, b) => a + b, 0) / (samples.length || 1), p95: sorted[Math.floor(sorted.length * .95)] || 0, max: sorted.at(-1) || 0 }
  };
 }

 function playerPosition() {
  const a = agents.get(controlled);
  return a ? { id: a.id, x: a.x, y: a.y } : null;
 }

 function getAgent(id) {
  return agents.get(id) || null;
 }

 function agentPos(id) {
  const a = agents.get(id);
  return a ? { x: a.x, y: a.y } : null;
 }

 return {
  update,
  render,
  atmosphere,
  snapshot,
  playerPosition,
  getAgent,
  agentPos,
  select,
  clickMove,
  cancelMove,
  pick,
  controlled: () => controlled,
  walkable: inside,
  setDebug: v => { debug = !!v; },
  inspect: p => {
   const a = [...agents.values()].find(a => Math.hypot(a.x - p.x, a.y - p.y) < 35);
   if (a) { toast(byId[a.id].name + ' · ' + a.activity); return true; }
   return false;
  }
 };
})();

const CombatVFX = (() => {
 const C = window.AMBIENCE_CONFIG.vfx;
 let particles = [], effects = [], shots = [], clock = 0, shakeTime = 0, shakePower = 0, owner = null;
 const tinted = new Map(), counts = {}, types = {}, stats = { peakParticles: 0, peakEffects: 0, dropped: 0 };

 function bounded(arr, max) {
  if (arr.length > max) { stats.dropped += arr.length - max; arr.splice(0, arr.length - max); }
 }

 function fx(type, x, y, element = 'physical', opts = {}) {
  effects.push({ type, x, y, element, life: opts.life || .65, max: opts.life || .65, seed: AmbienceRandom() * 10, ...opts });
  bounded(effects, C.maxEffects);
  counts[element] = (counts[element] || 0) + 1;
  stats.peakEffects = Math.max(stats.peakEffects, effects.length);
 }

 function emit(x, y, element, n, force = 100, shape = 'spark') {
  const color = EL[element]?.color || '#d6b479';
  for (let i = 0; i < n; i++) {
   const angle = AmbienceRandom() * Math.PI * 2, speed = cosmeticBetween(force * .3, force), life = cosmeticBetween(.3, .8);
   particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 20, life, max: life, color, element, size: cosmeticBetween(2, 5), rotation: AmbienceRandom() * Math.PI, spin: cosmeticBetween(-4, 4), shape, gravity: element === 'fire' ? -45 : C.particleGravity });
  }
  bounded(particles, C.maxParticles);
  stats.peakParticles = Math.max(stats.peakParticles, particles.length);
 }

 function hit(target, element = 'physical', amount = 0, source) {
  target.vfxFlash = C.flashSeconds;
  emit(target.x, target.y - 35, element, C.impactParticles, 70, element === 'nature' ? 'leaf' : element === 'ice' ? 'shard' : 'spark');
  fx('impact', target.x, target.y - 40, element, { life: .23, radius: 17 });
  if (target.hp <= 0) {
   emit(target.x, target.y - 25, element, C.deathParticles, 120, 'dust');
   fx('death', target.x, target.y - 12, element, { radius: 50, life: .55 });
  }
  if (amount > 85 || target.boss && amount > 55) shake(2);
 }

 function hurt(target) {
  target.vfxFlash = C.flashSeconds;
  emit(target.x, target.y - 30, 'physical', 4, 60);
 }

 function shake(power = 3) {
  shakeTime = C.shakeSeconds;
  shakePower = Math.min(C.maxShakePixels, power);
 }

 function projectile(a, e, big = false) {
  const type = a.c.group === 'archers' ? 'arrow' : a.c.element === 'lightning' ? 'bolt' : 'orb';
  shots.push({ type, x: a.x + (a.flip ? -12 : 12), y: a.y - 54, tx: e.x, ty: e.y - 39, element: a.c.element, life: C.projectileSeconds, max: C.projectileSeconds, big });
  types[type] = (types[type] || 0) + 1;
  bounded(shots, C.maxProjectiles);
 }

 function attack(a, e) {
  if (a.basicRange > 120) { projectile(a, e); return; }
  fx('slash', (a.x + e.x) / 2, (a.y + e.y) / 2 - 38, a.c.element, { angle: Math.atan2(e.y - a.y, e.x - a.x), radius: 59, life: .26 });
 }

 function cast(a, target, skill) {
  const element = a.c.element;
  const activeParty = battle ? battle.party : (WorldMap.squad ? WorldMap.squad() : []);
  const activeEnemies = battle ? battle.enemies : (WorldMap.monsters ? WorldMap.monsters() : []);
  fx('rune', a.x, a.y, element, { radius: 52, life: .65 });
  if (['heal', 'self', 'haste', 'barrier'].includes(skill.kind)) {
   for (const p of activeParty.filter(p => p.hp > 0)) {
    fx(skill.kind === 'barrier' ? 'barrier' : 'heal', p.x, p.y, element, { radius: 58, life: 1 });
    emit(p.x, p.y - 30, element, 12, 60, skill.kind === 'barrier' ? 'shard' : 'plus');
   }
   return;
  }
  if (!target) return;
  fx('nova', target.x, target.y - 15, element, { radius: Math.min(130, skill.radius || 75), life: .8 });
  emit(target.x, target.y - 38, element, C.skillParticles, 150, element === 'nature' ? 'leaf' : element === 'ice' || element === 'earth' ? 'shard' : 'spark');
  if (a.basicRange > 120) projectile(a, target, true);
  else fx('slash', a.x + (a.flip ? -40 : 40), a.y - 40, element, { angle: Math.atan2(target.y - a.y, target.x - a.x), radius: 94, life: .4 });
  if (element === 'lightning') {
   const others = [target, ...activeEnemies.filter(e => e !== target && e.hp > 0 && Math.hypot(e.x - a.x, e.y - a.y) < 380)].slice(0, 3);
   let from = a;
   for (const e of others) {
    fx('lightning', from.x, from.y - 50, element, { tx: e.x, ty: e.y - 45, life: .36 });
    from = e;
   }
  }
  if (element === 'earth' || element === 'fire') shake(3);
 }

 function update(dt) {
  const curOwner = battle || 'wild';
  if (owner !== curOwner) { particles = []; effects = []; shots = []; owner = curOwner; shakeTime = 0; }
  if (battle && (battle.paused || battle.done)) return;
  if (!battle && (page !== 'home' || $('#modalRoot')?.firstElementChild)) return;
  clock += dt;
  shakeTime = Math.max(0, shakeTime - dt);
  if (battle) {
   for (const a of [...battle.party, ...battle.enemies]) a.vfxFlash = Math.max(0, (a.vfxFlash || 0) - dt);
  }
  particles = particles.filter(p => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.gravity * dt; p.vx *= Math.exp(-dt * 1.4); p.rotation += p.spin * dt; return p.life > 0; });
  effects = effects.filter(e => (e.life -= dt) > 0);
  shots = shots.filter(s => (s.life -= dt) > 0);
 }

 function halo(x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color + '00');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
 }

 function star(x, y, r, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
   const a = i * Math.PI / 4, d = i % 2 ? r * .22 : r;
   i ? ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d) : ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
 }

 function ground() {
  for (const e of effects) {
   const u = 1 - e.life / e.max, c = EL[e.element].color;
   if (!['rune', 'heal', 'barrier', 'nova', 'death'].includes(e.type)) continue;
   ctx.save();
   ctx.globalAlpha = (1 - u) * .55;
   ctx.strokeStyle = '#18110c';
   ctx.lineWidth = 4;
   ctx.beginPath();
   ctx.ellipse(e.x, e.y, e.radius * (.65 + u * .35), e.radius * (.26 + u * .14), 0, 0, Math.PI * 2);
   ctx.stroke();
   ctx.strokeStyle = c;
   ctx.lineWidth = 2;
   ctx.fillStyle = c + '24';
   ctx.fill();
   ctx.stroke();
   if (e.type === 'rune') {
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.ellipse(e.x, e.y, e.radius * .8, e.radius * .3, 0, 0, Math.PI * 2);
    ctx.stroke();
   }
   ctx.restore();
  }
 }

 function lightning(e) {
  const c = EL[e.element].color;
  ctx.save();
  ctx.lineCap = 'round';
  const points = [];
  for (let i = 0; i <= 7; i++) {
   const p = i / 7;
   points.push([e.x + (e.tx - e.x) * p + (i && i < 7 ? Math.sin(i * 7 + Math.floor(clock * 22)) * 13 : 0), e.y + (e.ty - e.y) * p + (i && i < 7 ? Math.cos(i * 9 + Math.floor(clock * 20)) * 12 : 0)]);
  }
  for (const [width, color] of [[10, '#16110caa'], [6, c], [2, '#f9ebbf']]) {
   ctx.strokeStyle = color;
   ctx.lineWidth = width;
   ctx.beginPath();
   points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
   ctx.stroke();
  }
  ctx.restore();
 }

 function overlay() {
  ctx.save();
  for (const s of shots) {
   const u = 1 - s.life / s.max, x = s.x + (s.tx - s.x) * u, y = s.y + (s.ty - s.y) * u - Math.sin(u * Math.PI) * 12, c = EL[s.element].color, angle = Math.atan2(s.ty - s.y, s.tx - s.x);
   ctx.save();
   ctx.translate(x, y);
   ctx.rotate(angle);
   if (s.type === 'arrow') {
    ctx.strokeStyle = '#18110b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(6, 0); ctx.stroke();
    ctx.strokeStyle = '#8b643b'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#f2dcb0'; ctx.strokeStyle = '#18110b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(2, -5); ctx.lineTo(2, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-27, -5); ctx.lineTo(-20, 0); ctx.lineTo(-27, 5); ctx.stroke();
   } else if (s.type === 'bolt') {
    ctx.strokeStyle = '#16110d'; ctx.lineWidth = s.big ? 9 : 7; ctx.beginPath(); ctx.moveTo(-32, 0); ctx.lineTo(-12, -7); ctx.lineTo(-17, 5); ctx.lineTo(7, 0); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = s.big ? 6 : 4; ctx.stroke();
    ctx.strokeStyle = '#f8ebc2'; ctx.lineWidth = 2; ctx.stroke();
   } else {
    ctx.strokeStyle = c + '66'; ctx.lineWidth = s.big ? 9 : 5; ctx.beginPath(); ctx.moveTo(-35, 0); ctx.lineTo(0, 0); ctx.stroke();
    ctx.shadowColor = c; ctx.shadowBlur = 16; ctx.fillStyle = c; ctx.strokeStyle = '#17110d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, s.big ? 11 : 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = '#f7ebc2';
    ctx.beginPath(); ctx.arc(-1, -1, s.big ? 4.5 : 2.5, 0, Math.PI * 2); ctx.fill();
   }
   ctx.restore();
  }
  for (const e of effects) {
   const u = 1 - e.life / e.max, c = EL[e.element].color;
   ctx.save();
   ctx.globalAlpha = Math.min(1, (1 - u) * 2);
   if (e.type === 'slash') {
    ctx.translate(e.x, e.y); ctx.rotate(e.angle || 0); ctx.scale(1, .8);
    const r = e.radius, start = -1.5 + u * .8, end = 1.25 + u * .8;
    ctx.fillStyle = c; ctx.strokeStyle = '#18110c'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, r, start, end); ctx.arc(-r * .16, 0, r * .88, end, start, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#f6e4b4'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, r * .97, start + .2, end - .15); ctx.stroke();
   } else if (e.type === 'impact') {
    ctx.translate(e.x, e.y); ctx.fillStyle = '#f7e5b4'; star(0, 0, e.radius * (.5 + u), u * .8);
    ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, e.radius * (.5 + u * 1.8), 0, Math.PI * 2); ctx.stroke();
   } else if (e.type === 'lightning') {
    lightning(e);
   } else if (e.type === 'heal' || e.type === 'barrier') {
    halo(e.x, e.y - 40, 65, c, (1 - u) * .3);
    ctx.fillStyle = e.type === 'heal' ? '#dce8a8' : c;
    for (let i = 0; i < 6; i++) {
     const angle = i * Math.PI / 3 + u * 2, x = e.x + Math.cos(angle) * 38, y = e.y - 20 - u * 65 + Math.sin(angle) * 14;
     if (e.type === 'heal') { ctx.fillRect(x - 2, y - 6, 4, 12); ctx.fillRect(x - 6, y - 2, 12, 4); } else star(x, y, 6, u);
    }
   } else if (e.type === 'nova') {
    halo(e.x, e.y - 22, e.radius * (.3 + u * .5), c, (1 - u) * .5);
    if (e.element === 'fire') {
     for (let i = 0; i < 7; i++) {
      const x = e.x + Math.sin(i * 8) * e.radius * .55, y = e.y - Math.abs(Math.sin(i * 4)) * 20, h = (1 - u) * 60;
      ctx.fillStyle = i % 2 ? '#f0be5f' : '#d26b3d'; ctx.strokeStyle = '#18110c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 11, y); ctx.quadraticCurveTo(x - 19, y - h * .4, x + 3, y - h); ctx.quadraticCurveTo(x + 1, y - h * .25, x + 13, y); ctx.closePath(); ctx.fill(); ctx.stroke();
     }
    } else if (e.element === 'ice' || e.element === 'earth') {
     for (let i = 0; i < 7; i++) {
      const angle = i * Math.PI * 2 / 7, x = e.x + Math.cos(angle) * e.radius * .55, y = e.y + Math.sin(angle) * e.radius * .27, h = Math.sin(Math.PI * u) * 55;
      ctx.fillStyle = i % 2 ? c : e.element === 'ice' ? '#c8e4e6' : '#baa480'; ctx.strokeStyle = '#18110c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x - 6, y - h * .65); ctx.lineTo(x + 3, y - h); ctx.lineTo(x + 12, y - h * .3); ctx.lineTo(x + 9, y + 5); ctx.closePath(); ctx.fill(); ctx.stroke();
     }
    } else if (e.element === 'wind' || e.element === 'shadow') {
     ctx.strokeStyle = c;
     for (let i = 0; i < 3; i++) { ctx.lineWidth = 5 - i; ctx.beginPath(); ctx.ellipse(e.x, e.y - 12 - i * 17, e.radius * (.35 + u * .5), 20, 0, u * 5 + i, u * 5 + i + 3.2); ctx.stroke(); }
    } else {
     ctx.strokeStyle = c; ctx.lineWidth = 3;
     for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = e.radius * u; ctx.beginPath(); ctx.moveTo(e.x + Math.cos(a) * r * .6, e.y + Math.sin(a) * r * .4 - 20); ctx.lineTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r * .6 - 30); ctx.stroke(); }
    }
   }
   ctx.restore();
  }
  for (const p of particles) {
   const alpha = Math.min(1, p.life / p.max * 1.6);
   ctx.save();
   ctx.globalAlpha = alpha;
   ctx.translate(p.x, p.y);
   ctx.rotate(p.rotation);
   ctx.fillStyle = p.color;
   if (p.shape === 'leaf') {
    ctx.beginPath(); ctx.ellipse(0, 0, p.size * 1.8, p.size * .7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1d1812'; ctx.lineWidth = .9; ctx.stroke();
   } else if (p.shape === 'shard') {
    ctx.beginPath(); ctx.moveTo(0, -p.size * 2); ctx.lineTo(p.size, p.size); ctx.lineTo(-p.size, p.size); ctx.closePath(); ctx.fill();
   } else if (p.shape === 'plus') {
    ctx.fillRect(-p.size, -1, p.size * 2, 2); ctx.fillRect(-1, -p.size, 2, p.size * 2);
   } else if (p.shape === 'dust') {
    ctx.globalAlpha = alpha * .45; ctx.beginPath(); ctx.arc(0, 0, p.size * 2, 0, Math.PI * 2); ctx.fill();
   } else star(0, 0, p.size);
   ctx.restore();
  }
  ctx.restore();
 }

 function entity(a, size) {
  if (a.vfxFlash > 0) {
   let tint = tinted.get(a.id);
   const im = images[a.id];
   if (!tint && im?.complete && im.naturalWidth) {
    tint = document.createElement('canvas');
    tint.width = im.naturalWidth;
    tint.height = im.naturalHeight;
    const c = tint.getContext('2d');
    c.drawImage(im, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#f8ebc2';
    c.fillRect(0, 0, tint.width, tint.height);
    tinted.set(a.id, tint);
   }
   if (tint) {
    const tNow = battle ? battle.t : clock;
    const frame = a.anim > 0 ? (a.anim > .22 ? 4 : 5) : a.moving ? 2 + Math.floor(tNow * 9) % 2 : Math.floor(tNow * 2) % 2;
    ctx.save();
    ctx.globalAlpha = a.vfxFlash / C.flashSeconds * .66;
    ctx.translate(a.x, a.y);
    if (a.flip) ctx.scale(-1, 1);
    const fw = tint.width / 6;
    ctx.drawImage(tint, frame * fw, 0, fw, tint.height, -size / 2, -size * .89, size, size);
    ctx.restore();
   }
  }
  if (a.burn > 0) {
   ctx.save();
   ctx.fillStyle = '#ea9f46';
   for (let i = 0; i < 3; i++) { const x = a.x - 16 + i * 16, y = a.y - 18 - Math.abs(Math.sin(clock * 6 + i)) * 16; star(x, y, 5, clock + i); }
   ctx.restore();
  }
  if (a.freeze > 0) {
   const element = a.vfxStatusElement || 'ice';
   ctx.save();
   ctx.lineWidth = 2;
   if (element === 'ice') {
    ctx.fillStyle = '#cfeaf0'; star(a.x, a.y - 83, 11, clock * .3);
    ctx.strokeStyle = '#7ba8b4';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(a.x - 25 + i * 20, a.y); ctx.lineTo(a.x - 16 + i * 20, a.y - 25); ctx.lineTo(a.x - 7 + i * 20, a.y); ctx.stroke(); }
   } else if (element === 'nature') {
    ctx.strokeStyle = '#4e6c3b';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(a.x, a.y - 8 - i * 9, 30, 8, i * .2, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#97b56a'; star(a.x + 27, a.y - 22, 6, clock);
   } else {
    ctx.fillStyle = EL[element].color;
    for (let i = 0; i < 3; i++) { const angle = clock * 3 + i * Math.PI * 2 / 3; star(a.x + Math.cos(angle) * 22, a.y - 79 + Math.sin(angle) * 7, 6, angle); }
   }
   ctx.restore();
  }
 }

 function snapshot() {
  return { particles: particles.length, effects: effects.length, projectiles: shots.length, counts: { ...counts }, projectileTypes: { ...types }, ...stats };
 }

 return {
  update,
  ground,
  overlay,
  entity,
  hit,
  hurt,
  attack,
  cast,
  shake,
  snapshot,
  offset: () => shakeTime > 0 ? { x: Math.sin(clock * 92) * shakePower * shakeTime / C.shakeSeconds, y: Math.cos(clock * 79) * shakePower * .6 * shakeTime / C.shakeSeconds } : { x: 0, y: 0 }
 };
})();
