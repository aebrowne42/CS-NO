import { ui } from 'spritez';
import { STYLE } from './hudstyle.js';

// What you see on top of the game: crosshair, health, gun, score and messages. Other scripts call these functions.
// It is made of small pieces of web page (ui.html). How they look is in hudstyle.js.
const PICTURES = { 'Ray Gun': 'ray', Pistol: 'pistol', 'Rocket Launcher': 'launcher', 'Swarm Gun': 'swarm' };
const safe = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);   // names from other computers stay plain text

// Plays a CSS animation again from the start.
function flash(el, name) {
  el.classList.remove(name);
  void el.offsetWidth;
  el.classList.add(name);
}
// Adds a line that takes itself away when its animation is over.
function line(list, html) {
  list.insertAdjacentHTML('beforeend', html);
  const added = list.lastElementChild;
  added.onanimationend = () => added.remove();
  while (list.children.length > 6) list.firstElementChild.remove();
}

const CROSS = (extra = '') => `<div class="aim${extra}"><i></i><i></i><i></i><i></i><b></b><s></s><s></s><s></s><s></s></div>`;
const SCORE = (title, rows) => `<div class="score"><small>${safe(title)}</small>${rows.map((r) => `<p style="--c:${safe(r.color)}" class="${r.me ? 'me' : ''}"><i></i><span>${safe(r.name)}</span><b>${safe(r.kills)}</b></p>`).join('')}</div>`;
const WINS = (who) => `<p style="--c:${safe(who[0].color)}">${who.map((w) => `<b style="--c:${safe(w.color)}">${safe(w.name)}</b>`).join(' <span>zapped</span> ')}${who[1] ? '' : ' <span>fell off the world</span>'}</p>`;
const NEWS = (text, color) => `<p style="color:${color}">${safe(text)}</p>`;

export const hud = {
  // Every page needs this once, because changing scenes clears the screen.
  style() { ui.html('style', STYLE, { at: 'screen' }); },

  // The things you need while playing. player.js calls this when it starts.
  begin() {
    this.style();
    this.edge = ui.html('edge', '<div class="edge"></div>', { at: 'screen' }).firstElementChild;
    this.news = ui.html('news', '<div class="news"></div>', { at: 'screen' }).firstElementChild;
    this.lines = ui.html('feed', '<div class="feed"></div>', { at: 'top-left' }).firstElementChild;
    // The practice range has no health, so the number stays hidden until health() is called.
    this.box = ui.html('health', '<div class="health none"><b></b><div><div class="bar thin"><i></i></div><div class="bar full"><u></u><i></i></div></div></div>', { at: 'bottom-left' }).firstElementChild;
    this.last = {};
    this.aim(true);
    // One of everything, which is only there behind the loading screen. The browser needs a moment the first time it
    // draws something new, and now that does not happen in the middle of a fight.
    const zorp = { name: 'Zorp', color: '#ff5a4a', kills: 1 };
    ui.html('samples', `<div class="samples"><div class="shade"></div><div class="edge hurt"></div><div class="edge goo"></div>${CROSS(' hit')}<div class="news">${NEWS('You zapped Zorp', '#a6ff4d')}</div>
      <div class="feed">${WINS([zorp, zorp])}</div>${SCORE('First to 15', [{ ...zorp, me: true }, zorp])}<div class="health low"><b>20</b></div><button>Play again</button></div>`, { at: 'screen' });
  },

  aim(shown) {
    if (!shown) { ui.remove('aim'); this.cross = null; return; }
    this.cross = ui.html('aim', CROSS(), { at: 'screen' }).firstElementChild;
  },
  // The crosshair opens up a little while you move or shoot. Only for looks: every shot goes where you aim.
  open(amount) { this.set(this.cross, '--gap', `${(6 + amount * 9).toFixed(1)}px`); },
  // A red cross: your shot landed.
  hit() { if (this.cross) flash(this.cross, 'hit'); },

  health(amount, max) {
    const now = Math.max(0, Math.ceil(amount));
    if (this.last.health === now) return;
    if (now < this.last.health) flash(this.edge, 'hurt');   // you got hurt: the edge of the screen turns red
    this.last.health = now;
    this.box.classList.remove('none');
    this.box.classList.toggle('low', now <= 35);
    this.box.firstElementChild.textContent = now;
    this.set(this.box.querySelector('.full'), '--at', now / max);
  },
  // The edge of the screen turns red (something hit you) or green (you fell into the goo).
  bump(kind = 'hurt') {
    if (!this.edge) return;
    this.edge.classList.remove('hurt', 'goo');
    flash(this.edge, kind);
  },
  speed(part) { this.set(this.box.querySelector('.thin'), '--at', part.toFixed(2)); },

  // `slots`: for each gun { name, usable, held }.
  gun(slots, ammo) {
    const held = slots.find((s) => s.held);
    const numbers = slots.map((s, i) => `<span class="${s.held ? 'on' : s.usable ? '' : 'none'}">${i + 1}</span>`).join('');
    ui.html('gun', `<div class="gun"><img src="assets/hud/${PICTURES[held.name]}.webp"><p><span>${safe(held.name)}</span>${ammo < 0 ? '' : `<b>${ammo}</b>`}</p>
      <div class="bar" style="visibility: hidden"><i></i></div><div class="slots">${numbers}</div></div>`, { at: 'bottom-right' });
  },
  heat(amount, jammed) {
    const box = document.querySelector('.gun'), bar = box && box.querySelector('.bar');
    if (!bar) return;
    bar.style.visibility = 'visible';
    this.set(bar, '--at', amount.toFixed(2));
    box.classList.toggle('jam', jammed);
  },

  // `rows`: for each fighter { name, color, kills, me }.
  score(title, rows) {
    ui.html('score', SCORE(title, rows), { at: 'top-right' });
  },
  // Who got whom. Each is { name, color }, and the winner is empty when someone fell.
  feed(winner, loser) {
    if (this.lines) line(this.lines, WINS(winner ? [winner, loser] : [loser]));
  },
  // A big message that goes away by itself.
  say(text, color = '#ffffff') { if (this.news) line(this.news, NEWS(text, color)); },

  // Darkens the game behind a menu or a result.
  shade(on) { if (on) ui.html('shade', '<div class="shade"></div>', { at: 'screen' }); else ui.remove('shade'); },

  set(el, name, value) { if (el && el.style.getPropertyValue(name) !== String(value)) el.style.setProperty(name, value); },
};
