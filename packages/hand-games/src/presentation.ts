export const dyes = [
  ['#ff3763', '#2831c6', '#ffe740', '#fff7e5', '#180928'],
  ['#d44819', '#126260', '#e5a64c', '#fff4cb', '#261629'],
  ['#a5ff47', '#a940fc', '#00ecdd', '#f1fbff', '#0d0c24'],
  ['#4f4f4f', '#888888', '#bbbaba', '#ffffff', '#0a0a0a'],
];

export function handStyles(fontUrl: string): string {
  return `
@font-face{font-family:HandGameDM;src:url("${fontUrl}");font-weight:100 1000;font-display:swap}
.hand-game{box-sizing:border-box;width:100%;max-width:1260px;min-width:0;padding:28px;container-type:inline-size;font:16px/1.36 HandGameDM,sans-serif;letter-spacing:0}
.hand-game *{box-sizing:border-box;letter-spacing:0}
.hand-game .hand-layout{display:grid;gap:26px;align-items:start}
.hand-game .hand-title{margin:8px 0 24px;font-size:56px;line-height:.92;font-weight:1000;text-transform:uppercase;overflow-wrap:anywhere}
.hand-game .hand-stage{min-width:0;position:relative;isolation:isolate}
.hand-game canvas{display:block;width:100%;height:auto;touch-action:none;cursor:grab}
.hand-game canvas:active{cursor:grabbing}
.hand-game .hand-tools{min-width:0;display:grid;gap:18px}
.hand-game .hand-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.hand-game button,.hand-game select{font:inherit;color:inherit;min-width:0;max-width:100%;padding:10px 12px;cursor:pointer}
.hand-game button:disabled{opacity:.5;cursor:default}
.hand-game :focus-visible{outline:3px solid #ff7fb9;outline-offset:3px}
.hand-game output{display:block;min-height:2.8em;font:600 13px/1.4 monospace;text-transform:uppercase;overflow-wrap:anywhere}
.hand-game .hand-section{flex:1 0 100%;font:700 13px/1.4 monospace;text-transform:uppercase;margin:12px 0 2px;padding-top:12px;border-top:1px solid currentColor}
.hand-game .hand-help{flex:1 0 100%;font:14px/1.45 HandGameDM,sans-serif;border:1px solid currentColor;border-radius:8px;padding:8px 12px;margin:10px 0 0}
.hand-game .hand-help summary{cursor:pointer;font:700 13px/1.4 monospace;text-transform:uppercase}
.hand-game .hand-help-body{margin-top:8px}
.hand-game .hand-help-body p{margin:0 0 6px}
.hand-game .hand-help-label{font:700 12px/1.4 monospace;text-transform:uppercase;opacity:.75;margin:10px 0 4px}
.hand-game .hand-help-body ul{margin:0;padding-left:18px}
.hand-game .hand-help-body li{margin:3px 0}
.hand-game select{width:100%}
.hand-game [data-control^="pluck"]{flex:1;min-width:40px;display:grid;justify-items:center;gap:8px}
.hand-game [data-control^="pluck"]:before{content:"";width:16px;height:16px;border-radius:50%;background:var(--note);border:1px solid #ffffff70}
.hand-game[data-game="marionettes"]{--a:#ff3763;--b:#2831c6;--c:#ffe740;--p:#fff7e5;--k:#180928;background:var(--c);color:var(--k)}
.hand-game[data-game="marionettes"] .hand-layout{grid-template-columns:minmax(220px,.85fr) minmax(0,1.15fr)}
.hand-game[data-game="marionettes"] .hand-heading{grid-column:1;grid-row:1}
.hand-game[data-game="marionettes"] .hand-tools{grid-column:1;grid-row:2}
.hand-game[data-game="marionettes"] .hand-stage{grid-column:2;grid-row:1/3;background:var(--p);outline:2px solid var(--k);box-shadow:7px 7px var(--a),9px 9px var(--k)}
.hand-game[data-game="marionettes"] .hand-title{transform:rotate(-4deg)}
.hand-game[data-game="marionettes"] .hand-title span{background:var(--k);color:var(--p);display:inline-block;padding:0 4px}
.hand-game[data-game="marionettes"] .hand-title i{font:bold italic 1.26em/.72 Georgia,serif;color:var(--a);text-shadow:3px 1px var(--k)}
.hand-game[data-game="marionettes"] .hand-title b{display:inline-block;background:var(--b);color:var(--p);padding:0 4px;transform:rotate(6deg)}
.hand-game[data-game="marionettes"] button,.hand-game[data-game="marionettes"] select{border:1.7px solid var(--k);border-radius:0;background:var(--p)}
.hand-game[data-game="marionettes"] button:hover,.hand-game[data-game="marionettes"] select:hover{box-shadow:3px 3px var(--k)}
.hand-game[data-game="marionettes"] button[aria-pressed="true"]{background:var(--k);color:var(--p)}
.hand-game[data-game="sticky-fingers"]{background:#190c40;color:#fcfaff;--note:#e4ff43}
.hand-game[data-game="sticky-fingers"] .hand-layout{grid-template-columns:minmax(0,1.5fr) minmax(230px,1fr)}
.hand-game[data-game="sticky-fingers"] .hand-heading{grid-column:2;grid-row:1}
.hand-game[data-game="sticky-fingers"] .hand-tools{grid-column:2;grid-row:2}
.hand-game[data-game="sticky-fingers"] .hand-stage{grid-column:1;grid-row:1/3}
.hand-game[data-game="sticky-fingers"] .hand-title{color:#e4ff43;transform:skew(-10deg);font-weight:970}
.hand-game[data-game="sticky-fingers"] output{color:#d7cdf9}
.hand-game[data-game="sticky-fingers"] button,.hand-game[data-game="sticky-fingers"] select{border:1px solid #7863a9;border-radius:99px;background:transparent}
.hand-game[data-game="sticky-fingers"] option{background:#190c40;color:white}
.hand-game[data-game="sticky-fingers"] button[aria-pressed="true"]{background:#e4ff43;color:#190c40;border-color:#e4ff43}
.hand-game[data-game="sticky-fingers"] [data-control^="pluck"]{border-radius:8px;background:#291755;border-color:transparent}
@container(max-width:680px){
 .hand-game .hand-layout{display:flex!important;flex-direction:column;gap:20px}
 .hand-game .hand-heading,.hand-game .hand-tools,.hand-game .hand-stage{width:100%}
 .hand-game .hand-title{font-size:40px;margin:4px 0 10px}
 .hand-game[data-game="marionettes"] .hand-stage{max-width:420px;align-self:center}
}
@media(max-width:600px){.hand-game{padding:18px 12px}.hand-game .hand-title{font-size:36px}}
`;
}