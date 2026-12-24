import { Script, scene, audio, time, ui, vec, clamp } from 'spritez';
import { net } from './net.js';
import { GUNS } from './bot.js';
import { stabSound } from './melee.js';
import { shotOf } from './projectile.js';
import { mind } from './health.js';

// Keeps the arena the same for everyone during a multiplayer match. Does nothing when playing alone.
// Everybody and every bot has a key: p1, p2... for players, b0, b1... for bots.
export default class Online extends Script {
  static props = { updatesPerSecond: 20 };

  start() {
    this.on = net.playing;
    this.wait = 0;
    if (!this.on) return;
    this.match = this.object.getScript('match');
    net.read();
    net.states = {};
    net.send({ type: 'ready' });
  }

  update(dt) {
    const next = net.nextScene();
    if (next) { ui.clear(); scene.load(next); return; }
    if (!this.on) return;

    for (const m of net.read()) this.handle(m);
    for (const from in net.states) for (const entry of net.states[from]) this.place(Number(from), entry);
    net.states = {};

    this.wait -= dt;
    if (this.wait <= 0) { this.wait = 1 / this.updatesPerSecond; this.report(); }
  }

  find(key) {
    return [...scene.findAll('player'), ...scene.findAll('enemy')].find((o) => o.key === key) || null;
  }

  // Do I run this one? My own player, and the bots if I am the host.
  mine(key) { return key === `p${net.id}` || (net.isHost && key[0] === 'b'); }
  // May this player speak for it?
  allowed(from, key) { return key === `p${from}` || (from === net.host && String(key)[0] === 'b'); }

  // Tell the others where my player is, and the bots if I am the host.
  report() {
    const r = (n) => Math.round(n * 100) / 100;
    const entry = (o, pitch, gun, dead) => [o.key, r(o.position.x), r(o.position.y), r(o.position.z), r(o.rotation.y % 360), r(pitch), gun, o.grounded ? 1 : 0, dead ? 1 : 0];
    const me = scene.find('Player');
    const body = me.getScript('player');
    const list = [entry(me, body.pitch, body.arsenal.guns[body.arsenal.current].name, body.dead)];
    if (net.isHost && this.match.running) {
      this.match.lineup.forEach((_, i) => {
        const bot = this.find(`b${i}`);
        list.push(bot ? entry(bot, 0, bot.getScript('bot').gunName, false) : [`b${i}`, 0, 0, 0, 0, 0, 'Ray Gun', 1, 1]);
      });
    }
    net.send({ type: 'state', list });
  }

  // Somebody else's player or bot has moved.
  place(from, entry) {
    const key = entry[0];
    if (!this.allowed(from, key) || this.mine(key)) return;
    let other = this.find(key);
    if (!other) {
      if (entry[8]) return;   // not on the map right now
      other = scene.spawn('Remote', entry[1], entry[2], entry[3]);
      other.getScript('remote').setup(key, this.match.nameOf(key), this.match.colorOf(key));
    }
    other.getScript('remote').heard(entry);
  }

  handle(m) {
    const target = m.key ? this.find(m.key) : null;
    switch (m.type) {
      case 'shot':   // only for show: the shooter's own game decides what it hits
        if (target && this.allowed(m.from, m.key)) this.showShot(m, target);
        break;
      case 'melee':   // only for show too
        if (target && this.allowed(m.from, m.key) && !this.mine(m.key)) {
          target.getScript('remote').model.stab();
          stabSound(0.2 / (1 + (scene.camera ? scene.camera.worldPosition.distanceTo(target.position) : 20) / 8));
        }
        break;
      case 'hurt':
        if (target && this.mine(m.key)) target.getScript('health').hurt(clamp(Number(m.damage) || 0, 0, 150), this.find(m.by));
        break;
      case 'push':
        if (target && this.mine(m.key)) mind(target).blast(...m.push);
        break;
      case 'killed':
        if (net.isHost && this.allowed(m.from, m.victim)) this.match.count(m.victim, m.killer);
        break;
      case 'score': this.match.hear(m); break;
      case 'pickup': this.pickups().find((p) => p.object.name === m.name)?.show(m.at); break;
      case 'took': this.pickups().find((p) => p.object.name === m.name)?.taken(); break;
      case 'ready':   // somebody arrived: bring them up to date
        if (net.isHost) { this.match.share(m.from); for (const p of this.pickups()) p.share(m.from); }
        break;
      case 'left': this.find(`p${m.id}`)?.destroy(); this.match.showScores(); break;
    }
  }

  pickups() { return scene.findAll('pickup').map((o) => o.getScript('pickup')); }

  showShot(m, owner) {
    const gun = Object.values(GUNS).find((g) => g.shot === m.shot);
    if (!gun) return;
    const from = vec(m.at);
    const shot = scene.spawn(gun.shot, from);
    const model = owner.getScript('remote')?.model;
    model?.shoot(gun.light);
    shotOf(shot).launch(vec(m.aim).normalize(), owner, 0, model?.tip());
    owner.loudUntil = time.now + 1.5;
    const far = scene.camera ? scene.camera.worldPosition.distanceTo(from) : 20;
    audio.beep({ from: gun.from, to: gun.to, time: 0.12, wave: gun.wave, volume: 0.1 / (1 + far / 8) });
  }
}
