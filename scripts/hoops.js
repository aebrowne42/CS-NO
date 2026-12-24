import { Script, scene, ui, audio, save } from 'spritez';
import { hud } from './hud.js';

// A run through hoops against the clock. The hoops are the objects tagged 'hoop', in the order they have in the list on the left.
// The clock starts at the first one. Going through the first one again starts over.
export default class Hoops extends Script {
  static props = { radius: 2.2, next: '#ffb02e', later: '#2c86a8', done: '#4dff6a' };

  start() {
    this.player = scene.find('Player');
    this.hoops = scene.findAll('hoop');
    this.best = save.get('hoop run', null);
    this.was = this.player.position.clone();
    this.stop();
  }

  stop() {
    this.at = 0;        // number of the hoop you have to go through next
    this.time = null;   // null while nobody is running
    this.paint();
  }

  update(dt) {
    if (this.time !== null) {
      this.time += dt;
      ui.text('clock', `${this.time.toFixed(1)}   ${this.at} / ${this.hoops.length}`, { at: 'top', size: 34 });
      if (this.time > 180) { ui.remove('clock'); this.stop(); }   // gave up
    }
    const now = this.player.position.clone();
    if (this.at > 0 && this.through(0, now)) this.at = 0;
    if (this.through(this.at, now)) this.pass();
    this.was = now;
  }

  // Did you cross the middle of this hoop since the last frame? This also works when you are very fast.
  through(i, now) {
    const hoop = this.hoops[i], at = hoop.position, ahead = hoop.forward;
    const before = this.was.clone().sub(at).dot(ahead), after = now.clone().sub(at).dot(ahead);
    if (before * after > 0 || before === after) return false;
    const spot = this.was.clone().lerp(now, before / (before - after));
    return spot.distanceTo(at) < this.radius * hoop.scale.x;
  }

  pass() {
    if (this.at === 0) this.time = 0;
    this.at += 1;
    audio.beep({ from: 500 + this.at * 60, to: 900 + this.at * 90, time: 0.12, wave: 'triangle', volume: 0.2 });
    if (this.at === this.hoops.length) this.finish();
    else this.paint();
  }

  finish() {
    const record = this.best === null || this.time < this.best;
    hud.say(`${this.time.toFixed(1)} seconds${record ? '. Your best run!' : ''}`, record ? '#a6ff4d' : '#ffffff');
    if (record) save.set('hoop run', this.best = this.time);
    audio.beep({ from: 400, to: 1500, time: 0.5, wave: 'triangle', volume: 0.25 });
    scene.find('Game')?.getScript('game')?.show();
    ui.remove('clock');
    this.stop();
  }

  // The next hoop glows brightest.
  paint() {
    this.hoops.forEach((hoop, i) => {
      const light = hoop.children.map((c) => c.getScript('shine')).find(Boolean);
      light?.change(i < this.at ? this.done : i === this.at ? this.next : this.later, i === this.at ? 3 : 0.8);
    });
  }
}
