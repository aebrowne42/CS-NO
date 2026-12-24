import { Script, scene, ui, audio, save } from 'spritez';
import { hud } from './hud.js';

// Runs the practice range: counts what you hit, and the challenge that starts when you step on the Challenge Pad.
export default class Game extends Script {
  static props = { seconds: 60 };   // how long the challenge takes

  start() {
    this.player = scene.find('Player');
    this.pad = scene.find('Challenge Pad');
    this.targets = 0;
    this.crates = 0;
    this.left = 0;    // seconds left in the challenge
    this.round = 0;   // targets in this challenge
    this.show();
  }

  // Targets, dummies and crates call this.
  scored(what, count = 1) {
    this[what] += count;
    if (what === 'targets' && this.left > 0) this.round += count;
    this.show();
  }

  show() {
    const run = save.get('hoop run', null), row = (name, kills, color) => ({ name, kills, color });
    hud.score('Practice', [
      row('Targets', this.targets, '#ffb02e'), row('Crates', this.crates, '#8fe6ff'),
      row(`Best in ${this.seconds} seconds`, save.get('challenge', '-'), '#a6ff4d'), row('Best hoop run', run === null ? '-' : `${run.toFixed(1)} s`, '#a6ff4d'),
    ]);
  }

  update(dt) {
    if (this.left <= 0) {
      if (this.pad && this.player.distanceTo(this.pad) < 1.6 && !this.stoodOn) this.begin();
      this.stoodOn = this.pad && this.player.distanceTo(this.pad) < 2;   // step off before the next one
      return;
    }
    this.left -= dt;
    ui.text('challenge', `${Math.ceil(Math.max(0, this.left))}   Hits ${this.round}`, { at: 'top', size: 34, color: this.left < 10 ? '#ff7a5a' : '#ffffff' });
    if (this.left <= 0) this.end();
  }

  begin() {
    this.left = this.seconds;
    this.round = 0;
    hud.say(`Knock down as many as you can in ${this.seconds} seconds!`, '#ffb02e');
    audio.beep({ from: 300, to: 900, time: 0.4, wave: 'triangle', volume: 0.25 });
  }

  end() {
    this.stoodOn = true;
    const record = this.round > save.get('challenge', 0);
    if (record) save.set('challenge', this.round);
    hud.say(`${this.round} in ${this.seconds} seconds${record ? '. Your best so far!' : ''}`, record ? '#a6ff4d' : '#ffffff');
    audio.beep({ from: 900, to: 300, time: 0.5, wave: 'triangle', volume: 0.25 });
    ui.remove('challenge');
    this.show();
  }
}
