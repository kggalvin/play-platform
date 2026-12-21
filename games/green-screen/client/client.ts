import type { GameContext, GamePlugin } from '@play-platform/contracts';

interface Studio {
  start(): void; pause(): void; resume(): void; dispose(): void;
}
export function create(): GamePlugin {
  let root: HTMLElement | undefined;
  let studio: Studio | undefined;
  let disposed = false;
  const assets = new URL('../../green-screen/', import.meta.url);
  return {
    async initialize(context: GameContext) {
      root = document.createElement('section');
      root.dataset.game = 'green-screen';
      root.style.cssText = 'width:100%;min-width:0;align-self:stretch';
      const shadow = root.attachShadow({ mode: 'open' });
      context.mountElement.append(root);
      const text = async (path: string) => {
        const response = await fetch(new URL(path, assets));
        if (!response.ok) throw new Error(`Green Screen asset unavailable: ${path}`);
        return response.text();
      };
      const [html, css, wear] = await Promise.all([text('playtest/green-screen.html'), text('playtest/green-screen.css'), text('playtest/green-wear.css')]);
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      parsed.querySelectorAll('script').forEach(script => script.remove());
      parsed.querySelectorAll('[src]').forEach(element => {
        element.setAttribute('src', new URL(element.getAttribute('src')!, new URL('playtest/', assets)).href);
      });
      const style = document.createElement('style');
      style.textContent = css.replaceAll(':root', ':host').replace(/\bbody\b/g, '.green-root') + '\n' + wear
        + '\n:host{display:block;color:#f2f5f0} .green-root{overflow:hidden} header h1{position:static;transform:none;font-size:28px;letter-spacing:0} main{padding:16px;grid-template-columns:minmax(0,1fr) minmax(230px,32%)} @media(max-width:1100px){main{display:block}aside{margin-top:16px;height:auto}#rack{max-height:400px}}';
      const body = document.createElement('div'); body.className = 'green-root';
      body.append(...Array.from(parsed.body.childNodes));
      shadow.append(style, body);
      const moduleUrl = new URL('playtest/platform-green.js', assets).href;
      const cutoutUrl = new URL('graphogram/cutout.js', assets).href;
      const [module, cutouts] = await Promise.all([import(/* @vite-ignore */ moduleUrl), import(/* @vite-ignore */ cutoutUrl)]);
      if (disposed) return;
      studio = module.mount(shadow, context, cutouts);
    },
    async start() { studio?.start(); },
    async pause() { studio?.pause(); },
    async resume() { studio?.resume(); },
    async stop() { studio?.dispose(); },
    async dispose() { if (disposed) return; disposed = true; studio?.dispose(); root?.remove(); root = undefined; },
  };
}