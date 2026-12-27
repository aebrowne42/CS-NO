import { Script, scene, audio, clamp } from 'spritez';

// A door that slides up while all targets near it are down. How long they stay down is a setting of the targets (Back After).
// The door needs "kinematic" physics.
export default class Gate extends Script {
  static props = {
    reach: 9,    // targets within this many metres belong to it
    up: 4,       // how far it slides up
  };

  start() {
    this.home = this.object.position.clone();
    this.player = scene.find('Player');
    this.targets = scene.findAll('enemy').filter((t) => t.distanceTo(this.object) < this.reach).map((t) => t.getScript('health'));
    this.open = 0;    // 0 closed, 1 open
  }

  update(dt) {
    const down = this.targets.every((t) => t.dead);
    if (down && this.open === 0) audio.beep({ from: 220, to: 660, time: 0.5, wave: 'triangle', volume: 0.25 });
    const under = this.open > 0 && this.player.position.distanceTo(this.home) < 3;   // it never closes on your head
    this.open = clamp(this.open + (down || under ? 2.2 : -1.2) * dt, 0, 1);
    this.object.position.y = this.home.y + this.up * this.open * this.open * (3 - 2 * this.open);
  }
}
