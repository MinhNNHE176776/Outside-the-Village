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
     const pose = sq && CombatVFX.pose ? CombatVFX.pose(sq) : null;
     const zAlt = pose?.z || 0;
     const shadowScale = Math.max(0.42, 1 - zAlt / 155);
     ctx.fillStyle = `rgba(18, 13, 10, ${(0.30 * shadowScale).toFixed(2)})`;
     ctx.beginPath();
     ctx.ellipse(a.x + (pose?.ox || 0) * 0.4, a.y + 4, 18 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
     ctx.fill();
     if (sq && sq.shield > 0) {
      ctx.strokeStyle = '#87c6c299';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(a.x + (pose?.ox || 0), a.y - 32 - zAlt, 32, 42, 0, 0, Math.PI * 2);
      ctx.stroke();
     }
     const atkT = Math.max(sq ? sq.anim : 0, a.combatAnim || 0);
     const isFighting = atkT > 0 || !!(pose && pose.active);
     const frame = pose?.frame != null ? pose.frame : isFighting ? (atkT > .19 ? 4 : 5) : a.moving ? 2 + Math.floor(clock * 7) % 2 : a.mode === 'working' ? 4 + Math.floor(clock * 2.2) % 2 : Math.floor(clock * 1.8) % 2;
     const size = a.id === 'hero' ? 84 : 78;
     const walkBob = (a.moving && zAlt <= 0.5) ? Math.abs(Math.sin(clock * 18)) * 2.5 : 0;
     const baseLunge = (!pose?.active && isFighting) ? Math.sin(Math.min(1, atkT / 0.38) * Math.PI) * (a.flip ? -8 : 8) : 0;
     const drawPose = pose ? { ...pose, ox: (pose.ox || 0) + baseLunge } : (baseLunge ? { ox: baseLunge } : null);
     drawSprite(a.id, frame, a.x, a.y - walkBob, size, a.flip, sq && sq.hp <= 0 ? 0.35 : 1, drawPose);
     if (sq) CombatVFX.entity(sq, size, drawPose);
     if (sq && (sq.hp < sq.maxHp || !WorldMap.isInSafeCamp(a.x, a.y))) {
      const by = a.y - size * 0.88 - zAlt;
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
 const motionMap = new Map();

 function bounded(arr, max) {
  if (arr.length > max) { stats.dropped += arr.length - max; arr.splice(0, arr.length - max); }
 }

 function motionKey(ent) {
  if (!ent) return null;
  if (ent.uid != null) return 'm:' + ent.uid;
  if (!battle && ent.id) return 's:' + ent.id;
  return ent;
 }

 function ensureMotion(ent) {
  const key = motionKey(ent);
  if (!key) return null;
  let m = motionMap.get(key);
  if (!m) {
   m = {
    ent,
    z: 0, vz: 0, grav: 840, bounced: false,
    sx: 1, sy: 1, vsx: 0, vsy: 0,
    rot: 0, vrot: 0, tumble: 0,
    ox: 0, oy: 0,
    act: null, actT: 0, actDur: 0, actDir: 1, actHeight: 64, actSlammed: false, actEl: 'physical', actX: 0, actY: 0, actRad: 170
   };
   motionMap.set(key, m);
  } else {
   m.ent = ent;
  }
  return m;
 }

 function fx(type, x, y, element = 'physical', opts = {}) {
  effects.push({ type, x, y, element, life: opts.life || .65, max: opts.life || .65, seed: AmbienceRandom() * 10, ...opts });
  bounded(effects, C.maxEffects);
  counts[element] = (counts[element] || 0) + 1;
  stats.peakEffects = Math.max(stats.peakEffects, effects.length);
 }

 function emit(x, y, element, n, force = 100, shape = 'spark', opts = {}) {
  const color = opts.color || EL[element]?.color || '#d6b479';
  const grav = opts.gravity != null ? opts.gravity : (shape === 'clod' ? 560 : shape === 'dust' ? -25 : element === 'fire' ? -45 : C.particleGravity);
  for (let i = 0; i < n; i++) {
   const angle = opts.angle != null
    ? opts.angle + cosmeticBetween(-(opts.spread || 0.7), opts.spread || 0.7)
    : AmbienceRandom() * Math.PI * 2;
   const speed = cosmeticBetween(force * .32, force);
   const life = cosmeticBetween(opts.minLife || .32, opts.maxLife || .82);
   const vx = Math.cos(angle) * speed;
   const vy = shape === 'clod'
    ? -cosmeticBetween(force * 0.75, force * 1.45)
    : Math.sin(angle) * speed - (opts.lift ?? 24);
   particles.push({
    x: x + cosmeticBetween(-6, 6),
    y: y + cosmeticBetween(-4, 4),
    vx, vy,
    life, max: life,
    color: shape === 'clod' ? (i % 3 === 0 ? color : i % 2 ? '#7b6248' : '#534336') : color,
    element,
    size: shape === 'clod' ? cosmeticBetween(3.2, 6.4) : shape === 'dust' ? cosmeticBetween(4.5, 9) : cosmeticBetween(2.2, 5.2),
    rotation: AmbienceRandom() * Math.PI * 2,
    spin: cosmeticBetween(-7, 7),
    shape,
    gravity: grav,
    groundY: shape === 'clod' ? y + cosmeticBetween(-6, 12) : null,
    bounced: false
   });
  }
  bounded(particles, C.maxParticles);
  stats.peakParticles = Math.max(stats.peakParticles, particles.length);
 }

 function dustBurst(x, y, count = 8, force = 88, color = '#bba98c') {
  emit(x, y, 'earth', count, force, 'dust', { color, lift: 18, minLife: 0.28, maxLife: 0.56, gravity: -18 });
 }

 function launch(target, power = 1, dir = 0) {
  if (!target || target.isLair) return;
  const m = ensureMotion(target);
  const p = Math.max(0.45, Math.min(1.6, power));
  m.z = Math.max(m.z, 3);
  m.vz = Math.max(m.vz, 275 * p + cosmeticBetween(-15, 25));
  m.grav = 820;
  m.bounced = false;
  const d = dir || (target.flip ? 1 : -1);
  m.tumble = d * cosmeticBetween(2.2, 3.6) * Math.min(1.25, p);
  m.sx = 0.80;
  m.sy = 1.26;
  m.ox += d * 6 * p;
  dustBurst(target.x, target.y, 5, 65);
 }

 function recoil(target, dir = 1, heavy = false) {
  if (!target || target.isLair) return;
  const m = ensureMotion(target);
  const s = heavy ? 1.28 : 1.17;
  m.sx = Math.max(m.sx, s);
  m.sy = Math.min(m.sy, heavy ? 0.76 : 0.85);
  m.ox = Math.max(-14, Math.min(14, m.ox + dir * (heavy ? 10 : 5)));
  if (m.z <= 1) m.rot = Math.max(-0.35, Math.min(0.35, m.rot + dir * (heavy ? 0.19 : 0.11)));
 }

 function swing(caster, style = 'melee', dir = 1, opts = {}) {
  if (!caster) return;
  const m = ensureMotion(caster);
  m.act = style;
  m.actT = 0;
  m.actDir = dir || (caster.flip ? -1 : 1);
  m.actEl = caster.c?.element || 'physical';
  m.actSlammed = false;
  if (style === 'melee') {
   m.actDur = opts.duration || 0.34;
  } else if (style === 'ranged') {
   m.actDur = opts.duration || 0.30;
  } else if (style === 'dash') {
   m.actDur = opts.duration || 0.30;
   m.sx = 1.34; m.sy = 0.74;
   dustBurst(caster.x, caster.y, 7, 90);
  } else if (style === 'spin') {
   m.actDur = opts.duration || 2.4;
  } else if (style === 'stomp') {
   m.actDur = opts.duration || 0.42;
   m.actHeight = opts.height || 26;
  } else if (style === 'bless') {
   m.actDur = opts.duration || 0.48;
   m.actHeight = opts.height || 18;
  }
 }

 function leapSlam(caster, duration = 0.62, height = 66, opts = {}) {
  if (!caster) return;
  const m = ensureMotion(caster);
  m.act = 'leapSlam';
  m.actT = 0;
  m.actDur = Math.max(0.32, duration);
  m.actDir = opts.dir || (caster.flip ? -1 : 1);
  m.actHeight = height;
  m.actSlammed = false;
  m.actEl = opts.element || caster.c?.element || 'earth';
  m.actX = opts.x ?? caster.x;
  m.actY = opts.y ?? caster.y;
  m.actRad = opts.radius || 175;
  dustBurst(caster.x, caster.y, 7, 80);
 }

 function groundSlam(x, y, element = 'earth', radius = 170, opts = {}) {
  const rad = Math.max(95, Math.min(230, radius));
  const seed = AmbienceRandom() * 100;
  // 1. Radiating hand-drawn ground fissure cracks (persists ~1.75s)
  const branches = [];
  const count = opts.heavy === false ? 5 : 7;
  for (let i = 0; i < count; i++) {
   const baseAng = (i / count) * Math.PI * 2 + cosmeticBetween(-0.24, 0.24);
   const len = rad * cosmeticBetween(0.68, 1.02);
   const segs = [];
   let px = 0, py = 0;
   for (let s = 1; s <= 4; s++) {
    const f = s / 4;
    const jitter = (s < 4 ? cosmeticBetween(-0.22, 0.22) : 0);
    const nx = Math.cos(baseAng + jitter) * len * f;
    const ny = Math.sin(baseAng + jitter) * len * f * 0.54;
    segs.push([px, py, nx, ny]);
    px = nx; py = ny;
   }
   branches.push(segs);
  }
  fx('fissure', x, y, element, { radius: rad, life: 1.75, branches, seed });

  // 2. Erupting jagged 2.5D stone / ice / crystal pillars
  const pillarCount = opts.heavy === false ? 5 : 8;
  const pillars = [];
  for (let i = 0; i < pillarCount; i++) {
   const ang = (i / pillarCount) * Math.PI * 2 + cosmeticBetween(-0.2, 0.2);
   const dist = rad * cosmeticBetween(0.28, 0.78);
   pillars.push({
    ox: Math.cos(ang) * dist,
    oy: Math.sin(ang) * dist * 0.52,
    h: cosmeticBetween(36, 62) * (opts.heavy === false ? 0.85 : 1.05),
    w: cosmeticBetween(13, 21),
    lean: cosmeticBetween(-0.28, 0.28),
    delay: (i % 3) * 0.032
   });
  }
  fx('pillars', x, y, element, { radius: rad, life: 0.92, pillars, seed });

  // 3. Expanding puffy dust shockwave ring
  fx('dustRing', x, y, element, { radius: rad * 0.95, life: 0.58, seed });

  // 4. Flying chunky dirt/rock clods that bounce on the ground
  const clodN = opts.heavy === false ? 12 : 20;
  emit(x, y - 8, element, clodN, 175, 'clod', { minLife: 0.55, maxLife: 1.05 });
  dustBurst(x, y, 10, 125);
  emit(x, y - 16, element, 12, 160, element === 'ice' ? 'shard' : 'spark', { lift: 55 });
  shake(opts.heavy === false ? 3 : 4);
 }

 function fireBlast(x, y, radius = 195) {
  const rad = Math.max(100, Math.min(230, radius));
  fx('fireBlast', x, y, 'fire', { radius: rad, life: 0.95 });
  fx('roarWave', x, y - 12, 'fire', { radius: rad, life: 0.58 });
  emit(x, y - 18, 'fire', 26, 185, 'spark', { lift: 85, minLife: 0.45, maxLife: 0.95 });
  dustBurst(x, y, 8, 110, '#6e4e3d');
  shake(4);
 }

 function frostNova(x, y, radius = 210) {
  const rad = Math.max(100, Math.min(250, radius));
  fx('frostNova', x, y, 'ice', { radius: rad, life: 0.95 });
  emit(x, y - 20, 'ice', 24, 175, 'shard', { lift: 60, minLife: 0.45, maxLife: 0.95 });
  dustBurst(x, y, 8, 100, '#c8ecf7');
  shake(3);
 }

 function hit(target, element = 'physical', amount = 0, source) {
  target.vfxFlash = C.flashSeconds;
  const dir = source ? (target.x >= source.x ? 1 : -1) : (target.flip ? 1 : -1);
  recoil(target, dir, amount > 65);
  const pShape = element === 'nature' ? 'leaf' : element === 'ice' ? 'shard' : element === 'earth' ? 'clod' : 'spark';
  emit(target.x, target.y - 35, element, C.impactParticles + 2, 95, pShape);
  fx('impact', target.x, target.y - 40, element, { life: .24, radius: amount > 65 ? 24 : 18, angle: dir > 0 ? 0.2 : -0.2 });
  if (target.hp <= 0) {
   emit(target.x, target.y - 25, element, C.deathParticles, 130, 'dust');
   emit(target.x, target.y - 20, element, 8, 120, 'clod');
   fx('death', target.x, target.y - 12, element, { radius: 54, life: .55 });
  }
  if (amount > 85 || (target.boss && amount > 55)) shake(2.6);
 }

 function hurt(target) {
  target.vfxFlash = C.flashSeconds;
  recoil(target, target.flip ? 1 : -1, false);
  emit(target.x, target.y - 30, 'physical', 5, 72);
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
  const dir = e ? (e.x >= a.x ? 1 : -1) : (a.flip ? -1 : 1);
  if (a.basicRange > 120) {
   swing(a, 'ranged', dir);
   projectile(a, e);
   fx('impact', a.x + dir * 18, a.y - 48, a.c.element, { life: 0.16, radius: 11 });
   return;
  }
  swing(a, 'melee', dir);
  const ang = Math.atan2(e.y - a.y, e.x - a.x);
  fx('slash', (a.x + e.x) / 2, (a.y + e.y) / 2 - 36, a.c.element, { angle: ang, radius: 62, life: .28, flip: dir < 0 });
  emit((a.x + e.x) / 2, (a.y + e.y) / 2 - 34, a.c.element, 5, 90, 'spark', { angle: ang, spread: 0.8 });
 }

 function cast(a, target, skill) {
  const element = a.c.element;
  const activeParty = battle ? battle.party : (WorldMap.squad ? WorldMap.squad() : []);
  const activeEnemies = battle ? battle.enemies : (WorldMap.monsters ? WorldMap.monsters() : []);
  const dir = target ? (target.x >= a.x ? 1 : -1) : (a.flip ? -1 : 1);
  const kind = skill?.kind || 'aoe';
  fx('rune', a.x, a.y, element, { radius: 56, life: .68 });

  if (['heal', 'self', 'haste', 'barrier', 'bless', 'sanctuary', 'aegis'].includes(kind)) {
   swing(a, 'bless', dir, { height: kind === 'aegis' ? 24 : 16 });
   for (const p of activeParty.filter(p => p.hp > 0)) {
    fx(kind === 'barrier' || kind === 'aegis' ? 'barrier' : 'heal', p.x, p.y, element, { radius: 62, life: 1 });
    fx('lightPillar', p.x, p.y, element, { radius: kind === 'aegis' ? 42 : 30, height: kind === 'aegis' ? 145 : 110, life: 0.72 });
    if (kind === 'aegis' || kind === 'barrier') fx('shieldDome', p.x, p.y, element, { radius: 54, life: 0.78 });
    emit(p.x, p.y - 30, element, 12, 70, kind === 'barrier' || kind === 'aegis' ? 'shard' : 'plus');
   }
   if (kind === 'aegis' && skill?.freezeRadius) {
    frostNova(a.x, a.y, skill.freezeRadius * 0.9);
   }
   return;
  }

  if (kind === 'taunt') {
   // Fortress taunt: metallic shield-raise stomp + hexagonal barrier dome + expanding aggro pulses (NO rocks!)
   swing(a, 'stomp', dir, { height: 22, duration: 0.38 });
   fx('shieldDome', a.x, a.y, element, { radius: 78, life: 0.88 });
   fx('tauntPulse', a.x, a.y, element, { radius: skill.radius || 260, life: 0.68 });
   fx('barrier', a.x, a.y, element, { radius: 74, life: 0.9 });
   emit(a.x, a.y - 26, element, 14, 130, 'spark', { lift: 40 });
   shake(2.4);
   return;
  }

  if (kind === 'frenzy') {
   swing(a, 'stomp', dir, { height: 24, duration: 0.4 });
   fx('dustRing', a.x, a.y, element, { radius: skill.radius || 155, life: 0.52 });
   fx('roarWave', a.x, a.y - 16, element, { radius: skill.radius || 155, life: 0.62 });
   fx('nova', a.x, a.y - 12, element, { radius: skill.radius || 145, life: 0.72 });
   emit(a.x, a.y - 24, element, 22, 175, 'spark', { lift: 65 });
   shake(3.2);
   return;
  }

  if (kind === 'whirlwind') {
   swing(a, 'spin', dir, { duration: skill.duration || 2.4 });
   dustBurst(a.x, a.y, 10, 105);
   fx('dustRing', a.x, a.y, element, { radius: skill.radius || 140, life: 0.45 });
   return;
  }

  if (kind === 'dash') {
   swing(a, 'dash', dir, { duration: 0.34 });
   const ang = target ? Math.atan2(target.y - a.y, target.x - a.x) : (dir < 0 ? Math.PI : 0);
   if (skill?.knockback || skill?.freeze) {
    // Tank Shield-Ram dash: curved glowing steel shield wall + shock-cone (NO rocks!)
    fx('shieldRam', a.x + Math.cos(ang) * 26, a.y - 28 + Math.sin(ang) * 12, element, { angle: ang, radius: 66, life: 0.38 });
    emit(a.x + Math.cos(ang) * 22, a.y - 26, element, 16, 155, 'spark', { angle: ang, spread: 0.9 });
    dustBurst(a.x, a.y, 8, 105);
    shake(2.8);
   } else {
    // Sword / Assassin dash: crisp X-shaped dual cross-slash!
    fx('crossSlash', a.x + Math.cos(ang) * 22, a.y - 34 + Math.sin(ang) * 10, element, { angle: ang, radius: 74, life: 0.34 });
    emit(a.x, a.y - 28, element, 12, 145, 'spark', { angle: ang, spread: 0.7 });
    dustBurst(a.x, a.y, 6, 85);
   }
   return;
  }

  if (kind === 'snare') {
   const tx = target ? target.x : a.x + dir * 90;
   const ty = target ? target.y : a.y;
   leapSlam(a, 0.40, 48, { dir, element, x: tx, y: ty, radius: skill.radius || 170 });
   fx('slamArc', a.x + dir * 22, a.y - 16, element, { dir, radius: 92, life: 0.34 });
   groundSlam(tx, ty, element, skill.radius || 170, { heavy: false });
   return;
  }

  if (kind === 'meteor') {
   const tx = target ? target.x : a.x + dir * 110;
   const ty = target ? target.y : a.y;
   if (a.basicRange <= 120) {
    // Melee ground-slam (An / Leon / Bjorn / Eirik / Doran): jump high and cleave axe/sword down!
    leapSlam(a, skill.delay || 0.68, 72, { dir, element, x: tx, y: ty, radius: skill.radius || 195 });
   } else {
    // Ranged fire meteor (Orin): dramatic levitating cast
    swing(a, 'bless', dir, { height: 22, duration: 0.55 });
    fx('lightPillar', a.x, a.y, element, { radius: 34, height: 110, life: 0.55 });
   }
   if (battle) {
    if (a.basicRange <= 120) {
     fx('slamArc', tx, ty - 14, element, { dir, radius: 115, life: 0.38 });
     groundSlam(tx, ty, element, skill.radius || 195, { heavy: true });
    } else {
     fireBlast(tx, ty, skill.radius || 200);
    }
   }
   return;
  }

  if (kind === 'pierce' || kind === 'volley') {
   const ang = target ? Math.atan2(target.y - a.y, target.x - a.x) : (dir < 0 ? Math.PI : 0);
   swing(a, 'ranged', dir, { duration: 0.32 });
   fx('bowArc', a.x + Math.cos(ang) * 26, a.y - 34 + Math.sin(ang) * 14, element, { angle: ang, radius: kind === 'volley' ? 56 : 42, life: 0.32 });
   fx('dustRing', a.x, a.y, element, { radius: 64, life: 0.36 });
   emit(a.x + Math.cos(ang) * 24, a.y - 34, element, 12, 130, 'spark', { angle: ang, spread: kind === 'volley' ? 0.9 : 0.35 });
   if (target) emit(target.x, target.y - 34, element, 14, 140, 'spark');
   return;
  }

  if (kind === 'barrage') {
   swing(a, 'bless', dir, { height: 24, duration: 0.48 });
   fx('lightPillar', a.x, a.y, element, { radius: 36, height: 125, life: 0.55 });
   if (target) emit(target.x, target.y - 30, element, 14, 140, 'spark');
   return;
  }

  if (!target) return;
  swing(a, a.basicRange > 120 ? 'ranged' : 'melee', dir);
  fx('nova', target.x, target.y - 15, element, { radius: Math.min(130, skill.radius || 75), life: .8 });
  emit(target.x, target.y - 38, element, C.skillParticles, 150, element === 'nature' ? 'leaf' : element === 'ice' || element === 'earth' ? 'shard' : 'spark');
  if (a.basicRange > 120) projectile(a, target, true);
  else fx('slash', a.x + (a.flip ? -40 : 40), a.y - 40, element, { angle: Math.atan2(target.y - a.y, target.x - a.x), radius: 94, life: .4, flip: dir < 0 });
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
  if (owner !== curOwner) { particles = []; effects = []; shots = []; motionMap.clear(); owner = curOwner; shakeTime = 0; }
  if (battle && (battle.paused || battle.done)) return;
  if (!battle && (page !== 'home' || $('#modalRoot')?.firstElementChild)) return;
  clock += dt;
  shakeTime = Math.max(0, shakeTime - dt);
  if (battle) {
   for (const a of [...battle.party, ...battle.enemies]) a.vfxFlash = Math.max(0, (a.vfxFlash || 0) - dt);
  }

  // Update procedural entity motion (airborne knock-up, leap-slam, squash/stretch springs)
  for (const [key, m] of motionMap.entries()) {
   const ent = m.ent || { x: 0, y: 0 };
   // Airborne physics
   if (m.z > 0 || m.vz > 0) {
    m.z += m.vz * dt;
    m.vz -= m.grav * dt;
    m.rot += m.tumble * dt;
    if (m.z <= 0) {
     const impactSpeed = -m.vz;
     m.z = 0;
     if (!m.bounced && impactSpeed > 185) {
      m.vz = impactSpeed * 0.28;
      m.bounced = true;
      m.sx = 1.28; m.sy = 0.74;
      m.tumble *= 0.4;
      dustBurst(ent.x, ent.y, 6, 72);
     } else {
      m.vz = 0;
      m.tumble = 0;
      m.sx = 1.18; m.sy = 0.84;
      dustBurst(ent.x, ent.y, 4, 52);
     }
    }
   }

   // Active caster skill/attack choreography
   if (m.act) {
    m.actT += dt;
    const u = Math.min(1, m.actT / Math.max(0.01, m.actDur));
    if (m.act === 'leapSlam' && !m.actSlammed && u >= 0.84) {
     m.actSlammed = true;
     m.sx = 1.38; m.sy = 0.66;
     fx('slamArc', ent.x + m.actDir * 24, ent.y - 16, m.actEl, { dir: m.actDir, radius: 108, life: 0.36 });
     dustBurst(ent.x, ent.y, 9, 115);
    }
    if (m.act === 'stomp' && !m.actSlammed && u >= 0.68) {
     m.actSlammed = true;
     m.sx = 1.32; m.sy = 0.70;
     dustBurst(ent.x, ent.y, 8, 100);
    }
    if (m.actT >= m.actDur) {
     m.act = null;
     m.actT = 0;
    }
   }

   // Spring squash/stretch, offset, and rotation back to rest
   const k = Math.min(1, dt * 14);
   m.sx += (1 - m.sx) * k;
   m.sy += (1 - m.sy) * k;
   m.ox *= Math.exp(-dt * 16);
   m.oy *= Math.exp(-dt * 16);
   if (m.z <= 0) m.rot *= Math.exp(-dt * 12);

   // Prune settled motions to keep map lean
   if (!m.act && m.z <= 0.01 && Math.abs(m.vz) < 0.01 && Math.abs(m.sx - 1) < 0.005 && Math.abs(m.sy - 1) < 0.005 && Math.abs(m.rot) < 0.005 && Math.abs(m.ox) < 0.2) {
    motionMap.delete(key);
   }
  }

  // Update particles (with ground bounce for dirt/rock clods)
  const nextP = [];
  for (const p of particles) {
   p.life -= dt;
   if (p.life <= 0) continue;
   p.x += p.vx * dt;
   p.y += p.vy * dt;
   p.vy += p.gravity * dt;
   p.vx *= Math.exp(-dt * (p.shape === 'clod' ? 0.9 : 1.4));
   p.rotation += p.spin * dt;
   if (p.shape === 'clod' && p.groundY != null && p.y >= p.groundY && p.vy > 0) {
    p.y = p.groundY;
    if (!p.bounced && p.vy > 75) {
     p.vy = -p.vy * 0.42;
     p.vx *= 0.62;
     p.spin *= 0.5;
     p.bounced = true;
    } else {
     p.vy = 0;
     p.vx *= 0.45;
     p.spin = 0;
    }
   }
   nextP.push(p);
  }
  particles = nextP;
  effects = effects.filter(e => (e.life -= dt) > 0);
  shots = shots.filter(s => (s.life -= dt) > 0);
 }

 function pose(ent) {
  const key = motionKey(ent);
  const m = key ? motionMap.get(key) : null;
  if (!m) return null;
  m.ent = ent;
  let z = m.z, sx = m.sx, sy = m.sy, rot = m.rot, ox = m.ox, oy = m.oy, centerRot = m.z > 2, frame = null, active = false;
  if (m.act) {
   active = true;
   const u = Math.min(1, m.actT / Math.max(0.01, m.actDur));
   const d = m.actDir;
   if (m.act === 'leapSlam') {
    if (u < 0.18) {
     // Anticipation crouch
     const t = u / 0.18;
     sx *= 1 + 0.22 * t;
     sy *= 1 - 0.22 * t;
     rot += -0.18 * d * t;
     frame = 4;
    } else if (u < 0.72) {
     // High leap arc raising weapon overhead
     const t = (u - 0.18) / 0.54;
     const arc = Math.sin(t * Math.PI * 0.85);
     z = Math.max(z, m.actHeight * arc);
     sx *= 0.86;
     sy *= 1.18;
     rot += -0.36 * d * Math.sin(t * Math.PI * 0.75);
     centerRot = true;
     frame = 4;
    } else if (u < 0.88) {
     // Power slam straight down!
     const t = (u - 0.72) / 0.16;
     z = Math.max(z, m.actHeight * 0.45 * (1 - t));
     sx *= 0.92 + 0.42 * t;
     sy *= 1.14 - 0.44 * t;
     rot += (-0.28 + 0.66 * t) * d;
     ox += 12 * d * t;
     frame = 5;
    } else {
     // Follow-through settle
     const t = (u - 0.88) / 0.12;
     rot += 0.34 * d * (1 - t);
     ox += 12 * d * (1 - t);
     frame = 5;
    }
   } else if (m.act === 'melee') {
    if (u < 0.24) {
     const t = u / 0.24;
     ox -= 7 * d * t;
     rot -= 0.16 * d * t;
     sx *= 0.93; sy *= 1.07;
     frame = 4;
    } else if (u < 0.58) {
     const t = (u - 0.24) / 0.34;
     const punch = Math.sin(t * Math.PI);
     ox += (15 * punch) * d;
     rot += 0.22 * d * punch;
     sx *= 1 + 0.18 * punch;
     sy *= 1 - 0.13 * punch;
     frame = 5;
    } else {
     const t = (u - 0.58) / 0.42;
     ox += 4 * d * (1 - t);
     frame = 5;
    }
   } else if (m.act === 'ranged') {
    if (u < 0.30) {
     const t = u / 0.30;
     ox -= 4 * d * t;
     sx *= 0.92; sy *= 1.08;
     frame = 4;
    } else {
     const t = (u - 0.30) / 0.70;
     const kick = Math.sin((1 - t) * Math.PI * 0.5);
     ox -= 8 * d * kick;
     rot -= 0.11 * d * kick;
     sx *= 1 + 0.1 * kick; sy *= 1 - 0.08 * kick;
     frame = 5;
    }
   } else if (m.act === 'dash') {
    const fade = 1 - u;
    rot += 0.28 * d * fade;
    sx *= 1 + 0.24 * fade;
    sy *= 1 - 0.18 * fade;
    frame = 5;
   } else if (m.act === 'spin') {
    const wave = Math.sin(m.actT * 24);
    rot += wave * 0.24;
    z = Math.max(z, 6 + Math.abs(wave) * 6);
    sx *= 1.08; sy *= 0.94;
    frame = wave > 0 ? 4 : 5;
   } else if (m.act === 'stomp') {
    if (u < 0.68) {
     const t = u / 0.68;
     z = Math.max(z, m.actHeight * Math.sin(t * Math.PI));
     sx *= 0.92; sy *= 1.12;
     frame = 4;
    } else {
     frame = 5;
    }
   } else if (m.act === 'bless') {
    const arc = Math.sin(u * Math.PI);
    z = Math.max(z, m.actHeight * arc);
    sx *= 1 - 0.07 * arc;
    sy *= 1 + 0.1 * arc;
    frame = 4;
   }
  }
  return { z, sx, sy, rot, ox, oy, centerRot, frame, active };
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
   const u = 1 - e.life / e.max, c = EL[e.element]?.color || '#d6b479';
   if (e.type === 'fissure') {
    const fade = u < 0.7 ? 1 : (1 - u) / 0.3;
    const grow = Math.min(1, u * 7.5);
    ctx.save();
    ctx.translate(e.x, e.y);
    // Scorched crater pit
    ctx.globalAlpha = 0.56 * fade;
    ctx.fillStyle = '#140d0a';
    ctx.beginPath();
    ctx.ellipse(0, 0, e.radius * 0.42 * grow, e.radius * 0.22 * grow, 0, 0, Math.PI * 2);
    ctx.fill();
    // Outer jagged dark-ink cracks
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.92 * fade;
    ctx.strokeStyle = '#120b08';
    for (const segs of (e.branches || [])) {
     for (let i = 0; i < segs.length; i++) {
      const [x1, y1, x2, y2] = segs[i];
      ctx.lineWidth = (5.4 - i * 1.05);
      ctx.beginPath();
      ctx.moveTo(x1 * grow, y1 * grow);
      ctx.lineTo(x2 * grow, y2 * grow);
      ctx.stroke();
     }
    }
    // Glowing inner fissure vein
    const coreCol = e.element === 'ice' ? '#9be8ff' : e.element === 'shadow' ? '#c599ff' : e.element === 'lightning' ? '#ffe87c' : '#ff9a3c';
    ctx.globalAlpha = (0.78 - u * 0.45) * fade;
    ctx.strokeStyle = coreCol;
    for (const segs of (e.branches || [])) {
     for (let i = 0; i < segs.length; i++) {
      const [x1, y1, x2, y2] = segs[i];
      ctx.lineWidth = Math.max(1, 2.5 - i * 0.5);
      ctx.beginPath();
      ctx.moveTo(x1 * grow, y1 * grow);
      ctx.lineTo(x2 * grow, y2 * grow);
      ctx.stroke();
     }
    }
    ctx.restore();
    continue;
   }
   if (e.type === 'dustRing') {
    const fade = 1 - u;
    const r = e.radius * (0.28 + u * 0.78);
    ctx.save();
    ctx.translate(e.x, e.y);
    for (let i = 0; i < 10; i++) {
     const ang = (i / 10) * Math.PI * 2 + e.seed;
     const px = Math.cos(ang) * r, py = Math.sin(ang) * r * 0.52;
     const puffR = (11 + (i % 3) * 4) * (0.65 + u * 0.7);
     ctx.globalAlpha = fade * 0.48;
     ctx.fillStyle = e.element === 'ice' ? '#ccebf5' : '#b7a082';
     ctx.strokeStyle = '#1b130e';
     ctx.lineWidth = 1.6;
     ctx.beginPath();
     ctx.arc(px, py, puffR, 0, Math.PI * 2);
     ctx.fill();
     ctx.globalAlpha = fade * 0.35;
     ctx.stroke();
    }
    ctx.restore();
    continue;
   }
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
    ctx.strokeStyle = c + '66'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-42, 0); ctx.lineTo(-10, 0); ctx.stroke();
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
    ctx.strokeStyle = c + '66'; ctx.lineWidth = s.big ? 9 : 5; ctx.beginPath(); ctx.moveTo(-38, 0); ctx.lineTo(0, 0); ctx.stroke();
    ctx.shadowColor = c; ctx.shadowBlur = 16; ctx.fillStyle = c; ctx.strokeStyle = '#17110d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, s.big ? 11 : 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = '#f7ebc2';
    ctx.beginPath(); ctx.arc(-1, -1, s.big ? 4.5 : 2.5, 0, Math.PI * 2); ctx.fill();
   }
   ctx.restore();
  }
  for (const e of effects) {
   const u = 1 - e.life / e.max, c = EL[e.element]?.color || '#d6b479';
   ctx.save();
   ctx.globalAlpha = Math.min(1, (1 - u) * 2.1);
   if (e.type === 'pillars') {
    const isIce = e.element === 'ice';
    const isFire = e.element === 'fire';
    const mainCol = isIce ? '#9ad8eb' : isFire ? '#7b4836' : '#857058';
    const litCol = isIce ? '#e4f8ff' : isFire ? '#e68c4a' : '#c9b38f';
    const darkCol = isIce ? '#4a7d91' : '#3a2d24';
    for (const p of (e.pillars || [])) {
     const elapsed = (e.max - e.life) - p.delay;
     if (elapsed <= 0) continue;
     const pu = Math.min(1, elapsed / Math.max(0.1, e.max - p.delay));
     // Rapid thrust up with overshoot, hold, then crumble down
     let hScale;
     if (pu < 0.22) {
      const t = pu / 0.22;
      hScale = 1.15 * Math.sin(t * Math.PI * 0.55);
     } else if (pu < 0.68) {
      hScale = 1.0 - (pu - 0.22) * 0.08;
     } else {
      hScale = Math.max(0, 1 - (pu - 0.68) / 0.32);
     }
     if (hScale <= 0.03) continue;
     const px = e.x + p.ox, py = e.y + p.oy, h = p.h * hScale, w = p.w;
     ctx.save();
     ctx.translate(px, py);
     ctx.globalAlpha = Math.min(1, hScale * 1.4);
     // Ground shadow under stone pillar
     ctx.fillStyle = 'rgba(18, 12, 9, 0.45)';
     ctx.beginPath();
     ctx.ellipse(0, 3, w * 0.9, w * 0.32, 0, 0, Math.PI * 2);
     ctx.fill();
     // Jagged stone/ice spire body
     const tipX = p.lean * h;
     ctx.fillStyle = mainCol;
     ctx.strokeStyle = '#140e0a';
     ctx.lineWidth = 2.6;
     ctx.lineJoin = 'round';
     ctx.beginPath();
     ctx.moveTo(-w * 0.72, 2);
     ctx.lineTo(-w * 0.52 + tipX * 0.45, -h * 0.58);
     ctx.lineTo(tipX, -h);
     ctx.lineTo(w * 0.56 + tipX * 0.35, -h * 0.46);
     ctx.lineTo(w * 0.72, 2);
     ctx.closePath();
     ctx.fill();
     // Lit left bevel facet
     ctx.fillStyle = litCol;
     ctx.beginPath();
     ctx.moveTo(-w * 0.52 + tipX * 0.45, -h * 0.58);
     ctx.lineTo(tipX, -h);
     ctx.lineTo(tipX * 0.35, -h * 0.35);
     ctx.lineTo(-w * 0.42, 0);
     ctx.closePath();
     ctx.fill();
     // Shaded right facet
     ctx.fillStyle = darkCol;
     ctx.beginPath();
     ctx.moveTo(tipX, -h);
     ctx.lineTo(w * 0.56 + tipX * 0.35, -h * 0.46);
     ctx.lineTo(w * 0.65, 1);
     ctx.lineTo(tipX * 0.35, -h * 0.35);
     ctx.closePath();
     ctx.fill();
     // Re-stroke bold DST ink outline
     ctx.beginPath();
     ctx.moveTo(-w * 0.72, 2);
     ctx.lineTo(-w * 0.52 + tipX * 0.45, -h * 0.58);
     ctx.lineTo(tipX, -h);
     ctx.lineTo(w * 0.56 + tipX * 0.35, -h * 0.46);
     ctx.lineTo(w * 0.72, 2);
     ctx.closePath();
     ctx.stroke();
     ctx.restore();
    }
   } else if (e.type === 'slamArc') {
    // Dramatic vertical overhead weapon cleave arc slamming straight down into the earth!
    const d = e.dir || 1;
    const r = e.radius || 100;
    ctx.translate(e.x, e.y);
    ctx.scale(d, 1);
    const start = -Math.PI * 0.92 + u * 0.45;
    const end = 0.22;
    ctx.fillStyle = c;
    ctx.strokeStyle = '#140e0a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -18, r, start, end);
    ctx.arc(-r * 0.22, -10, r * 0.74, end, start, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fff5cf';
    ctx.lineWidth = 4 * (1 - u) + 1.5;
    ctx.beginPath();
    ctx.arc(0, -18, r * 0.94, start + 0.25, end - 0.05);
    ctx.stroke();
   } else if (e.type === 'lightPillar') {
    // Rising luminous blessing/buff light column over ally or caster
    const w = (e.radius || 32) * (1 - u * 0.38);
    const h = (e.height || 120) * Math.min(1, u * 4.2);
    const g = ctx.createLinearGradient(e.x, e.y, e.x, e.y - h);
    g.addColorStop(0, c + 'aa');
    g.addColorStop(0.55, '#fff5cf77');
    g.addColorStop(1, c + '00');
    ctx.globalAlpha = Math.sin(Math.min(1, u * 1.1) * Math.PI) * 0.85;
    ctx.fillStyle = g;
    ctx.fillRect(e.x - w * 0.5, e.y - h, w, h);
    ctx.fillStyle = '#fffce0aa';
    ctx.fillRect(e.x - w * 0.18, e.y - h * 0.9, w * 0.36, h * 0.9);
   } else if (e.type === 'shieldDome') {
    // Faceted bold-ink protective dome expanding on Taunt / Aegis
    const r = (e.radius || 64) * (0.45 + u * 0.65);
    ctx.translate(e.x, e.y - 26);
    ctx.globalAlpha = (1 - u) * 0.85;
    ctx.fillStyle = c + '28';
    ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 4.5;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
     const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
     const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.86;
     i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fff5cf'; ctx.lineWidth = 2.2; ctx.stroke();
   } else if (e.type === 'bowArc') {
    // Curved glowing bowstring / arcane discharge arc in front of ranged caster
    const r = (e.radius || 46) * (0.85 + u * 0.35);
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle || 0);
    ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 7 * (1 - u) + 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-r * 0.35, 0, r, -0.95, 0.95); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 4.5 * (1 - u) + 1.5; ctx.stroke();
    ctx.strokeStyle = '#fff6cf'; ctx.lineWidth = 2 * (1 - u) + 0.8; ctx.stroke();
   } else if (e.type === 'roarWave') {
    // Jagged double fiery battle-cry shock-burst for Frenzy
    const r = (e.radius || 150) * (0.22 + u * 0.88);
    ctx.translate(e.x, e.y);
    ctx.scale(1, 0.56);
    ctx.strokeStyle = '#140c08'; ctx.lineWidth = 6 * (1 - u) + 2;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
     const a = (i / 16) * Math.PI * 2;
     const rr = r * (i % 2 ? 1.08 : 0.86);
     i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#ff9d3b'; ctx.lineWidth = 3.5 * (1 - u) + 1; ctx.stroke();
    ctx.strokeStyle = '#fff2b2'; ctx.lineWidth = 1.6 * (1 - u) + 0.6; ctx.stroke();
   } else if (e.type === 'fireBlast') {
    // Blazing magma explosion + 9 tall hand-drawn fire geysers for ranged Fire Meteor (Orin)
    const r = e.radius || 195;
    halo(e.x, e.y - 24, r * (0.35 + u * 0.65), '#ff7b29', (1 - u) * 0.65);
    ctx.strokeStyle = '#140b08'; ctx.lineWidth = 6 * (1 - u) + 2;
    ctx.beginPath(); ctx.ellipse(e.x, e.y - 6, r * (0.25 + u * 0.78), r * 0.52 * (0.25 + u * 0.78), 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffb84d'; ctx.lineWidth = 3.2 * (1 - u) + 1; ctx.stroke();
    for (let i = 0; i < 9; i++) {
     const ang = (i / 9) * Math.PI * 2 + e.seed;
     const dist = (i === 0 ? 0.08 : 0.32 + (i % 3) * 0.2) * r * Math.min(1, u * 2.4);
     const fx = e.x + Math.cos(ang) * dist, fy = e.y - 4 + Math.sin(ang) * dist * 0.5;
     const fh = (54 + (i % 3) * 18) * Math.sin(Math.min(1, u * 1.15) * Math.PI);
     if (fh < 4) continue;
     ctx.fillStyle = i % 2 ? '#f07424' : '#d63e18';
     ctx.strokeStyle = '#140b08'; ctx.lineWidth = 2.2;
     ctx.beginPath();
     ctx.moveTo(fx - 13, fy);
     ctx.quadraticCurveTo(fx - 16, fy - fh * 0.55, fx + Math.sin(ang) * 7, fy - fh);
     ctx.quadraticCurveTo(fx + 16, fy - fh * 0.45, fx + 13, fy);
     ctx.closePath(); ctx.fill(); ctx.stroke();
     ctx.fillStyle = '#fff09c';
     ctx.beginPath();
     ctx.moveTo(fx - 6, fy - 2);
     ctx.quadraticCurveTo(fx + Math.sin(ang) * 3, fy - fh * 0.58, fx + 6, fy - 2);
     ctx.closePath(); ctx.fill();
    }
   } else if (e.type === 'frostNova') {
    // 6-point crystalline snowflake burst expanding outward (Yuki frost Aegis)
    const r = (e.radius || 200) * (0.25 + u * 0.8);
    ctx.translate(e.x, e.y - 6);
    ctx.scale(1, 0.56);
    ctx.strokeStyle = '#142029'; ctx.lineWidth = 6 * (1 - u) + 2;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#a4e8ff'; ctx.lineWidth = 3.2 * (1 - u) + 1; ctx.stroke();
    for (let i = 0; i < 6; i++) {
     const a = (i / 6) * Math.PI * 2 + u * 0.35;
     const x2 = Math.cos(a) * r, y2 = Math.sin(a) * r;
     ctx.strokeStyle = '#142029'; ctx.lineWidth = 5 * (1 - u) + 1.5;
     ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x2, y2); ctx.stroke();
     ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2.5 * (1 - u) + 0.8; ctx.stroke();
     // Snowflake crystal side branches
     const bx = Math.cos(a) * r * 0.62, by = Math.sin(a) * r * 0.62;
     for (const side of [-0.55, 0.55]) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + side) * r * 0.22, by + Math.sin(a + side) * r * 0.22);
      ctx.stroke();
     }
    }
   } else if (e.type === 'shieldRam') {
    // Curved glowing steel shield-ram barrier wall plowing forward (Tank dash)
    const r = (e.radius || 66) * (0.8 + u * 0.45);
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle || 0);
    ctx.fillStyle = '#9ad4eb55';
    ctx.strokeStyle = '#140e0a'; ctx.lineWidth = 7 * (1 - u) + 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-r * 0.3, 0, r, -1.05, 1.05); ctx.stroke();
    ctx.strokeStyle = '#8fd0ea'; ctx.lineWidth = 4.5 * (1 - u) + 1.5; ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * (1 - u) + 0.8; ctx.stroke();
    // Directional shock-chevron ahead of shield
    ctx.strokeStyle = '#fff5cf'; ctx.lineWidth = 2.8 * (1 - u);
    ctx.beginPath(); ctx.moveTo(r * 0.55, -24); ctx.lineTo(r * 0.92, 0); ctx.lineTo(r * 0.55, 24); ctx.stroke();
   } else if (e.type === 'crossSlash') {
    // Crisp X-shaped dual sword/assassin cross-slash!
    const r = (e.radius || 74) * (0.7 + u * 0.45);
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle || 0);
    for (const sgn of [-1, 1]) {
     ctx.save();
     ctx.rotate(sgn * 0.62);
     ctx.fillStyle = c; ctx.strokeStyle = '#140d0a'; ctx.lineWidth = 2.4;
     ctx.beginPath();
     ctx.moveTo(-r, 0);
     ctx.quadraticCurveTo(0, -14 * (1 - u * 0.4), r, 0);
     ctx.quadraticCurveTo(0, 14 * (1 - u * 0.4), -r, 0);
     ctx.closePath(); ctx.fill(); ctx.stroke();
     ctx.strokeStyle = '#fff7d6'; ctx.lineWidth = 2.4 * (1 - u * 0.4);
     ctx.beginPath(); ctx.moveTo(-r * 0.85, 0); ctx.lineTo(r * 0.92, 0); ctx.stroke();
     ctx.restore();
    }
   } else if (e.type === 'tauntPulse') {
    // Double expanding aggro-taunt wave pulling monster attention
    ctx.translate(e.x, e.y - 6);
    for (let k = 0; k < 2; k++) {
     const ku = Math.max(0, Math.min(1, u * 1.35 - k * 0.25));
     if (ku <= 0 || ku >= 1) continue;
     const rr = (e.radius || 240) * (0.15 + ku * 0.85);
     ctx.globalAlpha = (1 - ku) * 0.8;
     ctx.strokeStyle = '#140c0a'; ctx.lineWidth = 5 * (1 - ku) + 1.5;
     ctx.beginPath(); ctx.ellipse(0, 0, rr, rr * 0.52, 0, 0, Math.PI * 2); ctx.stroke();
     ctx.strokeStyle = k === 0 ? '#ff8b52' : '#9ad8f0'; ctx.lineWidth = 2.6 * (1 - ku) + 0.8; ctx.stroke();
    }
   } else if (e.type === 'slash') {
    ctx.translate(e.x, e.y); ctx.rotate(e.angle || 0); ctx.scale(1, .76);
    const r = e.radius, start = -1.65 + u * .95, end = 1.35 + u * .7;
    // Outer ink + vibrant tapered crescent
    ctx.fillStyle = c; ctx.strokeStyle = '#150e0a'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.arc(0, 0, r, start, end); ctx.arc(-r * .22, 0, r * .78, end, start, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Hot bright leading edge
    ctx.strokeStyle = '#fff5cf'; ctx.lineWidth = 3.2 * (1 - u * 0.5); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * .95, start + .25, end - .08); ctx.stroke();
   } else if (e.type === 'impact') {
    ctx.translate(e.x, e.y);
    ctx.fillStyle = '#fff4c9'; star(0, 0, e.radius * (.6 + u * 1.1), u * 1.2 + (e.angle || 0));
    ctx.strokeStyle = '#160f0b'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(0, 0, e.radius * (.55 + u * 1.9), 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 2.2; ctx.stroke();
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
   if (p.shape === 'clod') {
    const s = p.size;
    ctx.strokeStyle = '#150e0a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.35);
    ctx.lineTo(-s * 0.25, -s * 0.95);
    ctx.lineTo(s * 0.85, -s * 0.55);
    ctx.lineTo(s, s * 0.45);
    ctx.lineTo(0, s * 0.85);
    ctx.lineTo(-s * 0.85, s * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
   } else if (p.shape === 'leaf') {
    ctx.beginPath(); ctx.ellipse(0, 0, p.size * 1.8, p.size * .7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1d1812'; ctx.lineWidth = .9; ctx.stroke();
   } else if (p.shape === 'shard') {
    ctx.beginPath(); ctx.moveTo(0, -p.size * 2); ctx.lineTo(p.size, p.size); ctx.lineTo(-p.size, p.size); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#16100c'; ctx.lineWidth = 1; ctx.stroke();
   } else if (p.shape === 'plus') {
    ctx.fillRect(-p.size, -1, p.size * 2, 2); ctx.fillRect(-1, -p.size, 2, p.size * 2);
   } else if (p.shape === 'dust') {
    ctx.globalAlpha = alpha * .46; ctx.beginPath(); ctx.arc(0, 0, p.size * 1.65, 0, Math.PI * 2); ctx.fill();
   } else star(0, 0, p.size);
   ctx.restore();
  }
  ctx.restore();
 }

 function entity(a, size, poseArg = null) {
  const p = poseArg || pose(a);
  const z = p?.z || 0, ox = p?.ox || 0, oy = p?.oy || 0;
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
    const frame = p?.frame != null ? p.frame : a.anim > 0 ? (a.anim > .22 ? 4 : 5) : a.moving ? 2 + Math.floor(tNow * 9) % 2 : Math.floor(tNow * 2) % 2;
    ctx.save();
    ctx.globalAlpha = a.vfxFlash / C.flashSeconds * .66;
    ctx.translate(a.x + ox, a.y + oy - z);
    if (p?.rot) {
     if (p.centerRot) { ctx.translate(0, -size * 0.44); ctx.rotate(p.rot); ctx.translate(0, size * 0.44); }
     else ctx.rotate(p.rot);
    }
    ctx.scale((a.flip ? -1 : 1) * (p?.sx ?? 1), p?.sy ?? 1);
    const fw = tint.width / 6;
    ctx.drawImage(tint, frame * fw, 0, fw, tint.height, -size / 2, -size * .89, size, size);
    ctx.restore();
   }
  }
  if (a.burn > 0) {
   ctx.save();
   ctx.fillStyle = '#ea9f46';
   for (let i = 0; i < 3; i++) { const x = a.x + ox - 16 + i * 16, y = a.y - z - 18 - Math.abs(Math.sin(clock * 6 + i)) * 16; star(x, y, 5, clock + i); }
   ctx.restore();
  }
  if (a.freeze > 0) {
   const element = a.vfxStatusElement || 'ice';
   ctx.save();
   ctx.lineWidth = 2;
   if (element === 'ice') {
    ctx.fillStyle = '#cfeaf0'; star(a.x + ox, a.y - z - 83, 11, clock * .3);
    ctx.strokeStyle = '#7ba8b4';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(a.x + ox - 25 + i * 20, a.y - z); ctx.lineTo(a.x + ox - 16 + i * 20, a.y - z - 25); ctx.lineTo(a.x + ox - 7 + i * 20, a.y - z); ctx.stroke(); }
   } else if (element === 'nature') {
    ctx.strokeStyle = '#4e6c3b';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(a.x + ox, a.y - z - 8 - i * 9, 30, 8, i * .2, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#97b56a'; star(a.x + ox + 27, a.y - z - 22, 6, clock);
   } else {
    ctx.fillStyle = EL[element]?.color || '#f4d99f';
    for (let i = 0; i < 3; i++) { const angle = clock * 3 + i * Math.PI * 2 / 3; star(a.x + ox + Math.cos(angle) * 22, a.y - z - 79 + Math.sin(angle) * 7, 6, angle); }
   }
   ctx.restore();
  }
 }

 function snapshot() {
  return { particles: particles.length, effects: effects.length, projectiles: shots.length, activeMotions: motionMap.size, counts: { ...counts }, projectileTypes: { ...types }, ...stats };
 }

 return {
  update,
  ground,
  overlay,
  entity,
  pose,
  launch,
  leapSlam,
  swing,
  recoil,
  groundSlam,
  fireBlast,
  frostNova,
  dustBurst,
  hit,
  hurt,
  attack,
  cast,
  shake,
  snapshot,
  offset: () => shakeTime > 0 ? { x: Math.sin(clock * 92) * shakePower * shakeTime / C.shakeSeconds, y: Math.cos(clock * 79) * shakePower * .6 * shakeTime / C.shakeSeconds } : { x: 0, y: 0 }
 };
})();
