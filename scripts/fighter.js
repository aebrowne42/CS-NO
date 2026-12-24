import { Script, scene, pick, clamp, vec } from 'spritez';
import * as THREE from 'three';
import { Body } from './body.js';
import { stretch, STAB_SECONDS } from './melee.js';

// Moves the marine along with its owner: legs that run, a back that aims, hands that hold the gun, and a fall at the end.
// Whoever spawns a Fighter sets `owner`: player.js for you, bot.js for the bots, remote.js for friends.

const turn = (x, y, z, w) => new THREE.Quaternion(x, y, z, w);
const GRIP = turn(0.5689, 0.0199, 0.0287, 0.8216), CUP = turn(0.2604, 0.2211, 0.7169, 0.6078), FIST = turn(0.5359, -0.3628, -0.2283, 0.7274);
// Where the wrists go on each gun, measured from the gun. `at` is where the gun itself is, measured from the right shoulder.
// `tip` is how far in front of that the shots come out.
const GUNS = {
  'Ray Gun': { tip: 0.56, at: vec(-0.08, -0.03, -0.34), right: vec(-0.036, -0.109, 0.203), left: vec(-0.057, -0.007, -0.086) },
  'Pistol': { tip: 0.24, at: vec(-0.12, 0.0, -0.46), right: vec(-0.036, -0.109, 0.203) },
  'Rocket Launcher': { tip: 0.55, at: vec(0.0, 0.1, -0.24), right: vec(-0.036, -0.165, 0.167), left: vec(-0.069, -0.075, -0.096) },
  'Swarm Gun': { tip: 0.36, at: vec(-0.04, 0.02, -0.29), right: vec(-0.036, -0.109, 0.203), left: vec(-0.063, -0.046, -0.050) },
};
const ELBOW = { L: vec(-0.5, -1, 0.25), R: vec(0.75, -1, 0.35) };   // which way the elbows point
const UP = vec(0, 1, 0), SIDE = vec(1, 0, 0);
const around = (axis, degrees) => new THREE.Quaternion().setFromAxisAngle(axis, degrees * Math.PI / 180);

export default class Fighter extends Script {
  static props = {
    stance: 26,          // how far the chest is turned away from where it aims, in degrees
    runAt: 4.2,          // the speed at which the running animation looks right
    sprintAt: 7.5,       // the same for sprinting
    liesFor: 2.6,        // seconds a fallen fighter stays
  };

  start() {
    const child = (name) => this.object.children.find((c) => c.name === name);
    this.marine = child('Marine');
    this.guns = Object.keys(GUNS).map(child);
    this.blade = child('Blade');
    this.body = new Body(this.marine);
    this.held = 'Ray Gun';
    this.stabAge = 99;    // seconds since the last stab began
    this.kick = 0;        // 1 right after a shot
    this.legs = 0;        // which way the legs run, compared to where it looks
    this.speed = vec(0, 0, 0);
    this.pitch = 0;
  }

  // Show the gun with this name in the hands and hide the others.
  hold(name) {
    this.held = GUNS[name] ? name : 'Ray Gun';
    for (const gun of this.guns) gun.visible = gun.name === this.held;
  }

  // Change the colour of the armour. The stripe on the chest glows in the same colour.
  paint(color, stripe = color) { paintArmor(this.object, color, stripe); }

  stab() { this.stabAge = 0; }   // thrust the bayonet forward
  // A shot: the gun jumps back and lights up its surroundings.
  shoot(light) {
    this.kick = 1;
    if (light && this.object.visible) scene.flash({ position: this.tip(), color: light, brightness: 0.25, range: 7, time: 0.12 });
  }

  // The front end of the gun, where shots seem to come from.
  tip() {
    const gun = this.guns.find((g) => g.name === this.held);
    return gun.worldPosition.add(gun.forward.multiplyScalar(GUNS[this.held].tip));
  }

  lateUpdate(dt) {
    if (this.fallen !== undefined) return this.lie(dt);
    if (this.owner && !this.owner.alive) return this.fall();
    if (dt > 0) {
      this.follow(dt);
      this.run(dt);
    }
    this.pose(dt);   // also when time stands still, or the arms would let go of the gun
  }

  // Go where the owner is, and work out how fast that was.
  follow(dt) {
    if (!this.owner) return;
    const to = this.owner.position;
    const speed = to.clone().sub(this.object.position).divideScalar(dt);
    if (speed.length() < 60) this.speed.lerp(speed, Math.min(1, dt * 12));   // faster than that was not running but appearing somewhere else
    this.object.position.copy(to);
    this.object.rotation.y = this.owner.rotation.y;
  }

  // The legs turn toward where it runs. When that is backwards, they run in reverse.
  run(dt) {
    const ahead = this.speed.dot(this.object.forward), side = this.speed.dot(this.object.right);
    const pace = Math.hypot(ahead, side);
    let way = pace > 0.8 ? Math.atan2(-side, ahead) * 180 / Math.PI : 0;
    this.reverse = Math.abs(way) > (this.reverse ? 80 : 110);
    if (this.reverse) way -= Math.sign(way) * 180;
    this.legs += (clamp(way, -75, 75) - this.legs) * Math.min(1, dt * 12);

    const grounded = this.owner ? this.grounded ?? this.owner.grounded : true;
    const moving = clamp(pace / 3, 0, 1), sprint = moving * clamp((pace - 8) / 5, 0, 1);
    const amounts = grounded ? { Idle: 1 - moving, Run: moving - sprint, Sprint: sprint, Air: 0 } : { Idle: 0, Run: 0, Sprint: 0, Air: 1 };
    const right = this.runAt + (this.sprintAt - this.runAt) * sprint;
    this.marine.mix(amounts, { fade: grounded ? 0.12 : 0.09, speed: grounded ? (this.reverse ? -1 : 1) * clamp(pace / right, 0.75, 1.9) : 0.6 });
  }

  pose(dt) {
    const { body } = this, gun = GUNS[this.held];
    this.stabAge += dt;
    this.kick = Math.max(0, this.kick - dt * 7);
    const out = stretch(this.stabAge / STAB_SECONDS);   // 1 while the bayonet is fully out
    body.read();

    // The chest and head point where it aims. A bit of the animation's own sway stays in.
    const aim = around(SIDE, this.pitch), sway = body.turn.Chest.clone();
    const chest = around(UP, -this.stance - 38 * out).multiply(around(SIDE, this.pitch * 0.6 - 8));
    chest.multiply(new THREE.Quaternion().slerp(sway, 0.12));
    body.bendBack(around(UP, this.legs).multiply(body.turn.Hips), chest, around(SIDE, this.pitch * 0.9));

    // The gun sits at the right shoulder and the hands go to it.
    const at = gun.at.clone().add(vec(0, 0.02 * this.kick, 0.09 * this.kick)).applyQuaternion(aim).add(body.at['Arm R']);
    const gunTurn = aim.clone().multiply(around(SIDE, this.kick * 7));
    this.place(this.guns.find((g) => g.name === this.held), at, gunTurn);
    body.reach('R', gun.right.clone().applyQuaternion(gunTurn).add(at), gunTurn.clone().multiply(GRIP), ELBOW.R);

    // The left hand holds the front of the gun, or thrusts the bayonet.
    const thrust = vec(0.1, -0.12, -0.62).applyQuaternion(aim).add(body.at['Arm L']);
    if (gun.left || out > 0) {
      const rest = gun.left ? gun.left.clone().applyQuaternion(gunTurn).add(at) : body.at['Hand L'].clone();
      const hand = gun.left ? gunTurn.clone().multiply(CUP) : body.turn['Hand L'].clone();
      body.reach('L', rest.lerp(thrust, out), hand.slerp(aim.clone().multiply(FIST), out), ELBOW.L);
    }
    body.write();
    this.wearBlade(out);
  }

  // The bayonet is strapped to the left arm and slides forward during a stab.
  wearBlade(out) {
    const { at, turn: t } = this.body;
    const along = t['Hand L'].clone().multiply(FIST.clone().invert());
    if (out < 1) along.slerp(t['Forearm L'].clone().multiply(FOREARM), 1 - out);
    this.place(this.blade, vec(-0.045, 0.05, 0.04 + 0.2 * (1 - out)).applyQuaternion(along).add(at['Hand L']), along);
  }

  place(object, at, how) {
    if (!object) return;
    object.position.copy(at);
    object.node.quaternion.copy(how);
  }

  // ---------------------------------------------------------------- the end

  // Nobody moves this fighter any more: it falls, lies there for a while and sinks away. `thrown` is how fast it was flying.
  fall(thrown) {
    if (this.fallen !== undefined) return;
    if (thrown) { this.speed.set(thrown.x, 0, thrown.z); this.drop = -Math.max(0, thrown.y); }
    this.owner = null;
    this.fallen = 0;
    this.marine.play(pick(['Death B', 'Death C', 'Death D']), { loop: false, speed: 1.35, fade: 0.08 });
    this.gunInHand = GUNS[this.held].right;
  }

  lie(dt) {
    this.fallen += dt;
    const at = this.object.position;
    this.speed.multiplyScalar(Math.max(0, 1 - dt * 3));   // slides on a little
    const below = scene.raycast(at, [0, -1, 0], 30, this.object);
    const floor = below ? below.point.y + 0.9 : at.y - 20 * dt;
    this.drop = at.y > floor + 0.02 || this.drop < 0 ? (this.drop ?? 0) + 20 * dt : 0;   // below 0 it still flies up
    const way = this.speed.clone().multiplyScalar(dt), far = way.length();
    if (far > 0.001 && !scene.raycast(at, way.clone().normalize(), far + 0.5, this.object)) at.add(way);
    at.y = Math.max(floor, at.y - this.drop * dt);
    if (this.fallen > this.liesFor) {
      this.sunk = (this.sunk ?? 0) + dt * 0.7;
      at.y = floor - this.sunk;
      if (this.sunk > 0.6) return this.object.destroy();
    }
    // The gun and the bayonet stay in and on the hands.
    this.body.read();
    const how = this.body.turn['Hand R'].clone().multiply(GRIP.clone().invert());
    this.place(this.guns.find((g) => g.name === this.held), this.body.at['Hand R'].clone().sub(this.gunInHand.clone().applyQuaternion(how)), how);
    this.wearBlade(0);
  }
}

const FOREARM = new THREE.Quaternion().setFromUnitVectors(vec(0, 0, -1), vec(-0.758, -0.615, -0.223).normalize());   // how the resting forearm points

// Gives everything made of the material "Armor" its own colour. First-person arms use this too.
// Every colour is mixed once and then kept, because a new one costs the computer a moment, and bots come back all the time.
const paints = new Map();
export function paintArmor(object, color, stripe) {
  object.node.traverse((piece) => {
    if (!piece.isMesh || piece.material.name !== 'Armor') return;
    const plain = piece.material.userData.plain ?? piece.material, name = `${plain.uuid} ${color} ${stripe}`;
    if (!paints.has(name)) {
      const own = plain.clone();
      own.userData.plain = plain;
      own.color.set(color).lerp(new THREE.Color('#c9c6bf'), 0.12);
      own.emissive.set(stripe);
      own.emissiveIntensity = 5;
      paints.set(name, own);
    }
    piece.material = paints.get(name);
  });
}
