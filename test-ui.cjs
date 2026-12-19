const fs=require('node:fs');
function chromePath(){return process.env.CHROME_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':'/usr/bin/google-chrome');}
async function closeDialog(p){const close=p.locator('[data-action="close-modal"]:visible').last();if(await close.count())await close.click();}
async function menu(p){const pop=p.locator('#sceneMenu');if(await pop.count()&&!await pop.isVisible())await p.locator('[data-action="scene-menu"]:visible').click();}
async function nav(p,name){await closeDialog(p);if(await p.evaluate(n=>window.__demo?.snapshot().page===n&&!window.__demo.snapshot().battle,name))return;const sel=`[data-action="nav"][data-page="${name}"]:visible`;if(!await p.locator(sel).count())await menu(p);await p.locator(sel).first().click();}
async function station(p,name){const tab=`[role="dialog"] [data-action="station"][data-station="${name}"]:visible`;if(await p.locator(tab).count()){await p.locator(tab).click();return;}await closeDialog(p);await p.locator('.feature-dock [data-action="station"]').click();await p.locator(tab).click();}

async function rest(p){await closeDialog(p);await menu(p);await p.click('[data-action="home-rest"]');await station(p,'kitchen');}
async function map(p){await closeDialog(p);await menu(p);await p.click('[data-action="home-map"]');}
async function feature(p,name){await menu(p);await p.click(`[data-action="battle-feature"][data-page="${name}"]`);}
module.exports={chromePath,nav,station,rest,map,feature,menu,closeDialog};
