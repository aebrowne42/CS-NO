import { Script, scene, audio, time, pick, random, clamp, vec } from 'spritez';
import { net } from './net.js';
import { inReach, stabSound } from './melee.js';
import { shotOf } from './projectile.js';

// miss: how many degrees shots can go wide. damage: 1 hits as hard as you, 0.2 a fifth of that. react: seconds before shooting.
// stab: how much one bayonet stab takes from 100 health.
const SKILLS = {
  Easy: { miss: 9, damage: 0.12, react: 0.9, speed: 8, stab: 25 },
  Normal: { miss: 6, damage: 0.22, react: 0.6, speed: 9.5, stab: 35 },
  Chaos: { miss: 4, damage: 0.27, react: 0.3, speed: 12, stab: 50 },
};
// flies: speed of the shot, used to aim ahead of a running target. 0 hits at once. light: colour of the flash.
export const GUNS = {
  'Ray Gun': { shot: 'Ray Beam', wait: 0.35, flies: 0, light: '#3dfff0', from: 1400, to: 250, wave: 'sawtooth' },
  'Pistol': { shot: 'Goo Bolt', wait: 0.45, flies: 34, light: '#8dff3a', from: 700, to: 160, wave: 'sine' },
  'Rocket Launcher': { shot: 'Rocket', wait: 1.7, flies: 26, light: '#ff5fb0', from: 180, to: 45, wave: 'square' },
  'Swarm Gun': { shot: 'Swarm', wait: 1.9, flies: 0, light: '#ffb02e', from: 420, to: 1300, wave: 'sawtooth' },
};

// A computer player. It never stops running, and shoots whatever it can see: you or other bots.
export default class Bot extends Script {
  static props = {
    jumpPower: 9,
    sight: 60,
    huntsPlayers: 0.75,   // chance to run toward someone
    charges: 0.5,         // chance to run straight at an enemy that comes close, to stab it
    chargeFrom: 7,        // how close that is, in metres
    findsHidden: 7,       // someone in thick bushes is only seen this close, or when shooting
    stabReach: 2.8,       // a little shorter than yours
    stabRest: 1,          // seconds from one stab to the next
    stabDelay: 0.2,       // seconds before a stab hurts, which is your chance to get away
  };

  // match.js calls this right after spawning the bot.
  setup(name, color, skill, paths) {
    this.object.name = name;
    this.skill = SKILLS[skill] || SKILLS.Normal;
    this.paths = paths;
    this.gunName = pick(['Ray Gun', 'Ray Gun', 'Ray Gun', 'Pistol', 'Pistol', 'Rocket Launcher', 'Swarm Gun']);
    this.gun = GUNS[this.gunName];

    const model = this.model = scene.spawn('Fighter', this.object.position).getScript('fighter');
    model.owner = this.object;
    model.paint(color);
    model.hold(this.gunName);

    this.bushes = scene.findAll('cover');   // places to hide
    this.move = vec(0, 0, 0);
    this.route = [];
    this.foe = null;
    this.seenFor = 0;
    this.thinkIn = random(0, 0.3);   // different for each bot so they do not all think at once
    this.jumpIn = random(0.5, 3);
    this.wait = 0;
    this.stabAge = 99;   // seconds since the last stab began
    this.checkIn = 1;
    this.checkSpot = this.object.position.clone();
    this.detour = 0;
    this.ready = true;
  }

  update(dt) {
    if (!this.ready) return;
    if (this.object.position.y < -15) return this.object.getScript('health').die(null);

    this.thinkIn -= dt;
    if (this.thinkIn <= 0) {
      this.thinkIn = 0.25;
      const foe = this.findFoe();
      if (foe !== this.foe) { this.seenFor = 0; this.charging = Math.random() < this.charges; }
      this.foe = foe;
    }
    this.travel(dt);
    this.turn(dt);

    this.wait -= dt;
    this.seenFor += dt;
    this.melee(dt);
    if (this.foe && this.foe.alive && this.seenFor > this.skill.react && this.wait <= 0) this.fire();
  }

  others() {
    return [...scene.findAll('player'), ...scene.findAll('enemy')]
      .filter((o) => o !== this.object && o.getScript('health') && !o.getScript('health').dead);
  }

  // The closest one in plain view.
  findFoe() {
    const from = this.object.position;
    const near = this.others().map((o) => ({ o, far: o.position.distanceTo(from) })).sort((a, b) => a.far - b.far);
    for (const { o, far } of near) {
      if (far > this.sight) break;
      if (far > this.findsHidden && this.hidden(o)) continue;
      const hit = scene.raycast(from, o.position.clone().sub(from).normalize(), far + 1, this.object);
      if (hit && hit.object === o) return o;
    }
    return null;
  }

  // In thick bushes, and quiet?
  hidden(o) {
    if (o.loudUntil > time.now) return false;
    return this.bushes.some((b) => Math.hypot(b.position.x - o.position.x, b.position.z - o.position.z) < b.scale.x * 0.45 && Math.abs(b.position.y - o.position.y) < 2);
  }

  travel(dt) {
    const at = this.object.position;
    if (!this.route.length && this.detour <= 0) this.plan();

    // Hardly moved in a whole second? Hop off in a random direction, then plan again.
    this.checkIn -= dt;
    if (this.checkIn <= 0) {
      if (at.distanceTo(this.checkSpot) < 1.5) {
        const turn = random(0, Math.PI * 2);
        this.detourWay = vec(Math.cos(turn), 0, Math.sin(turn));
        this.detour = 0.5;
        this.jumpIn = 0;
        this.route = [];
      }
      this.checkIn = 1;
      this.checkSpot.copy(at);
    }

    let wish = vec(0, 0, 0);
    if (this.detour > 0) {
      this.detour -= dt;
      wish = this.detourWay.clone();
    } else if (this.charge()) {
      wish = this.foe.position.clone().sub(at).setY(0).normalize();
      if (this.stabAge < 0.35) wish.multiplyScalar(0.15);   // plants its feet to stab
      this.route = [];   // plan again afterwards
    } else if (this.route.length) {
      const next = this.route[0];
      wish.set(next.x - at.x, 0, next.z - at.z);
      if (wish.length() < 1.2) {
        if (Math.abs(next.y - at.y) > 2.5 && this.object.grounded) this.route = [];   // on the wrong level
        else this.route.shift();
      }
      wish.normalize();
    }
    this.move.lerp(wish.multiplyScalar(this.skill.speed), Math.min(1, dt * (this.object.grounded ? 10 : 4)));
    this.object.walk(this.move.x, this.move.z);

    this.jumpIn -= dt;
    if (this.jumpIn <= 0 && this.object.grounded) {
      this.object.jump(this.jumpPower);
      this.jumpIn = random(0.8, 3);
    }
  }

  plan() {
    const others = this.others();
    const goal = others.length && Math.random() < this.huntsPlayers
      ? this.paths.nearest(pick(others).position, this.object)
      : Math.floor(random(0, this.paths.points.length));
    this.route = this.paths.route(this.paths.nearest(this.object.position, this.object), goal);
  }

  // Face the enemy, or the way it is running.
  turn(dt) {
    const look = this.foe && this.foe.alive ? this.foe.position.clone().sub(this.object.position) : this.move;
    if (Math.hypot(look.x, look.z) < 0.1) return;
    const want = Math.atan2(-look.x, -look.z) * 180 / Math.PI;
    const off = ((want - this.object.rotation.y) % 360 + 540) % 360 - 180;   // the short way round
    this.object.rotation.y += off * Math.min(1, dt * 10);
    const up = this.foe && this.foe.alive ? Math.atan2(look.y, Math.hypot(look.x, look.z)) * 180 / Math.PI : 0;
    this.model.pitch += (clamp(up, -60, 60) - this.model.pitch) * Math.min(1, dt * 8);   // the character looks up or down too
  }

  // Run straight at the enemy? Only when it is near and on the same level.
  charge() {
    if (!this.charging || !this.foe || !this.foe.alive) return false;
    const to = this.foe.position.clone().sub(this.object.position);
    return Math.abs(to.y) < 1.5 && to.length() < this.chargeFrom;
  }

  // Stab whoever is within reach. It only hits if they are still there when the blade is out.
  melee(dt) {
    this.stabAge += dt;
    const near = (o) => inReach(this.object, o, this.stabReach, 45);
    if (this.stabAge >= this.stabRest && this.foe && this.foe.alive && this.seenFor > this.skill.react / 2 && near(this.foe)) {
      this.stabAge = 0;
      this.struck = new Set();
      this.wait = Math.max(this.wait, 0.5);   // no shooting during a stab
      this.model.stab();
      if (net.playing) net.send({ type: 'melee', key: this.object.key });
      stabSound(0.2 / (1 + (scene.camera ? scene.camera.worldPosition.distanceTo(this.object.position) : 20) / 8));
    }
    if (this.stabAge < this.stabDelay || this.stabAge > this.stabDelay + 0.1) return;
    for (const o of this.others()) {
      if (this.struck.has(o) || !near(o)) continue;
      this.struck.add(o);
      o.getScript('health').hurt(this.skill.stab, this.object);
    }
  }

  fire() {
    this.wait = this.gun.wait * random(0.8, 1.4);
    const from = this.object.position.clone().add(vec(0, 0.4, 0));
    const goal = this.foe.position.clone();
    const flight = this.gun.flies ? goal.distanceTo(from) / this.gun.flies : 0;
    goal.add(this.foe.velocity.clone().multiplyScalar(flight * 0.6));
    if (this.gunName === 'Rocket Launcher') goal.y -= 0.7;   // at the feet, where the blast helps

    const aim = goal.sub(from).normalize();
    const wide = this.skill.miss * Math.PI / 180;
    aim.add(vec(random(-wide, wide), random(-wide, wide) / 2, random(-wide, wide))).normalize();
    const shot = scene.spawn(this.gun.shot, from.add(aim.clone().multiplyScalar(0.4)));
    shotOf(shot).launch(aim, this.object, this.skill.damage, this.model.tip());
    this.object.loudUntil = time.now + 1.5;
    this.model.shoot(this.gun.light);
    if (net.playing) net.send({ type: 'shot', key: this.object.key, shot: this.gun.shot, at: from.toArray(), aim: aim.toArray() });

    const far = scene.camera ? scene.camera.worldPosition.distanceTo(from) : 20;
    audio.beep({ from: this.gun.from, to: this.gun.to, time: 0.12, wave: this.gun.wave, volume: 0.1 / (1 + far / 8) });
  }

  // Jump pads and explosions call these, the same as for the player.
  launch(power) { this.object.jump(power); }

  blast(x, y, z) {
    this.move.x += x;
    this.move.z += z;
    if (y > 2) this.object.jump(Math.max(y, this.object.velocity.y));
  }

  died() {
    this.ready = false;
    scene.spawn('Alien Pop', this.object.position);
    this.model.fall(vec(this.move.x, this.object.velocity.y, this.move.z));
    this.object.destroy();   // match.js sends in a new one
  }
}
