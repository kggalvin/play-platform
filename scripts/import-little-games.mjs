import { cp, mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const revision = '6438de51aed81cfac9285aba28784d94690f5f09';
const source = resolve(process.argv[2] ?? '/tmp/play-platform-gamebrain-source');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
if (execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() !== revision) {
  throw new Error(`Expected upstream revision ${revision}`);
}
if (execFileSync('git', ['-C', source, 'status', '--porcelain'], { encoding: 'utf8' }).trim()) {
  throw new Error('Upstream staging tree must be clean.');
}
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  const menu = await readFile(resolve(source, 'playtest/index.html'), 'utf8');
  const inventory = await page.evaluate(html => {
    const document = new DOMParser().parseFromString(html, 'text/html');
    return [...document.querySelectorAll('tr.game')].map(row => {
      const anchor = row.querySelector('th a');
      const filename = anchor.getAttribute('href').split('/').pop();
      return { slug: filename.replace('.html', ''), title: anchor.textContent.trim(),
        menuId: row.id, maxPlayers: Number(row.dataset.max), entry: `playtest/${filename}`,
        modes: row.id === 'assemblage' ? [...document.querySelectorAll('#experiments a')].map(link => ({
          id: new URL(link.getAttribute('href'), 'https://example.test').hash.slice(1),
          title: link.querySelector('b').textContent.trim(),
        })) : [] };
    });
  }, menu);
  if (inventory.length !== 19 || new Set(inventory.map(game => game.slug)).size !== 19) throw new Error('Unexpected upstream inventory');
  const vendor = resolve(root, 'vendor/gamebrain');
  for (const target of [vendor, ...inventory.map(game => resolve(root, `games/${game.slug}/upstream.json`))]) {
    try { await access(target); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    throw new Error(`Refusing to overwrite ${target}`);
  }
  const prepared = [];
  for (const game of inventory) {
    const original = await readFile(resolve(source, game.entry), 'utf8');
    const html = await page.evaluate(({ original, entry }) => {
      const document = new DOMParser().parseFromString(original, 'text/html');
      const oldBase = document.querySelector('base');
      const basePath = new URL(oldBase?.getAttribute('href') ?? './', `https://source.test/${entry}`).pathname;
      const base = oldBase ?? document.createElement('base');
      base.setAttribute('href', `../../vendor/gamebrain${basePath}`);
      if (!oldBase) document.head.prepend(base);
      return '<!doctype html>\n' + document.documentElement.outerHTML + '\n';
    }, { original, entry: game.entry });
    prepared.push({ game, html });
  }
  await mkdir(resolve(root, 'vendor'), { recursive: true });
  await cp(source, vendor, { recursive: true, errorOnExist: true, force: false,
    filter: path => path !== resolve(source, '.git') });
  await writeFile(resolve(root, 'vendor/gamebrain-source.json'), JSON.stringify({
    repository: 'https://github.com/kggalvin/gamebrain', revision,
    license: 'No root license found at this revision; upstream and third-party notices retained. Confirm redistribution permission before publishing.',
  }, null, 2) + '\n', { flag: 'wx' });
  for (const { game, html } of prepared) {
    const location = resolve(root, `games/${game.slug}`);
    await mkdir(location, { recursive: true });
    const metadata = { ...game, repository: 'https://github.com/kggalvin/gamebrain', revision,
      status: game.slug === 'witches-brew' ? 'external' : 'standalone',
      nativeAdapter: game.slug === 'graphogram' ? 'state-only-trial' : null,
      ...(game.slug === 'witches-brew' ? { externalUrl: 'https://morphazoid.com/witch.html' } : {}) };
    await writeFile(resolve(location, 'upstream.json'), JSON.stringify(metadata, null, 2) + '\n', { flag: 'wx' });
    await writeFile(resolve(location, 'index.html'), html, { flag: 'wx' });
    const doc = `# ${game.title}\n\nStatus: **${metadata.status}**, not a native platform session port.\n\n- Local entry: index.html (serve the play-platform root).\n- Original source: ../../vendor/gamebrain/${game.entry}\n- Pinned revision: ${revision}\n- Source: https://github.com/kggalvin/gamebrain\n- Player limit in upstream menu: ${game.maxPlayers}.\n- Shared runtime/assets remain under vendor/gamebrain; do not duplicate them.\n- Existing PeerJS rooms, media and AI pairing remain independent of platform sessions.\n- Test setup: npm run test:little-games; browser smoke: scripts/little-games.browser.mjs.\n- Preserve upstream notices; redistribution permission is not established by public availability.\n${game.slug === 'graphogram' ? '\nThe existing client/src/test files implement the separate native state-only trial. This original game entry does not replace it.\n' : ''}${game.slug === 'witches-brew' ? '\nUpstream only supplies a redirect to https://morphazoid.com/witch.html; the instrument source is not in gamebrain.\n' : ''}${game.modes.length ? '\n## Modes\n' + game.modes.map(mode => `- ${mode.id}: ${mode.title}`).join('\n') + '\n' : ''}`;
    await writeFile(resolve(location, 'UPSTREAM.md'), doc, { flag: 'wx' });
    console.log(`${game.slug}: ${metadata.status}`);
  }
} finally {
  await browser.close();
}