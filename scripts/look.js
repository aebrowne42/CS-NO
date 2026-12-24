import { Script, scene } from 'spritez';

// Finishes the map when the game starts: steel caps on walls and pillars, kerbs along the ramps, frames around the lamps.
// It works on everything tagged 'solid' that has a Picture from assets/surfaces, so new walls join in by themselves.
// Only looks: these extra pieces have no physics, you still bump into the plain shapes from the scene.
const STEEL = { texture: 'assets/surfaces/steel.webp', tile: 2, bevel: 0.025 };

export default class Look extends Script {
  static props = { caps: true, kerbs: true };

  start() {
    this.roofs = scene.findAll('solid').filter((o) => o.worldPosition.y > 2.5 && (o.data.mesh?.shape ?? 'box') === 'box');
    for (const o of scene.findAll('solid')) {
      const picture = (/surfaces\/(\w+)\./.exec(o.data.mesh?.texture ?? '') || [])[1];
      const shape = o.data.mesh?.shape ?? 'box';
      if (this.caps && picture === 'wall' && shape !== 'ramp') this.cap(o, shape);
      if (this.kerbs && shape === 'ramp') this.kerb(o);
    }
  }

  // Extra pieces are added to the level as normal objects, so light and shadow treat them like everything else.
  add(name, x, y, z, turn, size, mesh) {
    scene.add({ name, position: [x, y, z], rotation: turn, scale: size, mesh: { ...STEEL, ...mesh } });
  }

  // A steel cap on top of a wall or pillar that ends in the open air.
  cap(o, shape) {
    const { x, y, z } = o.worldPosition, s = o.scale, top = y + s.y / 2;
    if (top - (scene.groundAt(x, z) ?? 0) > 8 || this.roofs.some((r) => r !== o && Math.abs(r.worldPosition.y - r.scale.y / 2 - top) < 0.15
      && Math.abs(r.worldPosition.x - x) < r.scale.x / 2 && Math.abs(r.worldPosition.z - z) < r.scale.z / 2)) return;
    this.add('Cap', x, top - 0.035, z, [0, o.rotation.y, 0], [s.x + 0.09, 0.13, s.z + 0.09], { shape, bevel: 0.03 });
  }

  // A raised edge along both sides of a ramp.
  kerb(o) {
    const { x, y, z } = o.worldPosition, s = o.scale;
    const long = Math.hypot(s.y, s.z), slope = Math.atan2(s.y, s.z) * 180 / Math.PI;
    for (const side of [-1, 1]) {
      const across = o.right.multiplyScalar(side * (s.x / 2 + 0.02));
      this.add('Kerb', x + across.x, y - 0.02, z + across.z, [slope, o.rotation.y, 0], [0.13, 0.26, long], {});
    }
  }
}
