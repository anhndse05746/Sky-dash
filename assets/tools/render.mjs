import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const ROOT = path.resolve('.');
export async function render(cfg, out, glbDir) {
  const server = http
    .createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      let f =
        u === '/'
          ? path.join(ROOT, 'viewer.html')
          : u.startsWith('/node_modules')
            ? path.join(ROOT, u)
            : path.join(glbDir, u);
      if (!fs.existsSync(f)) {
        res.writeHead(404);
        return res.end();
      }
      const ext = path.extname(f);
      res.writeHead(200, {
        'content-type':
          ext === '.html'
            ? 'text/html'
            : ext === '.js' || ext === '.mjs'
              ? 'text/javascript'
              : 'application/octet-stream',
      });
      fs.createReadStream(f).pipe(res);
    })
    .listen(0);
  const port = server.address().port;
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: [
      '--no-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--user-data-dir=/tmp/sd-render-profile',
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: cfg.width, height: cfg.height });
  page.on('requestfailed', (r) => console.log('[reqfail]', r.url()));
  page.on('response', (r) => {
    if (r.status() >= 400) console.log('[http]', r.status(), r.url());
  });
  page.on('console', (m) => console.log('[page]', m.text()));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.evaluateOnNewDocument((c) => {
    window.__cfg = c;
  }, cfg);
  await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction('window.__done===true', { timeout: 120000 });
  const base = out.replace('.png', '');
  const snap = async (file, css, extra = {}) => {
    const h = await page.addStyleTag({ content: css });
    await page.screenshot({ path: file, ...extra });
    await h.evaluate((el) => el.remove());
  };
  const canvasData = await page.evaluate(() =>
    document.querySelector('canvas').toDataURL('image/png'),
  );
  fs.writeFileSync(
    base + '_canvas.png',
    Buffer.from(canvasData.split(',')[1], 'base64'),
  );
  await snap(base + '_bg.png', '.lab,canvas{visibility:hidden!important}');
  await snap(
    base + '_lab.png',
    '.tile,canvas{visibility:hidden!important} html,body{background:transparent!important}',
    { omitBackground: true },
  );
  const { execFileSync } = await import('node:child_process');
  execFileSync('python3', [
    '-c',
    `from PIL import Image\nb=Image.open('${base}_bg.png').convert('RGBA')\nfor f in ['_canvas','_lab']:\n    b.alpha_composite(Image.open('${base}'+f+'.png').convert('RGBA'))\nb.convert('RGB').save('${out}')`,
  ]);
  for (const f of ['_canvas', '_bg', '_lab']) fs.unlinkSync(base + f + '.png');
  await browser.close();
  server.close();
}
