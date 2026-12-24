import { Script, scene, clamp } from 'spritez';

// Keeps everybody on the map, also when a rocket throws them over the cliffs. Goes on the Game object.
export default class Edge extends Script {
  static props = { wide: 100, long: 100 };   // metres, around the middle of the map

  lateUpdate() {
    for (const o of [...scene.findAll('player'), ...scene.findAll('enemy')]) {
      if (o.getScript('remote')) continue;   // its own computer does that
      const { x, z } = o.position, inX = clamp(x, -this.wide / 2, this.wide / 2), inZ = clamp(z, -this.long / 2, this.long / 2);
      if (x !== inX || z !== inZ) o.position.set(inX, o.position.y, inZ);
    }
  }
}
