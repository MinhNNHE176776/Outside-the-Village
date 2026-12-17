const ui=require('./test-ui.cjs');
const{chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const ROOT=__dirname;
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:3000');await page.waitForFunction(()=>window.__demo?.camp);await page.clock.install();
 const camp=()=>page.evaluate(()=>window.__demo.camp());const actor=async id=>(await camp()).agents.find(a=>a.id===id);
 assert.equal((await camp()).controlled,'hero');const start=await actor('hero');await page.keyboard.press('Control+a');await page.evaluate(()=>window.getSelection()?.removeAllRanges());await page.clock.runFor(1000);const idle=await actor('hero');assert.deepEqual([idle.x,idle.y],[start.x,start.y]);
 await page.keyboard.down('d');await page.clock.runFor(400);await page.keyboard.up('d');assert((await actor('hero')).x>start.x+40);
 await page.keyboard.down('d');await page.clock.runFor(2500);await page.keyboard.up('d');const blocked=await actor('hero');assert(blocked.x<613,'Forge footprint blocks direct walking');assert(await page.evaluate(()=>window.__demo.camp().agents.every(a=>window.__demo.homeWalkable(a.x,a.y))));
 await page.selectOption('#homeCharacterSelect','witchers-1');assert.equal((await camp()).controlled,'witchers-1');const nami=await actor('witchers-1');await page.keyboard.down('s');await page.clock.runFor(350);await page.keyboard.up('s');assert((await actor('witchers-1')).y>nami.y+30);
 const clickWorld=async(x,y)=>{const b=await page.locator('#scene').boundingBox(),v=await page.evaluate(()=>window.__demo.world().camera);await page.mouse.click(b.x+b.width/2+(x-v.x)*v.scale,b.y+b.height/2+(y-v.y)*v.scale);};
 await clickWorld(470,675);assert((await actor('witchers-1')).path.length>0);await page.clock.runFor(5000);const arrived=await actor('witchers-1');assert(Math.hypot(arrived.x-470,arrived.y-675)<35);assert.equal(arrived.mode,'controlled');
 const ember=await actor('witchers-3');await clickWorld(ember.x,ember.y-40);assert.equal((await camp()).controlled,'witchers-3','Click a resident takes priority over the workplace hit area');const assignment=await page.evaluate(()=>window.__demo.snapshot().state.jobs.kitchen.worker);await page.keyboard.down('s');await page.clock.runFor(400);await page.keyboard.up('s');assert.equal(await page.evaluate(()=>window.__demo.snapshot().state.jobs.kitchen.worker),assignment);
 await page.screenshot({path:path.join(ROOT,'production/qa/evidence/home-player-control.png'),fullPage:true});await page.click('#homeRelease');assert.equal((await camp()).controlled,null);await page.clock.runFor(3000);assert.notEqual((await actor('witchers-3')).mode,'controlled');
 await page.selectOption('#homeCharacterSelect','hero');await page.keyboard.down('s');await ui.nav(page,'roster');await page.keyboard.up('s');await page.clock.runFor(1000);await ui.nav(page,'home');const still=await actor('hero');await page.clock.runFor(700);assert.equal((await actor('hero')).x,still.x);assert.equal((await actor('hero')).y,still.y);
 assert.deepEqual(errors,[]);console.log('PASS home control: default An, WASD, collision, companion selection, click path/arrival, canvas selection, unchanged job, release AI and navigation cleanup.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
