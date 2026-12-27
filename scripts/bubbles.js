import { Script, scene, random } from 'spritez';

// Bubbles that swell up on the goo and pop. Goes on the Goo object, and uses all of its surface.
export default class Bubbles extends Script {
  static props = { amount: 120, biggest: 3.6, color: '#7fd81c' };

  start() {
    this.list = Array.from({ length: this.amount }, () => {
      const ball = scene.add({ name: 'Bubble', position: [0, -90, 0], mesh: { shape: 'sphere', color: this.color, roughness: 0.08, castShadow: false } });
      const bubble = { ball };
      this.move(bubble);
      bubble.age = random(0, bubble.life);   // so they do not all pop together
      return bubble;
    });
  }

  // Somewhere else, with a new size.
  move(bubble) {
    const { position, scale } = this.object;
    bubble.ball.position.set(position.x + random(-0.45, 0.45) * scale.x, position.y, position.z + random(-0.45, 0.45) * scale.z);
    Object.assign(bubble, { age: 0, life: random(2.5, 7), size: random(0.45, 1) ** 2 * this.biggest });
  }

  update(dt) {
    for (const bubble of this.list) {
      bubble.age += dt;
      if (bubble.age > bubble.life) this.move(bubble);
      const t = bubble.age / bubble.life, swell = Math.sin(Math.min(1, t * 1.15) * Math.PI / 2), size = Math.max(0.01, bubble.size * swell);
      const pop = t > 0.97 ? 1.25 : 1;       // a last stretch before it bursts
      bubble.ball.scale.set(size * pop, size * 0.8 / pop, size * pop);
    }
  }
}
