const ui=require('./test-ui.cjs');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ROOT=__dirname,URL='http://127.0.0.1:3000';
const results={};
async function open(browser,team=null,all=false){const context=await browser.newContext({viewport:{width:1440,height:1020}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(URL);await page.waitForFunction(()=>window.__demo?.camp);await page.waitForTimeout(100);if(team||all){const seed=await page.evaluate(({team,all})=>{const s=window.__demo.snapshot().state;if(all)for(const c of window.CHARACTERS)s.owned[c.id]={level:1,bond:0};if(team)s.team=team;return JSON.stringify(s);},{team,all});await page.addInitScript(s=>localStorage.setItem('laphong-demo-v1',s),seed);await page.reload();await page.waitForFunction(()=>window.__demo?.camp);}return{context,page,errors};}
const camp=p=>p.evaluate(()=>window.__demo.camp());
const effects=p=>p.evaluate(()=>window.__demo.effects());
const game=p=>p.evaluate(()=>window.__demo.snapshot());
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});try{
 let {context,page,errors}=await open(browser);await page.waitForTimeout(1300);results.defaultProfile=(await camp(page)).profile;await page.click('#homeRelease');await page.clock.install();const before=await camp(page);const inventory=(await game(page)).state.res;
 const moved=new Set();for(let i=0;i<30;i++){await page.clock.runFor(1000);const s=await camp(page);for(const a of s.agents){const old=before.agents.find(b=>b.id===a.id);if(old&&Math.hypot(a.x-old.x,a.y-old.y)>55)moved.add(a.id);}assert(await page.evaluate(()=>window.__demo.camp().agents.every(a=>window.__demo.homeWalkable(a.x,a.y))),'NPC must remain outside structures');}
 const after=await camp(page);assert(moved.size>=4,'Most residents should actually walk across camp');assert(after.transitions.some(t=>t.to==='working'));assert(after.transitions.some(t=>t.to==='resting'));results.observedSocialTransitions=after.transitions.filter(t=>t.to==='chatting').length;assert.deepEqual((await game(page)).state.res,inventory,'Cosmetic AI must not grant/spend inventory');results.movingResidents=[...moved];
 await ui.station(page,'forge');await page.selectOption('#workerSelect','witchers-1');await page.clock.runFor(1000);assert.equal((await camp(page)).agents.find(a=>a.id==='witchers-1').job,'forge');assert(!(await game(page)).state.team.includes('witchers-1'));await page.screenshot({path:path.join(ROOT,'production/qa/evidence/camp-ai.png'),fullPage:true});assert.deepEqual(errors,[]);await context.close();console.log('PASS real camp walking, navigation, state transitions, reassignment and inventory isolation');

 ({context,page,errors}=await open(browser,null,true));await page.waitForTimeout(1800);const stress=await camp(page);assert.equal(stress.agents.length,33);assert(await page.evaluate(()=>window.__demo.camp().agents.every(a=>window.__demo.homeWalkable(a.x,a.y))));results.allResidentsProfile=stress.profile;await context.close();console.log('PASS 33 residents and real-time profiling');

 for(const team of [['witchers-3','wizards-2'],['greybeard','ninjas-3'],['fighters-2','skeletons-1'],['witchers-1','archers-1']]){
  ({context,page,errors}=await open(browser,team,true));await page.clock.install();await ui.nav(page,'expedition');await page.click('[data-action="start-battle"]');await page.clock.runFor(1100);await page.evaluate(()=>{for(const e of battle.enemies){e.hp=2000;e.maxHp=2000;}});
  for(const member of [2,1])for(const slot of [0,1])await page.click(`[data-action="skill"][data-member="${member}"][data-skill="${slot}"]`);
  await page.clock.runFor(80);if(team[0]==='witchers-3')await page.screenshot({path:path.join(ROOT,'production/qa/evidence/fire-ice-vfx.png'),fullPage:true});
  const f=await effects(page);for(const id of team){const element=await page.evaluate(id=>window.CHARACTERS.find(c=>c.id===id).element,id);assert(f.counts[element]>0,'Actual skills must emit '+element+' VFX');results[element]=f.counts[element];}assert(f.particles<=480&&f.effects<=90&&f.projectiles<=60);
  await page.click('[data-action="pause"]');const paused=await effects(page);await page.clock.runFor(2000);assert.deepEqual(await effects(page),paused,'Paused combat VFX must freeze');await page.click('[data-action="close-modal"]');await page.clock.runFor(400);assert.notDeepEqual(await effects(page),paused);
  assert.deepEqual(errors,[]);await context.close();
 }
 console.log('PASS all eight elemental skills, particle/effect caps and pause/resume');
 fs.writeFileSync(path.join(ROOT,'production/qa/evidence/camp-vfx-results.json'),JSON.stringify(results,null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
