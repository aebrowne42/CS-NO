import { Script, scene, audio, pick } from 'spritez';
import { net } from './net.js';
import { hud } from './hud.js';

// A gun floating on the map. After someone takes it, it comes back at a random place.
// In multiplayer the host picks the place. Objects with this script need the tag 'pickup'.
export default class Pickup extends Script {
  static props = { gives: 'Rocket Launcher', ammo: 5, comesBackAfter: 12, reach: 1.9, spotTag: 'rocket-spot', color: '#ff5fb0', shine: 0.35 };

  start() {
    this.player = scene.find('Player');
    this.home = this.object.position.toArray();
    this.age = 0;
    this.object.visible = false;
    scene.add({ name: 'Pickup Light', parent: this.object, light: { color: this.color, intensity: this.shine, range: 6 } });   // shines on the walls around it
    if (!net.playing || net.isHost) this.appear();   // guests hear from the host where it is
  }

  appear() {
    // Two guns never float at the same place.
    const others = scene.findAll('pickup').filter((o) => o !== this.object && o.visible);
    const spots = scene.findAll(this.spotTag).filter((s) => others.every((o) => Math.hypot(o.position.x - s.position.x, o.position.z - s.position.z) > 2));
    this.show(spots.length ? pick(spots).position.toArray() : this.home);
    this.share();
  }

  show(at) {
    this.at = at;
    this.object.position.set(...at);
    this.object.visible = true;
  }

  share(to) { if (net.playing && this.object.visible) net.send({ type: 'pickup', name: this.object.name, at: this.at }, to); }

  taken() {
    if (!this.object.visible) return;
    this.object.visible = false;
    if (!net.playing || net.isHost) this.after(this.comesBackAfter, () => this.appear());
  }

  update(dt) {
    if (!this.object.visible) return;
    this.age += dt;
    this.object.rotation.y += 90 * dt;
    this.object.position.y = this.at[1] + Math.sin(this.age * 2.5) * 0.15;

    if (this.player.getScript('player').dead || this.object.distanceTo(this.player) > this.reach) return;
    const eyes = this.player.children.find((c) => c.name === 'Eyes');
    eyes.getScript('arsenal').give(this.gives, this.ammo);
    this.taken();
    if (net.playing) net.send({ type: 'took', name: this.object.name });
    hud.say(`${this.gives}!`, this.color);
    audio.beep({ from: 300, to: 1200, time: 0.35, wave: 'triangle', volume: 0.25 });
  }
}
