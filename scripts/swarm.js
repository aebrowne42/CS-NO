import { Script, scene, audio, vec } from 'spritez';
import * as THREE from 'three';

// The swarm gun's shot: little stingers that fan out, and then each goes after an enemy it can see.
// They steer by themselves, so shooting roughly the right way is enough.
const FRONT = vec(0, 0, -1), UP = vec(0, 1, 0), RAD = Math.PI / 180;

// Each stinger draws a glowing line behind it: a thin strip through the last places it was, always turned toward you.
const FLIES = 6, STEPS = 18, FADE = 0.34;   // how many stingers, points in each line, and seconds until it is gone
const resting = [];   // used ones are kept for the next shots, because making new ones takes the computer a moment
function makeTrails() {
  const g = new THREE.BufferGeometry(), count = FLIES * STEPS * 2, index = [];
  for (const [name, size] of [['position', 3], ['way', 3], ['spot', 2]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage));
  for (let f = 0; f < FLIES; f++) for (let i = 0; i < STEPS - 1; i++) { const a = (f * STEPS + i) * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 way; attribute vec2 spot; varying vec2 v;   // spot: left or right edge, and how old it is from 0 to 1
      void main() { v = spot; vec3 across = normalize(cross(way, position - cameraPosition) + 1e-5); gl_Position = projectionMatrix * viewMatrix * vec4(position + across * spot.x * mix(0.075, 0.02, spot.y), 1.0); }`,
    fragmentShader: `
      varying vec2 v;
      void main() { float line = exp(-v.x * v.x * 4.5), old = 1.0 - v.y; gl_FragColor = vec4(mix(vec3(1.0, 0.20, 0.01), vec3(1.0, 0.50, 0.10), old * old) * line * old * old * 4.0, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}
// The first one is made while the level loads, and waits far below the ground. Otherwise your first shot would stutter.
export function readySwarm() {
  if (resting.length) return;
  const mesh = makeTrails();
  mesh.geometry.attributes.position.array.fill(-900);
  scene.three.add(mesh);
  resting.push(mesh);
}

export default class Swarm extends Script {
  static props = {
    speed: 21,
    seconds: 2.6,        // how long they live
    damage: 20,          // for each sting. five of them are enough
    fan: 26,             // how far they spread at first, in degrees
    turns: 340,          // how sharply they can turn, in degrees per second
    sees: 30,            // how far away they notice an enemy
    waits: 0.13,         // seconds before they start to hunt
    bounces: 2,          // how often each one may bounce off a wall
    push: 5,             // how hard they knock a crate
  };

  // `strength` makes bots hit softer than you. 0 is only for show: someone else's shot in multiplayer.
  launch(aim, owner, strength = 1) {
    this.owner = owner;
    this.strength = strength;
    this.age = 0;
    // Everyone in a multiplayer match has to see the same swarm, so its luck is worked out from the aim.
    const luck = (n) => { const x = Math.sin(aim.x * 127.1 + aim.y * 74.7 + aim.z * 311.7 + n * 12.9898) * 43758.5453; return x - Math.floor(x); };
    const side = aim.clone().cross(UP).normalize(), high = side.clone().cross(aim);
    const stingers = this.object.children.filter((c) => c.name === 'Stinger');
    this.lamp = this.object.children.find((c) => c.name === 'Lamp');
    this.flies = stingers.map((object, i) => {
      const way = (i + luck(i)) / stingers.length * Math.PI * 2, wide = Math.tan(this.fan * RAD) * (0.35 + 0.65 * luck(i + 20));
      return {
        object, at: this.object.position.clone(), beat: luck(i + 40) * 6.28, taste: luck(i + 60) * 7, bounces: this.bounces,
        aim: aim.clone().add(side.clone().multiplyScalar(Math.cos(way) * wide)).add(high.clone().multiplyScalar(Math.sin(way) * wide)).normalize(),
        left: this.seconds * (0.8 + 0.3 * luck(i + 80)), look: this.waits + 0.02 * i,
        line: Array.from({ length: STEPS }, () => ({ at: this.object.position.clone(), way: aim.clone(), time: 0 })),   // the last places it was, newest first
      };
    });
    this.lines = this.flies.map((f) => f.line);
    this.trails = resting.pop() ?? makeTrails();
    scene.three.add(this.trails);
    this.draw();
  }

  update(dt) {
    if (!this.flies) return;
    this.age += dt;
    this.flies = this.flies.filter((f) => this.fly(f, dt));
    this.draw();
    if (this.flies.length) this.lamp?.position.copy(this.flies[0].at).sub(this.object.position);
    else {
      this.lamp?.destroy();
      this.lamp = null;
      this.done = (this.done ?? 0) + dt;
      if (this.done > FADE) this.object.destroy();   // the lines have faded
    }
  }

  // Remember where it was, a point every few hundredths of a second.
  trace(f, way) {
    const { line } = f, old = line[1];
    if (this.age - old.time > FADE / (STEPS - 2)) { const last = line.pop(); last.at.copy(line[0].at); last.way.copy(line[0].way); last.time = line[0].time; line.splice(1, 0, last); }
    line[0].at.copy(f.at); line[0].way.copy(way); line[0].time = this.age;
  }

  draw() {
    const { position, way, spot } = this.trails.geometry.attributes;
    let n = 0;
    for (let f = 0; f < FLIES; f++) for (let i = 0; i < STEPS; i++) {
      const p = this.lines[f]?.[i], old = p ? Math.min(1, (this.age - p.time) / FADE) : 1;
      for (const side of [-1, 1]) {
        if (p) { position.setXYZ(n, p.at.x, p.at.y, p.at.z); way.setXYZ(n, p.way.x, p.way.y, p.way.z); }
        spot.setXY(n++, side, old);
      }
    }
    position.needsUpdate = way.needsUpdate = spot.needsUpdate = true;
  }

  onDestroy() {
    if (!this.trails) return;
    this.trails.removeFromParent();
    resting.push(this.trails);
  }

  // Moves one stinger. Returns false when it is done.
  fly(f, dt) {
    f.left -= dt;
    if (f.left <= 0) return this.end(f);

    f.look -= dt;
    if (f.look <= 0) { f.look = 0.15; f.foe = this.choose(f); }
    if (f.foe?.alive) {
      const to = f.foe.worldPosition.sub(f.at), far = to.length();
      if (far < 1.1) return this.sting(f, f.foe);
      const off = f.aim.angleTo(to.normalize()), most = this.turns * RAD * dt;
      f.aim.lerp(to, off > most ? most / off : 1).normalize();
    }

    // They never fly straight.
    const side = f.aim.clone().cross(UP).normalize(), t = this.age * 15 + f.beat;
    const way = f.aim.clone().add(side.multiplyScalar(Math.sin(t) * 0.25)).add(UP.clone().multiplyScalar(Math.cos(t * 0.8) * 0.2)).normalize();
    const step = this.speed * dt;
    const hit = scene.raycast(f.at, way, step + 0.12, this.owner);
    if (hit) {
      if (hit.object.getScript('health')) return this.sting(f, hit.object, hit);
      if (hit.object.hasTag('crate')) this.knock(hit.object, way);
      f.bounces -= 1;
      if (f.bounces < 0 || hit.object.hasTag('crate')) return this.end(f, hit);
      f.at.copy(hit.point).add(hit.normal.clone().multiplyScalar(0.12));
      f.aim.reflect(hit.normal);
    } else {
      f.at.add(way.clone().multiplyScalar(step));
    }
    f.object.position.copy(f.at).sub(this.object.position);
    f.object.node.quaternion.setFromUnitVectors(FRONT, way);
    this.trace(f, way);
    return true;
  }

  // The nearest enemy ahead that is in plain view. `taste` differs, so they do not all pick the same one.
  choose(f) {
    const near = [];
    for (const o of [...scene.findAll('player'), ...scene.findAll('enemy')]) {
      const health = o !== this.owner && o.getScript('health');
      if (!health || health.dead) continue;
      const to = o.worldPosition.sub(f.at), far = to.length();
      to.divideScalar(far || 1);
      if (far < this.sees && to.dot(f.aim) > -0.2) near.push({ o, to, far, worth: far * (1.4 - to.dot(f.aim)) + (o === f.foe ? 0 : f.taste) });
    }
    near.sort((a, b) => a.worth - b.worth);
    return near.slice(0, 3).find(({ o, to, far }) => { const first = scene.raycast(f.at, to, far + 0.5, this.owner); return first && first.object === o; })?.o;
  }

  sting(f, victim, hit) {
    if (this.strength > 0) victim.getScript('health').hurt(this.damage * this.strength, this.owner);
    return this.end(f, hit);
  }

  end(f, hit) {
    scene.spawn('Sting', f.at).getScript('blast').hit = hit;
    const far = scene.camera ? scene.camera.worldPosition.distanceTo(f.at) : 20;
    audio.beep({ from: 1300, to: 420, time: 0.05, wave: 'square', volume: 0.05 / (1 + far / 10) });
    f.object.destroy();
    return false;
  }

  knock(crate, way) {
    const v = crate.velocity;
    crate.setVelocity(v.x + way.x * this.push, v.y + way.y * this.push + 1.5, v.z + way.z * this.push);
  }
}
