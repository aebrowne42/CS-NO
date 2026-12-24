import { Script, input, scene, audio } from 'spritez';
import { net } from './net.js';

// How far the arm is stretched during a stab. t runs from 0 (start) to 1 (done); 1 means fully out.
// fighter.js uses it too, so the character model moves the same way.
export const STAB_SECONDS = 0.45;
export function stretch(t) {
  if (t < 0.12) return 0;                                    // drawing back
  if (t < 0.3) return Math.sin((t - 0.12) / 0.18 * Math.PI / 2);   // shooting out
  if (t < 0.55) return 1;
  return t < 1 ? (1 + Math.cos((t - 0.55) / 0.45 * Math.PI)) / 2 : 0;
}

// The part of your stab that hurts. A moment, not an instant, so it is easier to land.
export const stabHurts = (age) => age > STAB_SECONDS * 0.12 && age < STAB_SECONDS * 0.6;

// Is `thing` close enough to `owner`, roughly in front, and not behind a wall? Bots use this too.
export function inReach(owner, thing, reach, width) {
  const eye = owner.worldPosition;
  eye.y += 0.65;
  const to = thing.worldPosition.sub(eye);
  const far = to.length();
  if (far > reach) return false;
  const ahead = owner.forward;
  const flat = Math.hypot(to.x, to.z) || 1;
  if ((to.x * ahead.x + to.z * ahead.z) / flat < Math.cos(width * Math.PI / 180)) return false;
  const first = scene.raycast(eye, to.normalize(), far, owner);
  return !first || !first.object.hasTag('solid');
}

// The bayonet on your left arm, as you see it yourself. It hits everything close in front of you, no aiming needed.
export default class Melee extends Script {
  static props = {
    key: 'f',
    damage: 100,     // everyone has 100 health, so one stab is enough
    reach: 3.2,      // metres
    width: 55,       // how far to each side of where you look it still hits, in degrees
    lunge: 14,       // how hard a stab throws you forward
    rest: 1,         // seconds from one stab to the next
    push: 12,        // how hard crates fly
  };

  start() {
    this.player = this.object.parent.parent;
    this.body = this.player.getScript('player');
    this.out = this.object.position.clone();   // where it is in the scene is the fully stretched pose
    this.turn = this.object.rotation.x;
    this.age = 99;    // seconds since the stab began
    this.object.visible = false;
  }

  update(dt) {
    this.age += dt;
    // Holding the key keeps stabbing.
    if (input.held(this.key) && input.mouse.locked && !this.body.dead && this.age >= this.rest) this.stab();
    if (this.body.dead) this.age = 99;

    const t = this.age / STAB_SECONDS;
    if (stabHurts(this.age)) this.strike();
    this.object.visible = t < 1 && !this.body.arsenal.hidden;
    const back = 1 - stretch(t);              // 1 is out of sight at the lower left
    this.object.position.set(this.out.x - 0.3 * back, this.out.y - 0.5 * back, this.out.z + 0.6 * back);
    this.object.rotation.x = this.turn + 25 * back;
  }

  stab() {
    this.age = 0;
    this.struck = new Set();   // each thing is hit once per stab
    const way = this.player.forward;
    this.body.move.x += way.x * this.lunge;
    this.body.move.z += way.z * this.lunge;
    this.body.fighter.getScript('fighter').stab();
    if (net.playing) net.send({ type: 'melee', key: this.player.key });
    stabSound(0.2);
  }

  strike() {
    for (const thing of [...scene.findAll('enemy'), ...scene.findAll('crate')]) {
      if (this.struck.has(thing) || !inReach(this.player, thing, this.reach, this.width)) continue;
      this.struck.add(thing);
      audio.beep({ from: 220, to: 60, time: 0.12, wave: 'square', volume: 0.2 });
      const health = thing.getScript('health');
      if (health) health.hurt(this.damage, this.player);
      else {
        const way = this.player.forward;
        thing.setVelocity(way.x * this.push, 5, way.z * this.push);
      }
    }
  }
}

export function stabSound(volume) {
  audio.beep({ from: 900, to: 2400, time: 0.12, wave: 'sawtooth', volume: volume * 0.4 });
  audio.beep({ from: 300, to: 90, time: 0.16, wave: 'sine', volume });
}
