// Renders the images for the presentation from the live app running locally.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8787';
const OUT = __dirname + '/img/';
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(); const errs = [];
  // 1. single portraits, transparent background, high resolution
  const p = await (await b.newContext({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 3 })).newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL + '/screen'); await p.waitForTimeout(1200);
  const portraits = {
    lies: { name: 'Lies', answers: [5, 2, 0, 0, 2, 1, 1, 0] },
    a: { name: 'Amina', answers: [1, 0, 1, 3, 4, 0, 0, 1] },
    b: { name: 'Jonas', answers: [1, 3, 0, 1, 0, 2, 2, 0] },
    c: { name: 'Sofia', answers: [4, 1, 0, 2, 1, 1, 3, 0] },
    d: { name: 'Kwame', answers: [0, 2, 1, 4, 3, 0, 1, 1] },
    e: { name: 'Marie-Claire', answers: [3, 0, 1, 0, 2, 2, 0, 0] },
    blank: { name: '', answers: [null, null, null, null, null, null, null, null] },
  };
  for (const [k, v] of Object.entries(portraits)) {
    await p.evaluate(({ v }) => {
      document.body.innerHTML = `<div id="shot" style="width:600px;padding:0;margin:0;color:#2A2825">${portraitSVG({ ...v, seed: hashStr(v.name + 'x') }, identity, { static: true })}</div>`;
      document.body.style.background = 'transparent';
    }, { v });
    await p.waitForTimeout(150);
    await (await p.$('#shot')).screenshot({ path: OUT + 'portrait-' + k + '.png', omitBackground: true });
  }
  // 2. the legend: every question with its signs, captions in handwriting
  await p.setViewportSize({ width: 1500, height: 900 });
  await p.evaluate(() => {
    const rows = QUESTIONS.map((q, qi) => {
      const minis = q.options.map((o, oi) => {
        const a = QUESTIONS.map(() => null); a[qi] = oi; if (qi === 6) a[1] = 0; if (qi === 7) a[2] = 0;
        return `<figure style="margin:0;width:104px;display:grid;justify-items:center;gap:0">${portraitSVG({ answers: a, name: '', seed: 5 + oi }, identity, { static: true })}<figcaption style="font-family:'Patrick Hand SC',cursive;font-size:15px;text-align:center;line-height:1.05">${o}</figcaption></figure>`;
      }).join('');
      return `<div style="display:grid;grid-template-columns:330px 1fr;align-items:center;gap:12px;padding:6px 0;border-top:1px solid #E3DED5"><div style="font-family:'Patrick Hand',cursive;font-size:24px;line-height:1.1">${q.text}</div><div style="display:flex;gap:6px">${minis}</div></div>`;
    }).join('');
    document.body.innerHTML = `<style>#shot svg{width:96px;height:auto}</style><div id="shot" style="width:1340px;padding:20px 28px;color:#2A2825;background:transparent">${rows}</div>`;
    document.body.style.background = 'transparent';
  });
  await p.waitForTimeout(400);
  await (await p.$('#shot')).screenshot({ path: OUT + 'legend.png', omitBackground: true });
  await p.close();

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
