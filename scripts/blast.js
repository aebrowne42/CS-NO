import { Script, scene, random } from 'spritez';

// The look of an explosion, a splat or a bursting marine. `throws` says how many particles each child object throws out.
export default class Blast extends Script {
  static props = {
    throws: 'Sparks 40',        // for example: Fire 3, Sparks 40, Smoke 6
    light: '#ff5fb0', brightness: 0, range: 14, lightTime: 0.5,
    mark: '', markSize: 1, markTime: 15,      // a picture left on the wall or floor, such as a burn
    markReach: 2.5,             // how far away that wall or floor may be
    splats: 0,                  // extra marks on surfaces all around
  };

  // projectile.js sets `hit` when it touched something. It says where the wall is.
  update() {
    const at = this.object.position;
    for (const part of this.throws.split(',')) {
      const [, name, count] = /^\s*(.+?)\s+(\d+)\s*$/.exec(part) ?? [];
      const child = name === 'Self' ? this.object : this.object.children.find((c) => c.name === name);
      child?.burst(Number(count));
    }
    if (this.brightness > 0) scene.flash({ position: at.clone(), color: this.light, brightness: this.brightness, range: this.range, time: this.lightTime });
    if (this.mark) {
      const wall = this.hit?.object.hasTag('solid') ? this.hit : this.look(0, -1, 0);
      if (wall) this.stain(wall, this.markSize);
      for (let i = 0; i < this.splats; i++) {
        const found = this.look(random(-1, 1), random(-0.9, 0.4), random(-1, 1));
        if (found) this.stain(found, this.markSize * random(0.35, 0.8));
      }
    }
    this.object.destroy();   // the particles finish by themselves
  }

  stain(wall, size) { scene.mark(wall, { picture: this.mark, size: size * random(0.85, 1.15), time: this.markTime * random(0.8, 1.2) }); }

  // Is there a wall or floor this way?
  look(x, y, z) {
    const long = Math.hypot(x, y, z) || 1;
    const found = scene.raycast(this.object.position, [x / long, y / long, z / long], this.markReach);
    return found?.object.hasTag('solid') ? found : null;
  }
}
