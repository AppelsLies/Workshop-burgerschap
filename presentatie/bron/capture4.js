// Renders the images for the presentation from the live app running locally.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8787';
const OUT = __dirname + '/img/';
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(); const errs = [];
  // 3. the experience: phones and the shared screen
  const scr = await (await b.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 })).newPage(); scr.on('pageerror', e => errs.push(e.message));
  await scr.goto(URL + '/screen'); await scr.waitForTimeout(800);
  await scr.click('#bHost'); await scr.fill('#pinIn', '1357'); await scr.click('#pinOk'); await scr.waitForTimeout(500);
  await scr.click('#bClear'); await scr.click('#bYes'); await scr.waitForTimeout(700);
  const names = ['Lies', 'Amina', 'Tomasz', 'Noor', 'Kwame', 'Ines', 'Bram', 'Sofia', 'Jonas'];
  const phones = {};
  for (const [i, name] of names.entries()) {
    const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage(); m.on('pageerror', e => errs.push(e.message));
    await m.goto(URL + '/'); await m.waitForTimeout(300);
    if (i === 0) await m.screenshot({ path: OUT + 'phone-hi.png' });
    await m.click('#pStart'); await m.fill('#pName', name); await m.click('#pNext');
    for (let q = 0; q < 8; q++) {
      const n = (await m.$$('.opt')).length; await m.click('.opt >> nth=' + ((i * 5 + q * 3) % n));
      if (i === 0 && q === 4) await m.screenshot({ path: OUT + 'phone-question.png' });
      await m.click('#pNextQ');
    }
    await m.click('#pSend'); await m.waitForTimeout(250);
    phones[name] = m;
  }
  await scr.uncheck('#cbEx'); await scr.click('#bLock'); await scr.waitForTimeout(600);
  await scr.screenshot({ path: OUT + 'screen-all.png' });
  await scr.click('#bHost'); await scr.fill('#pinIn', '1357'); await scr.click('#pinOk'); await scr.waitForTimeout(400);
  await scr.click('#hStart'); await scr.waitForTimeout(1000);
  await phones['Lies'].screenshot({ path: OUT + 'phone-search.png' });
  const groups = await scr.evaluate(() => S.groups.map(g => g.members.map(id => S.live.get(id).name)));
  // group 1 by sight, complete with a name; group 2 half found
  const g0 = groups[0].map(n => phones[n]);
  await g0[0].click('#aPropose'); await g0[1].waitForTimeout(400); await g0[1].click('#aYes'); await g0[0].waitForTimeout(500);
  await g0[1].screenshot({ path: OUT + 'phone-sight.png' });
  for (let k = 0; k < 5; k++) { const el = await g0[0].$('.a1-circle:not(.on)'); if (!el) break; await el.click(); await g0[0].waitForTimeout(350); }
  await g0[0].waitForTimeout(500);
  await g0[0].fill('#aName', 'The Night Owls'); await g0[0].click('#aNameOk'); await g0[0].waitForTimeout(600);
  await g0[1].screenshot({ path: OUT + 'phone-found.png' });
  const g1 = groups[1].map(n => phones[n]);
  await g1[0].click('#aPropose'); await g1[1].waitForTimeout(400); await g1[1].click('#aYes'); await g1[0].waitForTimeout(400);
  for (let k = 0; k < 5; k++) { const el = await g1[0].$('.a1-circle:not(.on)'); if (!el) break; await el.click(); await g1[0].waitForTimeout(350); }
  await scr.click('#bLock'); await scr.waitForTimeout(1500);
  await scr.screenshot({ path: OUT + 'screen-search.png' });
  // lift the code
  await scr.click('#bHost'); await scr.fill('#pinIn', '1357'); await scr.click('#pinOk'); await scr.waitForTimeout(400);
  await scr.click('#hEnd'); await scr.waitForTimeout(500); await scr.click('#hLift'); await scr.waitForTimeout(900);
  const L = phones['Lies'];
  await L.click('[data-claim="key"]'); await L.waitForTimeout(400);
  await (await L.$('.a3-sign')).click(); await L.waitForTimeout(400);
  const N = phones['Noor'];
  await N.click('[data-claim="label"]'); await N.waitForTimeout(400);
  await N.fill('[data-lcat="0"]:not([data-lcode])', 'what keeps us up'); await N.press('[data-lcat="0"]:not([data-lcode])', 'Enter');
  await N.fill('[data-lcat="0"][data-lcode="0"]', 'restless'); await N.press('[data-lcat="0"][data-lcode="0"]', 'Enter');
  await N.waitForTimeout(500);
  await L.screenshot({ path: OUT + 'phone-lifted.png' });
  await scr.click('#bLock'); await scr.waitForTimeout(1300);
  await scr.screenshot({ path: OUT + 'screen-lifted.png' });
  console.log('errors:', errs); await b.close();
})();
