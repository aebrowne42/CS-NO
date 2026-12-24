import { Script, scene, vec } from 'spritez';
import { net } from './net.js';

// Someone who is run by another computer: a friend, or the host's bots.
// It glides to wherever it was last heard to be. Hits are sent to the game that runs it.
export default class Remote extends Script {
  static props = { catchUp: 14 };   // how quickly it glides to the newest position

  setup(key, name, color) {
    this.object.key = key;
    this.object.name = name;
    this.health = this.object.getScript('health');
    this.label = this.object.children.find((c) => c.name === 'Name');
    this.label.text = name;
    this.owner = key[0] === 'p' ? Number(key.slice(1)) : net.host;

    this.color = color;
    this.dress();
    this.goal = this.object.position.clone();
    this.yaw = 0;
  }

  // A fresh character model. The old one stays behind when this one dies.
  dress() {
    this.model = scene.spawn('Fighter', this.object.position).getScript('fighter');
    this.model.owner = this.object;
    this.model.paint(this.color);
    this.gun = null;
  }

  // The newest news: [key, x, y, z, yaw, pitch, gun, on the ground, dead]
  heard([, x, y, z, yaw, pitch, gun, grounded, dead]) {
    if (dead && !this.health.dead) { scene.spawn('Alien Pop', this.object.position); this.model.fall(); }
    const back = !dead && this.health.dead;
    if (back) this.dress();
    this.health.dead = Boolean(dead);
    // While dead it waits far below the map, so nothing can hit it.
    this.goal.set(x, dead ? -200 : y, z);
    if (dead || back || this.goal.distanceTo(this.object.position) > 8) this.object.position.copy(this.goal);
    this.yaw = yaw;
    if (dead) return;
    this.model.grounded = Boolean(grounded);
    this.model.pitch = pitch;
    if (gun !== this.gun) { this.gun = gun; this.model.hold(gun); }
  }

  update(dt) {
    if (!this.goal) return;
    const glide = Math.min(1, dt * this.catchUp);
    this.object.position.lerp(this.goal, glide);
    const off = ((this.yaw - this.object.rotation.y) % 360 + 540) % 360 - 180;   // the short way round
    this.object.rotation.y += off * glide;

    // Turn the name toward whoever is looking.
    if (!scene.camera) return;
    const to = scene.camera.worldPosition.sub(this.object.position);
    this.label.rotation.y = Math.atan2(to.x, to.z) * 180 / Math.PI - this.object.rotation.y;
  }

  // My shot, or my bot's, hit this one.
  hurt(damage, from) {
    if (this.health.dead || !from) return;
    net.send({ type: 'hurt', key: this.object.key, damage, by: from.key }, this.owner);
    const shooter = from.alive && from.getScript('player');
    if (shooter) shooter.hitSomeone();
  }

  // Thrown by my explosion.
  blast(x, y, z) {
    net.send({ type: 'push', key: this.object.key, push: vec(x, y, z).toArray() }, this.owner);
  }
}
