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
      document.querySelectorAll('.view').forEach(e => e.style.display = 'none');
      let d = document.getElementById('shot'); if (!d) { d = document.createElement('div'); d.id = 'shot'; document.body.appendChild(d); }
      d.style.cssText = 'width:600px;padding:0;margin:0;color:#2A2825;background:transparent';
      d.innerHTML = portraitSVG({ ...v, seed: hashStr(v.name + 'x') }, identity, { static: true });
      document.body.style.background = 'transparent'; document.documentElement.style.background = 'transparent';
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
    const d = document.getElementById('shot'); d.style.cssText = 'width:1340px;padding:20px 28px;color:#2A2825;background:transparent';
    d.innerHTML = `<style>#shot svg{width:96px;height:auto}</style>${rows}`;
  });
  await p.waitForTimeout(400);
  await (await p.$('#shot')).screenshot({ path: OUT + 'legend.png', omitBackground: true });
  await p.close();

  console.log('errors:', errs); await b.close();
})();
