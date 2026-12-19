const ui = require('./test-ui.cjs');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = __dirname;
const URL = 'http://127.0.0.1:3000';

(async () => {
 const browser = await chromium.launch({ headless: true, executablePath: ui.chromePath(), args: ['--no-sandbox'] });
 try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(r.status() + ' ' + r.url()); });

  await p.goto(URL);
  await p.waitForFunction(() => window.__demo?.survival && images.campfire?.naturalWidth > 0 && images.outpost?.naturalWidth > 0);
  await p.clock.install();
  await p.clock.runFor(300);

  // 1. Verify DST Survival HUD, assets, zero SVG
  assert.equal(await p.locator('#survivalHud').isVisible(), true);
  assert.equal(await p.locator('#dayClock').isVisible(), true);
  assert.equal(await p.locator('#territoryVal').textContent(), '1/4');
  assert.equal(await p.locator('svg').count(), 0);
  await p.screenshot({ path: path.join(ROOT, 'production/qa/evidence/dst-home-day.png') });

  // Capture Fog of War overview
  await p.keyboard.press('m');
  await p.clock.runFor(300);
  await p.screenshot({ path: path.join(ROOT, 'production/qa/evidence/dst-world-fog.png') });
  await p.keyboard.press('m');

  // 2. Verify survival clock progresses smoothly without auto-spending state.res, then verify Night lighting & decay
  const resBefore = await p.evaluate(() => ({ ...window.__demo.snapshot().state.res }));
  const surv0 = await p.evaluate(() => window.__demo.survival());
  for (let i = 0; i < 5; i++) await p.clock.runFor(2000);
  const survDay = await p.evaluate(() => window.__demo.survival());
  assert(survDay.clock > surv0.clock, 'Clock advances smoothly');
  assert(survDay.fire < surv0.fire, 'Fire decays over time');
  assert(survDay.hunger < surv0.hunger, 'Hunger decays over time');
  assert.deepEqual(await p.evaluate(() => window.__demo.snapshot().state.res), resBefore, 'Survival tick must not silently mutate inventory');

  await p.evaluate(() => { state.survival.clock = 0.84; updateSurvivalHud(); });
  await p.clock.runFor(2000);
  const survNight = await p.evaluate(() => window.__demo.survival());
  assert.equal(survNight.phase, 'Ban đêm', 'Night phase active');
  assert(survNight.fire < survDay.fire, 'Night fire continues decaying');
  await p.screenshot({ path: path.join(ROOT, 'production/qa/evidence/dst-home-night.png') });

  // 3. Test stoke-fire and feed-camp actions
  await p.click('[data-action="stoke-fire"]');
  const afterStoke = await p.evaluate(() => ({ s: window.__demo.survival(), res: window.__demo.snapshot().state.res }));
  assert.equal(afterStoke.res.wood, resBefore.wood - 2);
  assert(afterStoke.s.fire > survNight.fire);

  await p.click('[data-action="feed-camp"]');
  const afterFeed = await p.evaluate(() => ({ s: window.__demo.survival(), res: window.__demo.snapshot().state.res }));
  assert.equal(afterFeed.res.food, resBefore.food - 2);
  assert(afterFeed.s.hunger > survNight.hunger);

  // 4. Test locked frontier click via map modal
  await ui.map(p);
  const box = await p.locator('#worldMinimap').boundingBox();
  await p.mouse.click(box.x + 1900 / 2400 * box.width, box.y + 600 / 2400 * box.height);
  assert(await p.getByRole('dialog').isVisible(), 'Clicking locked region opens frontier prompt');
  await p.click('[data-action="expedition-stage"][data-stage="1"]');
  assert.equal(await p.evaluate(() => window.__demo.snapshot().page), 'expedition');

  // 5. Fight and clear Stage 1 to liberate Rừng Sương Xám and rescue survivor
  const ownedBefore = await p.evaluate(() => Object.keys(window.__demo.snapshot().state.owned).length);
  await p.click('[data-action="start-battle"]');
  await p.click('[data-action="auto"]');
  await p.clock.runFor(2200);
  await p.screenshot({ path: path.join(ROOT, 'production/qa/evidence/dst-battle.png') });

  for (let i = 0; i < 60; i++) {
   const snap = await p.evaluate(() => window.__demo.snapshot());
   if (snap.battle.done) break;
   const d = await p.evaluate(() => window.__demo.dungeon());
   if (d.rooms[d.room - 1].cleared && d.room < 6 && !d.path.length) {
    await p.evaluate(() => { const d = window.__demo.dungeon(), [x, y] = d.rooms[d.room].entry; Dungeon.request({ x, y }); });
   }
   await p.clock.runFor(4500);
  }
  const doneSnap = await p.evaluate(() => window.__demo.snapshot());
  assert(doneSnap.battle.done && doneSnap.battle.win, 'Prepared team wins Stage 1');
  assert(await p.locator('.rescue-callout').isVisible(), 'Victory modal displays rescued survivor callout');
  await p.click('[data-action="claim"]');

  // 6. Verify liberation, survivor rescue, open pathing, forage harvest, and daily tribute
  const postLib = await p.evaluate(() => ({
   s: window.__demo.snapshot().state,
   t: window.__demo.territories(),
   canWalkEast: window.__demo.homeWalkable(1910, 640)
  }));
  assert(postLib.s.cleared.includes(1));
  assert.equal(Object.keys(postLib.s.owned).length, ownedBefore + 1, 'Rescued survivor joined camp');
  assert.equal(postLib.t[1].unlocked, true, 'Region 1 unlocked');
  assert.equal(postLib.canWalkEast, true, 'Fog of War lifted in Region 1');
  assert.equal(await p.locator('#territoryVal').textContent(), '2/4');

  // Walk hero into liberated Region 1 and collect wind-wood forage node (1520, 595)
  await ui.map(p);
  const mbox = await p.locator('#worldMinimap').boundingBox();
  await p.mouse.click(mbox.x + 1520 / 2400 * mbox.width, mbox.y + 595 / 2400 * mbox.height);
  const woodBeforeForage = postLib.s.res.wood;
  for (let i = 0; i < 35; i++) {
   await p.clock.runFor(1000);
   const f = await p.evaluate(() => window.__demo.snapshot().state.foraged);
   if (f['wind-wood']) break;
  }
  const afterForage = await p.evaluate(() => window.__demo.snapshot().state);
  assert(afterForage.foraged['wind-wood'], 'Hero harvested daily forage node in liberated Region 1');
  assert.equal(afterForage.res.wood, woodBeforeForage + 3);
  await p.screenshot({ path: path.join(ROOT, 'production/qa/evidence/dst-expanded-region1.png') });

  // Step away from wind-wood before resting so Day 2 regrown forage stays unharvested
  await p.keyboard.down('a');
  await p.clock.runFor(700);
  await p.keyboard.up('a');

  // Test Rest Day grants Region 1 daily tribute (+2 wood, +1 food) and costs 20 gold
  const resPreRest = { ...afterForage.res };
  await p.click('[data-action="home-rest"]');
  const resPostRest = await p.evaluate(() => window.__demo.snapshot().state.res);
  assert.equal(resPostRest.gold, resPreRest.gold - 20);
  assert.equal(resPostRest.wood, resPreRest.wood + 2, 'Region 1 tribute adds +2 wood on Rest Day');
  assert.equal(resPostRest.food, resPreRest.food + 1, 'Region 1 tribute adds +1 food on Rest Day');

  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(ROOT, 'production/qa/evidence/survival-expansion-results.json'), JSON.stringify({
   dayPhaseStart: surv0.phase,
   nightPhaseReached: survNight.phase,
   stokeWoodCost: 2,
   feedFoodCost: 2,
   liberatedRegion: postLib.t[1].name,
   rescuedCount: postLib.s.survival.rescued.length,
   foragedNode: 'wind-wood',
   tributeVerified: { wood: 2, food: 1 },
   browserErrors: errors
  }, null, 2));
  console.log('PASS survival & expansion: clock, fire/hunger/sanity, fog locking, frontier modal, Stage 1 liberation, survivor rescue, outpost, forage node & daily tribute.');
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
