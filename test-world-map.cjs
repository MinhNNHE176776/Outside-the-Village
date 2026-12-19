const ui = require('./test-ui.cjs');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const ROOT = __dirname;
(async () => {
 const browser = await chromium.launch({ headless: true, executablePath: ui.chromePath(), args: ['--no-sandbox'] });
 try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1100 } }), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:3000');
  await p.waitForFunction(() => window.__demo?.world);
  await p.clock.install();
  const world = () => p.evaluate(() => window.__demo.world());
  const camp = () => p.evaluate(() => window.__demo.camp());

  let w = await world();
  assert.equal(w.width, 2400);
  assert.equal(w.height, 2400);
  assert.equal(w.regions.length, 4);
  assert.equal(w.regions[0].name, 'Trại Tàn Tro');
  assert.equal(w.regions[0].unlocked, true);
  assert(w.regions.slice(1).every(r => !r.unlocked), 'Outer territories start locked under Fog of War');
  assert.equal(await p.evaluate(() => window.__demo.homeWalkable(1910, 640)), false, 'Locked territory blocks movement');
  assert.equal(await p.evaluate(() => window.__demo.worldRoute(window.__demo.world().player, [1910, 640]).length), 0, 'Locked territory has no route');

  // Liberate all three outer regions in fixture and verify connected world navigation
  await p.evaluate(() => { state.cleared = [1, 2, 3]; save(); });
  w = await world();
  assert(w.regions.every(r => r.unlocked), 'All four regions unlocked after liberation');
  const routeChecks = await p.evaluate(() => {
   const w = window.__demo.world();
   return w.regions.map(r => {
    const path = window.__demo.worldRoute(w.player, r.center);
    return { name: r.name, length: path.length, valid: path.every(n => window.__demo.homeWalkable(n.x, n.y)) };
   });
  });
  assert(routeChecks.every(r => r.length > 0 && r.valid), 'All four regions must be connected by valid routes');
  assert.equal(await p.evaluate(() => window.__demo.homeWalkable(350, 1900)), false, 'Pond blocks movement');
  assert.equal(await p.evaluate(() => window.__demo.homeWalkable(650, 1590)), true, 'Bridge permits crossing the stream');
  assert.equal(await p.evaluate(() => window.__demo.homeWalkable(1320, 1150)), false, 'Forest terrace blocks movement');

  const visit = async (x, y, maxSeconds = 45) => {
   await ui.map(p);
   const box = await p.locator('#worldMinimap').boundingBox();
   await p.mouse.click(box.x + x / 2400 * box.width, box.y + y / 2400 * box.height);
   for (let i = 0; i < maxSeconds; i++) {
    await p.clock.runFor(1000);
    const a = (await world()).player;
    if (Math.hypot(a.x - x, a.y - y) < 42) return a;
   }
   throw Error('Character failed to walk to ' + x + ',' + y + ': ' + JSON.stringify((await world()).player));
  };

  await visit(1910, 640);
  w = await world();
  assert.equal(w.zone, 'Rừng Sương Xám');
  assert(w.player.x > 1200);
  assert(w.camera.x > 1100, 'Camera must follow beyond the old map');
  const r = await p.locator('#scene').boundingBox();
  assert(w.camera.x + r.width / (2 * w.camera.scale) <= 2400.01);
  await p.screenshot({ path: path.join(ROOT, 'production/qa/evidence/expanded-east.png'), fullPage: true });

  await p.click('#homeRelease');
  let a = (await camp()).agents.find(a => a.id === 'hero');
  assert(a.returning, 'Released resident outside camp must walk home');
  for (let i = 0; i < 45; i++) {
   await p.clock.runFor(1000);
   a = (await camp()).agents.find(a => a.id === 'hero');
   if (!a.returning) break;
  }
  assert(!a.returning && a.x < 1110 && a.y < 735, 'AI must return without teleporting');

  await p.selectOption('#homeCharacterSelect', 'hero');
  await visit(760, 1900);
  assert.equal((await world()).zone, 'Đầm Suối Đen');
  await p.screenshot({ path: path.join(ROOT, 'production/qa/evidence/expanded-riverbank.png'), fullPage: true });

  await visit(1900, 1840);
  assert.equal((await world()).zone, 'Phế Tích Cổ Đen');
  await p.screenshot({ path: path.join(ROOT, 'production/qa/evidence/expanded-ruins.png'), fullPage: true });

  await p.keyboard.press('m');
  assert((await world()).overview);
  await p.clock.runFor(300);
  assert((await world()).overview);
  await p.screenshot({ path: path.join(ROOT, 'production/qa/evidence/expanded-overview.png'), fullPage: true });
  await p.keyboard.press('m');
  assert(!(await world()).overview);

  await ui.closeDialog(p);
  await ui.menu(p);
  await p.click('[data-action="world-home"]');
  for (let i = 0; i < 40; i++) {
   await p.clock.runFor(1000);
   const a = (await world()).player;
   if (Math.hypot(a.x - 560, a.y - 630) < 42) break;
  }
  w = await world();
  assert(Math.hypot(w.player.x - 560, w.player.y - 630) < 42, 'Return-to-camp button must issue a real walking route');
  assert.deepEqual(errors, []);
  console.log('PASS expanded world: Fog of War locking, 4 connected liberated regions, pond/cliff collision, bridge, minimap journeys, follow camera, AI return, overview and walk-home.');
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
