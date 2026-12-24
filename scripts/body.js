import * as THREE from 'three';

// Bends the marine's skeleton on top of its animations: the back toward where it aims, the hands onto the gun.
// fighter.js decides the pose, this file only does the sums. All places and turns are seen from the fighter's middle.
// It relies on one thing: in marine.glb every bone rests without any rotation.
const arms = ['L', 'R'].flatMap((s) => [[`Shoulder ${s}`, 'Chest'], [`Arm ${s}`, `Shoulder ${s}`], [`Forearm ${s}`, `Arm ${s}`], [`Hand ${s}`, `Forearm ${s}`]]);
const BONES = [['Hips', null], ['Spine 1', 'Hips'], ['Spine 2', 'Spine 1'], ['Chest', 'Spine 2'], ['Neck', 'Chest'], ['Head', 'Neck'], ...arms];
const FEET = -0.9;   // the model stands with its feet this far below the fighter's middle

const between = new THREE.Quaternion();
/** The turn that points a bone (resting toward `rest`) along `way`, starting from the turn `base`. */
function pointed(base, rest, way) {
  const now = rest.clone().applyQuaternion(base).normalize();
  return between.setFromUnitVectors(now, way.clone().normalize()).clone().multiply(base);
}

export class Body {
  constructor(model) {
    this.bones = BONES.map(([name, parent]) => ({ name, parent, node: model.part(name), animated: new THREE.Quaternion(), wrote: null }));
    this.rest = Object.fromEntries(this.bones.map((b) => [b.name, b.node.position.clone()]));
    this.at = Object.fromEntries(this.bones.map((b) => [b.name, new THREE.Vector3()]));        // where each joint is
    this.turn = Object.fromEntries(this.bones.map((b) => [b.name, new THREE.Quaternion()]));   // how each bone is turned
  }

  /** Looks at the pose the animations made. */
  read() {
    for (const { name, parent, node, animated, wrote } of this.bones) {
      // An animation that stands still leaves our own pose of the last frame in place. Do not take that for the animation.
      if (!wrote || !node.quaternion.equals(wrote)) animated.copy(node.quaternion);
      if (parent) this.turn[name].copy(this.turn[parent]).multiply(animated);
      else this.turn[name].copy(animated);
    }
    this.settle();
  }

  /** Works out where the joints are, after some bones were turned. */
  settle() {
    for (const { name, parent, node } of this.bones) {
      if (parent) this.at[name].copy(node.position).applyQuaternion(this.turn[parent]).add(this.at[parent]);
      else this.at[name].copy(node.position).setY(node.position.y + FEET);
    }
  }

  /** Turns the back step by step, from the hips up to `chest`, and the head to `look`. */
  bendBack(hips, chest, look) {
    this.turn.Hips.copy(hips);
    this.turn['Spine 1'].copy(hips).slerp(chest, 0.35);
    this.turn['Spine 2'].copy(hips).slerp(chest, 0.7);
    this.turn.Chest.copy(chest);
    this.turn.Neck.copy(chest).slerp(look, 0.5);
    this.turn.Head.copy(look);
    for (const s of ['L', 'R']) this.turn[`Shoulder ${s}`].copy(chest);
    this.settle();
  }

  /** Puts a hand at `spot`, turned by `turn`. The elbow bends toward the direction `elbow`. */
  reach(side, spot, turn, elbow) {
    const arm = `Arm ${side}`, fore = `Forearm ${side}`, hand = `Hand ${side}`;
    const from = this.at[arm], upper = this.rest[fore].length(), lower = this.rest[hand].length();
    const way = spot.clone().sub(from);
    const far = Math.min(way.length(), upper + lower - 0.004);   // too far away: stretch as far as it goes
    way.normalize();
    const along = (upper * upper - lower * lower + far * far) / (2 * far);
    const out = Math.sqrt(Math.max(0, upper * upper - along * along));
    const aside = elbow.clone().addScaledVector(way, -elbow.dot(way)).normalize();
    const bend = from.clone().addScaledVector(way, along).addScaledVector(aside, out);
    const end = from.clone().addScaledVector(way, far);
    this.turn[arm] = pointed(this.turn.Chest, this.rest[fore], bend.clone().sub(from));
    const straight = pointed(this.turn[arm], this.rest[hand], end.clone().sub(bend));
    // The forearm rolls halfway along with the hand, or the wrist would look wrung out.
    const roll = straight.clone().invert().multiply(turn), axis = this.rest[hand].clone().normalize();
    axis.multiplyScalar(axis.x * roll.x + axis.y * roll.y + axis.z * roll.z);
    const twist = new THREE.Quaternion(axis.x, axis.y, axis.z, roll.w).normalize();
    this.turn[fore] = straight.multiply(new THREE.Quaternion().slerp(twist, 0.5));
    this.turn[hand].copy(turn);
    this.at[fore].copy(bend);
    this.at[hand].copy(end);
  }

  /** Gives the finished pose to the model. */
  write() {
    for (const b of this.bones) {
      if (b.parent) b.node.quaternion.copy(this.turn[b.parent]).invert().multiply(this.turn[b.name]);
      else b.node.quaternion.copy(this.turn[b.name]);
      b.wrote = (b.wrote ?? new THREE.Quaternion()).copy(b.node.quaternion);
    }
  }
}
