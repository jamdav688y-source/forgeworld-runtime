// Usage: node render.js <out-dir> [id ...]    Bakes card art to WebP with headless Chromium.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const k = require('./kit'), cards = require('./cards'), scenes = fs.existsSync(path.join(__dirname, 'scenes.js')) ? require('./scenes') : {};

const svg = (id) => {
  if (scenes[id]) return scenes[id]();
  const [pal, draw] = cards[id];
  const p = k.PAL[pal];
  return { w: k.W, h: k.H, q: 0.82, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${k.W}" height="${k.H}" viewBox="0 0 ${k.W} ${k.H}">${k.defs(p, id)}${draw({ p, r: k.rng(id) })}${k.finish()}</svg>` };
};

(async () => {
  const [out, ...only] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const ids = only.length ? only : [...Object.keys(cards), ...Object.keys(scenes)];
  const browser = await chromium.launch();
  const work = async () => {
    const page = await browser.newPage();
    for (let id; (id = ids.shift());) {
      const s = svg(id);
      await page.setViewportSize({ width: s.w, height: s.h });
      await page.setContent(`<body style="margin:0;background:#000">${s.svg}</body>`);
      const png = await page.screenshot();
      const url = await page.evaluate(async ([b64, q]) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/webp', q);
      }, [png.toString('base64'), s.q]);
      fs.writeFileSync(path.join(out, `${scenes[id] ? '' : 'card_'}${id}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  await browser.close();
})();
