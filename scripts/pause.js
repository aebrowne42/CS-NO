import { Script, scene, input, ui, time } from 'spritez';
import { net } from './net.js';
import { hud } from './hud.js';

// Escape gives the mouse back. When that happens in the middle of a game, show the pause buttons.
// In multiplayer the game goes on for everyone, so nothing freezes.
export default class Pause extends Script {
  start() {
    this.playing = false;   // true once the mouse has been captured
    this.open = false;
  }

  update() {
    if (input.mouse.locked) {
      this.playing = true;
      if (this.open) this.close();
    } else if (this.playing && !this.open && !this.finished()) {
      this.open = true;
      if (!net.playing) time.scale = 0.001;   // as good as frozen, but this script keeps running
      hud.shade(true);
      ui.text('paused', net.playing ? 'The game goes on!' : 'Paused', { at: 'center', size: 48 });
      ui.button('resume', 'Resume', () => this.resume(), { at: 'center', size: 26 });
      ui.button('quit', net.playing ? 'Leave game' : 'Main menu', () => { net.leave(); ui.clear(); scene.load('menu'); }, { at: 'center', size: 26 });
    }
  }

  // Stays frozen until the mouse is captured again, so nobody shoots you in the meantime.
  resume() {
    ui.remove('resume');
    ui.remove('quit');
    ui.text('paused', 'Click to continue', { at: 'center', size: 36 });
    input.lockMouse();
  }

  close() {
    this.open = false;
    time.scale = 1;
    hud.shade(false);
    ui.remove('paused');
    ui.remove('resume');
    ui.remove('quit');
  }

  // The result screen has its own buttons.
  finished() { return ['match', 'course'].some((name) => this.object.getScript(name)?.over); }
}
