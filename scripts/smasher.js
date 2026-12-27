import { Script, scene, audio } from 'spritez';

// A block that shoots forward out of the wall (its -Z side), and slowly goes back. It shivers just before it comes.
export default class Smasher extends Script {
  static props = {
    reach: 5,       // metres
    seconds: 2.8,   // from one smash to the next
    begins: 0,      // where in its round it begins, 0 to 1
  };

  start() {
    this.home = this.object.position.clone();
    this.way = this.object.forward;
    this.player = scene.find('Player');
    this.age = 0;
  }

  update(dt) {
    this.age += dt;
    const t = (this.age / this.seconds + this.begins) % 1;
    const out = t < 0.05 ? t / 0.05 : t < 0.25 ? 1 : t < 0.55 ? 1 - (t - 0.25) / 0.3 : 0;   // shoots out, stays, goes back, waits
    const shiver = t > 0.82 ? Math.sin(this.age * 90) * 0.05 + 0.12 : 0;
    this.object.position.copy(this.home).add(this.way.clone().multiplyScalar(out * this.reach + shiver));
    const far = this.object.distanceTo(this.player);
    if (t < this.last && far < 25) audio.beep({ from: 130, to: 40, time: 0.18, wave: 'square', volume: 0.2 / (1 + far / 6) });
    this.last = t;
  }
}
