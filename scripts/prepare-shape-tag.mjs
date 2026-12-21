import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const source = new URL('../vendor/gamebrain/graphogram/shape-tag/', import.meta.url);
const target = new URL('../games/shape-tag/src/', import.meta.url);
await mkdir(target, { recursive: true });
for (const name of ['engine.mjs', 'snap.mjs']) await writeFile(new URL(name, target), await readFile(new URL(name, source)), { flag: 'wx' });
const code = await readFile(new URL('shape-player.js', source), 'utf8');
const compiled = await build({ stdin: { contents: code + '\nexport {outlines,handPaths,sample,stencil,poses};',
  resolveDir: fileURLToPath(source), loader: 'js' }, bundle: true, write: false, format: 'iife', globalName: 'ShapeTargets' });
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? '/usr/local/lib/python3.12/site-packages/playwright/driver/package');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: compiled.outputFiles[0].text });
  const masks = await page.evaluate(() => {
    const { outlines, handPaths, poses, sample, stencil } = ShapeTargets;
    const encode = paths => paths.map(path => {
      const pixels = sample(context => stencil(context, path));
      let bytes = '';
      for (let index = 0; index < pixels.length; index += 8) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) byte |= pixels[index + bit] << bit;
        bytes += String.fromCharCode(byte);
      }
      return btoa(bytes);
    });
    return { body: encode(outlines), hands: encode(handPaths), rush: encode(poses.map(pose => pose.d)) };
  });
  await writeFile(new URL('targets.mjs', target), `export const masks = ${JSON.stringify(masks, null, 2)};\n`, { flag: 'wx' });
} finally { await browser.close(); }