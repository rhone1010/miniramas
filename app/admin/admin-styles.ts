// app/admin/admin-styles.ts
//
// The Admin design system: one tokenised stylesheet, light and dark. Warm neutrals, charcoal, restrained oxblood, a little gold.
// Crisp cards, hairline tables, no textures. Every colour a component uses is a token, so a theme is just a different token set.
// Contrast is measured, not eyeballed: lib/admin/tests/admin-theme.test.ts checks every text/status pair in BOTH themes.
//
// Old token names (--ink, --taupe, --vellum-*, --oxblood, --espresso, --data...) stay defined as aliases so the Visitor journeys,
// Live activity, AI operations and Print artwork components keep working unchanged.

export const LIGHT_TOKENS = `
  --bg:#f6f3ee; --surface:#ffffff; --surface-2:#faf8f4; --surface-3:#f0ebe3;
  --line:#e4ddd1; --line-strong:#cfc5b5;
  --text:#221e1a; --text-2:#564d44; --text-3:#6f6559;
  --accent:#7a2f35; --accent-hover:#672630; --accent-ink:#ffffff; --accent-soft:rgba(122,47,53,.08);
  --gold:#8a6420; --gold-line:#c9a45e;
  --bad-ink:#ffffff; --warn-ink:#ffffff;
  --ok:#256b3a; --ok-bg:#e6f3ea; --warn:#855300; --warn-bg:#fcf0d6; --bad:#a42424; --bad-bg:#fce8e6; --info:#2f5f8c; --info-bg:#e8f0f8;
  --header-bg:#221e1a; --header-gold:#d2a95f; --header-text:#f4eee5; --header-text-2:#c9bfb1; --header-line:rgba(255,255,255,.12);
  --c-ok:#4d8a5f; --c-bad:#b34040; --c-warn:#c08a2e; --c-mute:#a79e92; --c-accent:#8a3a3a; --c-gold:#b68a53; --c-ink:#4a443d; --track:#ece5d9;
  --shadow:0 1px 2px rgba(34,30,26,.05),0 1px 1px rgba(34,30,26,.03);
  color-scheme:light;`

export const DARK_TOKENS = `
  --bg:#141210; --surface:#1c1917; --surface-2:#221f1b; --surface-3:#2a2622;
  --line:#322d28; --line-strong:#4a423a;
  --text:#f1ebe2; --text-2:#c6bdb0; --text-3:#a0968a;
  --accent:#c46a6a; --accent-hover:#d27c7c; --accent-ink:#17110f; --accent-soft:rgba(196,106,106,.14);
  --gold:#d2a95f; --gold-line:#7d6535;
  --bad-ink:#1c0d0b; --warn-ink:#1c1405;
  --ok:#7fc596; --ok-bg:#17301f; --warn:#e6b24f; --warn-bg:#33280f; --bad:#ff8f87; --bad-bg:#3a1815; --info:#82b4e6; --info-bg:#14283b;
  --header-bg:#0e0c0b; --header-gold:#d2a95f; --header-text:#f1ebe2; --header-text-2:#b9afa2; --header-line:rgba(255,255,255,.1);
  --c-ok:#5fae7a; --c-bad:#e0746b; --c-warn:#d7a24a; --c-mute:#7d746a; --c-accent:#c46a6a; --c-gold:#d2a95f; --c-ink:#b9afa2; --track:#2f2a25;
  --shadow:none;
  color-scheme:dark;`

const ALIASES = `
  --ink:var(--text); --ink-soft:var(--text-2); --taupe:var(--text-3); --hairline:var(--line);
  --vellum-100:var(--surface-2); --vellum-200:var(--surface-2); --vellum-300:var(--surface-3);
  --oxblood:var(--accent); --espresso:var(--c-ink); --series:var(--gold);
  --data:var(--c-accent); --data-2:var(--c-gold); --data-track:var(--track);
  --serif:'Source Serif 4',Georgia,serif; --sans:'Manrope',system-ui,-apple-system,'Segoe UI',sans-serif;
  --r:10px; --r-sm:6px;`

export const ADMIN_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,opsz,wght@1,8..60,400&family=Manrope:wght@400;500;600;700&display=swap');

:root{${LIGHT_TOKENS}${ALIASES}}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${DARK_TOKENS}}}
:root[data-theme="dark"]{${DARK_TOKENS}}

*{margin:0;padding:0;box-sizing:border-box}
html{background:var(--bg)}
body{min-height:100%;background:var(--bg);color:var(--text);font-family:var(--sans);font-size:15px;line-height:1.5;
  overflow-x:hidden;-webkit-font-smoothing:antialiased}
button{font:inherit;border:none;background:none;color:inherit;cursor:pointer}
a{color:var(--accent)}
code,.mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.84em}
:focus-visible{outline:2px solid var(--gold);outline-offset:2px;border-radius:4px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

/* ── environment banner (production is calm; anything that touches live data from elsewhere is loud) ── */
.envbar{padding:7px var(--gutter,28px);font-size:12.5px;font-weight:600;letter-spacing:.02em;border-bottom:1px solid var(--line)}
.envbar.ok{background:var(--ok-bg);color:var(--ok)}
.envbar.warn{background:var(--warn-bg);color:var(--warn)}
.envbar.bad{background:var(--bad);color:var(--bad-ink)}

/* ── header, alert chip, theme switch, tabs ── */
.mh,.tabs,.wrap{--gutter:28px}
.mh{position:sticky;top:0;z-index:60;min-height:56px;background:var(--header-bg);color:var(--header-text);
  display:flex;align-items:center;gap:14px;padding:8px var(--gutter);flex-wrap:wrap}
.mh-mark{width:28px;height:28px;border-radius:50%;border:1px solid var(--header-gold);color:var(--header-gold);display:grid;place-items:center;
  font-family:var(--serif);font-style:italic;font-size:17px;line-height:1;flex:0 0 auto}
.mh h1{font-size:15px;font-weight:600;line-height:1.1;letter-spacing:.01em}
.mh .eyebrow{font-size:11px;color:var(--header-text-2);letter-spacing:.08em;margin-top:2px}
.mh-right{margin-left:auto;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.envpill{font-size:11px;font-weight:600;letter-spacing:.04em;padding:3px 10px;border-radius:999px;border:1px solid var(--header-line);color:var(--header-text-2)}
.signout{font-size:13px;font-weight:500;padding:5px 10px;border-radius:var(--r-sm);color:var(--header-text-2);border:1px solid transparent}
.signout:hover{color:var(--header-text);border-color:var(--header-line)}
.alertchip{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:600;padding:5px 12px;border-radius:999px;
  border:1px solid var(--header-line);color:var(--header-text)}
.alertchip:hover{border-color:var(--header-gold)}
.alertchip .n{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;font-size:12px;font-weight:700}
.alertchip .n.crit{background:var(--bad);color:var(--bad-ink)}
.alertchip .n.warn{background:var(--warn);color:var(--warn-ink)}
.alertchip.clear{color:var(--header-text-2);font-weight:500}
.themesw{display:inline-flex;border:1px solid var(--header-line);border-radius:var(--r-sm);overflow:hidden}
.themesw button{font-size:12px;font-weight:600;padding:5px 10px;color:var(--header-text-2)}
.themesw button[aria-checked="true"]{background:var(--header-text);color:var(--header-bg)}
.themesw button:hover:not([aria-checked="true"]){color:var(--header-text)}

.tabs{position:sticky;top:56px;z-index:59;display:flex;gap:4px;padding:0 var(--gutter);background:var(--header-bg);
  border-bottom:1px solid var(--header-line);overflow-x:auto}
.tab{position:relative;white-space:nowrap;font-size:14px;font-weight:500;color:var(--header-text-2);padding:11px 12px 10px;display:inline-flex;align-items:center;gap:7px}
.tab:hover{color:var(--header-text)}
.tab[aria-selected="true"]{color:var(--header-text)}
.tab[aria-selected="true"]::after{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;background:var(--header-gold)}
.tab .count{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:999px;font-size:11px;font-weight:700;background:var(--warn);color:var(--warn-ink)}
.tab .count.crit{background:var(--bad);color:var(--bad-ink)}
.tab .dot{width:7px;height:7px;border-radius:50%;background:var(--bad)}

.wrap{padding:28px var(--gutter) 72px;max-width:1360px;margin:0 auto}
.wrap > section > * + *{margin-top:20px}
.pagehead{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}
.pagehead h2{font-size:20px;font-weight:700;letter-spacing:-.01em}
.pagehead .sub{font-size:13px;color:var(--text-3)}

/* ── range + segmented controls ── */
.range{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.range .lbl{font-size:12px;color:var(--text-3);font-weight:500;margin-right:4px}
.rbtn{font-size:13px;font-weight:600;padding:5px 12px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--text-2)}
.rbtn:hover{border-color:var(--line-strong);color:var(--text)}
.rbtn.on{background:var(--text);color:var(--bg);border-color:var(--text)}

/* ── grid, cards, panels ── */
.grid{display:grid;gap:16px}
.g4{grid-template-columns:repeat(4,minmax(0,1fr))}
.g3{grid-template-columns:repeat(3,minmax(0,1fr))}
.g2{grid-template-columns:repeat(2,minmax(0,1fr))}
.g23{grid-template-columns:2fr 1fr}
@media(max-width:1180px){.g4{grid-template-columns:repeat(2,minmax(0,1fr))}.g3{grid-template-columns:repeat(2,minmax(0,1fr))}.g23{grid-template-columns:1fr}}
@media(max-width:760px){.g4,.g3,.g2{grid-template-columns:1fr}.mh,.tabs,.wrap{--gutter:16px}.wrap{padding-top:20px}}

.card,.panel,.coffee{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--shadow)}
.card{padding:16px 18px;display:flex;flex-direction:column;min-width:0}
.panel,.coffee{padding:20px 22px;min-width:0}
.card h3,.panel h3{font-size:12px;font-weight:600;color:var(--text-2);letter-spacing:.01em}
.panelhead{display:flex;align-items:baseline;gap:12px;margin-bottom:14px;flex-wrap:wrap}
.panelhead h2{font-size:16px;font-weight:700;letter-spacing:-.005em;line-height:1.25}
.readonly{margin-left:auto;font-size:12px;color:var(--text-3);font-weight:500}
.tag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:600;vertical-align:middle;border:1px solid var(--line-strong);color:var(--text-3)}
.tag.estimate{color:var(--warn);border-color:var(--warn)}
.stat{font-size:30px;font-weight:700;letter-spacing:-.025em;line-height:1.1;margin-top:10px;font-variant-numeric:tabular-nums lining-nums}
.stat.sm{font-size:24px}
.delta{font-size:12px;font-weight:600;margin-top:6px}
.up{color:var(--ok)} .down{color:var(--bad)} .flat{color:var(--text-3)}
.sublabel{font-size:12px;color:var(--text-3);margin-top:5px;line-height:1.4}
.desc{font-size:13px;color:var(--text-2);max-width:68ch;margin:4px 0 12px}

/* ── tables ── */
.tablewrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
table{width:100%;border-collapse:collapse;font-size:14px}
th{text-align:left;font-size:12px;font-weight:600;color:var(--text-3);padding:0 14px 8px 0;border-bottom:1px solid var(--line);white-space:nowrap}
td{padding:10px 14px 10px 0;border-bottom:1px solid var(--line);vertical-align:middle}
tbody tr:last-child td{border-bottom:none}
tbody tr:hover td{background:var(--surface-2)}
.num{font-variant-numeric:tabular-nums lining-nums;text-align:right;padding-right:0;font-weight:600}
th.num{text-align:right;padding-right:0}
td.na{color:var(--text-3);font-style:italic;font-weight:400}
.err{font-size:12px;color:var(--bad)}
tr.focus td{background:var(--accent-soft);box-shadow:inset 3px 0 0 var(--accent)}
td:first-child{padding-left:2px}

/* ── status pills / chips ── */
.pill{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;padding:2px 9px;border-radius:999px;white-space:nowrap}
.p-ok{background:var(--ok-bg);color:var(--ok)} .p-warn{background:var(--warn-bg);color:var(--warn)}
.p-bad{background:var(--bad-bg);color:var(--bad)} .p-info{background:var(--info-bg);color:var(--info)}
.p-mute{background:var(--surface-3);color:var(--text-2)}
.pill.sev::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
.chip{display:inline-flex;align-items:center;font-size:12px;font-weight:500;padding:3px 10px;border-radius:999px;border:1px solid var(--line);color:var(--text-2);background:var(--surface)}
button.chip:hover{border-color:var(--line-strong);color:var(--text)}
button.chip[aria-pressed="true"]{background:var(--text);color:var(--bg);border-color:var(--text)}

/* ── bars and charts ── */
.bar{display:grid;grid-template-columns:minmax(90px,170px) 1fr 64px;align-items:center;gap:14px;padding:7px 0}
.bar .n{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar .track,.fstep .track{height:6px;background:var(--track);border-radius:3px;overflow:hidden}
.bar .fill,.fstep .fill{height:100%;background:var(--c-accent);border-radius:3px}
.bar .fill.gold{background:var(--c-gold)}
.bar .v{font-size:14px;font-weight:600;text-align:right;font-variant-numeric:tabular-nums}
.fstep{display:grid;grid-template-columns:minmax(120px,190px) 1fr minmax(96px,130px);align-items:center;gap:14px;padding:8px 0}
.fstep .n{font-size:14px}
.fstep .v{font-size:12px;color:var(--text-3);text-align:right;font-variant-numeric:tabular-nums}
.fstep .v b{color:var(--text);font-size:14px;font-weight:700}
.fstep.na .v{font-style:italic}
.fstep.na .track{background:repeating-linear-gradient(45deg,var(--track) 0 4px,transparent 4px 8px)}
.stackbar{display:flex;height:12px;border-radius:6px;overflow:hidden;background:var(--track);gap:2px}
.stackbar > span{display:block;height:100%;min-width:3px}
.seg-ok{background:var(--c-ok)} .seg-bad{background:var(--c-bad)} .seg-warn{background:var(--c-warn)} .seg-mute{background:var(--c-mute)} .seg-accent{background:var(--c-accent)} .seg-gold{background:var(--c-gold)}
.legend{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:12px;font-size:12px;color:var(--text-2)}
.legend .sw{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.legend b{color:var(--text);font-weight:700;margin-left:4px;font-variant-numeric:tabular-nums}
.minibars{display:flex;align-items:flex-end;gap:5px;height:86px;margin-top:8px}
.minibars .mb{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;min-width:0}
.minibars .mb i{display:block;width:100%;background:var(--c-accent);border-radius:3px 3px 0 0;min-height:2px}
.minibars .mb span{font-size:10.5px;color:var(--text-3);margin-top:5px;white-space:nowrap}
.hours{display:flex;align-items:flex-end;gap:4px;height:160px;padding-top:8px}
.hcol{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%}
.hbar{width:100%;background:var(--c-accent);border-radius:3px 3px 0 0;min-height:3px}
.hl{font-size:10px;color:var(--text-3);margin-top:5px;font-variant-numeric:tabular-nums}

/* ── notes, empty states, banners ── */
.note{margin-top:16px;padding:12px 16px;font-size:13px;line-height:1.55;color:var(--text-2);background:var(--surface-2);border-left:3px solid var(--gold-line);border-radius:0 var(--r-sm) var(--r-sm) 0}
.note .gold-rule{display:none}
.empty{padding:20px 0;color:var(--text-3);font-size:14px}
.empty.good{display:flex;align-items:center;gap:10px;color:var(--text-2)}
.empty.good::before{content:"";width:9px;height:9px;border-radius:50%;background:var(--c-ok);flex:0 0 auto}
.banner{display:flex;gap:12px;align-items:flex-start;padding:12px 16px;border-radius:var(--r);border:1px solid var(--line);background:var(--surface-2);font-size:13px;color:var(--text-2)}
.banner.warn{background:var(--warn-bg);border-color:var(--warn);color:var(--text)}
.banner.bad{background:var(--bad-bg);border-color:var(--bad);color:var(--text)}
.banner.ok{background:var(--ok-bg);border-color:var(--ok);color:var(--text)}
.banner b{font-weight:700}

/* ── needs attention ── */
.attn{padding:0;overflow:hidden}
.attn-head{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:16px 20px;border-bottom:1px solid var(--line)}
.attn-head h2{font-size:17px;font-weight:700}
.attn-counts{display:flex;gap:8px;flex-wrap:wrap;margin-left:auto}
.attn-body{padding:6px 0}
.attn-empty{padding:18px 20px}
.attn-cover{padding:12px 20px;border-top:1px solid var(--line);font-size:12px;color:var(--text-3);background:var(--surface-2)}
.attn-cover b{color:var(--text-2)}
.attn-group{padding:10px 20px 4px;font-size:12px;font-weight:600;color:var(--text-3)}
details.alert{border-top:1px solid var(--line);border-left:4px solid var(--sev,var(--line-strong))}
.attn-body details.alert:first-child{border-top:none}
details.alert.sev-critical{--sev:var(--bad)} details.alert.sev-warning{--sev:var(--warn)} details.alert.sev-info{--sev:var(--info)}
details.alert > summary{list-style:none;display:grid;grid-template-columns:auto 1fr auto auto;gap:6px 14px;align-items:center;padding:12px 18px 12px 16px;cursor:pointer}
details.alert > summary::-webkit-details-marker{display:none}
details.alert > summary:hover{background:var(--surface-2)}
details.alert .a-title{font-weight:600;font-size:14.5px;line-height:1.35}
details.alert .a-sub{grid-column:2;font-size:12.5px;color:var(--text-3)}
details.alert .a-age{font-size:12.5px;color:var(--text-2);font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right}
details.alert .a-age small{display:block;color:var(--text-3);font-size:11.5px}
details.alert .a-chev{width:18px;height:18px;color:var(--text-3);transition:transform .15s}
details.alert[open] .a-chev{transform:rotate(90deg)}
.a-body{padding:4px 20px 18px 40px;display:grid;gap:14px}
.a-detail{font-size:14px;color:var(--text);max-width:80ch}
.a-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px 22px}
.a-facts dt{font-size:11.5px;font-weight:600;color:var(--text-3)}
.a-facts dd{font-size:13.5px;margin:2px 0 0;word-break:break-word}
.a-ev{font-size:13px;color:var(--text-2);padding-left:18px}
.a-ev li + li{margin-top:3px}
.a-acts{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.a-hint{font-size:12px;color:var(--text-3)}
.a-hist{list-style:none;margin:0;padding:0;font-size:13px;color:var(--text-2);display:flex;flex-direction:column;gap:4px}
.a-hnote{color:var(--text)}
.pill.wf{font-weight:600}
.attn-views{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}
details.alert.is-urgent{box-shadow:inset 3px 0 0 var(--bad)}
.sec{margin-top:22px;min-width:0}
.sec-h{margin:0;font-size:inherit;font-weight:inherit}
.sec-btn{display:flex;align-items:center;gap:10px;flex-wrap:wrap;width:100%;min-height:44px;padding:8px 2px;margin:0;background:none;border:0;border-bottom:1px solid var(--line);color:var(--text);font:inherit;text-align:left;cursor:pointer}
.sec-btn:hover .sec-title{color:var(--accent)}
.sec-btn:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:var(--r-sm)}
.sec-chev{width:16px;height:16px;flex:none;color:var(--text-3);transition:transform .15s}
.sec.open>.sec-h .sec-chev{transform:rotate(90deg)}
.sec-title{font-size:16px;font-weight:700;letter-spacing:-.005em}
.sec-sum{margin-left:auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;color:var(--text-2);font-weight:500}
.sec-sum b{color:var(--text);font-weight:700}
.sec-body{padding-top:14px;display:flex;flex-direction:column;gap:16px;min-width:0}
.sec-body[hidden]{display:none}
.sec-ctl{display:flex;gap:6px;margin-left:auto}
.kpi .stat.na,.status-tile .stat.na{font-size:15px;font-weight:600;color:var(--text-3)}
.status-tile h3{display:flex;align-items:center;gap:8px}
.sdot{width:9px;height:9px;border-radius:50%;background:var(--text-3);flex:none}
.status-tile.t-ok .sdot{background:var(--ok)}.status-tile.t-warn .sdot{background:var(--warn)}.status-tile.t-bad .sdot{background:var(--bad)}
.status-tile .sublabel b{color:var(--text)}
.funnel{display:flex;flex-direction:column;gap:2px}
.funnel .fstep{display:grid;grid-template-columns:minmax(120px,170px) 1fr minmax(78px,auto) minmax(150px,230px);gap:12px;align-items:center;padding:7px 0;border-top:1px solid var(--line)}
.funnel .fstep:first-child{border-top:0}
.funnel .step{font-size:12px;color:var(--text-2)}.funnel .step b{color:var(--text)}.funnel .lost{color:var(--text-3)}
.funnel .na-text{color:var(--text-3);font-weight:600;font-size:12px}
.funnel .fstep.na .fill{width:0}
.srcs{display:flex;flex-direction:column}
.src{display:grid;grid-template-columns:minmax(110px,190px) 1fr minmax(86px,auto) minmax(110px,auto);gap:12px;align-items:center;padding:8px 0;border-top:1px solid var(--line);font-size:13px}
.src:first-child{border-top:0}.src .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.src .p{color:var(--text-2);font-size:12px}
.src .track{height:8px;background:var(--surface-2);border-radius:99px;overflow:hidden}.src .fill{height:100%;background:var(--accent);border-radius:99px}
.og{display:flex;flex-direction:column;min-width:0}
.og-g{display:flex;flex-direction:column}
.og-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;width:100%;min-height:42px;padding:8px 10px;background:none;border:0;border-top:1px solid var(--line);color:var(--text);font:inherit;text-align:left;cursor:pointer}
.og-h:hover{background:var(--surface-2)}.og-h:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.og-h.static{cursor:default}.og-h.static:hover{background:none}
.og-h[aria-expanded="true"] .sec-chev{transform:rotate(90deg)}
.og-h.og-m{font-size:15px;font-weight:700}.og-h.og-w{font-size:14px;font-weight:600;padding-left:26px}.og-h.og-d{font-size:13px;font-weight:600;padding-left:44px;color:var(--text-2)}
.og-t{flex:0 1 auto}.og-h .og-m{margin-left:auto;display:flex;gap:12px;align-items:center;flex-wrap:wrap;font-size:12px;font-weight:500;color:var(--text-2)}
.og-ctl{display:flex;gap:6px;margin-left:auto}
.ord-h,.ord{display:grid;grid-template-columns:minmax(96px,.9fr) 56px minmax(120px,2fr) 84px minmax(150px,1.6fr) minmax(64px,.7fr);gap:10px;align-items:center;padding:8px 10px 8px 62px}
.ord-h{font-size:11px;font-weight:600;color:var(--text-3);text-transform:uppercase;letter-spacing:.04em;padding-top:4px;padding-bottom:4px}
.ord{border-top:1px solid var(--line);font-size:13px;min-width:0}.ord>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.ord.focus{background:var(--info-bg);outline:2px solid var(--accent);outline-offset:-2px}
.chip .chip-n{margin-left:5px;font-size:11px;color:inherit;font-weight:700}
.sec-body>section>.panelhead:first-of-type{display:none}
@media(max-width:760px){
  .funnel .fstep{grid-template-columns:1fr auto;gap:4px 10px}.funnel .fstep .track{grid-column:1 / -1;order:3}.funnel .step{grid-column:1 / -1;order:4}
  .src{grid-template-columns:1fr auto;gap:4px 10px}.src .track{grid-column:1 / -1;order:3}.src .p{grid-column:1 / -1;order:4}
  .ord-h{display:none}.ord{grid-template-columns:1fr auto;gap:4px 10px;padding-left:20px}.ord .c-cust,.ord .c-status,.ord .c-act{grid-column:1 / -1}.ord .c-time{display:none}
  .og-h.og-w{padding-left:18px}.og-h.og-d{padding-left:30px}.og-h .og-m{margin-left:26px;flex-basis:100%}.og-ctl{margin-left:0}
}
.tone-bad>.sec-h .sec-btn{border-bottom-color:var(--bad)}
@media(max-width:760px){.sec-sum{margin-left:26px;flex-basis:100%}}
.a-ackform{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--line)}
.a-ackform .field{flex:0 1 auto}.a-ackform .a-note{flex:1 1 220px}
.a-msg{font-size:12px;color:var(--text-2)}.a-msg.err{color:var(--bad)}
.ackd{border-top:1px solid var(--line)}
.ackd>summary{cursor:pointer;padding:12px 20px;font-size:13px;font-weight:600;color:var(--text-2);list-style:none}
.ackd>summary::-webkit-details-marker{display:none}
.ackd-row{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 20px;border-top:1px solid var(--line);font-size:13px}
.ackd-row .grow{flex:1 1 260px;min-width:0}.ackd-row .t{color:var(--text)}.ackd-row .m{color:var(--text-3);font-size:12px}
@media(max-width:760px){details.alert > summary{grid-template-columns:1fr auto}.a-body{padding-left:20px}details.alert .a-sub{grid-column:1 / -1}}

/* ── buttons, inputs ── */
.btn{display:inline-flex;align-items:center;gap:6px;font-size:13.5px;font-weight:600;padding:7px 15px;border-radius:var(--r-sm);background:var(--accent);color:var(--accent-ink);border:1px solid var(--accent);text-decoration:none;transition:background .15s}
.btn:hover{background:var(--accent-hover)}
.btn:disabled,.btn[aria-disabled="true"]{opacity:.55;cursor:not-allowed}
.btn.ghost{background:transparent;color:var(--accent);border-color:var(--line-strong)}
.btn.ghost:hover:not(:disabled){border-color:var(--accent)}
.btn.small{font-size:12.5px;padding:4px 11px}
.field{font:500 14px var(--sans);color:var(--text);background:var(--surface);border:1px solid var(--line-strong);border-radius:var(--r-sm);padding:8px 12px;min-height:38px;min-width:0}
.field::placeholder{color:var(--text-3)}
.toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.toolbar .field{flex:1 1 240px;max-width:380px}

/* ── customers ── */
.cust-row{cursor:pointer}
.cust-detail td{background:var(--surface-2);padding:16px 18px;border-bottom:1px solid var(--line)}
.cust-detail dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px 22px}
.cust-detail dt{font-size:11.5px;font-weight:600;color:var(--text-3)}
.cust-detail dd{margin:2px 0 0;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}

/* ── health ── */
.incident{border:1px solid var(--line);border-left:4px solid var(--sev,var(--line-strong));border-radius:var(--r-sm);padding:14px 16px;background:var(--surface)}
.incident.sev-warning{--sev:var(--warn)} .incident.sev-info{--sev:var(--info)} .incident.sev-critical{--sev:var(--bad)}
.incident + .incident{margin-top:10px}
.incident.focus{box-shadow:0 0 0 2px var(--accent)}
.incident .top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.incident .id{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;color:var(--text-3)}
.incident .sum{font-size:14.5px;font-weight:600;margin:8px 0 3px}
.incident .meta{font-size:12.5px;color:var(--text-3)}
.incident .acts{margin-top:10px;display:flex;gap:10px}

/* ── controls ── */
.stack{display:flex;flex-direction:column;gap:16px}
.ctrl{padding:16px 0;border-bottom:1px solid var(--line)}
.ctrl:first-of-type{padding-top:2px}
.ctrl-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ctrl-head .t{font-size:14.5px;font-weight:600}
.sliderow{display:flex;align-items:center;gap:16px}
input[type=range]{flex:1;max-width:380px;accent-color:var(--accent);height:20px}
.sval{font-size:18px;font-weight:700;min-width:30px;text-align:center;font-variant-numeric:tabular-nums}
.toggle{display:inline-flex;align-items:center;gap:10px;cursor:pointer;font-size:13.5px;font-weight:600}
.switch{width:42px;height:24px;border-radius:999px;background:var(--line-strong);position:relative;transition:background .18s;flex:0 0 auto}
.switch::after{content:'';position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:transform .18s}
.toggle input{position:absolute;opacity:0;width:1px;height:1px}
.toggle input:checked + .switch{background:var(--accent)}
.toggle input:checked + .switch::after{transform:translateX(18px)}
.toggle input:focus-visible + .switch{outline:2px solid var(--gold);outline-offset:2px}
.saverow{margin-top:16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.saverow .sublabel{margin-top:0}
.status{font-size:13px;font-weight:600}
.status.ok{color:var(--ok)} .status.bad{color:var(--bad)}
.kv{display:grid;grid-template-columns:minmax(120px,200px) 1fr;gap:8px 18px;font-size:13.5px}
.kv dt{color:var(--text-3);font-weight:500} .kv dd{margin:0;font-weight:600;word-break:break-word}

@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`
