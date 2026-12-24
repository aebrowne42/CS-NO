import { Script, scene, audio, clamp } from 'spritez';

// A steel target for the practice range. It falls over when its health is gone, and gets up again.
// Put it 1.47 metres above the floor (at normal size): its foot is added by itself when the game starts.
const HINGE = 1.3, FOOT = 1.47, FILE = 'assets/range/range.glb';

export default class Target extends Script {
  static props = {
    slides: 0,          // how far it travels to each side, in metres. 0 stands still
    speed: 4,           // how fast, in metres per second
    backAfter: 1.6,     // seconds until it gets up again
    color: '#ffb02e',   // the light around the edge
    glow: 1.6,          // and how bright that is
  };

  start() {
    const { position, rotation, scale } = this.object;
    this.home = position.clone();
    this.size = scale.x;
    this.side = this.object.right;
    this.ahead = this.object.forward.multiplyScalar(-1);   // the painted side
    this.foot = scene.add({ name: 'Target Foot', position: [position.x, position.y - FOOT * this.size, position.z], rotation: [0, rotation.y, 0], scale: scale.toArray(), mesh: { shape: 'model', model: FILE, part: 'base' } });
    this.health = this.object.getScript('health');
    this.age = Math.random() * 10;   // so they do not all slide in step
    this.fallen = 0;     // 0 stands, 1 lies on its back
    this.speedDown = 0;
    this.shake = 0;
    this.down = 0;       // seconds it still has to lie there
  }

  update(dt) {
    if (this.health.amount < this.last) this.shake = 1;   // somebody hit it
    this.last = this.health.amount;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.age += dt;

    if (this.health.dead) {
      this.speedDown += 14 * dt;
      this.fallen += this.speedDown * dt;
      if (this.fallen >= 1) { this.fallen = 1; this.speedDown *= -0.3; }   // a little bounce
      this.down -= dt;
      if (this.down <= 0) this.health.reset();
    } else this.fallen = Math.max(0, this.fallen - dt * 3);

    const slid = this.slides ? Math.sin(this.age * this.speed / this.slides) * this.slides : 0;
    const lean = clamp(this.fallen, 0, 1) * 87 + Math.sin(this.age * 45) * this.shake * 4, a = lean * Math.PI / 180, arm = HINGE * this.size;
    const at = this.home.clone().add(this.side.clone().multiplyScalar(slid));
    if (this.slides) this.foot.position.set(at.x, this.foot.position.y, at.z);
    at.add(this.ahead.clone().multiplyScalar(-Math.sin(a) * arm));
    this.object.position.set(at.x, this.home.y - (1 - Math.cos(a)) * arm, at.z);
    this.object.rotation.x = -lean;
    this.light(this.health.dead ? 0.03 : this.glow * (1 + this.shake * 2));
  }

  // Every target needs its own light, or they would all go out together.
  light(bright) {
    if (!this.lamp) {
      this.object.node.traverse((piece) => { if (piece.isMesh && piece.material.name === 'Light') this.lamp = piece.material = piece.material.clone(); });
      this.lamp?.emissive.set(this.color);
    }
    if (this.lamp) this.lamp.emissiveIntensity = bright;
  }

  // health.js calls this.
  died() {
    this.down = this.backAfter;
    this.speedDown = 2;
    audio.beep({ from: 1500, to: 700, time: 0.3, wave: 'triangle', volume: 0.16 });
    audio.beep({ from: 210, to: 90, time: 0.2, wave: 'square', volume: 0.08 });
    scene.find('Game')?.getScript('game')?.scored('targets');
  }

  blast() {}   // too heavy to be blown away
  onDestroy() { this.lamp?.dispose(); }
}
