import { Script, audio } from 'spritez';

// A floor tile that holds you for a moment and then drops. It comes back by itself. Needs "kinematic" physics.
export default class Crumble extends Script {
  static props = { holds: 0.55, backAfter: 2.5 };   // seconds

  start() {
    this.home = this.object.position.clone();
    this.age = null;   // seconds since somebody stepped on it
  }

  onCollide(other) {
    if (this.age !== null || !other.hasTag('player')) return;
    this.age = 0;
    audio.beep({ from: 420, to: 260, time: 0.12, wave: 'triangle', volume: 0.14 });
  }

  update(dt) {
    if (this.age === null) return;
    this.age += dt;
    const falling = this.age - this.holds, back = falling - this.backAfter, { x, y, z } = this.home;
    if (falling < 0) this.object.position.set(x, y - 0.04 + Math.sin(this.age * 70) * 0.03, z);
    else if (back < 0) this.object.position.set(x, y - Math.min(30, 11 * falling * falling), z);
    else if (back < 0.4) this.object.position.set(x, y - 6 * (1 - back / 0.4) ** 2, z);   // rises into place
    else { this.object.position.copy(this.home); this.age = null; }
  }
}
