const ui=require('./test-ui.cjs');
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const ROOT=__dirname;
const URL='http://127.0.0.1:3000';
const errors=[];
async function open(browser,viewport={width:1440,height:1020}){
 const context=await browser.newContext({viewport});const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));await page.goto(URL);await page.waitForFunction(()=>window.__demo&&document.querySelector('canvas')?.width>0);await page.waitForTimeout(250);return{context,page};
}
const snap=page=>page.evaluate(()=>window.__demo.snapshot());
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const {context,page}=await open(browser);
  assert.equal(await page.evaluate(()=>window.__demo.catalog.length),32);
  assert(await page.evaluate(()=>window.__demo.catalog.every(c=>c.skills.length===2&&c.passive&&c.job)));
  await ui.rest(page);let s=await snap(page);assert.equal(s.state.res.gold,780);assert.equal(s.state.jobs.kitchen.pending,1);
  await page.click('[data-action="collect"][data-station="kitchen"]');s=await snap(page);assert.equal(s.state.res.food,15);assert(s.state.buffs.kitchen);
  await page.selectOption('#workerSelect','witchers-1');s=await snap(page);assert(!s.state.team.includes('witchers-1'));assert.equal(s.state.jobs.kitchen.worker,'witchers-1');
  await ui.nav(page,'roster');await page.click('[data-action="character"][data-id="witchers-3"]');await page.click('[data-action="team"][data-id="witchers-3"]');s=await snap(page);assert(s.state.team.includes('witchers-3'));assert.equal(s.state.team.length,2);
  const gold=s.state.res.gold;await page.click('[data-action="upgrade"][data-id="witchers-3"]');s=await snap(page);assert.equal(s.state.owned['witchers-3'].level,2);assert.equal(s.state.res.gold,gold-80);
  await ui.nav(page,'summon');const before=(await snap(page)).state.res.gems;
  await page.click('[data-action="summon"][data-count="5"]');s=await snap(page);assert.equal(s.state.draws,5);const duplicates=s.state.history.slice(0,5).filter(h=>!h.new).length;assert.equal(s.state.res.gems,before-450+duplicates*20);assert.equal(await page.locator('.reveal-item').count(),5);
  await page.click('[data-action="close-modal"]');await page.reload();s=await snap(page);assert.equal(s.state.draws,5);assert.equal(s.state.owned['witchers-3'].level,2);
  console.log('PASS economy, job/team exclusivity, upgrade, summon accounting and persistence');await context.close();

  const pctx=await browser.newContext({viewport:{width:1100,height:800}});await pctx.addInitScript(()=>{Math.random=()=>.9;});const pity=await pctx.newPage();pity.on('pageerror',e=>errors.push(e.message));await pity.goto(URL);await pity.waitForFunction(()=>window.__demo);
  const seed=await pity.evaluate(()=>{const d=window.__demo.snapshot().state;d.res.gems=2000;return JSON.stringify(d);});await pity.addInitScript(data=>localStorage.setItem('laphong-demo-v1',data),seed);await pity.reload();await pity.waitForFunction(()=>window.__demo);await ui.nav(pity,'summon');
  for(let i=0;i<8;i++){await pity.click('[data-action="summon"][data-count="1"]');await pity.click('[data-action="close-modal"]');}
  const ps=await snap(pity);assert.equal(ps.state.pity,0);assert.equal(ps.state.draws,8);assert.equal(await pity.evaluate(id=>window.CHARACTERS.find(c=>c.id===id).rarity,ps.state.history[0].id),4);
  console.log('PASS guaranteed SSR on eighth draw');await pctx.close();

  const {context:bc,page:bp}=await open(browser,{width:1280,height:900});await bp.clock.install();
  await ui.rest(bp);for(const id of ['kitchen','forge','guard']){await ui.station(bp,id);await bp.click(`[data-action="collect"][data-station="${id}"]`);}
  await ui.nav(bp,'expedition');assert(await bp.locator('[data-action="stage"][data-stage="2"]').isDisabled());await bp.click('[data-action="start-battle"]');s=await snap(bp);assert.equal(s.battle.party.length,3);assert(s.battle.party[0].maxHp>340);assert.deepEqual(Object.values(s.state.buffs),[false,false,false]);assert.equal(s.state.res.food,13);
  await bp.click('[data-action="auto"]');const initialX=(await snap(bp)).battle.party[0].x;await bp.keyboard.down('d');await bp.clock.runFor(450);await bp.keyboard.up('d');assert((await snap(bp)).battle.party[0].x>initialX);
  await bp.click('[data-action="pause"]');const pausedTime=(await snap(bp)).battle.time;await bp.clock.runFor(2500);assert.equal((await snap(bp)).battle.time,pausedTime);await bp.click('[data-action="close-modal"]');
  await bp.clock.runFor(2500);await bp.screenshot({path:path.join(ROOT,'battle-desktop.png'),fullPage:true});
  for(let i=0;i<50;i++){if((await snap(bp)).battle.done)break;const d=await bp.evaluate(()=>window.__demo.dungeon());if(d.rooms[d.room-1].cleared&&d.room<6&&!d.path.length)await bp.evaluate(()=>{const d=window.__demo.dungeon(),[x,y]=d.rooms[d.room].entry;Dungeon.request({x,y});});await bp.clock.runFor(5000);}
  s=await snap(bp);console.log('Combat outcome:',JSON.stringify(s.battle));assert(s.battle.done,'Six-room expedition should finish within 250 seconds');assert(s.battle.win,'Prepared starting team should win with automatic skills');
  const rewardBefore=s.state.res.gold;await bp.click('[data-action="claim"]');s=await snap(bp);assert.equal(s.page,'home');assert.equal(s.state.res.gold,rewardBefore+160);assert(s.state.cleared.includes(1));await bp.reload();assert((await snap(bp)).state.cleared.includes(1));
  console.log('PASS movement, buffs, pause, full combat victory, reward and stage unlock');await bc.close();

  assert.deepEqual(errors,[]);console.log('PASS no JavaScript errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
