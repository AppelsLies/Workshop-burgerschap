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
  for (const [k, v] of []) {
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
  // 2. the legend in two columns: question on top, its signs below
  await p.setViewportSize({ width: 900, height: 900 });
  for (const [part, from, to] of [['legend-1', 0, 4], ['legend-2', 4, 8]]) {
    await p.evaluate(({ from, to }) => {
      const rows = QUESTIONS.slice(from, to).map((q, k) => {
        const qi = from + k;
        const minis = q.options.map((o, oi) => {
          const a = QUESTIONS.map(() => null); a[qi] = oi; if (qi === 6) a[1] = 0; if (qi === 7) a[2] = 0;
          const svg = portraitSVG({ answers: a, name: '', seed: 5 + oi }, identity, { static: true }).replace('viewBox="0 6 100 82"', 'viewBox="12 14 96 72"');
          return `<figure style="margin:0;width:104px;display:grid;justify-items:center;gap:2px">${svg}<figcaption style="font-family:'Patrick Hand SC',cursive;font-size:15px;text-align:center;line-height:1.05">${o}</figcaption></figure>`;
        }).join('');
        return `<div style="padding:10px 0 14px;border-top:1px solid #D8D2C6"><div style="font-family:'Patrick Hand',cursive;font-size:27px;line-height:1.1;margin-bottom:4px">${q.text}</div><div style="display:flex;gap:4px">${minis}</div></div>`;
      }).join('');
      document.querySelectorAll('.view').forEach(e => e.style.display = 'none'); document.body.style.background = 'transparent'; document.documentElement.style.background = 'transparent';
      let d = document.getElementById('shot'); if (!d) { d = document.createElement('div'); d.id = 'shot'; document.body.appendChild(d); } d.style.cssText = 'width:660px;padding:8px 6px 26px;color:#2A2825;background:transparent';
      d.innerHTML = `<style>#shot svg{width:100px;height:auto}</style>${rows}`;
    }, { from, to });
    await p.waitForTimeout(400);
    await (await p.$('#shot')).screenshot({ path: OUT + part + '.png', omitBackground: true });
  }
  await p.close();

  console.log('errors:', errs); await b.close();
})();
