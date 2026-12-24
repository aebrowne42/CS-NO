import { Script, scene, random } from 'spritez';
import * as THREE from 'three';

// The ray gun's shot. It hits at once: a blinding line, and two threads of energy curling around it that drift apart and fade.
const STRIP = new THREE.PlaneGeometry(1, 1);
const VERTEX = `
  uniform vec3 from, to; uniform float wide; varying float across, along; varying vec3 spot;
  void main() {
    vec3 p = mix(from, to, position.y + 0.5), way = normalize(to - from), side = normalize(cross(way, p - cameraPosition));
    across = position.x * wide;                                  // both in metres
    along = (position.y + 0.5) * distance(from, to);
    spot = p + side * across;                                    // the strip always faces you
    gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
  }`;
const FRAGMENT = `
  uniform vec3 from, to, tint; uniform float t; varying float across, along; varying vec3 spot;   // t runs from 0 to 1
  float line(float middle, float thick) { thick = max(thick, fwidth(across)); return exp(-pow((across - middle) / thick, 2.0)); }
  // A shot that hits you ends right in front of your eyes: let it fade there. Your own shots start there, so they stay.
  float notInYourFace() {
    float yours = 1.0 - smoothstep(0.9, 1.3, distance(from, cameraPosition));
    float atTheEnd = mix(smoothstep(0.0, 1.2, distance(spot, to)), 1.0, smoothstep(0.6, 1.8, distance(to, cameraPosition)));
    return max(yours, smoothstep(0.3, 1.8, distance(spot, cameraPosition))) * atTheEnd;
  }
  void main() {
    float turn = along * 5.5 - t * 7.0, out_ = mix(0.03, 0.16, sqrt(t)), calm = 1.0 - smoothstep(0.7, 2.5, fwidth(turn));
    float flash = pow(max(0.0, 1.0 - t * 3.2), 2.0), rest = pow(1.0 - t, 1.5);
    vec3 light = mix(tint, vec3(1.0), 0.65) * line(0.0, 0.016) * flash * 45.0 + tint * exp(-abs(across) * 22.0) * flash * 5.0;
    for (int i = 0; i < 2; i++) {
      float a = turn + float(i) * 3.14159265, near = 0.55 + 0.45 * cos(a);
      light += tint * line(out_ * sin(a), 0.010 + 0.012 * t) * near * calm * rest * 9.0;
    }
    light += tint * line(0.0, 0.05 + 0.06 * t) * rest * 0.8;
    gl_FragColor = vec4(light * smoothstep(0.0, 0.25, along) * notInYourFace(), 1.0);
    #include <colorspace_fragment>
  }`;

// Used beams are kept for the next shots, because making new ones takes the computer a moment.
const resting = [];
function makeStrip() {
  const strip = new THREE.Mesh(STRIP, new THREE.ShaderMaterial({
    uniforms: { from: { value: new THREE.Vector3() }, to: { value: new THREE.Vector3() }, wide: { value: 0.8 }, tint: { value: new THREE.Color() }, t: { value: 0 } },
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  strip.frustumCulled = false;
  return strip;
}
// The first one is made while the level loads, and waits far below the ground. Otherwise your very first shot would stutter.
export function readyBeam() {
  if (resting.length) return;
  const strip = makeStrip(), { from, to, t } = strip.material.uniforms;
  from.value.set(0, -900, 0);
  to.value.set(0, -901, 0);
  t.value = 1;
  scene.three.add(strip);
  resting.push(strip);
}

export default class Beam extends Script {
  static props = { damage: 34, range: 80, push: 7, seconds: 0.42, color: '#2bffe6' };

  // `strength` makes bots hit softer than you. 0 is only for show: someone else's shot in multiplayer.
  // `tip` is where the beam seems to come from: the front of the gun.
  launch(aim, owner, strength = 1, tip = null) {
    const at = this.object.position;
    const hit = scene.raycast(at, aim, this.range, owner);
    const end = hit ? hit.point.clone() : at.clone().add(aim.clone().multiplyScalar(this.range));
    this.strip = resting.pop() ?? makeStrip();
    this.look = this.strip.material.uniforms;
    this.look.from.value.copy(tip ?? at);
    this.look.to.value.copy(end);
    this.look.tint.value.set(this.color);
    this.look.t.value = 0;
    scene.three.add(this.strip);
    this.age = 0;
    this.hit = hit;

    const victim = hit && hit.object.getScript('health');
    if (victim && strength > 0) victim.hurt(this.damage * strength, owner);
    if (hit && hit.object.hasTag('crate')) {
      const v = hit.object.velocity;
      hit.object.setVelocity(v.x + aim.x * this.push, v.y + aim.y * this.push + 2, v.z + aim.z * this.push);
      hit.object.spin(random(-0.4, 0.4), random(-0.4, 0.4), random(-0.4, 0.4));
    }
  }

  // Sparks, a flash and a glowing hole where it hit.
  impact() {
    const { point, normal, object } = this.hit;
    const sparks = this.object.children.find((c) => c.name === 'Sparks'), smoke = this.object.children.find((c) => c.name === 'Smoke');
    for (const part of [sparks, smoke]) {
      if (!part) continue;
      part.position.copy(point).sub(this.object.position).add(normal.clone().multiplyScalar(0.05));
      part.node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);   // away from the wall
      part.node.updateWorldMatrix(true, false);
    }
    sparks?.burst(14);
    scene.flash({ position: point.clone().add(normal.clone().multiplyScalar(0.5)), color: this.color, brightness: 0.35, range: 6, time: 0.18 });
    if (!object.hasTag('solid')) return;
    smoke?.burst(2);
    scene.mark(this.hit, { picture: 'assets/effects/burn.webp', size: random(0.34, 0.46), time: 14 });
    scene.mark(this.hit, { picture: 'assets/effects/ember.webp', size: 0.36, time: 1.1, color: this.color, glow: 14 });
  }

  update(dt) {
    if (this.age === undefined) return;
    if (this.age === 0 && this.hit) this.impact();
    this.age += dt;
    this.look.t.value = Math.min(1, this.age / this.seconds);
    if (this.age > this.seconds) this.object.destroy();
  }

  onDestroy() {
    if (!this.strip) return;
    this.strip.removeFromParent();
    resting.push(this.strip);
  }
}
