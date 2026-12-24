import { Script, scene, random, vec } from 'spritez';
import { hud } from './hud.js';

// Somebody to practise on. Looks like an enemy but never fights back. After you got it, it comes back.
export default class Dummy extends Script {
  static props = {
    roams: 0,           // how far it runs from where you put it, in metres. 0 stands still
    speed: 8,
    hops: 0.6,          // jumps per second while it runs
    jumpPower: 9,
    backAfter: 2.5,     // seconds
    color: '#ff8a2a',
    gun: 'Ray Gun',     // only to look at
  };

  start() {
    this.home = this.object.position.clone();
    this.player = scene.find('Player');
    this.away = 0;   // seconds until it comes back
    this.appear();
  }

  appear() {
    this.object.position.copy(this.home);
    this.object.getScript('health').reset();
    this.move = vec(0, 0, 0);
    this.goal = this.home.clone();
    this.stuck = 0;
    this.model = scene.spawn('Fighter', this.home).getScript('fighter');
    this.model.owner = this.object;
    this.model.paint(this.color);
    this.model.hold(this.gun);
  }

  update(dt) {
    if (this.away > 0) {
      this.object.position.set(this.home.x, this.home.y - 40, this.home.z);   // waits under the floor
      this.object.walk(0, 0);
      this.away -= dt;
      if (this.away <= 0) this.appear();
      return;
    }
    const wish = this.roams > 0 ? this.wander(dt) : vec(0, 0, 0);
    this.move.lerp(wish, Math.min(1, dt * (this.object.grounded ? 9 : 3)));
    this.object.walk(this.move.x, this.move.z);

    // Keeps an eye on you.
    const to = this.player.position.clone().sub(this.object.position);
    const off = ((Math.atan2(-to.x, -to.z) * 180 / Math.PI - this.object.rotation.y) % 360 + 540) % 360 - 180;
    this.object.rotation.y += off * Math.min(1, dt * 6);
  }

  // Runs from one random spot to the next, with a hop here and there.
  wander(dt) {
    const at = this.object.position, to = this.goal.clone().sub(at).setY(0);
    this.stuck = this.object.velocity.length() < 2 ? this.stuck + dt : 0;
    if (to.length() < 1.5 || this.stuck > 0.4) {
      const way = random(0, Math.PI * 2), far = random(0.3, 1) * this.roams;
      this.goal.set(this.home.x + Math.cos(way) * far, 0, this.home.z + Math.sin(way) * far);
      this.stuck = 0;
    }
    if (this.object.grounded && Math.random() < this.hops * dt) this.object.jump(this.jumpPower);
    return to.normalize().multiplyScalar(this.speed);
  }

  // health.js calls this.
  died(from) {
    this.away = this.backAfter;
    scene.spawn('Alien Pop', this.object.position);
    this.model.fall(vec(this.move.x, this.object.velocity.y, this.move.z));
    if (from?.hasTag('player')) hud.feed({ name: 'You', color: '#a6ff4d' }, { name: this.object.name, color: this.color });
    scene.find('Game')?.getScript('game')?.scored('targets');
  }

  // Explosions and jump pads call these, the same as for a bot.
  blast(x, y, z) {
    this.move.x += x;
    this.move.z += z;
    if (y > 2) this.object.jump(Math.max(y, this.object.velocity.y));
  }

  launch(power) { this.object.jump(power); }
}
