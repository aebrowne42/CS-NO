import { Script, scene, audio, random } from 'spritez';
import { mind } from './health.js';

// Every kind of shot has a script with launch() in it. This finds it, whichever kind it is.
export const shotOf = (object) => object.getScript('beam') || object.getScript('projectile') || object.getScript('swarm');

// A shot that flies: the pistol's bouncing goo and the launcher's rocket.
// It looks ahead along its path every frame, so even fast shots never slip through walls.
export default class Projectile extends Script {
  static props = {
    speed: 30,
    seconds: 3,          // disappears (or explodes) after this long
    bounces: 0,          // how many times it bounces off things first
    push: 6,             // how hard it knocks a crate it touches
    damage: 18,          // for a direct hit
    blastRadius: 0,      // above 0 it explodes
    blastDamage: 60,     // in the middle of the explosion, less further out
    blastPower: 14,
    endEffect: 'Goo Splat',
    leaves: '',          // a picture it leaves on walls it bounces off
  };

  // `strength` makes bots hit softer than you. 0 is only for show: someone else's shot in multiplayer.
  launch(aim, owner, strength = 1) {
    this.strength = strength;
    this.aim = aim.clone();
    this.owner = owner;
    this.left = this.seconds;
    // Turn to face where it flies: the object turns left/right, its Tilt child up/down.
    const tilt = this.object.children.find((c) => c.name === 'Tilt');
    this.object.rotation.y = Math.atan2(-aim.x, -aim.z) * 180 / Math.PI;
    if (tilt) tilt.rotation.x = Math.asin(Math.max(-1, Math.min(1, aim.y))) * 180 / Math.PI;
    this.spinner = tilt && tilt.children.find((c) => c.name === 'Spinner');
  }

  update(dt) {
    if (!this.aim) return;
    if (this.spinner) this.spinner.rotation.z += 500 * dt;
    this.left -= dt;
    if (this.left <= 0) return this.finish();

    const at = this.object.position;
    const step = this.speed * dt;
    const hit = scene.raycast(at, this.aim, step + 0.1, this.owner);
    if (!hit) { at.add(this.aim.clone().multiplyScalar(step)); return; }

    at.copy(hit.point).add(hit.normal.clone().multiplyScalar(0.12));
    if (hit.object.hasTag('crate')) this.knock(hit.object, this.aim, this.push);
    const victim = hit.object.getScript('health');
    if (victim && this.strength > 0) victim.hurt(this.damage * this.strength, this.owner);
    if (victim || this.bounces <= 0) return this.finish(hit);

    // Bounce like a ball off a wall.
    this.bounces -= 1;
    const n = hit.normal;
    const into = this.aim.x * n.x + this.aim.y * n.y + this.aim.z * n.z;
    this.aim.sub(n.clone().multiplyScalar(2 * into)).normalize();
    if (this.leaves && hit.object.hasTag('solid')) scene.mark(hit, { picture: this.leaves, size: random(0.3, 0.55), time: 7 });
    audio.beep({ from: 500, to: 900, time: 0.05, wave: 'sine', volume: 0.06 * this.loudness() });
  }

  // Quieter when it is far from the player.
  loudness() {
    return scene.camera ? 1 / (1 + scene.camera.worldPosition.distanceTo(this.object.position) / 12) : 1;
  }

  finish(hit) {
    if (this.blastRadius > 0) this.explode();
    scene.spawn(this.endEffect, this.object.position).getScript('blast').hit = hit;
    this.object.destroy();
  }

  explode() {
    audio.beep({ from: 140, to: 28, time: 0.6, wave: 'sawtooth', volume: 0.4 * this.loudness() });
    for (const crate of scene.findAll('crate')) this.blow(crate);
    // It throws whoever fired it too, but does not hurt them. That is what makes rocket jumps work.
    for (const thing of [...scene.findAll('player'), ...scene.findAll('enemy')]) this.blow(thing);
  }

  blow(thing) {
    const away = thing.worldPosition.sub(this.object.position);
    const far = away.length();
    const near = 1 - far / this.blastRadius;   // 1 in the middle, 0 at the edge
    if (near <= 0) return;
    away.normalize();
    const power = near * this.blastPower;
    const body = mind(thing) || thing.getScript('remote');
    if (!body) return this.knock(thing, away, power);
    if (this.strength === 0) return;

    if (thing !== this.owner) {
      const first = scene.raycast(this.object.position, away, far, this.owner);
      if (first && first.object !== thing) return;   // safe behind a wall
    }
    body.blast(away.x * power, away.y * power, away.z * power);
    const health = thing.getScript('health');
    if (health && thing !== this.owner) health.hurt(this.blastDamage * near * this.strength, this.owner);
  }

  knock(thing, way, power) {
    const v = thing.velocity;
    thing.setVelocity(v.x + way.x * power, v.y + way.y * power + 2, v.z + way.z * power);
    thing.spin(random(-0.5, 0.5), random(-0.5, 0.5), random(-0.5, 0.5));
  }
}
