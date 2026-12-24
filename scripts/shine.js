import { Script, time } from 'spritez';
import * as THREE from 'three';

// A soft column of light, as wide and as tall as the object's scale: over the jump pads and the rocket launcher.
// It fades toward the top and the edges, and rings of light rise through it.
const TUBE = new THREE.CylinderGeometry(0.5, 0.5, 1, 48, 1, true);

export default class Shine extends Script {
  static props = { color: '#ffb02e', strength: 1, rings: 3, speed: 0.6 };

  start() {
    this.look = { tint: { value: new THREE.Color(this.color) }, strength: { value: this.strength }, rings: { value: this.rings }, now: { value: 0 } };
    this.column = new THREE.Mesh(TUBE, new THREE.ShaderMaterial({
      uniforms: this.look, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 facing, seen; varying float high;
        void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); facing = normalMatrix * normal; seen = -p.xyz; high = position.y + 0.5; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `
        uniform vec3 tint; uniform float strength, rings, now; varying vec3 facing, seen; varying float high;
        void main() {
          float edge = pow(abs(dot(normalize(facing), normalize(seen))), 1.6), fade = pow(max(1.0 - high, 0.0), 2.2);
          float ring = pow(0.5 + 0.5 * cos((high * rings - now) * 6.2831853), 10.0);
          gl_FragColor = vec4(tint * edge * fade * (0.35 + 1.1 * ring) * strength, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.object.node.add(this.column);
  }

  update() { this.look.now.value = time.now * this.speed; }

  // Other scripts can give it another colour while the game runs.
  change(color, strength = this.strength) {
    Object.assign(this, { color, strength });
    if (!this.look) return;   // not started yet, start() will use them
    this.look.tint.value.set(color);
    this.look.strength.value = strength;
  }

  onDestroy() { this.column.material.dispose(); }
}
