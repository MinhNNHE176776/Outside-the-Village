'use strict';
const assert = require('assert');
const { chromium } = require('playwright');
const { chromePath } = require('./test-ui.cjs');

const TARGET = 'file:///home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/7e811f9c-0f2f-4ce1-b01a-32eac29e586f/trai-tan-tro-playtest.html';
const OUT_DIR = '/home/antigravity/MinhNNHE176776/Outside-the-Village/production/qa/evidence';

(async () => {
 const browser = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox'] });
 const page = await browser.newPage({ viewport: { width: 1366, height: 820 } });
 const errs = [];
 page.on('pageerror', e => errs.push('pageerror: ' + e.message));
 page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

 await page.goto(TARGET);
 await page.waitForSelector('#survivalHud', { timeout: 10000 });
 await page.waitForTimeout(700);

 // 1. Verify center-village starting state, 3 skills per hero, 4 tiered wild lairs, role diversity & rarity scaling
 const initial = await page.evaluate(() => ({
  world: window.__demo.world(),
  territories: window.__demo.territories(),
  snap: window.__demo.snapshot(),
  catalog: window.__demo.catalog,
  heroSkillKinds: window.__demo.heroSkillKinds,
  heroRole: window.__demo.heroRole,
  statsR: window.__demo.statsOf('archers-2'),
  statsSR: window.__demo.statsOf('archers-1'),
  statsSSR: window.__demo.statsOf('ninjas-1'),
  statsTankR: window.__demo.statsOf('warriors-1')
 }));
 assert(initial.world.player, 'Player must exist');
 assert(Math.hypot(initial.world.player.x - 2000, initial.world.player.y - 2000) < 220, 'Player must start in central village (2000,2000)');
 assert(initial.catalog.every(c => c.skills.length === 3), 'Every character must have 3 active skills');
 assert(initial.heroSkillKinds[0] !== initial.heroSkillKinds[2], 'Hero J and L must have distinct mechanics');
 assert(initial.catalog.every(c => c.skillKinds[0] !== c.skillKinds[2]), 'Every character J and L must have distinct mechanics');
 assert.strictEqual(initial.world.squad[0].cd.length, 3, 'Hero must have 3 skill cooldown slots (J/K/L)');
 assert.strictEqual(initial.world.lairs.length, 4, 'Must have 4 surrounding monster lairs');
 assert(initial.world.monsters.length >= 24, 'Must have 24+ roaming monsters across all 4 dark regions');
 assert.strictEqual(initial.snap.state.cleared.length, 0, 'No outer regions cleared initially');

 // Verify 3 combat roles (dps / tank / support) & non-repetitive Skill 2 (K) diversity
 const humans = initial.catalog.filter(c => c.faction !== 'monster');
 const dpsChars = humans.filter(c => c.role === 'dps');
 const tankChars = humans.filter(c => c.role === 'tank');
 const supChars = humans.filter(c => c.role === 'support');
 assert(dpsChars.length >= 8 && tankChars.length >= 5 && supChars.length >= 4, `Expected all 3 roles represented, got dps=${dpsChars.length} tank=${tankChars.length} sup=${supChars.length}`);
 assert(dpsChars.every(c => !['heal', 'sanctuary', 'barrier'].includes(c.skillKinds[1])), 'DPS heroes must NOT have heal/sanctuary on Skill 2');
 assert(tankChars.every(c => c.skillKinds[1] === 'taunt'), 'Tank heroes must have taunt on Skill 2');
 assert(supChars.every(c => c.skillKinds.every(k => ['bless', 'sanctuary', 'aegis'].includes(k))), 'Support heroes must have all 3 skills dedicated to buffs/sanctuary/aegis');
 const distinctSkill2 = new Set([initial.heroSkillKinds[1], ...humans.map(c => c.skillKinds[1])]);
 assert(distinctSkill2.size >= 6, `Expected >=6 distinct Skill 2 mechanics across roster, got ${[...distinctSkill2].join(',')}`);
 assert(initial.statsTankR.hp > initial.statsR.hp && initial.statsTankR.def > initial.statsR.def, 'Tank must have higher HP & DEF than same-rarity DPS');

 // Verify progressive 4-region scaling (Bãi 1 < Bãi 2 < Bãi 3 < Bãi 4) & meaningful R < SR < SSR gap
 const lairByReg = Object.fromEntries(initial.world.lairs.map(l => [l.regionId, l]));
 assert(lairByReg.north.maxHp >= 1500, `Bãi 1 lair must be tough (>=1500 HP), got ${lairByReg.north.maxHp}`);
 assert(lairByReg.north.maxHp < lairByReg.east.maxHp && lairByReg.east.maxHp < lairByReg.west.maxHp && lairByReg.west.maxHp < lairByReg.south.maxHp, 'Lair HP must scale steeply across Bãi 1 -> 2 -> 3 -> 4');
 assert(initial.statsSR.hp > initial.statsR.hp * 1.3 && initial.statsSSR.hp > initial.statsSR.hp * 1.3, 'SR and SSR HP must significantly outperform R');
 assert(initial.statsSR.atk > initial.statsR.atk * 1.3 && initial.statsSSR.atk > initial.statsSR.atk * 1.3, 'SR and SSR ATK must significantly outperform R');

 // Verify right HUD dock reflects buildingsEnabled state (3 icons when buildings temporarily disabled)
 const buildingsOn = await page.evaluate(() => window.AMBIENCE_CONFIG.village.buildingsEnabled !== false);
 const dockCaptions = await page.evaluate(() => [...document.querySelectorAll('.home-feature-dock .feature-caption')].map(e => e.textContent.trim()));
 assert.deepStrictEqual(dockCaptions, buildingsOn ? ['Nhân sự', 'Chiêu mộ', 'Công trình', 'Về nhà'] : ['Nhân sự', 'Chiêu mộ', 'Về nhà'], 'Right dock must match active buildingsEnabled config');
 if (!buildingsOn) {
  const walkCheck = await page.evaluate(() => ({
   oldHallWalkable: window.__demo.homeWalkable(1835, 1750, true),
   campfireBlocked: !window.__demo.homeWalkable(2000, 2008, true)
  }));
  assert(walkCheck.oldHallWalkable, 'Hidden building footprints must be freely walkable');
  assert(walkCheck.campfireBlocked, 'Central campfire footprint must remain solid');
 }

 await page.screenshot({ path: `${OUT_DIR}/openworld-center-village.png` });

 // 1b. Regression check: press J (dash) straight toward the campfire & buildings — must NEVER enter obstacle or get stuck!
 await page.keyboard.down('a');
 await page.keyboard.down('w');
 await page.waitForTimeout(180);
 await page.keyboard.press('j');
 await page.waitForTimeout(180);
 await page.keyboard.up('a');
 await page.keyboard.up('w');
 const afterDashCamp = await page.evaluate(() => {
  const p = window.__demo.world().player;
  return { x: p.x, y: p.y, walkable: window.__demo.homeWalkable(p.x, p.y, true) };
 });
 assert(afterDashCamp.walkable, `J-dash near village buildings must stay walkable, got (${afterDashCamp.x}, ${afterDashCamp.y})`);
 // Verify player can still move freely right after dashing against a building/campfire
 await page.keyboard.down('d');
 await page.waitForTimeout(350);
 await page.keyboard.up('d');
 const movedAfterDash = await page.evaluate(() => window.__demo.world().player);
 assert(Math.hypot(movedAfterDash.x - afterDashCamp.x, movedAfterDash.y - afterDashCamp.y) > 15, 'Player must not be stuck after J-dash near buildings');
 await page.waitForTimeout(4800);

 // 2. Toggle overview (M) to capture central village surrounded by 4 dark quadrants
 await page.keyboard.press('m');
 await page.waitForTimeout(450);
 await page.screenshot({ path: `${OUT_DIR}/openworld-overview-fog.png` });
 await page.keyboard.press('m');
 await page.waitForTimeout(250);

 // 3. Walk North with W until outer Bãi 1 monster is within combat range (300px)
 const beforeExplored = initial.world.exploredCells;
 await page.keyboard.down('w');
 for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(250);
  const near = await page.evaluate(() => {
   const w = window.__demo.world();
   const p = w.player;
   const d = Math.min(...w.monsters.map(m => Math.hypot(m.x - p.x, m.y - p.y)));
   return { y: p.y, d };
  });
  if (near.y < 1450 && near.d < 300) break;
 }
 await page.keyboard.up('w');
 await page.waitForTimeout(250);

 // Verify followers auto-cast skills while hero skills remain manual until J/K/L are pressed
 const beforeJkl = await page.evaluate(() => window.__demo.world());
 assert(beforeJkl.player.y < 1500, `Expected player to move north with W, got y=${beforeJkl.player.y}`);
 assert(beforeJkl.exploredCells > beforeExplored, `Fog should reveal dynamically (${beforeExplored} -> ${beforeJkl.exploredCells})`);
 assert(beforeJkl.squad[0].cd.every(v => v === 0), 'Main hero skills must stay manual (not auto-cast) before J/K/L pressed');
 const followersAutoCast = beforeJkl.squad.slice(1).some(f => f.cd.some(v => v > 0));
 assert(followersAutoCast, 'Followers must automatically cast their skills when encountering monsters');

 // Now press J, K, L for the main hero's 3 active skills!
 await page.keyboard.press('j');
 await page.waitForTimeout(150);
 await page.keyboard.press('k');
 await page.waitForTimeout(150);
 await page.keyboard.press('l');
 await page.waitForTimeout(250);

 const afterJkl = await page.evaluate(() => {
  const cd0 = document.querySelector('[data-wcd="0-0"]');
  return {
   world: window.__demo.world(),
   svgs: document.querySelectorAll('#wildCombatBar .skill-svg').length,
   coolingHeroBtns: document.querySelectorAll('#wildCombatBar .hero-skill-btn.cooling').length,
   sweepDeg0: document.querySelector('[data-wsweep="0-0"]')?.style.getPropertyValue('--cd-deg') || '',
   cdText0: cd0?.textContent?.trim() || '',
   cdOpacity0: cd0 ? Number(getComputedStyle(cd0).opacity) : 0
  };
 });
 assert(afterJkl.world.squad[0].cd[0] > 0, 'Key J must trigger hero skill 1');
 assert(afterJkl.world.squad[0].cd[1] > 0, 'Key K must trigger hero skill 2');
 assert(afterJkl.world.squad[0].cd[2] > 0, 'Key L must trigger hero skill 3');
 assert.strictEqual(afterJkl.svgs, 9, 'All 9 squad skill slots must render custom SVG skill icons');
 assert.strictEqual(afterJkl.coolingHeroBtns, 3, 'All 3 hero skills must display active cooldown overlay after J/K/L');
 assert(parseFloat(afterJkl.sweepDeg0) > 100, `Expected radial sweep --cd-deg > 100, got ${afterJkl.sweepDeg0}`);
 assert(Number(afterJkl.cdText0) > 0 && afterJkl.cdOpacity0 === 1, `Expected visible countdown number with opacity 1, got text="${afterJkl.cdText0}" opacity=${afterJkl.cdOpacity0}`);
 await page.screenshot({ path: `${OUT_DIR}/openworld-combat-north.png` });

 // Wait up to 8s to finish killing the first outer Bãi 1 roamer and verify XP gain + respawn queue!
 let farmCheck = null;
 for (let i = 0; i < 20; i++) {
  await page.waitForTimeout(400);
  farmCheck = await page.evaluate(() => {
   const w = window.__demo.world();
   const st = window.__demo.snapshot().state;
   return { xp: st.hero.xp, lv: st.hero.level, respawnPending: w.respawnPending, gold: st.res.gold };
  });
  if (farmCheck.xp > 0 || farmCheck.lv > 1) break;
 }
 assert(farmCheck.xp > 0 || farmCheck.lv > 1, `Killing outer Bãi 1 monster must award XP, got ${JSON.stringify(farmCheck)}`);
 assert(farmCheck.respawnPending >= 1, `Killing outer roamer while lair lives must queue respawn, got ${farmCheck.respawnPending}`);

 // 3b. Switch controlled character to witchers-1 (Nami) and verify attack anim + J/K/L skills!
 await page.selectOption('#homeCharacterSelect', 'witchers-1');
 await page.waitForTimeout(250);
 const afterSwitch = await page.evaluate(() => ({
  controlled: window.__demo.camp().controlled,
  leaderId: window.__demo.world().squad[0].id,
  squadAttr: document.querySelector('#wildCombatBar')?.dataset.squad || ''
 }));
 assert.strictEqual(afterSwitch.controlled, 'witchers-1', 'Controlled agent must switch to witchers-1');
 assert.strictEqual(afterSwitch.leaderId, 'witchers-1', 'Active squad leader (squad[0]) must become witchers-1');
 assert(afterSwitch.squadAttr.startsWith('witchers-1,'), 'Skill HUD must immediately swap to witchers-1');

 await page.keyboard.down('w');
 let sawAttackAnim = false;
 for (let i = 0; i < 45 && !sawAttackAnim; i++) {
  await page.waitForTimeout(200);
  const probe = await page.evaluate(() => {
   const w = window.__demo.world();
   const s = w.squad[0];
   const d = Math.min(...w.monsters.map(m => Math.hypot(m.x - s.x, m.y - s.y)), ...w.lairs.filter(l => !l.dead).map(l => Math.hypot(l.x - s.x, l.y - s.y)));
   return { y: s.y, d, anim: s.anim };
  });
  if (probe.anim > 0) sawAttackAnim = true;
  if (probe.y < 520) break;
 }
 await page.keyboard.up('w');
 for (let i = 0; i < 14 && !sawAttackAnim; i++) {
  await page.waitForTimeout(160);
  const st0 = await page.evaluate(() => {
   const w = window.__demo.world();
   const s = w.squad[0];
   const d = Math.min(...w.monsters.map(m => Math.hypot(m.x - s.x, m.y - s.y)), ...w.lairs.filter(l => !l.dead).map(l => Math.hypot(l.x - s.x, l.y - s.y)));
   return { anim: s.anim, hp: s.hp, x: s.x, y: s.y, d: Math.round(d) };
  });
  if (st0.anim > 0) sawAttackAnim = true;
  if (i === 13 && !sawAttackAnim) throw new Error('Switched character (witchers-1) did not play attack animation: ' + JSON.stringify(st0));
 }

 await page.keyboard.press('j');
 await page.waitForTimeout(120);
 await page.keyboard.press('k');
 await page.waitForTimeout(120);
 await page.keyboard.press('l');
 await page.waitForTimeout(220);
 const switchedSkills = await page.evaluate(() => ({
  cd: window.__demo.world().squad[0].cd,
  cooling: document.querySelectorAll('#wildCombatBar .hero-skill-btn.cooling').length
 }));
 assert(switchedSkills.cd.some(v => v > 0) && switchedSkills.cooling >= 1, `Switched character must cast J/K/L skills with cooldown overlay, got ${JSON.stringify(switchedSkills)}`);
 await page.screenshot({ path: `${OUT_DIR}/openworld-switched-char-cooldown.png` });

 // Switch back to An (hero) and simulate completing the Bãi 1 farm grind to LV.4 before assaulting Hang Yêu Tinh Tuyết
 await page.selectOption('#homeCharacterSelect', 'hero');
 await page.waitForTimeout(200);
 const postFarmLevel = await page.evaluate(() => {
  const sq = window.__demo.world().squad.map(a => a.id);
  window.__demo.grantSquadXp(sq, 650);
  window.__demo.upgrade('hero');
  const w = window.__demo.world();
  return { heroLv: w.squad[0].level, heroMaxHp: w.squad[0].maxHp, heroAtk: w.squad[0].atk };
 });
 assert(postFarmLevel.heroLv >= 4, `Expected leveled-up squad >= LV.4 after Bãi 1 grind, got LV.${postFarmLevel.heroLv}`);

 // 4. Assault North Lair (1,550 HP) with leveled-up LV.4+ squad and destroy it!
 await page.keyboard.down('w');
 for (let i = 0; i < 36; i++) {
  await page.waitForTimeout(300);
  const py = await page.evaluate(() => window.__demo.world().player.y);
  if (py < 455) break;
 }
 await page.keyboard.up('w');

 let clearedNorth = false;
 for (let step = 0; step < 50; step++) {
  for (const k of ['j', 'k', 'l']) await page.keyboard.press(k);
  await page.waitForTimeout(500);
  const st = await page.evaluate(() => window.__demo.snapshot().state);
  if (st.cleared.includes(1)) { clearedNorth = true; break; }
 }
 assert(clearedNorth, 'Leveled-up squad (LV.4+) should destroy the tough Bãi 1 North Lair!');

 // Verify celebration modal appeared & rescued archers-3 joins at LV.3
 if (buildingsOn) {
  await page.waitForSelector('[data-action="open-plot"]', { timeout: 4000 });
  await page.click('[data-action="open-plot"]');
  await page.waitForSelector('[data-action="build-plot"]', { timeout: 4000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT_DIR}/openworld-build-modal.png` });
  const woodBefore = await page.evaluate(() => window.__demo.snapshot().state.res.wood);
  await page.click('[data-action="build-plot"][data-type="kitchen"]');
  await page.waitForTimeout(450);
  const afterBuildCheck = await page.evaluate(() => window.__demo.snapshot().state);
  assert(afterBuildCheck.builtPlots['north-1'] && afterBuildCheck.res.wood < woodBefore, 'Building must construct and deduct wood');
 } else {
  await page.waitForSelector('[data-action="close-modal"]', { timeout: 4000 });
  await page.click('[data-action="close-modal"]');
  await page.waitForTimeout(250);
 }

 const afterBuild = await page.evaluate(() => ({
  snap: window.__demo.snapshot(),
  world: window.__demo.world(),
  territories: window.__demo.territories()
 }));
 assert(afterBuild.snap.state.survival.rescued.includes('archers-3'), 'Destroying Bãi 1 lair must rescue archers-3');
 assert.strictEqual(afterBuild.snap.state.owned['archers-3'].level, 3, 'Rescued Bãi 1 hero archers-3 must join at LV.3');
 await page.screenshot({ path: `${OUT_DIR}/openworld-expanded-built.png` });

 // 5. Verify strict faction separation & Chiêu mộ (1x pull) produces ONLY humans!
 const factionCheck = await page.evaluate(() => {
  const cat = window.__demo.catalog;
  const byId = Object.fromEntries(cat.map(c => [c.id, c]));
  const st = window.__demo.snapshot().state;
  const ownedMonsters = Object.keys(st.owned).filter(id => byId[id]?.faction === 'monster');
  const rescuedMonsters = st.survival.rescued.filter(id => byId[id]?.faction === 'monster');
  const roadHumans = window.__demo.world().monsters.filter(m => byId[m.id]?.faction !== 'monster');
  return { ownedMonsters, rescuedMonsters, roadHumans, humanCount: cat.filter(c => c.faction === 'human').length, monsterCount: cat.filter(c => c.faction === 'monster').length };
 });
 assert.strictEqual(factionCheck.humanCount, 52, 'Must have 52 recruitable human survivors');
 assert.strictEqual(factionCheck.monsterCount, 34, 'Must have 34 monster/demon enemy assets');
 assert.strictEqual(factionCheck.ownedMonsters.length, 0, 'Zero monster assets allowed in player roster');
 assert.strictEqual(factionCheck.rescuedMonsters.length, 0, 'Zero monster assets allowed in rescued survivors');
 assert.strictEqual(factionCheck.roadHumans.length, 0, 'All road monsters must belong to monster faction');

 await page.click('.home-feature-dock [data-page="summon"]');
 await page.waitForSelector('[data-action="summon"][data-count="1"]', { timeout: 4000 });
 await page.click('[data-action="summon"][data-count="1"]');
 await page.waitForTimeout(350);
 const summonOwnedMonsters = await page.evaluate(() => {
  const byId = Object.fromEntries(window.__demo.catalog.map(c => [c.id, c]));
  return Object.keys(window.__demo.snapshot().state.owned).filter(id => byId[id]?.faction === 'monster');
 });
 assert.strictEqual(summonOwnedMonsters.length, 0, 'Chiêu mộ must NEVER summon monster/demon characters');
 await page.click('[data-action="close-modal"]');
 await page.waitForTimeout(200);

 // Check Nhân sự page lists An + 52 human survivors (53 cards), no Qua đêm button, An optional in team, and Ra trận nhanh button!
 await page.click('#navigation [data-page="roster"]');
 await page.waitForSelector('[data-action="filter"][data-filter="all"]', { timeout: 4000 });
 await page.click('[data-action="filter"][data-filter="all"]');
 await page.waitForTimeout(200);
 await page.click('.party-avatar-btn[data-id="hero"]');
 await page.waitForTimeout(200);
 const rosterCheck = await page.evaluate(() => ({
  cards: document.querySelectorAll('.character-card').length,
  detailTitle: document.querySelector('.character-detail h2')?.textContent || '',
  hasXpBar: !!document.querySelector('.character-detail .detail-xp'),
  hasRestBtn: !!document.querySelector('#restButton'),
  hasQuickDeployBtn: !!document.querySelector('#quickDeployButton'),
  hasHeroTeamToggle: !!document.querySelector('.character-detail [data-action="team"][data-id="hero"]'),
  hasNewHeroes: [
   'knights-1', 'knights-2', 'knights-3', 'spearmen-1', 'greatswords-1', 'brigands-1',
   'ranger-1', 'assassin-1', 'barbarian-1', 'archmage-1', 'armorknight-1', 'monk-1',
   'oldwarrior-1', 'king-1', 'defender-1', 'sergeant-1', 'spartan-1', 'mayan-1',
   'pirate-1', 'thief-1', 'medieval-1', 'fantasywar-1', 'fallenangel-1', 'darkelf-1',
   'elfarcher-1', 'magegirl-1', 'gnome-1', 'priest-1', 'paladin-1', 'villager-1'
  ].every(id => !!document.querySelector(`.character-card[data-id="${id}"]`))
 }));
 assert.strictEqual(rosterCheck.cards, 53, `Nhân sự must show An + 52 human survivors (53 cards), got ${rosterCheck.cards}`);
 assert.strictEqual(rosterCheck.hasNewHeroes, true, 'All 30 new CraftPix-inspired heroes must appear in Nhân sự');
 assert(rosterCheck.detailTitle.includes('An') && rosterCheck.hasXpBar, 'Clicking An in party banner must show An level & XP bar');
 assert.strictEqual(rosterCheck.hasRestBtn, false, 'Qua đêm (#restButton) must be removed');
 assert.strictEqual(rosterCheck.hasQuickDeployBtn, true, 'Ra trận nhanh (#quickDeployButton) must be present');
 assert.strictEqual(rosterCheck.hasHeroTeamToggle, true, 'An must have a toggle button so An is NOT mandatory in the main team');
 await page.screenshot({ path: `${OUT_DIR}/roster-quick-deploy.png` });

 // Remove An from the main squad and replace with warriors-1 -> verify 3-hero squad works without An!
 await page.click('.character-detail [data-action="team"][data-id="hero"]');
 await page.waitForTimeout(180);
 const teamWithoutAn = await page.evaluate(() => {
  window.__demo.toggleTeam('warriors-1');
  return { team: window.__demo.snapshot().state.team, squadIds: window.__demo.world().squad.map(a => a.id) };
 });
 assert(!teamWithoutAn.team.includes('hero') && teamWithoutAn.team.length === 3, `Expected 3-hero team without An, got ${JSON.stringify(teamWithoutAn)}`);
 assert(!teamWithoutAn.squadIds.includes('hero') && teamWithoutAn.squadIds.length === 3, `Open-world squad must run cleanly without An, got ${JSON.stringify(teamWithoutAn)}`);

 // Boost 3 non-An heroes so their deployScore exceeds An, then click Ra trận nhanh in topbar!
 const quickResult = await page.evaluate(() => {
  window.__demo.grantSquadXp(['witchers-1', 'archers-1', 'archers-3'], 2500);
  return {
   scoreHero: window.__demo.deployScore('hero'),
   scoreNami: window.__demo.deployScore('witchers-1'),
   scoreSylva: window.__demo.deployScore('archers-1'),
   scoreLumi: window.__demo.deployScore('archers-3')
  };
 });
 assert(quickResult.scoreNami > quickResult.scoreHero && quickResult.scoreSylva > quickResult.scoreHero && quickResult.scoreLumi > quickResult.scoreHero, `Boosted heroes must outscore An: ${JSON.stringify(quickResult)}`);
 await page.click('#quickDeployButton');
 await page.waitForTimeout(300);
 const afterQuickDeploy = await page.evaluate(() => ({
  page: window.__demo.snapshot().page,
  team: window.__demo.snapshot().state.team,
  squadIds: window.__demo.world().squad.map(a => a.id)
 }));
 assert.strictEqual(afterQuickDeploy.page, 'home', 'Ra trận nhanh must deploy straight onto the map (home)');
 assert(!afterQuickDeploy.team.includes('hero') && afterQuickDeploy.team.length === 3, `Ra trận nhanh must pick top-3 by score (without forcing An), got ${JSON.stringify(afterQuickDeploy)}`);
 assert.deepStrictEqual(afterQuickDeploy.squadIds.slice().sort(), afterQuickDeploy.team.slice().sort(), 'Active squad must match quick-deployed team');

 // Check the "4 Hướng" territory page
 await page.click('.home-feature-dock [data-page="roster"]');
 await page.waitForSelector('#navigation [data-page="expedition"]', { timeout: 4000 });
 await page.click('#navigation [data-page="expedition"]');
 await page.waitForTimeout(300);
 const expHtml = await page.evaluate(() => document.body.innerText);
 assert(expHtml.includes('BỐN HƯỚNG BÓNG TỐI'), 'Territory page should show open-world 4 directions');
 if (buildingsOn) assert(expHtml.includes('Bếp Dã Chiến'), 'Territory page should list newly built Bếp Dã Chiến');

 assert.strictEqual(errs.length, 0, 'Expected zero console/page errors, got: ' + JSON.stringify(errs));

 console.log(JSON.stringify({
  ok: true,
  lairMaxHp: {
   north: lairByReg.north.maxHp,
   east: lairByReg.east.maxHp,
   west: lairByReg.west.maxHp,
   south: lairByReg.south.maxHp
  },
  rarityStats: { R: initial.statsR, SR: initial.statsSR, SSR: initial.statsSSR },
  farmCheck,
  postFarmLevel,
  cleared: afterBuild.snap.state.cleared,
  rescued: afterBuild.snap.state.survival.rescued,
  rescuedArchers3Level: afterBuild.snap.state.owned['archers-3'].level,
  errors: errs
 }, null, 2));

 await browser.close();
})().catch(err => {
 console.error(err);
 process.exit(1);
});
