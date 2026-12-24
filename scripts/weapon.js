import { Script, input, scene, audio, time, lerp } from 'spritez';
import { net } from './net.js';
import { hud } from './hud.js';
import { stretch, STAB_SECONDS } from './melee.js';
import { shotOf } from './projectile.js';

// One gun in the player's hands. All guns use this script with different settings.
// It spawns `projectile`, a prefab with a beam.js, projectile.js or swarm.js script, and tells it where to go.
export default class Weapon extends Script {
  static props = {
    projectile: 'Ray Beam',
    shotsPerSecond: 7,
    aimHelp: 5,          // shots bend to a target this many degrees from the +. 0 turns it off
    ammo: -1,            // -1 never runs out
    owned: true,         // off: has to be picked up first
    heatPerShot: 0,      // how much each shot heats the gun. it jams at 1. 0 never overheats
    cooling: 0.3,        // heat lost each second
    recoil: 0.1,         // how far it jumps back (only for looks)
    light: '#3dfff0',    // colour of the flash when it fires
    soundFrom: 1400,
    soundTo: 250,
    soundWave: 'sawtooth',
  };

  start() {
    const child = (name) => this.object.children.find((c) => c.name === name);
    this.eyes = this.object.parent;
    this.player = this.eyes.parent;
    this.body = this.player.getScript('player');
    this.arsenal = this.eyes.getScript('arsenal');
    this.muzzle = child('Muzzle');
    this.leftArm = child('Left Arm');
    this.model = child('Model');
    this.spinner = this.model?.part('Spinner');   // the claws at the front
    this.skin = this.model?.part('Body')?.material;
    this.shine = this.skin?.emissiveIntensity;   // onDestroy puts it back, because the next match uses the same model
    this.rest = this.object.position.clone();
    this.wait = 0;   // seconds until the next shot is allowed
    this.kick = 0;   // 1 right after a shot, then fades to 0
    this.heat = 0;
    this.jammed = false;
  }

  onDestroy() {
    if (!this.skin) return;
    this.skin.emissiveIntensity = this.shine;
    this.skin.emissive.setRGB(1, 1, 1);
  }

  update(dt) {
    this.wait -= dt;
    this.heat = Math.max(0, this.heat - this.cooling * dt);
    if (this.heat === 0) this.jammed = false;

    // `active` is set by arsenal.js: only the gun you are holding fires.
    if (this.active && !this.body.dead && input.held('mouse') && input.mouse.locked && this.wait <= 0 && !this.jammed && this.ammo !== 0) this.fire();

    this.kick = lerp(this.kick, 0, Math.min(1, dt * 12));
    this.pose();
    if (this.spinner) this.spinner.rotation.z += (0.7 + this.kick * 16) * dt;
    if (this.active && this.heatPerShot > 0) hud.heat(this.heat, this.jammed);
  }

  // Where the gun is in front of you: its own place, plus the kick of a shot, plus how arsenal.js lets it sway.
  pose() {
    if (!this.active) return;
    const { sway } = this.arsenal, stab = this.stabAge() / STAB_SECONDS, away = stretch(stab);
    const { position, rotation } = this.object;
    position.set(this.rest.x + sway.x + away * 0.05, this.rest.y + sway.y - away * 0.05, this.rest.z + this.kick * this.recoil + sway.z + away * 0.06);
    rotation.set(this.kick * this.recoil * 70 + sway.tilt - away * 8, sway.turn, sway.lean - away * 14);
    if (this.leftArm) this.leftArm.visible = stab >= 1;   // that arm is busy stabbing
    if (this.skin && this.heatPerShot > 0) {              // glows brighter and redder as it heats up
      this.skin.emissiveIntensity = this.shine * (1 + this.heat * 1.5);
      this.skin.emissive.setRGB(1 + this.heat * 1.5, 1 - this.heat * 0.45, 1 - this.heat * 0.7);
    }
  }

  stabAge() { return this.arsenal.arm ? this.arsenal.arm.age : 99; }

  fire() {
    this.wait = 1 / this.shotsPerSecond;
    this.kick = 1;
    if (this.ammo > 0) this.ammo -= 1;
    this.heat = Math.min(1, this.heat + this.heatPerShot);
    if (this.heat >= 1) {
      this.jammed = true;
      audio.beep({ from: 300, to: 60, time: 0.5, wave: 'square', volume: 0.15 });
    }

    // Work out the exact point to hit, then shoot at it from the tip of the gun.
    const eye = this.eyes.worldPosition;
    const ahead = this.eyes.forward;
    const target = this.findTarget(eye, ahead);
    const wall = scene.raycast(eye, ahead, 80, this.player);
    const goal = target ? target.worldPosition : wall ? wall.point.clone() : eye.clone().add(ahead.clone().multiplyScalar(80));

    // Standing against a wall puts the tip inside it, so shoot from the eyes instead.
    let from = this.muzzle.worldPosition;
    const reach = from.clone().sub(eye);
    const length = reach.length();
    if (scene.raycast(eye, reach.normalize(), length, this.player)) from = eye;

    const aim = goal.sub(from).normalize();
    const shot = scene.spawn(this.projectile, from);
    shotOf(shot).launch(aim, this.player);
    this.player.loudUntil = time.now + 1.5;   // hiding in the bushes does not work while you shoot
    if (net.playing) net.send({ type: 'shot', key: this.player.key, shot: this.projectile, at: from.toArray(), aim: aim.toArray() });

    this.muzzle.burst(2);
    scene.flash({ position: from.clone().add(aim.clone().multiplyScalar(0.7)), color: this.light, brightness: 0.4, range: 9, time: 0.12 });
    this.body.fighter.getScript('fighter').shoot();
    audio.beep({ from: this.soundFrom, to: this.soundTo, time: 0.14, wave: this.soundWave, volume: 0.12 });
  }

  // Aim help: enemies first, crates only when no enemy is near the +.
  findTarget(eye, ahead) {
    return this.closest('enemy', eye, ahead) || this.closest('crate', eye, ahead);
  }

  // The one closest to the +, if it is close enough and not behind a wall.
  closest(tag, eye, ahead) {
    let best = null;
    let bestAngle = this.aimHelp;
    for (const thing of scene.findAll(tag)) {
      if (thing.getScript('health')?.dead) continue;   // a target that is lying down
      const to = thing.worldPosition.sub(eye);
      const far = to.length();
      if (far < 1 || far > 60) continue;
      to.normalize();
      const angle = Math.acos(Math.min(1, to.x * ahead.x + to.y * ahead.y + to.z * ahead.z)) * 180 / Math.PI;
      if (angle >= bestAngle) continue;
      const seen = scene.raycast(eye, to, far + 1, this.player);
      if (seen && seen.object.id === thing.id) { best = thing; bestAngle = angle; }
    }
    return best;
  }
}
