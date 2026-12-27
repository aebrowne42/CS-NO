// How the texts, bars and buttons look. This is ordinary web page styling (CSS), used by hud.js and menu.js.
// The colours at the top are used everywhere, so change them there.
export const STYLE = `<style>
#ui {
  --main: #a6ff4d;      /* the green of the logo, your own score and the buttons */
  --speed: #ffb43c;
  --bad: #ff4b3e;
  --dark: rgba(6, 10, 16, .55);
  font-family: Bahnschrift, "DIN Alternate", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif;
  font-weight: 500; color: #f3f8f6;
}
.spot { padding: 30px 36px; gap: 8px; }
.bottom { bottom: 30px; } .left { padding-left: clamp(28px, 5.5vw, 110px); } .bottom-left { max-width: 60vw; }
.center > div { font-weight: 700; letter-spacing: .03em; text-transform: uppercase; }

.samples { display: none; } .loading .samples { display: block; }

/* ---- the crosshair */
.aim { position: absolute; left: 50%; top: 50%; --gap: 7px; color: #fff; filter: drop-shadow(0 0 1px #000) drop-shadow(0 0 2px #000a); }
.aim i, .aim b, .aim s { position: absolute; background: currentColor; }
.aim b { width: 2px; height: 2px; margin: -1px; }
.aim i { width: 2px; height: 8px; margin: -4px -1px; }
.aim i:nth-child(1) { transform: translateY(calc(-4px - var(--gap))); }
.aim i:nth-child(2) { transform: translateY(calc(4px + var(--gap))); }
.aim i:nth-child(3) { transform: rotate(90deg) translateY(calc(4px + var(--gap))); }
.aim i:nth-child(4) { transform: rotate(90deg) translateY(calc(-4px - var(--gap))); }
.aim s { width: 3px; height: 12px; margin: -6px -1.5px; opacity: 0; }
.aim s:nth-of-type(1) { transform: rotate(45deg) translateY(-15px); } .aim s:nth-of-type(2) { transform: rotate(135deg) translateY(-15px); }
.aim s:nth-of-type(3) { transform: rotate(225deg) translateY(-15px); } .aim s:nth-of-type(4) { transform: rotate(315deg) translateY(-15px); }
.aim.hit s { animation: hit .28s ease-out; }
.aim.hit { animation: red .28s; }
@keyframes hit { from { opacity: 1; } 60% { opacity: 1; } to { opacity: 0; } }
@keyframes red { from { color: var(--bad); } to { color: #fff; } }

/* ---- health and speed, bottom left */
.health { display: grid; grid-template-columns: 104px 250px; align-items: end; column-gap: 12px; margin: -30px -36px; padding: 70px 190px 34px 36px; background: radial-gradient(ellipse at 0% 100%, rgba(6, 10, 16, .66), rgba(6, 10, 16, .28) 45%, transparent 71%); }
.health b, .gun b { font-size: 58px; line-height: .8; font-weight: 600; font-variant-numeric: tabular-nums; }
.health b { text-align: right; }
.bar { position: relative; height: 12px; transform: skewX(-24deg); background: var(--dark); box-shadow: 0 0 0 1px #ffffff2e; overflow: hidden; }
.bar i, .bar u { position: absolute; inset: 0; clip-path: inset(0 calc(100% - var(--at, 1) * 100%) 0 0); }
.bar i { background: linear-gradient(90deg, #cfeee6, #fff); transition: clip-path .1s; }
.bar u { background: var(--bad); transition: clip-path .45s ease-in .2s; }
.bar.thin { height: 4px; margin: 0 0 7px 8px; } .bar.thin i { background: var(--speed); }
.health.low b { color: var(--bad); animation: throb .7s infinite alternate; } .health.low .bar i { background: var(--bad); }
.health.none b, .health.none .full { visibility: hidden; }
@keyframes throb { to { opacity: .55; } }

/* ---- your gun, bottom right */
.gun { display: grid; justify-items: end; row-gap: 9px; margin: -30px -36px; padding: 34px 36px 30px 190px; background: radial-gradient(ellipse at 100% 100%, rgba(6, 10, 16, .72), rgba(6, 10, 16, .3) 45%, transparent 71%); }
.gun img { height: 62px; opacity: .92; filter: drop-shadow(0 2px 6px #000a); }
.gun p { margin: 0; display: flex; align-items: end; gap: 16px; }
.gun p span { font-size: 21px; letter-spacing: .05em; line-height: 1; }
.gun .bar { width: 250px; height: 5px; transform: skewX(24deg); } .gun .bar i { background: linear-gradient(90deg, #5ff2ff, #ffb43c 70%, var(--bad)); transition: none; }
.gun.jam .bar i { background: var(--bad); } .gun.jam p span { color: var(--bad); }
.gun div.slots { display: flex; gap: 6px; }
.slots span { width: 24px; height: 20px; font: 600 13px/21px inherit; text-align: center; transform: skewX(-14deg); background: var(--dark); color: #fff9; }
.slots .on { background: #f3f8f6; color: #0b1016; text-shadow: none; } .slots .none { opacity: .35; }

/* ---- the score, top right, and who got whom, top left */
.score { display: grid; min-width: 210px; font-size: 17px; background: linear-gradient(270deg, var(--dark), rgba(6, 10, 16, .12)); border-top: 2px solid #ffffff40; padding: 8px 0 7px; }
.score small { font-size: 12px; letter-spacing: .2em; text-transform: uppercase; opacity: .7; padding: 0 14px 6px; }
.score p { margin: 0; display: flex; align-items: center; gap: 10px; padding: 3px 14px; }
.score p i { width: 9px; height: 14px; transform: skewX(-20deg); background: var(--c); }
.score p span { flex: 1; text-align: left; } .score p b { font-variant-numeric: tabular-nums; font-weight: 600; }
.score p.me { background: linear-gradient(270deg, #a6ff4d40, #a6ff4d08); color: var(--main); }
.feed { display: grid; justify-items: start; gap: 5px; font-size: 17px; }
.feed p { margin: 0; padding: 5px 16px 5px 12px; background: linear-gradient(90deg, rgba(6, 10, 16, .78), rgba(6, 10, 16, .3)); border-left: 3px solid var(--c); animation: come-go 5s forwards; }
.feed p b { font-weight: 600; color: color-mix(in srgb, var(--c) 55%, white); } .feed p span { opacity: .85; }
@keyframes come-go { 0% { opacity: 0; transform: translateX(-24px); } 4% { opacity: 1; transform: none; } 88% { opacity: 1; } 100% { opacity: 0; } }

/* ---- messages in the middle */
.news { position: absolute; left: 0; right: 0; top: 24%; text-align: center; }
.news p { text-shadow: 0 0 3px #000c, 0 2px 12px #000c; margin: 0 0 6px; font-size: 30px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; animation: pop 1.9s forwards; }
@keyframes pop { 0% { opacity: 0; transform: scale(1.5); } 9% { opacity: 1; transform: none; } 75% { opacity: 1; } 100% { opacity: 0; } }

/* ---- over the whole screen */
.edge { position: absolute; inset: 0; opacity: 0; background: radial-gradient(ellipse at center, #f000 48%, #d3120a99 88%, #8d0500d9); }
.edge.hurt { animation: hurt .7s ease-out; }
.edge.goo { background: radial-gradient(ellipse at center, #8dff3a55 20%, #4fc41fcc 75%, #2b7d10f2); animation: hurt .8s ease-out; }
@keyframes hurt { from { opacity: 1; } to { opacity: 0; } }
.shade { position: absolute; inset: 0; background: radial-gradient(ellipse at center, #060a1099, #060a10d9); }

/* ---- buttons, the title and the pages of the menu */
#ui button {
  min-width: 300px; padding: .62em 1.3em .55em; border: 0; border-left: 4px solid var(--main); border-radius: 0; color: #f3f8f6;
  background: linear-gradient(90deg, rgba(8, 13, 20, .86), rgba(8, 13, 20, .5)); box-shadow: inset 0 0 0 1px #ffffff1f; text-align: left; font-weight: 500; letter-spacing: .05em; transition: .12s;
}
#ui button:hover { background: var(--main); color: #0c1406; text-shadow: none; transform: translateX(10px); }
.center button { text-align: center !important; } #ui .center button:hover { transform: scale(1.04); }
.logo { height: clamp(64px, 19vh, 190px); margin: 0 0 4px -6px; overflow: visible; filter: drop-shadow(0 5px 18px #000a); }
.motto { margin: 0 0 3.4vh 4px; font-size: clamp(15px, 2.4vh, 24px); letter-spacing: .2em; text-transform: uppercase; opacity: .85; }
.page { margin: 0 0 1.6vh; font-size: clamp(30px, 6.4vh, 58px); font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
#ui .panel { margin-bottom: 14px; }
.panel { background: rgba(6, 10, 16, .66); border-left: 4px solid var(--main); padding: 16px 24px; font-size: clamp(14px, 2.1vh, 20px); line-height: 1.75; }
.panel p { margin: 0; } .panel kbd { font: inherit; color: var(--main); display: inline-block; min-width: 11.5em; }

/* ---- other window sizes: what is along the edges shrinks or grows with the window. Buttons never shrink, so they stay easy to hit */
.center { width: max-content; max-width: 92vw; }
@media (max-width: 1680px) { .bottom { bottom: 112px; } }   /* no room left between your health and your gun: go above them */
@media (max-width: 1500px) { .top-left, .top-right, .bottom-left:has(.health), .bottom-right, .bottom { zoom: .86; } }
@media (max-width: 1150px) { .top-left, .top-right, .bottom-left:has(.health), .bottom-right, .bottom { zoom: .72; } }
@media (max-width: 850px) { .top-left, .top-right, .bottom-left:has(.health), .bottom-right, .bottom { zoom: .58; } }
@media (min-width: 2400px) { .spot:not(.screen), .aim, .news { zoom: 1.3; } }
@media (min-width: 3400px) { .spot:not(.screen), .aim, .news { zoom: 1.9; } }
.screen:has(> article > .shade) ~ .bottom { visibility: hidden; }   /* while paused, no text runs through the buttons */
</style>`;

// The joke in one picture: the O of NO is a crosshair, crossed out.
export const LOGO = `<svg class="logo" viewBox="-14 -8 530 156"><g transform="skewX(-9) translate(14 0)">
  <path fill="#fff" d="M22 0H104V31H40L31 40V100L40 109H104V140H22L0 118V22Z M232 0H150L128 22V64L150 86H192L201 94V101L193 109H128V140H210L232 118V76L210 54H168L159 46V39L167 31H232Z"/>
  <path fill="#a6ff4d" d="M282 140V0H318L356 72V0H388V140H352L314 68V140Z"/>
  <g fill="none" stroke="#a6ff4d"><circle cx="468" cy="70" r="55" stroke-width="22"/><path stroke-width="16" d="M429 109L507 31"/><path stroke-width="9" d="M468 -8V26M468 114V148M390 70H424M512 70H546"/></g></g></svg>`;
