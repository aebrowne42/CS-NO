import { Script, clamp } from 'spritez';

// Moves something to and fro, spins it, or swings it like a pendulum. A platform to stand on needs "kinematic" physics.
export default class Moving extends Script {
  static props = {
    x: 0, y: 0, z: 0,    // how far it goes from where you put it, in metres
    seconds: 5,          // for once there and back, or for one swing to both sides
    rest: 0.12,          // how long it waits at each end, as a part of that time (0 to 0.4)
    begins: 0,           // where in its round it begins, 0 to 1. Give neighbours another number, so they do not move in step
    spin: 0,             // degrees per second
    swing: 0,            // degrees to each side
  };

  start() {
    this.home = this.object.position.clone();
    this.turned = this.object.rotation.y;
    this.age = 0;
    this.update(0);
  }

  update(dt) {
    this.age += dt;
    const round = (this.age / this.seconds + this.begins) % 1;   // 0 to 1, again and again
    if (this.x || this.y || this.z) {
      const out = 1 - Math.abs(round * 2 - 1);                   // 0 at home, 1 at the far end
      const t = clamp((out - this.rest) / (1 - this.rest * 2), 0, 1), soft = t * t * (3 - 2 * t);
      this.object.position.set(this.home.x + this.x * soft, this.home.y + this.y * soft, this.home.z + this.z * soft);
    }
    if (this.spin) this.object.rotation.y = this.turned + this.age * this.spin;
    if (this.swing) this.object.rotation.z = Math.sin(round * Math.PI * 2) * this.swing;
  }
}
